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
  setWeatherProvider: (provider) => ipcRenderer.invoke('weather:set-provider', provider),
  saveChecklist: (activity, checked) => ipcRenderer.invoke('checklist:save', { activity, checked }),
  searchPlaces: (query, near) => ipcRenderer.invoke('location:search', { query, near }),
  reverseGeocode: (latitude, longitude) => ipcRenderer.invoke('location:reverse', { latitude, longitude }),
  setHeight: (height) => ipcRenderer.send('window:set-height', height),
  close: () => ipcRenderer.send('window:close'),
  openExternal: (url) => ipcRenderer.invoke('app:open-external', url)
});
