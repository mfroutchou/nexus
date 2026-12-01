/** Processus principal Electron : base de données, synchronisation, IPC et fenêtre. */
import { BrowserWindow, app, ipcMain, shell } from 'electron';
import path from 'node:path';
import { getAdapters, registerDefaultAdapters, platformStatuses } from './adapters';
import { downloadCovers, readCoverDataUrl } from './covers';
import { NexusDatabase, type GameUpsert } from './database';
import { fetchEpicLibrary } from './epicApi';
import {
  authorizeWithBrowser,
  EPIC_DEFAULT_CLIENT_ID,
  EPIC_DEFAULT_CLIENT_SECRET,
  refreshEpicAccessToken,
} from './epicOAuth';
import { fetchGogLibrary } from './gogApi';
import { authorizeGogWithBrowser, exchangeGogCode, refreshGogToken } from './gogOAuth';
import { isGameRunning, launchGame, revealGame } from './launcher';
import { buildXboxTokenChain, fetchXboxLibrary } from './xboxApi';
import { authorizeXboxWithBrowser, refreshXboxAccessToken } from './xboxOAuth';
import { authorizeRockstarWithBrowser, clearRockstarSession } from './rockstarOAuth';
import { authorizeSessionPlatform, clearSessionPlatform, isSessionPlatformId } from './sessionPlatforms';
import { scanLocalPlatforms } from './localPlatforms';
import { decryptSecret, encryptSecret } from './secureStore';
import { checkForUpdate, installUpdate } from './updater';
import { findSteamPath } from './steam';
import { fetchOwnedGames } from './steamApi';
import type {
  AppSettings,
  BootstrapData,
  AccountConnectResult,
  EpicConnectInput,
  EpicConnectResult,
  LaunchResult,
  PlatformId,
  SettingsPatch,
  SyncEvent,
  SyncResult,
  UpdateInfo,
  UpdateProgress,
  XboxConnectInput,
} from '../shared/types';

const dbPath = path.join(app.getPath('userData'), 'nexus.db');
const coversDir = path.join(app.getPath('userData'), 'covers');
const db = new NexusDatabase(dbPath);

function connectionsFrom(settings: AppSettings): Partial<Record<PlatformId, boolean>> {
  return {
    steam: settings.steamConnected,
    epic: settings.epicConnected,
    gog: settings.gogConnected,
    xbox: settings.xboxConnected,
    rockstar: settings.rockstarConnected,
    ubisoft: settings.ubisoftConnected,
    ea: settings.eaConnected,
    battlenet: settings.battlenetConnected,
  };
}

let mainWindow: BrowserWindow | null = null;
let syncTimer: NodeJS.Timeout | null = null;
let syncing = false;
const playSessions = new Map<number, { startedAt: number; lastSeenRunning: number; detected: boolean }>();
let playTracker: NodeJS.Timeout | null = null;

function emit(event: SyncEvent): void {
  mainWindow?.webContents.send('nexus:sync-event', event);
}

function emitUpdate(event: UpdateProgress): void {
  mainWindow?.webContents.send('nexus:update-event', event);
}

function finalizePlaySession(gameId: number, runningNow: boolean): void {
  const session = playSessions.get(gameId);
  if (!session) return;
  const endedAt = runningNow ? Date.now() : session.lastSeenRunning;
  const minutes = Math.floor((endedAt - session.startedAt) / 60000);
  playSessions.delete(gameId);
  db.addPlaytime(gameId, minutes, Math.floor(endedAt / 1000), Math.floor(session.startedAt / 1000));
  if (mainWindow && !mainWindow.isDestroyed()) {
    emit({ type: 'done', result: { ok: true, added: 0, updated: 0, message: '', errors: [] } });
  }
}

async function tickPlaySessions(): Promise<void> {
  if (playSessions.size === 0) return;
  const now = Date.now();
  for (const [gameId, session] of [...playSessions.entries()]) {
    const game = db.getGame(gameId);
    if (!game) {
      playSessions.delete(gameId);
      continue;
    }
    let running = false;
    try {
      running = await isGameRunning(game);
    } catch {
      running = false;
    }
    if (running) {
      session.detected = true;
      session.lastSeenRunning = now;
      continue;
    }
    const graceMs = session.detected ? 90_000 : 5 * 60_000;
    if (now - session.lastSeenRunning > graceMs) finalizePlaySession(gameId, false);
  }
}

