// Electron 主进程（CommonJS）：启动内嵌后端（子进程），开窗口加载同源前端。
const { app, BrowserWindow, shell, dialog } = require('electron');
const { fork } = require('child_process');
const path = require('path');
const http = require('http');

const PORT = 8787;

let serverProc = null;
let mainWindow = null;

// 后端入口路径：开发时在项目 server/index.js，打包后在 resources/server/index.js
function getServerEntry() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'server', 'index.js');
  }
  return path.join(__dirname, '..', 'server', 'index.js');
}

// 前端 dist：打包时由后端静态托管（同源）
function getFrontendDist() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'dist');
  }
  return path.join(__dirname, '..', 'dist');
}

// 数据目录：userData（用户级，可读写）
function getDataDir() {
  return app.getPath('userData');
}

function startServer() {
  const entry = getServerEntry();
  const env = {
    ...process.env,
    DBLP_DATA_DIR: getDataDir(),
    DBLP_FRONTEND_DIST: getFrontendDist(),
    PORT: String(PORT),
  };

  serverProc = fork(entry, [], {
    env,
    stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
  });

  serverProc.stdout.on('data', (d) => console.log('[server]', d.toString().trim()));
  serverProc.stderr.on('data', (d) => console.error('[server]', d.toString().trim()));
  serverProc.on('exit', (code) => {
    console.log('[server] 后端进程退出，code =', code);
    serverProc = null;
  });
}

// 等待后端就绪（轮询 /api/health）
function waitHealthy(timeoutMs = 20000) {
  return new Promise((resolveHealth) => {
    const deadline = Date.now() + timeoutMs;
    const poll = () => {
      const req = http.get(`http://127.0.0.1:${PORT}/api/health`, (res) => {
        res.resume();
        resolveHealth(true);
      });
      req.on('error', () => {
        if (Date.now() > deadline) return resolveHealth(false);
        setTimeout(poll, 300);
      });
      req.setTimeout(1000, () => req.destroy());
    };
    poll();
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 960,
    minHeight: 640,
    title: 'DBLP 文献管理 & BibTeX 生成工具',
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadURL(`http://127.0.0.1:${PORT}/`);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  startServer();
  const ok = await waitHealthy();
  if (ok) {
    createWindow();
  } else {
    dialog.showErrorBox(
      '启动失败',
      '本地服务启动超时。请检查是否有其他程序占用端口 8787，或数据目录权限异常。',
    );
    app.quit();
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (serverProc) serverProc.kill();
  if (process.platform !== 'darwin') app.quit();
});

app.on('before-quit', () => {
  if (serverProc) serverProc.kill();
});
