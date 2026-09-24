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

let currentMode = null; // 'hw' or 'test'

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
  pasteCodeArea.style.display = pasteCodeArea.style.display === 'none' ? 'block' : 'none';
  if (pasteCodeArea.style.display === 'block') authCodeInput.focus();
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
      pasteCodeArea.style.display = 'none';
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
    currentMode = 'hw';
    step2Choice.style.display = 'none';
    formTitle.textContent = 'Step 2: Add Homework';
    formSection.style.display = 'block';
  });
}

if (choiceAddTest) {
  choiceAddTest.addEventListener('click', () => {
    currentMode = 'test';
    step2Choice.style.display = 'none';
    formTitle.textContent = 'Step 2: Add Test Date (All-day)';
    // Prefill sensible defaults
    const titleInput = document.getElementById('title');
    const dueInput = document.getElementById('due-date');
    if (titleInput) titleInput.value = titleInput.value || 'Test';
    const today = new Date();
    const defaultDate = `${today.getFullYear()}-${String(today.getMonth()+1).padStart(2,'0')}-${String(today.getDate()).padStart(2,'0')}`;
    if (dueInput) dueInput.value = defaultDate;
    formSection.style.display = 'block';
  });
}

if (step2Back) {
  step2Back.addEventListener('click', () => {
    currentMode = null;
    formSection.style.display = 'none';
    step2Choice.style.display = 'block';
  });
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
    step2Choice.style.display = 'block';
    formSection.style.display = 'none';
  } else {
    authStatus.textContent = '❌ Not Authorized';
    authStatus.className = 'status unauthorized';
    authBtn.textContent = 'Authorize with Google';
    step2Choice.style.display = 'none';
    formSection.style.display = 'none';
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
  const dueAmPm = document.getElementById('due-ampm').value.trim();

  if (!course || !title || !dueDate) {
    showFormMessage('Please fill in all required fields', 'error');
    return;
  }

  let finalDueDate = dueDate;
  if (dueTime) {
    const validTime = /^\d{1,2}:\d{2}$/.test(dueTime);
    if (!validTime) {
      showFormMessage('Time must be in HH:MM format, for example 08:30.', 'error');
      return;
    }

    if (!dueAmPm) {
      showFormMessage('Please select AM or PM for the time.', 'error');
      return;
    }

    finalDueDate = `${dueDate} ${dueTime} ${dueAmPm}`;
  }

  const submitBtn = hwForm.querySelector('button[type="submit"]');
  submitBtn.disabled = true;
  showFormMessage('Adding to calendar...', 'success');

  try {
    const payload = currentMode === 'test'
      ? {
          course,
          title,
          hwUrl: hwUrls[0] || '',
          hwUrls,
          dueDate: dueDate.split(' ')[0],
          colorId: '5'
        }
      : {
          course,
          title,
          hwUrl: hwUrls[0] || '',
          hwUrls,
          dueDate: finalDueDate
        };

    const result = await window.api.addHW(payload);

    if (result.success) {
      showFormMessage(result.message, 'success');
      hwForm.reset();
      document.getElementById('due-date').value = '2026-02-02';
      document.getElementById('due-time').value = '';
      document.getElementById('due-ampm').value = '';
      document.getElementById('course').value = 'CS130';
    } else {
      showFormMessage(`Error: ${result.message}`, 'error');
    }
  } catch (error) {
    showFormMessage(`Failed to add homework: ${error.message}`, 'error');
  } finally {
    submitBtn.disabled = false;
  }
}

function showFormMessage(message, type) {
  formMessage.textContent = message;
  formMessage.className = `message ${type}`;
  formMessage.style.display = 'block';
}
