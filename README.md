# Homework Calendar Tracker - Electron App

A standalone desktop application for managing homework assignments by adding them directly to your Google Calendar.

## Features

- 🔐 Secure Google Calendar authentication
- 📅 Add homework events with automatic reminders
- 🎯 Support for all-day and timed events
- 💾 Persistent authentication tokens
- 🖥️ Native desktop application

## Prerequisites

- Node.js (v14 or higher)
- npm or yarn
- Google Cloud API credentials

## Setup Instructions

### 1. Install Dependencies

```bash
npm install
```

### 2. Get Google Calendar Credentials

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project
3. Enable the Google Calendar API
4. Create OAuth 2.0 credentials (Desktop app)
5. Download the credentials as JSON
6. Rename it to `CalendarTrackerCredentials.json`

### 3. Place Credentials

When you first run the app, place `CalendarTrackerCredentials.json` in:
- **Windows**: `C:\Users\[YourUsername]\AppData\Roaming\calendar-tracker-app\`
- **macOS**: `~/Library/Application Support/calendar-tracker-app/`
- **Linux**: `~/.config/calendar-tracker-app/`

Or the app will show you the exact path on the footer.

## Running the App

### Development Mode

```bash
npm run dev
```

This will open the app with developer tools.

### Production Mode

```bash
npm start
```

### Build Executable

```bash
npm run build
```

This creates installers for your platform.

## Firefox Extension

A separate Firefox WebExtension is available in [`firefox-extension/`](./firefox-extension/). It keeps the Electron app intact and provides a browser popup for adding due dates and general events to Google Calendar.

For local installation and Google OAuth setup, follow [`firefox-extension/README.md`](./firefox-extension/README.md). Google OAuth requires your own client ID; some Google client configurations may reject Firefox's loopback callback and require a trusted HTTPS OAuth backend.

## Usage

1. **Connect your calendar**: Click "Authorize with Google" to connect your account
2. **Add a due date**: Enter the course, assignment title, and due date. Links and a specific time are optional.
3. **Add an event**: Enter an event title and date. Add a time to make it a timed event, or leave it blank for an all-day event.
4. Submit to add the item to your Google Calendar

## File Structure

```
CalendarTrackerAPP/
├── src/
│   ├── main.js              # Electron main process
│   ├── preload.js           # IPC bridge
│   ├── calendar.js          # Google Calendar logic
│   └── renderer/
│       ├── index.html       # UI
│       ├── styles.css       # Styling
│       └── renderer.js      # Frontend logic
├── package.json
└── README.md
```

## Security Notes

- Credentials are stored securely in the app's data folder
- OAuth tokens are saved locally and not shared
- All communication with Google is encrypted

## Troubleshooting

**"CalendarTrackerCredentials.json not found"**
- Ensure the file is in the correct app data directory
- Check the footer of the app for the exact path

**"Authorization timeout"**
- Make sure your internet connection is stable
- Try authorizing again

**Reminders not working**
- Verify your Google Calendar settings allow notifications
- Check that desktop notifications are enabled

## License

MIT
