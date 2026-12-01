/** Pont IPC exposé au renderer (contextIsolation activé, aucun accès Node direct). */
import { contextBridge, ipcRenderer } from 'electron';
import type { NexusAPI, SyncEvent, UpdateProgress } from '../shared/types';

const api: NexusAPI = {
  bootstrap: () => ipcRenderer.invoke('nexus:bootstrap'),
  sync: () => ipcRenderer.invoke('nexus:sync'),
  updateSettings: (patch) => ipcRenderer.invoke('nexus:update-settings', patch),
  epicConnect: (input) => ipcRenderer.invoke('nexus:epic-connect', input),
  epicDisconnect: () => ipcRenderer.invoke('nexus:epic-disconnect'),
  gogConnect: () => ipcRenderer.invoke('nexus:gog-connect'),
  gogDisconnect: () => ipcRenderer.invoke('nexus:gog-disconnect'),
  rockstarConnect: () => ipcRenderer.invoke('nexus:rockstar-connect'),
  rockstarDisconnect: () => ipcRenderer.invoke('nexus:rockstar-disconnect'),
  sessionConnect: (platform) => ipcRenderer.invoke('nexus:session-connect', platform),
  sessionDisconnect: (platform) => ipcRenderer.invoke('nexus:session-disconnect', platform),
  xboxConnect: (input) => ipcRenderer.invoke('nexus:xbox-connect', input),
  xboxDisconnect: () => ipcRenderer.invoke('nexus:xbox-disconnect'),
  checkUpdate: () => ipcRenderer.invoke('nexus:check-update'),
  installUpdate: (info) => ipcRenderer.invoke('nexus:install-update', info),
  toggleFavorite: (gameId) => ipcRenderer.invoke('nexus:toggle-favorite', gameId),
  setGameHidden: (gameId, hidden) => ipcRenderer.invoke('nexus:set-game-hidden', gameId, hidden),
  getCover: (gameId) => ipcRenderer.invoke('nexus:get-cover', gameId),
  getPlaytimeHistory: (gameId, days) => ipcRenderer.invoke('nexus:playtime-history', gameId, days),
  launchGame: (gameId) => ipcRenderer.invoke('nexus:launch', gameId),
  isGameRunning: (gameId) => ipcRenderer.invoke('nexus:is-running', gameId),
  revealGame: (gameId) => ipcRenderer.invoke('nexus:reveal', gameId),
  openExternal: (url) => ipcRenderer.invoke('nexus:open-external', url),
  onSyncEvent: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: SyncEvent) => listener(payload);
    ipcRenderer.on('nexus:sync-event', wrapped);
    return () => ipcRenderer.removeListener('nexus:sync-event', wrapped);
  },
  onUpdateEvent: (listener) => {
    const wrapped = (_event: Electron.IpcRendererEvent, payload: UpdateProgress) => listener(payload);
    ipcRenderer.on('nexus:update-event', wrapped);
    return () => ipcRenderer.removeListener('nexus:update-event', wrapped);
  },
};

contextBridge.exposeInMainWorld('nexus', api);
