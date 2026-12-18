// DOM Elements
const authBtn = document.getElementById('authorize-btn');
const authStatus = document.getElementById('auth-status');
const authMessage = document.getElementById('auth-message');
const formSection = document.getElementById('form-section');
const hwForm = document.getElementById('hw-form');
const formMessage = document.getElementById('form-message');
const credPath = document.getElementById('cred-path');
const pasteCodeBtn = document.getElementById('paste-code-btn');
const pasteCodeArea = document.getElementById('paste-code-area');
const authCodeInput = document.getElementById('auth-code-input');
const submitAuthCodeBtn = document.getElementById('submit-auth-code-btn');
const step2Choice = document.getElementById('step2-choice');
const choiceAddHw = document.getElementById('choice-addhw');
const choiceAddTest = document.getElementById('choice-addtest');
const step2Back = document.getElementById('step2-back');
const formTitle = document.getElementById('form-title');
const courseGroup = document.getElementById('course-group');
const linksGroup = document.getElementById('links-group');
const titleLabel = document.getElementById('title-label');
const dateLabel = document.getElementById('date-label');
const timeLabel = document.getElementById('time-label');
const submitBtn = document.getElementById('submit-btn');

let currentMode = null;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  // Get credentials path from main process
  try {
    const resp = await window.sys.getCredentialsPath();
    credPath.textContent = resp.path || 'User data folder (set credentials.json there)';
  } catch (e) {
    credPath.textContent = 'User data folder (set credentials.json there)';
  }

  await checkAuth();
});

authBtn.addEventListener('click', authorize);
hwForm.addEventListener('submit', handleAddHW);
pasteCodeBtn.addEventListener('click', () => {
  pasteCodeArea.hidden = !pasteCodeArea.hidden;
  if (!pasteCodeArea.hidden) authCodeInput.focus();
});
submitAuthCodeBtn.addEventListener('click', async () => {
  const code = authCodeInput.value.trim();
  if (!code) {
    authMessage.textContent = 'Please paste the authorization code.';
    authMessage.className = 'message error';
    return;
  }
  submitAuthCodeBtn.disabled = true;
  try {
    const resp = await window.auth.exchangeCode(code);
    if (resp.success) {
      authMessage.textContent = resp.message;
      authMessage.className = 'message success';
      pasteCodeArea.hidden = true;
      authCodeInput.value = '';
      setTimeout(() => checkAuth(), 1000);
    } else {
      authMessage.textContent = `Exchange failed: ${resp.message}`;
      authMessage.className = 'message error';
    }
  } catch (err) {
    authMessage.textContent = `Error: ${err.message}`;
    authMessage.className = 'message error';
  } finally {
    submitAuthCodeBtn.disabled = false;
  }
});

// Step 2 selection handlers
if (choiceAddHw) {
  choiceAddHw.addEventListener('click', () => {
    setFormMode('due');
  });
}

if (choiceAddTest) {
  choiceAddTest.addEventListener('click', () => {
    setFormMode('event');
  });
}

if (step2Back) {
  step2Back.addEventListener('click', () => {
    currentMode = null;
    formSection.hidden = true;
    step2Choice.hidden = false;
  });
}

function setFormMode(mode) {
  hwForm.reset();
  currentMode = mode;
  const isDue = mode === 'due';
  formTitle.textContent = isDue ? 'Add a due date' : 'Add an event';
  titleLabel.textContent = isDue ? 'Assignment title' : 'Event title';
  dateLabel.textContent = isDue ? 'Due date' : 'Event date';
  timeLabel.textContent = `${isDue ? 'Due time' : 'Event time'} (optional)`;
  submitBtn.textContent = isDue ? 'Add due date' : 'Add event';
  courseGroup.hidden = !isDue;
  document.getElementById('course').required = isDue;
  linksGroup.hidden = !isDue;
  document.getElementById('title').placeholder = isDue ? 'e.g., Research paper' : 'e.g., Study group';
  document.getElementById('due-time').setAttribute('aria-label', isDue ? 'Due time' : 'Event time');
  document.getElementById('due-date').value = localDateString(new Date());
  formMessage.style.display = 'none';
  step2Choice.hidden = true;
  formSection.hidden = false;
  document.getElementById('title').focus();
}

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

