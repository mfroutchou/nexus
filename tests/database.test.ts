import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NexusDatabase } from '../electron/database';

let dir: string;
let db: NexusDatabase;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-db-'));
  db = new NexusDatabase(path.join(dir, 'nexus.db'));
});

afterEach(() => {
  db.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('NexusDatabase', () => {
  it('insère, déduplique et met à jour les jeux', () => {
    const game = {
      externalId: '440',
      platform: 'steam' as const,
      name: 'Team Fortress 2',
      sizeBytes: 1000,
      isInstalled: true,
    };
    expect(db.upsertGames([game])).toEqual({ added: 1, updated: 0 });
    expect(db.upsertGames([{ ...game, sizeBytes: 2000 }])).toEqual({ added: 0, updated: 1 });
    expect(db.getGames()).toHaveLength(1);
    expect(db.getGames()[0]?.sizeBytes).toBe(2000);
  });

  it('préserve les favoris et met à jour le temps de jeu quand un jeu devient non installé', () => {
    db.upsertGames([{ externalId: '440', platform: 'steam', name: 'TF2', isInstalled: true }]);
    const id = db.getGames()[0]!.id;
    db.toggleFavorite(id);
    db.upsertGames([{ externalId: '440', platform: 'steam', name: 'TF2', isInstalled: false, playtimeMinutes: 120 }]);
    const game = db.getGames()[0]!;
    expect(game.isFavorite).toBe(true);
    expect(game.isInstalled).toBe(false);
    expect(game.playtimeMinutes).toBe(120);
  });

  it('conserve le temps de jeu le plus élevé entre synchros et sessions locales', () => {
    db.upsertGames([{ externalId: '440', platform: 'steam', name: 'TF2', isInstalled: true, playtimeMinutes: 120 }]);
    db.upsertGames([{ externalId: '440', platform: 'steam', name: 'TF2', isInstalled: true, playtimeMinutes: 0 }]);
    const id = db.getGames()[0]!.id;
    db.addPlaytime(id, 15, 1_700_000_000);
    const game = db.getGames()[0]!;
    expect(game.playtimeMinutes).toBe(135);
    expect(game.lastPlayed).toBe(1_700_000_000);
  });

  it('calcule les statistiques de la bibliothèque', () => {
    db.upsertGames([
      { externalId: '1', platform: 'steam', name: 'A', isInstalled: true, sizeBytes: 1000, playtimeMinutes: 60 },
      { externalId: '2', platform: 'steam', name: 'B', isInstalled: false, playtimeMinutes: 30 },
      { externalId: '3', platform: 'epic', name: 'C', isInstalled: true, sizeBytes: 500 },
    ]);
    expect(db.computeStats()).toMatchObject({
      owned: 3,
      installed: 2,
      notInstalled: 1,
      totalSizeBytes: 1500,
      totalPlaytimeMinutes: 90,
    });
  });

  it('stocke les réglages et l’historique de synchronisation', () => {
    expect(db.getSettings().syncIntervalMinutes).toBe(30);
    db.setSetting('syncIntervalMinutes', 5);
    expect(db.getSettings().syncIntervalMinutes).toBe(5);
    db.logSync(Date.now(), { ok: true, added: 2, updated: 1, message: 'OK', errors: [] });
    expect(db.getLastSync()?.result).toMatchObject({ ok: true, added: 2, message: 'OK' });
  });
});
