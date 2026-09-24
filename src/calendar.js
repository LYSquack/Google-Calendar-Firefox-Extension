const { calendar } = require('@googleapis/calendar');
const { OAuth2Client } = require('google-auth-library');
const fs = require('fs-extra');
const path = require('path');
const { app } = require('electron');
const http = require('http');
const url = require('url');

class Calendar {
  constructor() {
    this.oauth2Client = null;
    this.credentialsPath = path.join(app.getPath('userData'), 'CalendarTrackerCredentials.json');
    this.tokenPath = path.join(app.getPath('userData'), 'token.json');
    
    this.loadToken();
  }

  loadToken() {
    try {
      if (fs.existsSync(this.tokenPath)) {
        const token = JSON.parse(fs.readFileSync(this.tokenPath, 'utf8'));
        this.setOAuth2Client(token);
      }
    } catch (error) {
      console.log('No saved token found');
    }
  }

  setOAuth2Client(token) {
    const secrets = this.getSecrets();
    if (!secrets) return;

    this.oauth2Client = new OAuth2Client(
      secrets.client_id,
      secrets.client_secret,
      secrets.redirect_uris[0]
    );
    this.oauth2Client.setCredentials(token);
  }

  getSecrets() {
    try {
      if (!fs.existsSync(this.credentialsPath)) {
        throw new Error(`CalendarTrackerCredentials.json not found at ${this.credentialsPath}`);
      }
      return JSON.parse(fs.readFileSync(this.credentialsPath, 'utf8')).installed;
    } catch (error) {
      console.error('Error loading credentials:', error);
      throw error;
    }
  }