async function checkAuth() {
  try {
    const result = await window.api.checkAuth();
    updateAuthStatus(result.authorized);
  } catch (error) {
    console.error('Error checking auth:', error);
    updateAuthStatus(false);
  }
}

function updateAuthStatus(authorized) {
  if (authorized) {
    authStatus.textContent = '✅ Authorized';
    authStatus.className = 'status authorized';
    authBtn.textContent = 'Reauthorize';
    step2Choice.hidden = false;
    formSection.hidden = true;
  } else {
    authStatus.textContent = '❌ Not Authorized';
    authStatus.className = 'status unauthorized';
    authBtn.textContent = 'Authorize with Google';
    step2Choice.hidden = true;
    formSection.hidden = true;
  }
}

async function authorize() {
  authBtn.disabled = true;
  authMessage.textContent = 'Opening authorization page...';
  authMessage.className = 'message success';
  authMessage.style.display = 'block';

  try {
    // First try the automatic local-server flow
    const result = await window.api.authorize();
    if (result.success) {
      authMessage.textContent = result.message;
      authMessage.className = 'message success';
      setTimeout(() => checkAuth(), 1000);
    } else {
      // If automatic capture failed (timeout or other), fall back to manual paste flow
      console.warn('Automatic auth failed, falling back to manual flow:', result.message);
      authMessage.textContent = 'Automatic capture failed — opening browser for manual auth...';
      authMessage.className = 'message error';

      const resp = await window.auth.getAuthUrl();
      if (resp.success) {
        const authUrl = resp.url;
        // openExternal provided by renderer's window.open
        window.open(authUrl);
        const code = window.prompt('Authorization URL opened in your browser. Paste the authorization code here:');
        if (code) {
          const exch = await window.auth.exchangeCode(code.trim());
          if (exch.success) {
            authMessage.textContent = exch.message;
            authMessage.className = 'message success';
            setTimeout(() => checkAuth(), 1000);
          } else {
            authMessage.textContent = `Exchange failed: ${exch.message}`;
            authMessage.className = 'message error';
          }
        } else {
          authMessage.textContent = 'No code provided.';
          authMessage.className = 'message error';
        }
      } else {
        authMessage.textContent = `Failed to start manual auth: ${resp.message}`;
        authMessage.className = 'message error';
      }
    }
  } catch (error) {
    authMessage.textContent = `Authorization failed: ${error.message}`;
    authMessage.className = 'message error';
  } finally {
    authBtn.disabled = false;
  }
}

function parseHwLinks(rawText) {
  if (!rawText) return [];

  return rawText
    .split(/[\n,]+/)
    .map(link => link.trim())
    .filter(Boolean)
    .filter(link => /^https?:\/\//i.test(link));
}

async function handleAddHW(e) {
  e.preventDefault();

  const course = document.getElementById('course').value.trim();
  const title = document.getElementById('title').value.trim();
  const hwUrlField = document.getElementById('hw-url').value.trim();
  const hwUrls = parseHwLinks(hwUrlField);
  const dueDate = document.getElementById('due-date').value.trim();
  const dueTime = document.getElementById('due-time').value.trim();

  if ((currentMode === 'due' && !course) || !title || !dueDate) {
    showFormMessage('Please fill in all required fields', 'error');
    return;
  }

  submitBtn.disabled = true;
  showFormMessage('Adding to calendar...', 'success');

  try {
    const payload = {
      type: currentMode,
      course,
      title,
      hwUrl: hwUrls[0] || '',
      hwUrls,
      dueDate: dueTime ? `${dueDate} ${dueTime}` : dueDate,
      colorId: currentMode === 'event' ? '5' : '11'
    };

    const result = await window.api.addHW(payload);

    if (result.success) {
      showFormMessage(result.message, 'success');
      hwForm.reset();
      document.getElementById('due-date').value = localDateString(new Date());
      document.getElementById('course').value = 'CS130';
    } else {
      showFormMessage(`Error: ${result.message}`, 'error');
    }
  } catch (error) {
    showFormMessage(`Failed to add item: ${error.message}`, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

function showFormMessage(message, type) {
  formMessage.textContent = message;
  formMessage.className = `message ${type}`;
  formMessage.style.display = 'block';
}
