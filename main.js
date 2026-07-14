const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { spawn } = require('child_process');
const path = require('path');
const http = require('http');

let dashWin, srv;
const PORT = 3456;

function startServer() {
  srv = spawn('node', [path.join(__dirname, 'server.js')], {
    stdio: 'inherit', env: { ...process.env, PORT: String(PORT) }
  });
  srv.on('error', () => {});
}

function waitForServer(maxWait) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const check = () => {
      http.get(`http://localhost:${PORT}/api/system`, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => resolve());
      }).on('error', () => {
        if (Date.now() - start > maxWait) {
          reject(new Error('Server did not start in time'));
        } else {
          setTimeout(check, 150);
        }
      });
    };
    check();
  });
}

function createDashboard() {
  dashWin = new BrowserWindow({
    width: 1100, height: 750, minWidth: 800, minHeight: 600,
    frame: false, backgroundColor: '#0A0A0E',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  dashWin.loadURL(`http://localhost:${PORT}`);
  dashWin.on('closed', () => { dashWin = null; if (srv) srv.kill(); app.quit(); });
}

function createWidget() {
  const w = new BrowserWindow({
    width: 380, height: 600, frame: false, backgroundColor: '#0E0E12',
    alwaysOnTop: true, resizable: true, minWidth: 320, minHeight: 480,
    skipTaskbar: false, show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  w.once('ready-to-show', () => w.show());
  w.loadURL(`http://localhost:${PORT}/widget`);
}

ipcMain.on('open-widget', () => { createWidget(); });
ipcMain.on('open-external', (e, url) => { shell.openExternal(url); });
ipcMain.on('close-app', (e) => { const win = BrowserWindow.fromWebContents(e.sender); if (win) win.close(); });
ipcMain.on('minimize-app', (e) => { 
  const win = BrowserWindow.fromWebContents(e.sender); 
  if (win) {
    const wasTop = win.isAlwaysOnTop();
    if (wasTop) win.setAlwaysOnTop(false);
    win.minimize();
    if (wasTop) win.once('restore', () => win.setAlwaysOnTop(true));
  }
});
ipcMain.on('maximize-app', (e) => { const win = BrowserWindow.fromWebContents(e.sender); if (win) { win.isMaximized() ? win.unmaximize() : win.maximize(); } });

app.whenReady().then(async () => {
  startServer();
  try {
    await waitForServer(10000);
  } catch (e) {
    console.error('Server failed to start:', e.message);
  }
  createDashboard();
});

app.on('window-all-closed', () => { if (srv) srv.kill(); app.quit(); });