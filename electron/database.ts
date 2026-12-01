/** Stockage local SQLite (better-sqlite3) : jeux, favoris, réglages et historique de synchronisation. */
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import type { AppSettings, DashboardStats, Game, PlatformId, SyncResult } from '../shared/types';

export const DEFAULT_SETTINGS: AppSettings = {
  steamPath: '',
  steamApiKey: '',
  steamId: '',
  steamConnected: false,
  ubisoftConnected: false,
  eaConnected: false,
  battlenetConnected: false,
  epicClientId: '',
  epicClientSecret: '',
  epicDeploymentId: '',
  epicRefreshToken: '',
  epicConnected: false,
  epicAccountId: '',
  rockstarConnected: false,
  rockstarAccountId: '',
  gogRefreshToken: '',
  gogConnected: false,
  gogUserId: '',
  xboxClientId: '',
  xboxRefreshToken: '',
  xboxConnected: false,
  xboxXuid: '',
  syncIntervalMinutes: 30,
  autoSyncOnStart: true,
  downloadCovers: true,
  accent: 'violet',
  customFolders: [],
};

export interface GameUpsert {
  externalId: string;
  platform: PlatformId;
  name: string;
  description?: string | null;
  coverUrl?: string | null;
  installPath?: string | null;
  sizeBytes?: number;
  isInstalled?: boolean;
  playtimeMinutes?: number;
  lastPlayed?: number | null;
  categories?: string[];
}

interface GameRow {
  id: number;
  external_id: string;
  platform: PlatformId;
  name: string;
  description: string | null;
  cover_url: string | null;
  cover_path: string | null;
  install_path: string | null;
  size_bytes: number;
  is_installed: number;
  is_favorite: number;
  is_hidden: number;
  playtime_minutes: number;
  last_played: number | null;
  categories: string;
  added_at: number;
  updated_at: number;
}

function toGame(row: GameRow): Game {
  let categories: string[] = [];
  try {
    const parsed: unknown = JSON.parse(row.categories || '[]');
    if (Array.isArray(parsed)) categories = parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    categories = [];
  }
  return {
    id: row.id,
    externalId: row.external_id,
    platform: row.platform,
    name: row.name,
    description: row.description,
    coverUrl: row.cover_url,
    coverPath: row.cover_path,
    installPath: row.install_path,
    sizeBytes: row.size_bytes,
    isInstalled: Boolean(row.is_installed),
    isFavorite: Boolean(row.is_favorite),
    isHidden: Boolean(row.is_hidden),
    playtimeMinutes: row.playtime_minutes,
    lastPlayed: row.last_played,
    categories,
    addedAt: row.added_at,
    updatedAt: row.updated_at,
  };
}

export class NexusDatabase {
  private readonly db: Database.Database;

