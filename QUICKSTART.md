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
2. Choose **"Add a due date"** for an assignment deadline or **"Add an event"** for a general calendar item
3. Enter a title and date. For a due date, you can also include a course and helpful links.
4. Optionally add a time; leave it blank for an all-day item
5. Submit to add the item to your Google Calendar

## Date Format Examples

Choose the date and optional time with the form controls. Times are entered in your local format and calendar events use Pacific Time.

## Tips

- Leave time blank for an all-day item
- Add a time for a specific due time or event
- Timed entries use Pacific Time (America/Los_Angeles timezone)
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