function startPlayTracking(gameId: number): void {
  const now = Date.now();
  playSessions.set(gameId, { startedAt: now, lastSeenRunning: now, detected: false });
  if (!playTracker) {
    playTracker = setInterval(() => {
      void tickPlaySessions();
    }, 60_000);
    playTracker.unref?.();
  }
}

function currentSettings(): AppSettings {
  const settings = db.getSettings();
  registerDefaultAdapters(settings.steamPath, connectionsFrom(settings));
  return settings;
}

function maskedSecret(stored: string): string {
  const plain = decryptSecret(stored);
  if (!plain) return '';
  return `••••••••${plain.slice(-4)}`;
}

function maskedKey(settings: AppSettings): string {
  return maskedSecret(settings.steamApiKey);
}

function mergeSnapshot(base: GameUpsert, incoming: GameUpsert): GameUpsert {
  const installed = base.isInstalled ? base : incoming.isInstalled ? incoming : base;
  const other = installed === base ? incoming : base;
  const categories = [...new Set([...(installed.categories ?? []), ...(other.categories ?? [])])];
  return {
    ...other,
    ...installed,
    externalId: installed.externalId,
    isInstalled: Boolean(base.isInstalled || incoming.isInstalled),
    playtimeMinutes: Math.max(base.playtimeMinutes ?? 0, incoming.playtimeMinutes ?? 0),
    lastPlayed:
      (base.lastPlayed ?? 0) >= (incoming.lastPlayed ?? 0) ? base.lastPlayed ?? null : incoming.lastPlayed ?? null,
    sizeBytes: Math.max(base.sizeBytes ?? 0, incoming.sizeBytes ?? 0),
    coverUrl: installed.coverUrl || other.coverUrl || null,
    description: installed.description || other.description || null,
    installPath: installed.installPath || other.installPath || null,
    categories,
  };
}

/** Évite les doublons entre détection locale et bibliothèque en ligne, en fusionnant les métadonnées. */
function dedupeSnapshots(games: GameUpsert[]): GameUpsert[] {
  const byName = new Map<string, GameUpsert>();
  for (const game of games) {
    const key = `${game.platform}:${game.name.trim().toLowerCase()}`;
    const existing = byName.get(key);
    byName.set(key, existing ? mergeSnapshot(existing, game) : game);
  }
  return [...byName.values()];
}

async function syncEpicOnline(settings: AppSettings): Promise<GameUpsert[]> {
  const clientId = settings.epicClientId.trim() || EPIC_DEFAULT_CLIENT_ID;
  const clientSecret = decryptSecret(settings.epicClientSecret) || EPIC_DEFAULT_CLIENT_SECRET;
  const refreshToken = decryptSecret(settings.epicRefreshToken);
  if (!settings.epicConnected || !refreshToken) return [];
  emit({ type: 'progress', message: 'Récupération de la bibliothèque Epic en ligne…' });
  const tokens = await refreshEpicAccessToken(refreshToken, {
    clientId,
    clientSecret,
    deploymentId: settings.epicDeploymentId,
  });
  const nextRefreshToken = tokens.refreshToken || refreshToken;
  if (nextRefreshToken !== refreshToken) db.setSetting('epicRefreshToken', encryptSecret(nextRefreshToken));
  if (tokens.accountId && tokens.accountId !== settings.epicAccountId) db.setSetting('epicAccountId', tokens.accountId);
  return fetchEpicLibrary(tokens.accessToken);
}

async function syncGogOnline(settings: AppSettings): Promise<GameUpsert[]> {
  const refreshToken = decryptSecret(settings.gogRefreshToken);
  if (!settings.gogConnected || !refreshToken) return [];
  emit({ type: 'progress', message: 'Récupération de la bibliothèque GOG en ligne…' });
  const tokens = await refreshGogToken(refreshToken);
  const nextRefreshToken = tokens.refreshToken || refreshToken;
  if (nextRefreshToken !== refreshToken) db.setSetting('gogRefreshToken', encryptSecret(nextRefreshToken));
  if (tokens.userId && tokens.userId !== settings.gogUserId) db.setSetting('gogUserId', tokens.userId);
  return fetchGogLibrary(tokens.accessToken);
}

