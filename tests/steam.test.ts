import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { findSteamPath, readLibraryPaths, scanSteamGames } from '../electron/steam';

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-steam-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  delete process.env.STEAM_PATH;
});

function makeLibrary(base: string, appid: string, name: string, size: number): void {
  const apps = path.join(base, 'steamapps');
  fs.mkdirSync(path.join(apps, 'common', name), { recursive: true });
  fs.writeFileSync(
    path.join(apps, `appmanifest_${appid}.acf`),
    `"AppState" { "appid" "${appid}" "name" "${name}" "installdir" "${name}" "SizeOnDisk" "${size}" }`,
  );
}

describe('détection locale Steam', () => {
  it('trouve Steam via STEAM_PATH et ignore les chemins absents', () => {
    const steam = path.join(root, 'Steam');
    fs.mkdirSync(path.join(steam, 'steamapps'), { recursive: true });
    process.env.STEAM_PATH = path.join(root, 'inexistant');
    expect(findSteamPath(steam)).toBe(steam);
  });

  it('lit plusieurs bibliothèques depuis libraryfolders.vdf', () => {
    const steam = path.join(root, 'Steam');
    const other = path.join(root, 'DisqueD');
    fs.mkdirSync(path.join(steam, 'steamapps'), { recursive: true });
    fs.mkdirSync(path.join(other, 'steamapps'), { recursive: true });
    fs.writeFileSync(
      path.join(steam, 'steamapps', 'libraryfolders.vdf'),
      `"libraryfolders" { "0" { "path" "${steam}" } "1" { "path" "${other}" } }`,
    );
    expect(readLibraryPaths(steam).sort()).toEqual([other, steam].sort());
  });

  it('analyse les manifests, déduplique les appids et calcule les chemins', () => {
    const steam = path.join(root, 'Steam');
    makeLibrary(steam, '440', 'Team Fortress 2', 1000);
    makeLibrary(steam, '1091500', 'Cyberpunk 2077', 2000);
    const games = scanSteamGames(steam);
    expect(games).toHaveLength(2);
    expect(games[0]).toMatchObject({
      externalId: '1091500',
      name: 'Cyberpunk 2077',
      sizeBytes: 2000,
    });
    expect(games[0]?.installPath).toBe(path.join(steam, 'steamapps', 'common', 'Cyberpunk 2077'));
    expect(games[0]?.coverUrl).toContain('1091500');
  });

  it('ne casse pas sur un manifest corrompu', () => {
    const steam = path.join(root, 'Steam');
    makeLibrary(steam, '440', 'Team Fortress 2', 1000);
    fs.writeFileSync(path.join(steam, 'steamapps', 'appmanifest_broken.acf'), 'garbage');
    expect(scanSteamGames(steam)).toHaveLength(1);
  });
});
