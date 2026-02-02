const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  authorize: () => ipcRenderer.invoke('authorize'),
  addHW: (data) => ipcRenderer.invoke('add-hw', data),
  checkAuth: () => ipcRenderer.invoke('check-auth')
});

// Manual auth helpers
contextBridge.exposeInMainWorld('auth', {
  getAuthUrl: () => ipcRenderer.invoke('get-auth-url'),
  exchangeCode: (code) => ipcRenderer.invoke('exchange-code', code)
});

// Misc helpers
contextBridge.exposeInMainWorld('sys', {
  getCredentialsPath: () => ipcRenderer.invoke('get-credentials-path')
});
