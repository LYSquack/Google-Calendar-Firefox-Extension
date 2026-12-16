# Firefox extension

This is a separate Firefox WebExtension. The Electron desktop app remains at the repository root.

## Load it locally

1. In Firefox, open `about:debugging#/runtime/this-firefox`.
2. Select **Load Temporary Add-on…** and choose `firefox-extension/manifest.json`.
3. Open the extension's settings from its popup.
4. Configure Google Cloud as described in the settings page and enter the OAuth **Desktop app client ID**.
5. Connect Google Calendar, then add a homework or test date from the popup.

Temporary add-ons are removed when Firefox restarts. For regular use, package and sign the extension through Mozilla Add-ons.

## OAuth note

The extension uses Firefox's identity API and Google's implicit flow. The resulting short-lived access token is stored in Firefox extension storage and cannot be refreshed, so reconnect after it expires. Google recommends authorization code with PKCE instead; this legacy flow is used here to avoid putting a client secret in the extension.

Google's OAuth redirect handling may reject the Firefox loopback callback for a particular client (`redirect_uri_mismatch`). If that occurs, direct browser-extension OAuth is not available for that client configuration; use a trusted HTTPS OAuth backend rather than embedding a web-client secret in the add-on.
