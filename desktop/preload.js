// Ponte segura entre a janela e o disco: só estas funções ficam visíveis para a página.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fluydraDesktop', {
  loadSync: () => ipcRenderer.sendSync('data:loadSync'),
  saveSync: (json) => ipcRenderer.sendSync('data:save', json),
  saveFile: (name, data) => ipcRenderer.invoke('file:save', name, data),
  savePDF: (name) => ipcRenderer.invoke('pdf:save', name),
  openDataFolder: () => ipcRenderer.invoke('app:openDataFolder'),
  openExternal: (url) => ipcRenderer.invoke('app:openExternal', url),
  versao: ipcRenderer.sendSync('app:version'),
  plataforma: process.platform,
});
