# Quick Start Guide for CalendarTrackerAPP

## After Installation

### 1. Get Google Credentials
- Visit https://console.cloud.google.com/
- Create a new project (or use existing)
- Enable **Google Calendar API**
- Go to **Credentials** → **Create Credentials** → **OAuth 2.0 Desktop Application**
- Download as JSON
- Rename to `CalendarTrackerCredentials.json`

### 2. Place Credentials File
When you first run the app, it will tell you where to put the credentials file. Typically:
- **Windows**: Open the app, check footer for path (usually `AppData\Roaming\calendar-tracker-app\`)
- **macOS**: `~/Library/Application Support/calendar-tracker-app/`
- **Linux**: `~/.config/calendar-tracker-app/`

### 3. Run the App

**Development (with dev tools):**
```bash
npm run dev
```

**Production:**
```bash
npm start
```

### 4. Use the App
1. Click **"Authorize with Google"** to connect your Google account
2. Fill in homework details:
   - **Course**: Class name (e.g., CS130)
   - **Title**: Assignment name (e.g., Project 3)
   - **Due Date**: `YYYY-MM-DD` or `YYYY-MM-DD HH:MM`
3. Click **"Add to Calendar"**
4. Event appears in your Google Calendar with reminders!

## Date Format Examples

| Format | Type | Result |
|--------|------|--------|
| `2026-02-15` | All-day | Event spans entire day |
| `2026-02-15 23:59` | Timed | Event at 11:59 PM PST |
| `2026-02-15 14:00` | Timed | Event at 2:00 PM PST |

## Tips

- Use all-day format for general due dates
- Use timed format for specific due times
- All times are in PST (America/Los_Angeles timezone)
- Events are set to remind 1 day and 3 hours before

## Troubleshooting

**Credentials not found:**
1. Check the footer path when app loads
2. Create the folder if it doesn't exist
3. Place `CalendarTrackerCredentials.json` there
4. Restart the app

**Authorization fails:**
1. Ensure your credentials file is valid JSON
2. Check internet connection
3. Try reauthorizing

**Can't see events in Google Calendar:**
1. Check if the calendar is visible in Calendar settings
2. Verify reminders are enabled for the calendar
3. Refresh your Google Calendar

## Building for Distribution

To create a standalone executable:
```bash
npm run build
```

This creates installers in the `dist/` folder.