async function syncXboxOnline(settings: AppSettings): Promise<GameUpsert[]> {
  const clientId = settings.xboxClientId.trim();
  const refreshToken = decryptSecret(settings.xboxRefreshToken);
  if (!settings.xboxConnected || !refreshToken) return [];
  emit({ type: 'progress', message: 'Récupération de la bibliothèque Xbox en ligne…' });
  const tokens = await refreshXboxAccessToken(refreshToken, clientId);
  const nextRefreshToken = tokens.refreshToken || refreshToken;
  if (nextRefreshToken !== refreshToken) db.setSetting('xboxRefreshToken', encryptSecret(nextRefreshToken));
  const chain = await buildXboxTokenChain(tokens.accessToken);
  if (chain.xuid && chain.xuid !== settings.xboxXuid) db.setSetting('xboxXuid', chain.xuid);
  return fetchXboxLibrary(chain);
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
    hiddenGames: db.getHiddenGames(),
    platforms,
    stats,
    settings: {
      ...settings,
      steamApiKey: maskedKey(settings),
      epicClientSecret: maskedSecret(settings.epicClientSecret),
      epicRefreshToken: '',
      gogRefreshToken: '',
      xboxRefreshToken: '',
    },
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
    registerDefaultAdapters(settings.steamPath, connectionsFrom(settings));
    const snapshots: GameUpsert[] = [];
    let epicOnlineIds: string[] | null = null;
    let gogOnlineIds: string[] | null = null;
    let xboxOnlineIds: string[] | null = null;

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

    if (settings.epicConnected) {
      try {
        const online = await syncEpicOnline(settings);
        epicOnlineIds = online.map((game) => game.externalId);
        snapshots.push(...online);
      } catch (error) {
        result.errors.push(`Epic en ligne : ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (settings.gogConnected) {
      try {
        const online = await syncGogOnline(settings);
        gogOnlineIds = online.map((game) => game.externalId);
        snapshots.push(...online);
      } catch (error) {
        result.errors.push(`GOG en ligne : ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (settings.xboxConnected) {
      try {
        const online = await syncXboxOnline(settings);
        xboxOnlineIds = online.map((game) => game.externalId);
        snapshots.push(...online);
      } catch (error) {
        result.errors.push(`Xbox en ligne : ${error instanceof Error ? error.message : String(error)}`);
      }
    }

    const uniqueSnapshots = dedupeSnapshots(snapshots);
    if (uniqueSnapshots.length === 0 && result.errors.length === 0) {
      result.message = 'Aucun jeu détecté. Vérifiez les chemins et les connexions dans les paramètres.';
    } else {
      const counts = db.upsertGames(uniqueSnapshots);
      if (epicOnlineIds !== null) db.deleteStaleOnlineGames('epic', 'epic-lib-', epicOnlineIds);
      if (gogOnlineIds !== null) db.deleteStaleOnlineGames('gog', 'gog-lib-', gogOnlineIds);
      if (xboxOnlineIds !== null) db.deleteStaleOnlineGames('xbox', 'xbox-lib-', xboxOnlineIds);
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
    const before = db.getSettings();
    let epicCredentialsChanged = false;
    if (patch.epicClientId !== undefined) {
      const value = String(patch.epicClientId).trim();
      if (value !== before.epicClientId) {
        db.setSetting('epicClientId', value);
        epicCredentialsChanged = true;
      }
    }
    if (patch.epicClientSecret !== undefined) {
      const value = String(patch.epicClientSecret).trim();
      const plain = decryptSecret(before.epicClientSecret);
      if (value && !value.startsWith('••••') && value !== plain) {
        db.setSetting('epicClientSecret', encryptSecret(value));
        epicCredentialsChanged = true;
      } else if (value === '' && plain) {
        db.setSetting('epicClientSecret', '');
        epicCredentialsChanged = true;
      }
    }
    if (patch.epicDeploymentId !== undefined) {
      const value = String(patch.epicDeploymentId).trim();
      if (value !== before.epicDeploymentId) {
        db.setSetting('epicDeploymentId', value);
        epicCredentialsChanged = true;
      }
    }
    if (epicCredentialsChanged) {
      db.setSetting('epicConnected', false);
      db.setSetting('epicRefreshToken', '');
      db.setSetting('epicAccountId', '');
    }
    if (patch.xboxClientId !== undefined) {
      const value = String(patch.xboxClientId).trim();
      if (value !== before.xboxClientId) {
        db.setSetting('xboxClientId', value);
        db.setSetting('xboxConnected', false);
        db.setSetting('xboxRefreshToken', '');
        db.setSetting('xboxXuid', '');
      }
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
    registerDefaultAdapters(settings.steamPath, connectionsFrom(settings));
    return bootstrap();
  });

  ipcMain.handle('nexus:epic-connect', async (_event, input: EpicConnectInput): Promise<EpicConnectResult> => {
    const clientId = String(input?.clientId ?? '').trim();
    const providedSecret = String(input?.clientSecret ?? '').trim();
    const storedSecret = decryptSecret(db.getSettings().epicClientSecret);
    const clientSecret = providedSecret.startsWith('••••') ? storedSecret : providedSecret;
    const deploymentId = String(input?.deploymentId ?? '').trim();
    try {
      const tokens = await authorizeWithBrowser({ clientId, clientSecret, deploymentId });
      if (!tokens.refreshToken) {
        return {
          ok: false,
          message: 'Epic n’a pas renvoyé de jeton de rafraîchissement. Réessaie la connexion.',
          accountId: null,
        };
      }
      db.setSetting('epicClientId', clientId);
      db.setSetting('epicClientSecret', clientSecret ? encryptSecret(clientSecret) : '');
      db.setSetting('epicDeploymentId', deploymentId);
      db.setSetting('epicRefreshToken', encryptSecret(tokens.refreshToken));
      db.setSetting('epicConnected', true);
      db.setSetting('epicAccountId', tokens.accountId);
      const updated = db.getSettings();
      registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
      return {
        ok: true,
        message: 'Compte Epic connecté. Lancez une synchronisation pour charger vos jeux possédés.',
        accountId: tokens.accountId || null,
      };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error), accountId: null };
    }
  });

  ipcMain.handle('nexus:epic-disconnect', () => {
    db.setSetting('epicConnected', false);
    db.setSetting('epicRefreshToken', '');
    db.setSetting('epicAccountId', '');
    const updated = db.getSettings();
    registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
    return bootstrap();
  });

  ipcMain.handle('nexus:gog-connect', async (): Promise<AccountConnectResult> => {
    try {
      const code = await authorizeGogWithBrowser();
      const tokens = await exchangeGogCode(code);
      if (!tokens.refreshToken) {
        return { ok: false, message: 'GOG n’a pas renvoyé de jeton de rafraîchissement.', accountId: null };
      }
      db.setSetting('gogRefreshToken', encryptSecret(tokens.refreshToken));
      db.setSetting('gogConnected', true);
      db.setSetting('gogUserId', tokens.userId);
      const updated = db.getSettings();
      registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
      return {
        ok: true,
        message: 'Compte GOG connecté. Lancez une synchronisation pour charger vos jeux.',
        accountId: tokens.userId || null,
      };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error), accountId: null };
    }
  });

  ipcMain.handle('nexus:gog-disconnect', () => {
    db.setSetting('gogConnected', false);
    db.setSetting('gogRefreshToken', '');
    db.setSetting('gogUserId', '');
    const updated = db.getSettings();
    registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
    return bootstrap();
  });

  ipcMain.handle('nexus:rockstar-connect', async (): Promise<AccountConnectResult> => {
    try {
      const session = await authorizeRockstarWithBrowser();
      db.setSetting('rockstarConnected', true);
      db.setSetting('rockstarAccountId', session.accountId);
      const updated = db.getSettings();
      registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
      return { ok: true, message: session.detail, accountId: session.accountId || null };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error), accountId: null };
    }
  });

  ipcMain.handle('nexus:rockstar-disconnect', async () => {
    await clearRockstarSession();
    db.setSetting('rockstarConnected', false);
    db.setSetting('rockstarAccountId', '');
    const updated = db.getSettings();
    registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
    return bootstrap();
  });

  ipcMain.handle('nexus:session-connect', async (_event, platform: unknown): Promise<AccountConnectResult> => {
    if (!isSessionPlatformId(platform)) {
      return { ok: false, message: 'Plateforme de connexion non prise en charge.', accountId: null };
    }
    try {
      const result = await authorizeSessionPlatform(platform);
      db.setSetting(`${platform}Connected`, true);
      const updated = db.getSettings();
      registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
      return { ok: true, message: result.detail, accountId: result.accountId };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error), accountId: null };
    }
  });

  ipcMain.handle('nexus:session-disconnect', async (_event, platform: unknown) => {
    if (isSessionPlatformId(platform)) {
      await clearSessionPlatform(platform);
      db.setSetting(`${platform}Connected`, false);
      const updated = db.getSettings();
      registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
    }
    return bootstrap();
  });

  ipcMain.handle('nexus:xbox-connect', async (_event, input: XboxConnectInput): Promise<AccountConnectResult> => {
    const clientId = String(input?.clientId ?? '').trim();
    try {
      const tokens = await authorizeXboxWithBrowser(clientId);
      if (!tokens.refreshToken) {
        return {
          ok: false,
          message: 'Microsoft n’a pas renvoyé de jeton de rafraîchissement. Réessaie la connexion.',
          accountId: null,
        };
      }
      const chain = await buildXboxTokenChain(tokens.accessToken);
      db.setSetting('xboxClientId', clientId);
      db.setSetting('xboxRefreshToken', encryptSecret(tokens.refreshToken));
      db.setSetting('xboxConnected', true);
      db.setSetting('xboxXuid', chain.xuid);
      const updated = db.getSettings();
      registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
      return {
        ok: true,
        message: 'Compte Xbox connecté. Lancez une synchronisation pour charger vos jeux possédés.',
        accountId: chain.xuid || null,
      };
    } catch (error) {
      return { ok: false, message: error instanceof Error ? error.message : String(error), accountId: null };
    }
  });

  ipcMain.handle('nexus:xbox-disconnect', () => {
    db.setSetting('xboxConnected', false);
    db.setSetting('xboxRefreshToken', '');
    db.setSetting('xboxXuid', '');
    const updated = db.getSettings();
    registerDefaultAdapters(updated.steamPath, connectionsFrom(updated));
    return bootstrap();
  });

  ipcMain.handle('nexus:check-update', async () => {
    emitUpdate({ phase: 'checking', message: 'Vérification de la dernière version…' });
    try {
      const info = await checkForUpdate();
      emitUpdate({
        phase: 'done',
        message: info.updateAvailable ? `Version ${info.latestVersion} disponible.` : 'NEXUS est à jour.',
      });
      return info;
    } catch (error) {
      emitUpdate({ phase: 'error', message: error instanceof Error ? error.message : 'Vérification impossible.' });
      throw error;
    }
  });
  ipcMain.handle('nexus:install-update', async (_event, info: UpdateInfo) => {
    try {
      return await installUpdate(info, emitUpdate);
    } catch (error) {
      emitUpdate({ phase: 'error', message: error instanceof Error ? error.message : 'Mise à jour impossible.' });
      throw error;
    }
  });

  ipcMain.handle('nexus:toggle-favorite', (_event, gameId: number) => {
    db.toggleFavorite(Number(gameId));
  });

  ipcMain.handle('nexus:set-game-hidden', (_event, gameId: number, hidden: boolean) => {
    db.setGameHidden(Number(gameId), hidden !== false);
  });

  ipcMain.handle('nexus:get-cover', (_event, gameId: number) => {
    return readCoverDataUrl(db.getGame(Number(gameId))?.coverPath ?? null);
  });

  ipcMain.handle('nexus:playtime-history', (_event, gameId?: number, days?: number) => {
    const id = typeof gameId === 'number' && Number.isFinite(gameId) ? gameId : undefined;
    const d = typeof days === 'number' && Number.isFinite(days) ? Math.max(1, Math.min(365, Math.round(days))) : 30;
    return db.getPlaytimeHistory(id, d);
  });

  ipcMain.handle('nexus:launch', async (_event, gameId: number): Promise<LaunchResult> => {
    const game = db.getGame(Number(gameId));
    if (!game) return { ok: false, message: 'Jeu introuvable.', method: null };
    const result = await launchGame(game);
    if (result.ok && game.isInstalled) {
      db.addPlaytime(game.id, 0, Math.floor(Date.now() / 1000));
      startPlayTracking(game.id);
    }
    return result;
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
    if (playTracker) clearInterval(playTracker);
    for (const gameId of [...playSessions.keys()]) finalizePlaySession(gameId, false);
    db.close();
  });
}
