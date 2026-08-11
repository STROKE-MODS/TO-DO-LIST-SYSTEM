const { app, BrowserWindow, ipcMain, shell, Menu, globalShortcut, Notification } = require('electron');
const path = require('path');
const startServer = require('./server');

let dashWin, httpServer;
const PORT = 3456;

// ── Single-Instance Lock ──────────────────────────────────────────────
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (dashWin) {
      if (dashWin.isMinimized()) dashWin.restore();
      dashWin.focus();
    }
  });
}

// ── Window Factories ──────────────────────────────────────────────────
function createDashboard() {
  dashWin = new BrowserWindow({
    width: 1100, height: 750, minWidth: 800, minHeight: 600,
    frame: false, backgroundColor: '#0A0A0E',
    icon: path.join(__dirname, 'logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  dashWin.loadURL(`http://localhost:${PORT}`);
  dashWin.on('closed', () => { dashWin = null; });
}

function createWidget() {
  const w = new BrowserWindow({
    width: 380, height: 600, frame: false, backgroundColor: '#0E0E12',
    alwaysOnTop: true, resizable: true, minWidth: 320, minHeight: 480,
    skipTaskbar: false, show: false,
    icon: path.join(__dirname, 'logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true, nodeIntegration: false
    }
  });
  w.once('ready-to-show', () => w.show());
  w.loadURL(`http://localhost:${PORT}/widget`);
}

// ── IPC Handlers ──────────────────────────────────────────────────────
ipcMain.on('open-widget', () => { createWidget(); });

ipcMain.on('open-external', (e, url) => {
  // Only allow http(s) links to prevent arbitrary protocol execution
  if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
    shell.openExternal(url);
  }
});

ipcMain.on('close-app', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win) win.close();
});

ipcMain.on('minimize-app', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win) {
    const wasTop = win.isAlwaysOnTop();
    if (wasTop) win.setAlwaysOnTop(false);
    win.minimize();
    if (wasTop) win.once('restore', () => win.setAlwaysOnTop(true));
  }
});

ipcMain.on('maximize-app', (e) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  if (win) { win.isMaximized() ? win.unmaximize() : win.maximize(); }
});

ipcMain.on('show-notification', (e, { title, body }) => {
  new Notification({ title, body, icon: path.join(__dirname, 'logo.png') }).show();
});

// ── App Lifecycle ─────────────────────────────────────────────────────
app.whenReady().then(async () => {
  // Remove default menu for a clean production look
  Menu.setApplicationMenu(null);

  // Register Alt+P for Pomodoro toggle
  globalShortcut.register('Alt+P', () => {
    // Send toggle to all BrowserWindows
    BrowserWindow.getAllWindows().forEach(win => {
      win.webContents.send('pomo-shortcut-toggle');
    });
  });

  // Use Electron's writable userData directory for data files
  const dataDir = path.join(app.getPath('userData'), 'data');

  try {
    httpServer = await startServer({ port: PORT, dataDir });
  } catch (e) {
    console.error('Server failed to start:', e.message);
  }

  createDashboard();
});

app.on('window-all-closed', () => {
  globalShortcut.unregisterAll();
  if (httpServer) httpServer.close();
  app.quit();
});