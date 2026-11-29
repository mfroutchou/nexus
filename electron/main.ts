/** Processus principal Electron : base de données, synchronisation, IPC et fenêtre. */
import { BrowserWindow, app, ipcMain, shell } from 'electron';
import path from 'node:path';
import { getAdapters, registerDefaultAdapters, platformStatuses } from './adapters';
import { downloadCovers, readCoverDataUrl } from './covers';
import { NexusDatabase, type GameUpsert } from './database';
import { isGameRunning, launchGame, revealGame } from './launcher';
import { scanLocalPlatforms } from './localPlatforms';
import { decryptSecret, encryptSecret } from './secureStore';
import { findSteamPath } from './steam';
import { fetchOwnedGames } from './steamApi';
import type {
  AppSettings,
  BootstrapData,
  LaunchResult,
  PlatformId,
  SettingsPatch,
  SyncEvent,
  SyncResult,
} from '../shared/types';

const dbPath = path.join(app.getPath('userData'), 'nexus.db');
const coversDir = path.join(app.getPath('userData'), 'covers');
const db = new NexusDatabase(dbPath);

let mainWindow: BrowserWindow | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let syncing = false;

function emit(event: SyncEvent): void {
  mainWindow?.webContents.send('nexus:sync-event', event);
}

function currentSettings(): AppSettings {
  const settings = db.getSettings();
  registerDefaultAdapters(settings.steamPath);
  return settings;
}

function maskedKey(settings: AppSettings): string {
  const plain = decryptSecret(settings.steamApiKey);
  if (!plain) return '';
  return `••••••••${plain.slice(-4)}`;
}

function bootstrap(): BootstrapData {
  const settings = currentSettings();
  const games = db.getGames();
  const counts = new Map<PlatformId, { total: number; installed: number }>();
  for (const game of games) {
    const count = counts.get(game.platform) ?? { total: 0, installed: 0 };
    count.total += 1;
    if (game.isInstalled) count.installed += 1;
    counts.set(game.platform, count);
  }
  const platforms = platformStatuses(counts);
  const stats = db.computeStats();
  stats.connectedPlatforms = platforms.filter((platform) => platform.status === 'active').length;
  const lastSync = db.getLastSync();

  return {
    games,
    platforms,
    stats,
    settings: { ...settings, steamApiKey: maskedKey(settings) },
    sync: {
      running: syncing,
      lastSyncAt: lastSync?.at ?? null,
      lastResult: lastSync?.result ?? null,
    },
    steamPathDetected: findSteamPath(settings.steamPath),
    appVersion: app.getVersion(),
  };
}