  async authorize() {
    const secrets = this.getSecrets();
    this.oauth2Client = new OAuth2Client(
      secrets.client_id,
      secrets.client_secret,
      secrets.redirect_uris[0]
    );

    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: ['https://www.googleapis.com/auth/calendar']
    });

    return new Promise((resolve, reject) => {
      const server = http.createServer(async (req, res) => {
        const parsedUrl = url.parse(req.url, true);
        const code = parsedUrl.query.code;

        if (code) {
          try {
            const { tokens } = await this.oauth2Client.getToken(code);
            this.oauth2Client.setCredentials(tokens);
            fs.writeFileSync(this.tokenPath, JSON.stringify(tokens));

            res.writeHead(200, { 'Content-Type': 'text/html' });
            res.end('<h1>✅ Authorization successful! You can close this window.</h1>');
            server.close();
            resolve('Authorization successful! You can now add homework events.');
          } catch (error) {
            res.writeHead(400, { 'Content-Type': 'text/html' });
            res.end(`<h1>❌ Authorization failed: ${error.message}</h1>`);
            server.close();
            reject(error);
          }
        }
      });

      server.listen(3000, () => {
        require('electron').shell.openExternal(authUrl);
      });

      setTimeout(() => {
        server.close();
        reject(new Error('Authorization timeout'));
      }, 5 * 60 * 1000); // 5 minute timeout
    });
  }

  // Return an auth URL for manual flows where the local server cannot capture the code
  getAuthUrl() {
    const secrets = this.getSecrets();
    this.oauth2Client = new OAuth2Client(
      secrets.client_id,
      secrets.client_secret,
      secrets.redirect_uris[0]
    );

    const authUrl = this.oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: ['https://www.googleapis.com/auth/calendar']
    });

    return authUrl;
  }

  // Exchange an authorization code (pasted manually) for tokens and save them
  async exchangeCode(code) {
    if (!this.oauth2Client) {
      const secrets = this.getSecrets();
      this.oauth2Client = new OAuth2Client(
        secrets.client_id,
        secrets.client_secret,
        secrets.redirect_uris[0]
      );
    }

    const { tokens } = await this.oauth2Client.getToken(code);
    this.oauth2Client.setCredentials(tokens);
    fs.writeFileSync(this.tokenPath, JSON.stringify(tokens));
    return 'Authorization successful! You can now add homework events.';
  }

  isAuthorized() {
    return this.oauth2Client !== null && this.oauth2Client.credentials;
  }

  async addHWEvent(data) {
    if (!this.isAuthorized()) {
      throw new Error('Not authorized. Please authorize first.');
    }

    const { course, title, hwUrl, hwUrls, dueDate, colorId } = data;
    const eventColor = colorId || '11';
    const calendarApi = calendar({ version: 'v3', auth: this.oauth2Client });
    const validLinks = Array.isArray(hwUrls) ? hwUrls.filter(Boolean) : [];
    const primaryLink = hwUrl || validLinks[0] || '';

    const match = /^([0-9]{4}-[0-9]{2}-[0-9]{2})(?:\s+([0-9]{1,2}):([0-9]{2})(?:\s*([AaPp][Mm]))?)?$/.exec(dueDate.trim());
    if (!match) {
      throw new Error('Due date must be in YYYY-MM-DD format or YYYY-MM-DD HH:MM AM/PM format.');
    }

    const [, datePart, timeHour, timeMinute, meridiem] = match;
    const [year, month, day] = datePart.split('-').map(Number);
    const isAllDay = !timeHour;

    let event;
    if (isAllDay) {
      const nextDay = new Date(year, month - 1, day + 1);
      const nextDayStr = `${nextDay.getFullYear()}-${String(nextDay.getMonth() + 1).padStart(2, '0')}-${String(nextDay.getDate()).padStart(2, '0')}`;

      const descriptionLinks = validLinks.length > 0
        ? `\n\n📎 Links:\n${validLinks.map(link => `- ${link}`).join('\n')}`
        : (primaryLink ? `\n\n📎 Assignment: ${primaryLink}` : '');

      event = {
        summary: `${course} - ${title}`,
        description: `Homework due • Tracked from Calendar Tracker${descriptionLinks}`,
        colorId: eventColor,
        start: {
          date: datePart
        },
        end: {
          date: nextDayStr
        }
      };
    } else {
      let hour = Number(timeHour);
      const minute = Number(timeMinute);
      if (meridiem) {
        const isPm = meridiem.toUpperCase() === 'PM';
        if (isPm && hour !== 12) hour += 12;
        if (!isPm && hour === 12) hour = 0;
      }

      const pacificOffsetMinutes = (() => {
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

        const offsetName = parts.find(part => part.type === 'timeZoneName')?.value || 'GMT-8';
        const match = offsetName.match(/GMT([+-])(\d{1,2})(?::?(\d{2}))?/);
        if (!match) return 480;

        const sign = match[1] === '-' ? -1 : 1;
        const offsetHours = Number(match[2]);
        const offsetMinutes = Number(match[3] || 0);
        return sign * (offsetHours * 60 + offsetMinutes);
      })();

      const dueDateTime = new Date(Date.UTC(year, month - 1, day, hour, minute) - (pacificOffsetMinutes * 60 * 1000));

      const descriptionLinks = validLinks.length > 0
        ? `\n\n📎 Links:\n${validLinks.map(link => `- ${link}`).join('\n')}`
        : (primaryLink ? `\n\n📎 Assignment: ${primaryLink}` : '');

      event = {
        summary: `${course} - ${title}`,
        description: `Homework due • Tracked from Calendar Tracker${descriptionLinks}`,
        colorId: eventColor,
        start: {
          dateTime: dueDateTime.toISOString(),
          timeZone: 'America/Los_Angeles'
        },
        end: {
          dateTime: new Date(dueDateTime.getTime() + 30 * 60 * 1000).toISOString(),
          timeZone: 'America/Los_Angeles'
        },
        reminders: {
          useDefault: false,
          overrides: [
            { method: 'popup', minutes: 1440 },
            { method: 'popup', minutes: 180 }
          ]
        }
      };
    }

    const response = await calendarApi.events.insert({
      calendarId: 'primary',
      requestBody: event
    });

    return `✅ HW added! ${response.data.htmlLink}`;
  }
}

module.exports = { Calendar };
