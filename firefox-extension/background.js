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
  const tokens = stored[TOKEN_STORAGE_KEY];
  return {
    authorized: Boolean(tokens && tokens.access_token && tokens.expires_at > Date.now()),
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
  const params = new URLSearchParams({
    client_id: oauthClientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: GOOGLE_SCOPE,
    include_granted_scopes: 'true',
    state,
  });

  const callback = await browser.identity.launchWebAuthFlow({
    interactive: true,
    url: `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  });

  const callbackUrl = new URL(callback);
  const fragment = new URLSearchParams(callbackUrl.hash.slice(1));
  const returnedState = fragment.get('state');
  const accessToken = fragment.get('access_token');
  const expiresIn = Number(fragment.get('expires_in'));
  const authError = fragment.get('error');
  if (authError) throw new Error(`Google authorization failed: ${authError}`);
  if (!accessToken || returnedState !== state || !Number.isFinite(expiresIn) || expiresIn <= 0) {
    throw new Error('Google authorization response was invalid. Please try again.');
  }

  const tokens = {
    access_token: accessToken,
    token_type: fragment.get('token_type') || 'Bearer',
    expires_in: expiresIn,
    expires_at: Date.now() + expiresIn * 1000
  };
  await browser.storage.local.set({ [TOKEN_STORAGE_KEY]: tokens });
  return { authorized: true };
}

async function disconnect() {
  const stored = await browser.storage.local.get(TOKEN_STORAGE_KEY);
  const tokens = stored[TOKEN_STORAGE_KEY];
  const token = tokens && (tokens.refresh_token || tokens.access_token);
  if (token) {
    const response = await fetch('https://oauth2.googleapis.com/revoke', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ token })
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
  const action = data.type === 'event' ? 'Event' : 'Due date';
  return { message: `${action} added to Google Calendar: ${result.htmlLink || result.summary}` };
}

async function getAccessToken() {
  const { googleTokens: tokens } = await browser.storage.local.get(TOKEN_STORAGE_KEY);
  if (!tokens || !tokens.access_token) {
    throw new Error('Connect Google Calendar before adding an event.');
  }
  if (tokens.expires_at > Date.now() + 60_000) {
    return tokens.access_token;
  }
  throw new Error('Google access token expired. Reconnect Google Calendar.');
}

function buildCalendarEvent(data) {
  if (!data || typeof data !== 'object') throw new Error('Event details are missing.');
  const isDue = data.type !== 'event';
  const course = String(data.course || '').trim();
  const title = String(data.title || '').trim();
  const dueDate = String(data.dueDate || '').trim();
  if (!title || (isDue && !course)) throw new Error(isDue ? 'Course and title are required.' : 'Event title is required.');

  const match = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2})(?:\s*(AM|PM))?)?$/i.exec(dueDate);
  if (!match) throw new Error('Date must be YYYY-MM-DD, optionally followed by a time.');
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
    summary: isDue ? `${course} - ${title}` : title,
    colorId: String(data.colorId || (isDue ? '11' : '5'))
  };
  if (isDue) event.description = `Due date - Tracked from Calendar Tracker${linksDescription}`;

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
  const meridiem = match[6] && match[6].toUpperCase();
  if (minute > 59 || (meridiem ? hour < 1 || hour > 12 : hour > 23)) {
    throw new Error('Enter a valid time.');
  }
  if (meridiem === 'PM' && hour !== 12) hour += 12;
  if (meridiem === 'AM' && hour === 12) hour = 0;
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
