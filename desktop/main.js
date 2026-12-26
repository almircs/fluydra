// Fluydra — versão para computador (Electron)
const { app, BrowserWindow, ipcMain, dialog, Menu, shell } = require('electron');
const path = require('path');
const fs = require('fs');

app.commandLine.appendSwitch('lang', 'pt-BR');
const DATA_NAME = 'fluydra.json';
const KEEP_BACKUPS = 30;
let win = null;

const dataDir = () => app.getPath('userData');
const dataFile = () => path.join(dataDir(), DATA_NAME);
const backupDir = () => path.join(dataDir(), 'backups');

// Uma janela só: abrir o programa de novo traz a janela existente para a frente.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
}

function loadData() { try { return fs.readFileSync(dataFile(), 'utf8'); } catch { return null; } }

// Grava num arquivo temporário e depois troca, para nunca deixar o arquivo pela metade.
function saveData(json) {
  fs.mkdirSync(dataDir(), { recursive: true });
  const tmp = dataFile() + '.tmp';
  fs.writeFileSync(tmp, json, 'utf8');
  fs.renameSync(tmp, dataFile());
  dailyBackup(json);
}

// Uma cópia automática por dia (estado mais recente do dia), guardando as últimas 30.
let ultimoBackup = 0;
function dailyBackup(json) {
  if (Date.now() - ultimoBackup < 60000) return; // no máximo uma gravação de cópia por minuto
  ultimoBackup = Date.now();
  try {
    fs.mkdirSync(backupDir(), { recursive: true });
    const d = new Date();
    const stamp = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const file = path.join(backupDir(), `fluydra-${stamp}.json`);
    fs.writeFileSync(file + '.tmp', json, 'utf8');
    fs.renameSync(file + '.tmp', file);
    const all = fs.readdirSync(backupDir()).filter((f) => /^fluydra-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
    for (const old of all.slice(0, Math.max(0, all.length - KEEP_BACKUPS))) fs.unlinkSync(path.join(backupDir(), old));
  } catch { /* cópia automática é opcional */ }
}

ipcMain.on('data:loadSync', (event) => { event.returnValue = loadData(); });
ipcMain.on('data:save', (event, json) => {
  try { saveData(json); event.returnValue = true; } catch { event.returnValue = false; }
});
ipcMain.handle('file:save', async (event, name, data) => {
  const ext = path.extname(name).slice(1).toLowerCase();
  const labels = { json: 'Arquivo do Fluydra', csv: 'Planilha CSV', pdf: 'Documento PDF' };
  const res = await dialog.showSaveDialog(win, {
    title: 'Salvar arquivo',
    defaultPath: path.join(app.getPath('documents'), name),
    filters: [{ name: labels[ext] || 'Arquivo', extensions: [ext || '*'] }, { name: 'Todos os arquivos', extensions: ['*'] }],
  });
  if (res.canceled || !res.filePath) return { saved: false };
  fs.writeFileSync(res.filePath, typeof data === 'string' ? Buffer.from(data, 'utf8') : Buffer.from(data));
  return { saved: true, path: res.filePath };
});
// Relatório para o médico: gera o PDF direto da tela de relatório.
ipcMain.handle('pdf:save', async (event, name) => {
  const res = await dialog.showSaveDialog(win, {
    title: 'Salvar relatório em PDF',
    defaultPath: path.join(app.getPath('documents'), name),
    filters: [{ name: 'Documento PDF', extensions: ['pdf'] }],
  });
  if (res.canceled || !res.filePath) return { saved: false };
  const pdf = await event.sender.printToPDF({ pageSize: 'A4', printBackground: true, margins: { top: 0.5, bottom: 0.5, left: 0.45, right: 0.45 } });
  fs.writeFileSync(res.filePath, pdf);
  shell.openPath(res.filePath);
  return { saved: true, path: res.filePath };
});
ipcMain.handle('app:openDataFolder', () => shell.openPath(dataDir()));
ipcMain.handle('app:openExternal', (e, url) => { if (/^https:\/\/github\.com\/almircs\/fluydra/.test(url)) shell.openExternal(url); });
ipcMain.on('app:version', (event) => { event.returnValue = app.getVersion(); });

function buildMenu() {
  const isMac = process.platform === 'darwin';
  const template = [
    ...(isMac ? [{ label: 'Fluydra', submenu: [
      { role: 'about', label: 'Sobre o Fluydra' }, { type: 'separator' },
      { role: 'hide', label: 'Ocultar' }, { role: 'hideOthers', label: 'Ocultar outros' }, { role: 'unhide', label: 'Mostrar todos' },
      { type: 'separator' }, { role: 'quit', label: 'Sair' }] }] : []),
    { label: 'Arquivo', submenu: [
      { label: 'Abrir pasta dos dados', click: () => shell.openPath(dataDir()) },
      { label: 'Abrir pasta das cópias automáticas', click: () => { fs.mkdirSync(backupDir(), { recursive: true }); shell.openPath(backupDir()); } },
      { type: 'separator' },
      { label: 'Baixar versão mais nova…', click: () => shell.openExternal('https://github.com/almircs/fluydra/releases/latest') },
      { type: 'separator' },
      isMac ? { role: 'close', label: 'Fechar janela' } : { role: 'quit', label: 'Sair' }] },
    { label: 'Editar', submenu: [
      { role: 'undo', label: 'Desfazer' }, { role: 'redo', label: 'Refazer' }, { type: 'separator' },
      { role: 'cut', label: 'Recortar' }, { role: 'copy', label: 'Copiar' }, { role: 'paste', label: 'Colar' },
      { role: 'selectAll', label: 'Selecionar tudo' }] },
    { label: 'Exibir', submenu: [
      { role: 'reload', label: 'Recarregar' }, { type: 'separator' },
      { role: 'resetZoom', label: 'Tamanho normal' }, { role: 'zoomIn', label: 'Aumentar' }, { role: 'zoomOut', label: 'Diminuir' },
      { type: 'separator' }, { role: 'togglefullscreen', label: 'Tela cheia' }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  win = new BrowserWindow({
    width: 1180, height: 860, minWidth: 380, minHeight: 560,
    title: 'Fluydra',
    icon: path.join(__dirname, 'build', 'icon.png'),
    backgroundColor: '#020a1c',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false },
  });
  win.loadFile(path.join(__dirname, 'app', 'index.html'));
  // Links externos abrem no navegador; a janela do programa nunca sai do app.
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/.test(url)) shell.openExternal(url); } });
  win.on('closed', () => { win = null; });
}

app.whenReady().then(() => {
  buildMenu();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
