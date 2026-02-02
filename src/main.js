const { app, BrowserWindow, Menu, ipcMain } = require('electron');
const path = require('path');
const { Calendar } = require('./calendar');

let mainWindow;
let calendar;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1000,
    height: 700,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true
    }
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  
  if (process.argv.includes('--dev')) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.on('ready', () => {
  calendar = new Calendar();
  createWindow();
  createMenu();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});

// IPC Handlers
ipcMain.handle('authorize', async () => {
  try {
    const result = await calendar.authorize();
    return { success: true, message: result };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

ipcMain.handle('add-hw', async (event, data) => {
  try {
    const result = await calendar.addHWEvent(data);
    return { success: true, message: result };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

ipcMain.handle('check-auth', async () => {
  try {
    const isAuthorized = calendar.isAuthorized();
    return { authorized: isAuthorized };
  } catch (error) {
    return { authorized: false };
  }
});

// Return an auth URL so the renderer can open it and prompt for a manual code paste
ipcMain.handle('get-auth-url', async () => {
  try {
    const url = calendar.getAuthUrl();
    return { success: true, url };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

// Exchange a manually pasted authorization code
ipcMain.handle('exchange-code', async (event, code) => {
  try {
    const result = await calendar.exchangeCode(code);
    return { success: true, message: result };
  } catch (error) {
    return { success: false, message: error.message };
  }
});

// Return the expected credentials path for display in the renderer
ipcMain.handle('get-credentials-path', async () => {
  try {
    return { path: calendar.credentialsPath };
  } catch (error) {
    return { path: null };
  }
});

function createMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        {
          label: 'Exit',
          accelerator: 'CmdOrCtrl+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    },
    {
      label: 'Edit',
      submenu: [
        { role: 'undo' },
        { role: 'redo' },
        { type: 'separator' },
        { role: 'cut' },
        { role: 'copy' },
        { role: 'paste' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'forcereload' },
        { type: 'separator' },
        { role: 'toggleDevTools', accelerator: 'CmdOrCtrl+Shift+I' }
      ]
    }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}
