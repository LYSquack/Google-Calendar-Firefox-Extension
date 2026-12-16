const clientIdInput = document.getElementById('client-id');
const redirectUriInput = document.getElementById('redirect-uri');
const settingsForm = document.getElementById('settings-form');
const settingsMessage = document.getElementById('settings-message');

async function initialize() {
  const [settings] = await Promise.all([
    browser.storage.local.get(['oauthClientId'])
  ]);
  clientIdInput.value = settings.oauthClientId || '';
  redirectUriInput.value = getFirefoxRedirectUri();
}

function getFirefoxRedirectUri() {
  const extensionHost = new URL(browser.identity.getRedirectURL()).hostname;
  const extensionSubdomain = extensionHost.split('.')[0];
  return `http://127.0.0.1/mozoauth2/${extensionSubdomain}`;
}

settingsForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const clientId = clientIdInput.value.trim();
  if (!clientId.endsWith('.apps.googleusercontent.com')) {
    showMessage('Enter a valid Google OAuth client ID.', 'error');
    return;
  }

  await browser.storage.local.set({ oauthClientId: clientId });
  showMessage('Settings saved.', 'success');
});

function showMessage(message, type) {
  settingsMessage.textContent = message;
  settingsMessage.className = `message ${type}`;
}

initialize().catch((error) => {
  showMessage(`Could not load settings: ${error.message}`, 'error');
});