  constructor(filePath: string) {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    this.db = new Database(filePath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.migrate();
  }

  private migrate(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS games (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        external_id TEXT NOT NULL,
        platform TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT,
        cover_url TEXT,
        cover_path TEXT,
        install_path TEXT,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        is_installed INTEGER NOT NULL DEFAULT 0,
        is_favorite INTEGER NOT NULL DEFAULT 0,
        playtime_minutes INTEGER NOT NULL DEFAULT 0,
        last_played INTEGER,
        categories TEXT NOT NULL DEFAULT '[]',
        added_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        UNIQUE (platform, external_id)
      );
      CREATE INDEX IF NOT EXISTS idx_games_platform ON games(platform);
      CREATE INDEX IF NOT EXISTS idx_games_installed ON games(is_installed);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS sync_log (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        started_at INTEGER NOT NULL,
        finished_at INTEGER NOT NULL,
        ok INTEGER NOT NULL,
        message TEXT NOT NULL,
        added INTEGER NOT NULL DEFAULT 0,
        updated INTEGER NOT NULL DEFAULT 0,
        errors TEXT NOT NULL DEFAULT '[]'
      );

      CREATE TABLE IF NOT EXISTS playtime_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        game_id INTEGER NOT NULL,
        started_at INTEGER NOT NULL,
        ended_at INTEGER NOT NULL,
        minutes INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        FOREIGN KEY(game_id) REFERENCES games(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_playtime_history_game ON playtime_history(game_id, ended_at DESC);
    `);

    const columns = this.db.prepare('PRAGMA table_info(games)').all() as Array<{ name: string }>;
    if (!columns.some((column) => column.name === 'is_hidden')) {
      this.db.exec('ALTER TABLE games ADD COLUMN is_hidden INTEGER NOT NULL DEFAULT 0');
    }
  }

  getGames(): Game[] {
    const rows = this.db
      .prepare('SELECT * FROM games WHERE is_hidden = 0 ORDER BY name COLLATE NOCASE ASC')
      .all() as GameRow[];
    return rows.map(toGame);
  }

  getHiddenGames(): Game[] {
    const rows = this.db
      .prepare('SELECT * FROM games WHERE is_hidden = 1 ORDER BY name COLLATE NOCASE ASC')
      .all() as GameRow[];
    return rows.map(toGame);
  }

  getGame(id: number): Game | undefined {
    const row = this.db.prepare('SELECT * FROM games WHERE id = ?').get(id) as GameRow | undefined;
    return row ? toGame(row) : undefined;
  }

  /** Insertion ou mise à jour : les favoris et la jaquette en cache sont préservés. */
  upsertGames(games: GameUpsert[]): { added: number; updated: number } {
    if (games.length === 0) return { added: 0, updated: 0 };
    const now = Date.now();
    const upsert = this.db.prepare(`
      INSERT INTO games (
        external_id, platform, name, description, cover_url, cover_path, install_path,
        size_bytes, is_installed, is_favorite, playtime_minutes, last_played,
        categories, added_at, updated_at
      ) VALUES (
        @externalId, @platform, @name, @description, @coverUrl, NULL, @installPath,
        @sizeBytes, @isInstalled, 0, @playtimeMinutes, @lastPlayed,
        @categories, @now, @now
      )
      ON CONFLICT(platform, external_id) DO UPDATE SET
        name = excluded.name,
        description = COALESCE(excluded.description, games.description),
        cover_url = COALESCE(excluded.cover_url, games.cover_url),
        cover_path = CASE WHEN excluded.cover_url IS NOT NULL AND excluded.cover_url <> games.cover_url THEN NULL ELSE games.cover_path END,
        install_path = COALESCE(excluded.install_path, games.install_path),
        size_bytes = CASE WHEN excluded.size_bytes > 0 THEN excluded.size_bytes ELSE games.size_bytes END,
        is_installed = excluded.is_installed,
        playtime_minutes = MAX(games.playtime_minutes, excluded.playtime_minutes),
        last_played = NULLIF(MAX(COALESCE(games.last_played, 0), COALESCE(excluded.last_played, 0)), 0),
        categories = CASE
          WHEN excluded.categories IS NOT NULL AND excluded.categories <> '[]' THEN excluded.categories
          ELSE games.categories
        END,
        updated_at = excluded.updated_at
    `);

    const existing = new Set(
      (this.db.prepare('SELECT platform, external_id FROM games').all() as Array<{ platform: string; external_id: string }>).map(
        (row) => `${row.platform}:${row.external_id}`,
      ),
    );

    let added = 0;
    let updated = 0;
    this.db.transaction(() => {
      for (const game of games) {
        if (!game.externalId || !game.name) continue;
        const key = `${game.platform}:${game.externalId}`;
        if (existing.has(key)) updated += 1;
        else {
          added += 1;
          existing.add(key);
        }
        upsert.run({
          externalId: String(game.externalId),
          platform: game.platform,
          name: game.name,
          description: game.description ?? null,
          coverUrl: game.coverUrl ?? null,
          installPath: game.installPath ?? null,
          sizeBytes: Math.max(0, Math.round(game.sizeBytes ?? 0)),
          isInstalled: game.isInstalled ? 1 : 0,
          playtimeMinutes: Math.max(0, Math.round(game.playtimeMinutes ?? 0)),
          lastPlayed: game.lastPlayed ?? null,
          categories: JSON.stringify(game.categories ?? []),
          now,
        });
      }
    })();
    return { added, updated };
  }

  setCoverPath(gameId: number, coverPath: string): void {
    this.db.prepare('UPDATE games SET cover_path = ?, updated_at = ? WHERE id = ?').run(coverPath, Date.now(), gameId);
  }

  /** Supprime les entrées en ligne qui ne sont plus dans la bibliothèque (applications, anciens titres…). */
  deleteStaleOnlineGames(platform: PlatformId, prefix: string, keepExternalIds: string[]): number {
    const keep = [...new Set(keepExternalIds.filter(Boolean))];
    if (keep.length === 0) {
      return this.db
        .prepare('DELETE FROM games WHERE platform = ? AND is_installed = 0 AND external_id LIKE ?')
        .run(platform, `${prefix}%`).changes;
    }
    const placeholders = keep.map(() => '?').join(', ');
    return this.db
      .prepare(
        `DELETE FROM games WHERE platform = ? AND is_installed = 0 AND external_id LIKE ? AND external_id NOT IN (${placeholders})`,
      )
      .run(platform, `${prefix}%`, ...keep).changes;
  }

  toggleFavorite(gameId: number): void {
    this.db.prepare('UPDATE games SET is_favorite = 1 - is_favorite WHERE id = ?').run(gameId);
  }

  setGameHidden(gameId: number, hidden: boolean): void {
    this.db.prepare('UPDATE games SET is_hidden = ?, is_favorite = CASE WHEN ? = 1 THEN 0 ELSE is_favorite END WHERE id = ?').run(
      hidden ? 1 : 0,
      hidden ? 1 : 0,
      gameId,
    );
  }

  /** Ajoute du temps de jeu réel mesuré par NEXUS (session de lancement). */
  addPlaytime(gameId: number, minutes: number, lastPlayed: number, startedAt?: number): void {
    const delta = Math.max(0, Math.round(minutes));
    if (delta <= 0) {
      this.db.prepare('UPDATE games SET last_played = ?, updated_at = ? WHERE id = ?').run(lastPlayed, Date.now(), gameId);
      return;
    }
    const now = Date.now();
    const start = startedAt ?? (lastPlayed - delta * 60);
    this.db
      .prepare('UPDATE games SET playtime_minutes = playtime_minutes + ?, last_played = ?, updated_at = ? WHERE id = ?')
      .run(delta, lastPlayed, now, gameId);
    this.db
      .prepare('INSERT INTO playtime_history (game_id, started_at, ended_at, minutes, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(gameId, start, lastPlayed, delta, now);
  }

  getPlaytimeHistory(gameId?: number, days = 30): Array<{ day: string; minutes: number; gameId: number | null }> {
    const since = Math.floor(Date.now() / 1000) - days * 24 * 60 * 60;
    if (gameId) {
      return this.db
        .prepare(
          `SELECT date(datetime(ended_at, 'unixepoch', 'localtime')) AS day, SUM(minutes) AS minutes, game_id AS gameId
           FROM playtime_history
           WHERE game_id = ? AND ended_at >= ?
           GROUP BY day
           ORDER BY day ASC`,
        )
        .all(gameId, since) as Array<{ day: string; minutes: number; gameId: number | null }>;
    }
    return this.db
      .prepare(
        `SELECT date(datetime(ended_at, 'unixepoch', 'localtime')) AS day, SUM(minutes) AS minutes, NULL AS gameId
         FROM playtime_history
         WHERE ended_at >= ?
         GROUP BY day
         ORDER BY day ASC`,
      )
      .all(since) as Array<{ day: string; minutes: number; gameId: number | null }>;
  }

  computeStats(): DashboardStats {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS total,
                COALESCE(SUM(is_installed), 0) AS installed,
                COALESCE(SUM(is_favorite), 0) AS favorites,
                COALESCE(SUM(size_bytes), 0) AS size,
                COALESCE(SUM(playtime_minutes), 0) AS playtime
         FROM games WHERE is_hidden = 0`,
      )
      .get() as { total: number; installed: number; favorites: number; size: number; playtime: number };
    return {
      owned: row.total,
      installed: row.installed,
      notInstalled: row.total - row.installed,
      connectedPlatforms: 0,
      totalSizeBytes: row.size,
      totalPlaytimeMinutes: row.playtime,
      favorites: row.favorites,
    };
  }

  getSetting<T>(key: string, fallback: T): T {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    if (!row) return fallback;
    try {
      return JSON.parse(row.value) as T;
    } catch {
      return fallback;
    }
  }

  setSetting<T>(key: string, value: T): void {
    this.db
      .prepare('INSERT INTO settings(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
      .run(key, JSON.stringify(value));
  }

  getSettings(): AppSettings {
    const result: AppSettings = { ...DEFAULT_SETTINGS };
    for (const key of Object.keys(DEFAULT_SETTINGS) as Array<keyof AppSettings>) {
      Object.assign(result, { [key]: this.getSetting(key, DEFAULT_SETTINGS[key]) });
    }
    return result;
  }

  logSync(startedAt: number, result: SyncResult): void {
    this.db
      .prepare(
        `INSERT INTO sync_log(started_at, finished_at, ok, message, added, updated, errors)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(startedAt, Date.now(), result.ok ? 1 : 0, result.message, result.added, result.updated, JSON.stringify(result.errors));
  }

  getLastSync(): { at: number; result: SyncResult } | null {
    const row = this.db
      .prepare('SELECT * FROM sync_log ORDER BY id DESC LIMIT 1')
      .get() as { finished_at: number; ok: number; message: string; added: number; updated: number; errors: string } | undefined;
    if (!row) return null;
    let errors: string[] = [];
    try {
      const parsed: unknown = JSON.parse(row.errors);
      if (Array.isArray(parsed)) errors = parsed.filter((item): item is string => typeof item === 'string');
    } catch {
      errors = [];
    }
    return {
      at: row.finished_at,
      result: { ok: Boolean(row.ok), message: row.message, added: row.added, updated: row.updated, errors },
    };
  }

  close(): void {
    this.db.close();
  }
}
