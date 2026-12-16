const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.events';
const TOKEN_STORAGE_KEY = 'googleTokens';
const CLIENT_ID_STORAGE_KEY = 'oauthClientId';

browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message.type !== 'string') return undefined;

  switch (message.type) {
    case 'GET_STATUS':
      return getStatus();
    case 'AUTHORIZE':
      return authorize();
    case 'DISCONNECT':
      return disconnect();
    case 'ADD_EVENT':
      return addCalendarEvent(message.data);
    default:
      return undefined;
  }
});

async function getStatus() {
  const stored = await browser.storage.local.get([TOKEN_STORAGE_KEY, CLIENT_ID_STORAGE_KEY]);
  return {
    authorized: Boolean(stored[TOKEN_STORAGE_KEY] && stored[TOKEN_STORAGE_KEY].refresh_token),
    configured: Boolean(stored[CLIENT_ID_STORAGE_KEY])
  };
}

async function authorize() {
  const { oauthClientId } = await browser.storage.local.get(CLIENT_ID_STORAGE_KEY);
  if (!oauthClientId) {
    throw new Error('Set your Google OAuth client ID in extension settings first.');
  }

  const redirectUri = getFirefoxRedirectUri();
  const state = randomBase64Url(24);
  const verifier = randomBase64Url(32);
  const challenge = await createCodeChallenge(verifier);
  const params = new URLSearchParams({
    client_id: oauthClientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256'
  });

  const callback = await browser.identity.launchWebAuthFlow({
    interactive: true,
    redirect_uri: redirectUri,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  });

  const callbackUrl = new URL(callback);
  const returnedState = callbackUrl.searchParams.get('state') || new URLSearchParams(callbackUrl.hash.slice(1)).get('state');
  const code = callbackUrl.searchParams.get('code') || new URLSearchParams(callbackUrl.hash.slice(1)).get('code');
  const authError = callbackUrl.searchParams.get('error') || new URLSearchParams(callbackUrl.hash.slice(1)).get('error');
  if (authError) throw new Error(`Google authorization failed: ${authError}`);
  if (!code || returnedState !== state) {
    throw new Error('Google authorization response was invalid. Please try again.');
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: oauthClientId,
      code,
      code_verifier: verifier,
      grant_type: 'authorization_code',
      redirect_uri: redirectUri
    })
  });
  const tokens = await readJsonResponse(response, 'Could not exchange the Google authorization code');
  if (!tokens.access_token) throw new Error('Google did not return an access token.');
  if (!tokens.refresh_token) {
    throw new Error('Google did not return a refresh token. Revoke the app in your Google Account and authorize again.');
  }

  tokens.expires_at = Date.now() + (Number(tokens.expires_in) || 3600) * 1000;
  await browser.storage.local.set({ [TOKEN_STORAGE_KEY]: tokens });
  return { authorized: true };
}

async function disconnect() {
  const stored = await browser.storage.local.get(TOKEN_STORAGE_KEY);
  const tokens = stored[TOKEN_STORAGE_KEY];
  if (tokens && tokens.refresh_token) {
    const response = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token: tokens.refresh_token })
    });
    if (!response.ok) {
      throw new Error(`Google token revocation failed (${response.status}). Remove the app from your Google Account to revoke access.`);
    }
  }
  await browser.storage.local.remove(TOKEN_STORAGE_KEY);
}

async function addCalendarEvent(data) {
  const event = buildCalendarEvent(data);
  const accessToken = await getAccessToken();
  const response = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(event)
  });
  const result = await readJsonResponse(response, 'Could not add the event to Google Calendar');
  return { message: `Event added to Google Calendar: ${result.htmlLink || result.summary}` };
}

async function getAccessToken() {
  const stored = await browser.storage.local.get([TOKEN_STORAGE_KEY, CLIENT_ID_STORAGE_KEY]);
  const tokens = stored[TOKEN_STORAGE_KEY];
  if (!tokens || !tokens.refresh_token) {
    throw new Error('Connect Google Calendar before adding an event.');
  }
  if (tokens.access_token && tokens.expires_at > Date.now() + 60_000) {
    return tokens.access_token;
  }

  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: stored[CLIENT_ID_STORAGE_KEY],
      refresh_token: tokens.refresh_token,
      grant_type: 'refresh_token'
    })
  });
  const refreshed = await readJsonResponse(response, 'Could not refresh Google authorization');
  if (!refreshed.access_token) throw new Error('Google did not return a refreshed access token.');

  const updatedTokens = {
    ...tokens,
    ...refreshed,
    refresh_token: refreshed.refresh_token || tokens.refresh_token,
    expires_at: Date.now() + (Number(refreshed.expires_in) || 3600) * 1000
  };
  await browser.storage.local.set({ [TOKEN_STORAGE_KEY]: updatedTokens });
  return updatedTokens.access_token;
}

