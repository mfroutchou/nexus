import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  gamesFromRegistry,
  isPublisher,
  parseAppxPackages,
  parseEpicManifest,
  parseRegistryBlocks,
  scanEpicGames,
  scanFolderGames,
} from '../electron/localPlatforms';

let root: string;

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-platforms-'));
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  delete process.env.EPIC_MANIFESTS_PATH;
});

const registryFixture = `
HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Ubisoft Game Launcher
    DisplayName    REG_SZ    Ubisoft Connect
    Publisher    REG_SZ    Ubisoft

HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\FarCry6
    DisplayName    REG_SZ    Far Cry 6
    Publisher    REG_SZ    Ubisoft
    InstallLocation    REG_SZ    C:\\Games\\Far Cry 6

HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\Steam
    DisplayName    REG_SZ    Steam
    Publisher    REG_SZ    Valve Corporation
    InstallLocation    REG_SZ    C:\\Program Files\\Steam
`;

describe('registre Windows', () => {
  it('découpe la sortie reg query en blocs', () => {
    const blocks = parseRegistryBlocks(registryFixture);
    expect(blocks).toHaveLength(3);
    expect(blocks[1]?.values.displayname).toBe('Far Cry 6');
  });

  it('ne garde que les jeux du éditeur demandé', () => {
    const games = gamesFromRegistry(registryFixture, 'ubisoft', (block) => isPublisher(block, /ubisoft/i));
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({ name: 'Far Cry 6', platform: 'ubisoft', isInstalled: true });
  });
});

describe('Epic Games Store', () => {
  it('analyse un manifest .item (chaîne ou objet InstallLocation)', () => {
    const game = parseEpicManifest(JSON.stringify({
      AppName: 'Sugar',
      DisplayName: 'Fortnite',
      InstallLocation: 'C:\\Fortnite',
    }));
    expect(game).toMatchObject({ externalId: 'epic-Sugar', name: 'Fortnite', platform: 'epic' });
    const nested = parseEpicManifest(JSON.stringify({
      AppName: 'abc',
      DisplayName: 'Un jeu',
      InstallLocation: { path: '/tmp/Un jeu' },
    }));
    expect(nested?.installPath).toBe('/tmp/Un jeu');
    expect(parseEpicManifest('{ invalide')).toBeNull();
  });

  it('scanne les manifests du dossier configuré', () => {
    const install = path.join(root, 'Fortnite');
    fs.mkdirSync(install, { recursive: true });
    const manifests = path.join(root, 'Manifests');
    fs.mkdirSync(manifests, { recursive: true });
    fs.writeFileSync(path.join(manifests, 'Sugar.item'), JSON.stringify({
      AppName: 'Sugar',
      DisplayName: 'Fortnite',
      InstallLocation: install,
    }));
    process.env.EPIC_MANIFESTS_PATH = manifests;
    expect(scanEpicGames().map((game) => game.name)).toEqual(['Fortnite']);
  });
});

describe('Xbox / Microsoft Store', () => {
  it('garde les jeux Appx et ignore les paquets système', () => {
    const games = parseAppxPackages(JSON.stringify([
      { Name: 'BethesdaSoftworks.RedDeadRedemption2-PC', InstallLocation: 'C:\\XboxGames\\RDR2' },
      { Name: 'Microsoft.MinecraftUWPConsole', InstallLocation: 'C:\\XboxGames\\Minecraft' },
      { Name: 'Microsoft.WindowsCalculator', InstallLocation: 'C:\\Windows\\SystemApps\\Microsoft.WindowsCalculator_8wekyb3d8bbwe' },
      { Name: 'Custom.SystemThing', InstallLocation: 'C:\\Windows\\SystemApps\\Custom.SystemThing' },
      { Name: 'Microsoft.XboxGamingOverlay', InstallLocation: 'C:\\WindowsApps\\Overlay' },
      { Name: 'Microsoft.UI.Xaml', InstallLocation: 'C:\\WindowsApps\\Xaml', IsFramework: true },
      { Name: 'SomePublisher.GameResources', InstallLocation: 'C:\\WindowsApps\\Resources', IsResourcePackage: true },
      { Name: 'SpotifyAB.SpotifyMusic', InstallLocation: 'C:\\WindowsApps\\Spotify' },
    ]), false);
    expect(games).toHaveLength(2);
    expect(games.map((game) => game.name)).toEqual(['Red Dead Redemption2 PC', 'Minecraft UWPConsole']);
    expect(games[0]).toMatchObject({ platform: 'xbox', name: 'Red Dead Redemption2 PC' });
  });
});

describe('dossiers personnalisés', () => {
  it('détecte les sous-dossiers contenant un exécutable', () => {
    const folder = path.join(root, 'Rockstar');
    const gameDir = path.join(folder, 'Red Dead Redemption 2');
    fs.mkdirSync(gameDir, { recursive: true });
    const executable = path.join(gameDir, 'RDR2.exe');
    fs.writeFileSync(executable, 'fake');
    fs.chmodSync(executable, 0o755);
    fs.mkdirSync(path.join(folder, 'vide'), { recursive: true });

    // Sur Linux, un fichier non exécutable ne doit pas être détecté.
    fs.writeFileSync(path.join(folder, 'vide', 'notes.txt'), 'rien');
    const games = scanFolderGames('rockstar', [folder]);
    expect(games).toHaveLength(1);
    expect(games[0]?.name).toBe('Red Dead Redemption 2');
  });
});
