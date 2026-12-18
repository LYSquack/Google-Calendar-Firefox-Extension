const authStatus = document.getElementById('auth-status');
const authButton = document.getElementById('authorize-btn');
const disconnectButton = document.getElementById('disconnect-btn');
const authMessage = document.getElementById('auth-message');
const step2Choice = document.getElementById('step2-choice');
const formSection = document.getElementById('form-section');
const formTitle = document.getElementById('form-title');
const homeworkForm = document.getElementById('hw-form');
const formMessage = document.getElementById('form-message');
const submitButton = document.getElementById('submit-btn');
const settingsLink = document.getElementById('open-settings');

let currentMode = 'due';

document.addEventListener('DOMContentLoaded', () => {
  checkAuth();
});

authButton.addEventListener('click', async () => {
  setBusy(authButton, true);
  showMessage(authMessage, 'Opening Google sign-in...', 'success');
  try {
    await browser.runtime.sendMessage({ type: 'AUTHORIZE' });
    showMessage(authMessage, 'Google Calendar connected.', 'success');
    await checkAuth();
  } catch (error) {
    showMessage(authMessage, error.message, 'error');
  } finally {
    setBusy(authButton, false);
  }
});

disconnectButton.addEventListener('click', async () => {
  disconnectButton.disabled = true;
  try {
    await browser.runtime.sendMessage({ type: 'DISCONNECT' });
    await checkAuth();
    showMessage(authMessage, 'Disconnected from Google Calendar.', 'success');
  } catch (error) {
    showMessage(authMessage, error.message, 'error');
  } finally {
    disconnectButton.disabled = false;
  }
});

document.getElementById('choice-addhw').addEventListener('click', () => {
  setFormMode('due');
});

document.getElementById('choice-addtest').addEventListener('click', () => {
  setFormMode('event');
});

document.getElementById('step2-back').addEventListener('click', () => {
  formSection.hidden = true;
  step2Choice.hidden = false;
});

settingsLink.addEventListener('click', (event) => {
  event.preventDefault();
  browser.runtime.openOptionsPage();
});

homeworkForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const dueDate = document.getElementById('due-date').value.trim();
  const dueTime = document.getElementById('due-time').value.trim();
  const course = document.getElementById('course').value.trim();
  const title = document.getElementById('title').value.trim();
  if (!dueDate) {
    showMessage(formMessage, `Enter an ${currentMode === 'due' ? 'due' : 'event'} date.`, 'error');
    return;
  }
  if (!title || (currentMode === 'due' && !course)) {
    showMessage(formMessage, currentMode === 'due' ? 'Enter a course and assignment title.' : 'Enter an event title.', 'error');
    return;
  }

  const rawLinks = document.getElementById('hw-url').value;
  const hwUrls = rawLinks
    .split(/[\n,]+/)
    .map((link) => link.trim())
    .filter((link) => /^https?:\/\//i.test(link));
  const data = {
    type: currentMode,
    course,
    title,
    hwUrls,
    dueDate: dueTime ? `${dueDate} ${dueTime}` : dueDate,
    colorId: currentMode === 'event' ? '5' : '11'
  };

  setBusy(submitButton, true);
  showMessage(formMessage, `Adding ${currentMode === 'due' ? 'due date' : 'event'}...`, 'success');
  try {
    const result = await browser.runtime.sendMessage({ type: 'ADD_EVENT', data });
    showMessage(formMessage, result.message, 'success');
    homeworkForm.reset();
    document.getElementById('course').value = 'CS130';
    document.getElementById('due-date').value = localDateString(new Date());
  } catch (error) {
    showMessage(formMessage, error.message, 'error');
  } finally {
    setBusy(submitButton, false);
  }
});

async function checkAuth() {
  try {
    const { authorized, configured } = await browser.runtime.sendMessage({ type: 'GET_STATUS' });
    authStatus.textContent = authorized ? 'Connected to Google Calendar' : 'Not connected';
    authStatus.className = `status ${authorized ? 'authorized' : 'unauthorized'}`;
    authButton.hidden = authorized;
    disconnectButton.hidden = !authorized;
    step2Choice.hidden = !authorized;
    formSection.hidden = true;
    if (!configured) {
      showMessage(authMessage, 'Set your Google OAuth client ID in extension settings first.', 'error');
    }
  } catch (error) {
    showMessage(authMessage, `Could not check connection: ${error.message}`, 'error');
  }
}

function setFormMode(mode) {
  homeworkForm.reset();
  currentMode = mode;
  const isDue = mode === 'due';
  formTitle.textContent = isDue ? 'Add a due date' : 'Add an event';
  document.getElementById('title-label').textContent = isDue ? 'Assignment title' : 'Event title';
  document.getElementById('date-label').textContent = isDue ? 'Due date' : 'Event date';
  document.getElementById('time-label').textContent = `${isDue ? 'Due time' : 'Event time'} (optional)`;
  document.getElementById('submit-btn').textContent = isDue ? 'Add due date' : 'Add event';
  document.getElementById('course-group').hidden = !isDue;
  document.getElementById('course').required = isDue;
  document.getElementById('links-group').hidden = !isDue;
  document.getElementById('title').placeholder = isDue ? 'e.g., Research paper' : 'e.g., Study group';
  document.getElementById('due-time').setAttribute('aria-label', isDue ? 'Due time' : 'Event time');
  document.getElementById('due-date').value = localDateString(new Date());
  formMessage.className = 'message';
  formMessage.textContent = '';
  step2Choice.hidden = true;
  formSection.hidden = false;
  document.getElementById('title').focus();
}

function showMessage(element, message, type) {
  element.textContent = message;
  element.className = `message ${type}`;
}

function setBusy(button, busy) {
  button.disabled = busy;
  if (busy) button.dataset.originalText = button.textContent;
  button.textContent = busy ? 'Please wait...' : (button.dataset.originalText || button.textContent);
}

function localDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