function buildCalendarEvent(data) {
  if (!data || typeof data !== 'object') throw new Error('Event details are missing.');
  const course = String(data.course || '').trim();
  const title = String(data.title || '').trim();
  const dueDate = String(data.dueDate || '').trim();
  if (!course || !title) throw new Error('Course and title are required.');

  const match = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})\s+(AM|PM))?$/i.exec(dueDate);
  if (!match) throw new Error('Due date must be YYYY-MM-DD, optionally followed by HH:MM AM/PM.');
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    throw new Error('Enter a valid calendar date.');
  }

  const links = Array.isArray(data.hwUrls)
    ? data.hwUrls.filter((link) => typeof link === 'string' && /^https?:\/\//i.test(link))
    : [];
  const linksDescription = links.length
    ? `\n\nAssignment links:\n${links.map((link) => `- ${link}`).join('\n')}`
    : '';
  const event = {
    summary: `${course} - ${title}`,
    description: `Homework due - Tracked from Calendar Tracker${linksDescription}`,
    colorId: String(data.colorId || '11')
  };

  if (!match[4]) {
    const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
    event.start = { date: `${match[1]}-${match[2]}-${match[3]}` };
    event.end = {
      date: `${nextDay.getUTCFullYear()}-${String(nextDay.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDay.getUTCDate()).padStart(2, '0')}`
    };
    return event;
  }

  let hour = Number(match[4]);
  const minute = Number(match[5]);
  if (hour < 1 || hour > 12 || minute > 59) throw new Error('Enter a valid time between 1:00 and 12:59.');
  const isPm = match[6].toUpperCase() === 'PM';
  if (isPm && hour !== 12) hour += 12;
  if (!isPm && hour === 12) hour = 0;
  const utcMillis = Date.UTC(year, month - 1, day, hour, minute) - pacificOffsetMinutes(year, month, day, hour, minute) * 60_000;
  const start = new Date(utcMillis);
  const end = new Date(utcMillis + 30 * 60_000);
  event.start = { dateTime: start.toISOString(), timeZone: 'America/Los_Angeles' };
  event.end = { dateTime: end.toISOString(), timeZone: 'America/Los_Angeles' };
  event.reminders = {
    useDefault: false,
    overrides: [
      { method: 'popup', minutes: 1440 },
      { method: 'popup', minutes: 180 }
    ]
  };
  return event;
}

function pacificOffsetMinutes(year, month, day, hour, minute) {
  const sample = new Date(Date.UTC(year, month - 1, day, hour, minute));
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    timeZoneName: 'shortOffset',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).formatToParts(sample);
  const offsetName = parts.find((part) => part.type === 'timeZoneName')?.value || 'GMT-8';
  const offsetMatch = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(offsetName);
  if (!offsetMatch) return -480;
  const sign = offsetMatch[1] === '-' ? -1 : 1;
  return sign * (Number(offsetMatch[2]) * 60 + Number(offsetMatch[3] || 0));
}

function getFirefoxRedirectUri() {
  const extensionHost = new URL(browser.identity.getRedirectURL()).hostname;
  const extensionSubdomain = extensionHost.split('.')[0];
  return `http://127.0.0.1/mozoauth2/${extensionSubdomain}`;
}

function randomBase64Url(byteLength) {
  const bytes = crypto.getRandomValues(new Uint8Array(byteLength));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createCodeChallenge(verifier) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  let binary = '';
  for (const byte of new Uint8Array(digest)) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function readJsonResponse(response, context) {
  const text = await response.text();
  let result;
  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    throw new Error(`${context}: the server returned an invalid response.`);
  }
  if (!response.ok) {
    const details = result.error_description || result.error?.message || result.error || `HTTP ${response.status}`;
    throw new Error(`${context}: ${details}`);
  }
  return result;
}
