const { app, BrowserWindow, ipcMain } = require('electron');
const { spawn } = require('child_process');
const path = require('path');

let dashWin, srv;

function startServer() {
    srv = spawn('node', [path.join(__dirname, 'server.js')], {
        stdio: 'ignore',
        env: { ...process.env, PORT: '3456' }
    });
}

function createDashboard() {
    dashWin = new BrowserWindow({
        width: 1100,
        height: 750,
        minWidth: 800,
        minHeight: 600,
        frame: false,
        backgroundColor: '#0A0A0E',
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    dashWin.loadURL('http://localhost:3456');
    dashWin.on('closed', () => {
        dashWin = null;
        if (srv) srv.kill();
        app.quit();
    });
}

function createWidget() {
    const w = new BrowserWindow({
        width: 380,
        height: 600,
        frame: false,
        transparent: true,
        alwaysOnTop: true,
        resizable: true,
        minWidth: 320,
        minHeight: 480,
        skipTaskbar: false,
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false
        }
    });
    w.loadURL('http://localhost:3456/widget');
}

ipcMain.on('open-widget', () => { createWidget(); });
ipcMain.on('close-app', () => { if (dashWin) dashWin.close(); });
ipcMain.on('minimize-app', () => { if (dashWin) dashWin.minimize(); });
ipcMain.on('maximize-app', () => { if (dashWin) dashWin.isMaximized() ? dashWin.unmaximize() : dashWin.maximize(); });

app.whenReady().then(() => {
    startServer();
    setTimeout(createDashboard, 500);
});

app.on('window-all-closed', () => {
    if (srv) srv.kill();
    app.quit();
});