const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('electronAPI', {
  openWidget: () => ipcRenderer.send('open-widget'),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  closeApp: () => ipcRenderer.send('close-app'),
  minimizeApp: () => ipcRenderer.send('minimize-app'),
  maximizeApp: () => ipcRenderer.send('maximize-app'),
  showNotification: (title, body) => ipcRenderer.send('show-notification', { title, body }),
  onPomoShortcutToggle: (callback) => {
    ipcRenderer.on('pomo-shortcut-toggle', (_, data) => callback(data));
  }
});