async function performSync(): Promise<SyncResult> {
  if (syncing) {
    return { ok: false, added: 0, updated: 0, message: 'Une synchronisation est déjà en cours.', errors: [] };
  }
  syncing = true;
  const startedAt = Date.now();
  emit({ type: 'start' });
  const result: SyncResult = { ok: true, added: 0, updated: 0, message: '', errors: [] };

  try {
    const settings = currentSettings();
    registerDefaultAdapters(settings.steamPath);
    const snapshots: GameUpsert[] = [];

    for (const adapter of getAdapters()) {
      if (!adapter.scan) continue;
      emit({ type: 'progress', message: `Analyse de ${adapter.name}…` });
      try {
        snapshots.push(...(await adapter.scan()));
      } catch (error) {
        result.errors.push(`${adapter.name} : ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    emit({ type: 'progress', message: 'Analyse des autres launchers…' });
    try {
      snapshots.push(...scanLocalPlatforms(settings.customFolders));
    } catch (error) {
      result.errors.push(`Launchers locaux : ${error instanceof Error ? error.message : String(error)}`);
    }

    const apiKey = decryptSecret(settings.steamApiKey);
    if (apiKey && settings.steamId.trim()) {
      emit({ type: 'progress', message: 'Récupération de la bibliothèque Steam en ligne…' });
      try {
        const owned = await fetchOwnedGames(apiKey, settings.steamId);
        snapshots.push(
          ...owned.map((game) => ({
            externalId: game.externalId,
            platform: 'steam' as const,
            name: game.name,
            coverUrl: game.coverUrl,
            playtimeMinutes: game.playtimeMinutes,
            lastPlayed: game.lastPlayed,
            isInstalled: false,
          })),
        );
      } catch (error) {
        result.errors.push(`Steam Web API : ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    if (snapshots.length === 0 && result.errors.length === 0) {
      result.message = 'Aucun jeu détecté. Vérifiez le chemin de Steam dans les paramètres.';
    } else {
      const counts = db.upsertGames(snapshots);
      result.added = counts.added;
      result.updated = counts.updated;
      result.message = `${counts.added} nouveau(x) jeu(x), ${counts.updated} mis à jour.`;
    }

    if (settings.downloadCovers) {
      const games = db.getGames();
      emit({ type: 'progress', message: 'Mise à jour des jaquettes…' });
      await downloadCovers(
        games.map((game) => ({
          id: game.id,
          platform: game.platform,
          externalId: game.externalId,
          coverUrl: game.coverUrl,
        })),
        coversDir,
        (id, filePath) => db.setCoverPath(id, filePath),
      );
    }
  } catch (error) {
    result.ok = false;
    result.errors.push(error instanceof Error ? error.message : String(error));
    result.message = 'La synchronisation a rencontré une erreur.';
  } finally {
    if (result.errors.length > 0) result.ok = false;
    db.logSync(startedAt, result);
    syncing = false;
    emit({ type: 'done', result });
  }
  return result;
}

function scheduleSync(minutes: number): void {
  if (syncTimer) clearInterval(syncTimer);
  syncTimer = null;
  if (!Number.isFinite(minutes) || minutes <= 0) return;
  syncTimer = setInterval(() => {
    void performSync();
  }, minutes * 60 * 1000);
  syncTimer.unref?.();
}

function registerIpc(): void {
  ipcMain.handle('nexus:bootstrap', () => bootstrap());

  ipcMain.handle('nexus:sync', () => performSync());

  ipcMain.handle('nexus:update-settings', (_event, patch: SettingsPatch) => {
    if (patch.steamPath !== undefined) db.setSetting('steamPath', String(patch.steamPath).trim());
    if (patch.steamId !== undefined) db.setSetting('steamId', String(patch.steamId).trim());
    if (patch.steamApiKey !== undefined) {
      const value = String(patch.steamApiKey).trim();
      // Une valeur masquée affichée dans l'UI ne remplace pas la clé enregistrée.
      if (value === '') db.setSetting('steamApiKey', '');
      else if (!value.startsWith('••••')) db.setSetting('steamApiKey', encryptSecret(value));
    }
    if (patch.syncIntervalMinutes !== undefined) {
      const minutes = Number(patch.syncIntervalMinutes);
      db.setSetting('syncIntervalMinutes', Number.isFinite(minutes) ? Math.min(1440, Math.max(0, minutes)) : 30);
    }
    if (patch.autoSyncOnStart !== undefined) db.setSetting('autoSyncOnStart', Boolean(patch.autoSyncOnStart));
    if (patch.downloadCovers !== undefined) db.setSetting('downloadCovers', Boolean(patch.downloadCovers));
    if (patch.accent !== undefined && ['violet', 'blue', 'cyan'].includes(patch.accent)) {
      db.setSetting('accent', patch.accent);
    }
    if (patch.customFolders !== undefined) {
      const allowed: PlatformId[] = ['steam', 'epic', 'ubisoft', 'rockstar', 'ea', 'battlenet', 'gog', 'xbox'];
      const folders = (patch.customFolders ?? [])
        .filter((folder) => folder && typeof folder.path === 'string' && folder.path.trim() && allowed.includes(folder.platform))
        .map((folder) => ({ path: folder.path.trim(), platform: folder.platform }));
      db.setSetting('customFolders', folders);
    }

    const settings = db.getSettings();
    scheduleSync(settings.syncIntervalMinutes);
    registerDefaultAdapters(settings.steamPath);
    return bootstrap();
  });

  ipcMain.handle('nexus:toggle-favorite', (_event, gameId: number) => {
    db.toggleFavorite(Number(gameId));
  });

  ipcMain.handle('nexus:get-cover', (_event, gameId: number) => {
    return readCoverDataUrl(db.getGame(Number(gameId))?.coverPath ?? null);
  });

  ipcMain.handle('nexus:launch', async (_event, gameId: number): Promise<LaunchResult> => {
    const game = db.getGame(Number(gameId));
    if (!game) return { ok: false, message: 'Jeu introuvable.', method: null };
    return launchGame(game);
  });

  ipcMain.handle('nexus:is-running', async (_event, gameId: number) => {
    const game = db.getGame(Number(gameId));
    return game ? isGameRunning(game) : false;
  });

  ipcMain.handle('nexus:reveal', async (_event, gameId: number) => {
    const game = db.getGame(Number(gameId));
    if (game) await revealGame(game);
  });

  ipcMain.handle('nexus:open-external', async (_event, url: string) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      return;
    }
    if (['http:', 'https:', 'steam:'].includes(parsed.protocol)) await shell.openExternal(url);
  });
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1500,
    height: 940,
    minWidth: 1040,
    minHeight: 680,
    backgroundColor: '#08080d',
    title: 'NEXUS',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    void mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    void mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    registerIpc();
    createWindow();
    const settings = db.getSettings();
    scheduleSync(settings.syncIntervalMinutes);
    if (settings.autoSyncOnStart) void performSync();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('before-quit', () => {
    if (syncTimer) clearInterval(syncTimer);
    db.close();
  });
}
