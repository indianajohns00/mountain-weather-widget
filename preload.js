'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('widget', {
  getConfig: () => ipcRenderer.invoke('config:get'),
  saveConfig: (settings) => ipcRenderer.invoke('config:save', settings),
  getAvalanche: () => ipcRenderer.invoke('avalanche:get'),
  getRegions: () => ipcRenderer.invoke('avalanche:regions'),
  getCapabilities: () => ipcRenderer.invoke('window:capabilities'),
  togglePin: () => ipcRenderer.invoke('window:toggle-pin'),
  toggleTheme: () => ipcRenderer.invoke('theme:toggle'),
  setHeight: (height) => ipcRenderer.send('window:set-height', height),
  close: () => ipcRenderer.send('window:close'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url)
});
