/**
 * Détection locale des launchers autres que Steam.
 * Sans OAuth, ces sources ne donnent accès qu'aux jeux *installés* :
 * les jeux possédés mais non installés restent propres aux API officielles.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PlatformId } from '../shared/types';
import type { GameUpsert } from './database';
import { isKnownMicrosoftGame, isLikelyGameName } from './gameFilter';

interface RegistryBlock {
  key: string;
  values: Record<string, string>;
}

function regQuery(args: string[]): string {
  if (process.platform !== 'win32') return '';
  try {
    return execFileSync('reg', args, { encoding: 'utf8', timeout: 6000, windowsHide: true });
  } catch {
    return '';
  }
}

/** Analyse la sortie de `reg query ... /s` en blocs clé/valeurs. */
export function parseRegistryBlocks(output: string): RegistryBlock[] {
  const blocks: RegistryBlock[] = [];
  let current: RegistryBlock | null = null;
  for (const line of output.split(/\r?\n/)) {
    if (line.startsWith('HKEY_')) {
      if (current) blocks.push(current);
      current = { key: line.trim(), values: {} };
    } else if (current) {
      const match = line.match(/^\s+(.+?)\s+REG_[A-Z_]+\s+(.*)$/);
      if (match) current.values[match[1].trim().toLowerCase()] = match[2].trim();
    }
  }
  if (current) blocks.push(current);
  return blocks;
}

function stableId(value: string): string {
  return createHash('sha1').update(value).digest('hex').slice(0, 12);
}

function cleanRegistryPath(value: string | undefined): string | null {
  if (!value) return null;
  return value.replace(/^"|"$/g, '').trim() || null;
}

function parseRegistrySizeKb(raw: string | undefined): number {
  if (!raw) return 0;
  const value = raw.trim().toLowerCase();
  if (!value) return 0;
  const parsed = value.startsWith('0x') ? Number.parseInt(value, 16) : Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function blockToGame(
  block: RegistryBlock,
  platform: PlatformId,
  requirePathExists = false,
): GameUpsert | null {
  const name = block.values.displayname;
  const installPath = cleanRegistryPath(block.values.installlocation);
  if (!name || !installPath || !isLikelyGameName(name)) return null;
  if (requirePathExists && !fs.existsSync(installPath)) return null;
  const estimatedKb = parseRegistrySizeKb(block.values.estimatedsize);
  return {
    externalId: `reg-${stableId(block.key)}`,
    platform,
    name,
    installPath,
    sizeBytes: estimatedKb * 1024,
    isInstalled: true,
  };
}

export function gamesFromRegistry(
  output: string,
  platform: PlatformId,
  accept: (block: RegistryBlock) => boolean,
  requirePathExists = false,
): GameUpsert[] {
  return parseRegistryBlocks(output)
    .filter(accept)
    .map((block) => blockToGame(block, platform, requirePathExists))
    .filter((game): game is GameUpsert => game !== null);
}

const UNINSTALL_KEYS = [
  'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKLM\\SOFTWARE\\Wow6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
  'HKCU\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall',
];

/** Jeux installés enregistrés dans le registre Windows (Ubisoft, EA, Battle.net, GOG). */
export function scanUninstallGames(
  platform: PlatformId,
  accept: (block: RegistryBlock) => boolean,
): GameUpsert[] {
  const output = UNINSTALL_KEYS.map((key) => regQuery(['query', key, '/s'])).join('\n');
  return gamesFromRegistry(output, platform, accept, true);
}

export function isPublisher(block: RegistryBlock, pattern: RegExp): boolean {
  return pattern.test(`${block.values.publisher ?? ''} ${block.key}`);
}

/** GOG Galaxy : clés de registre + manifestes Galaxy éventuels. */
export function scanGogGames(): GameUpsert[] {
  const registry = scanUninstallGames('gog', (block) => /gog\.com|gog games/i.test(`${block.key} ${block.values.publisher ?? ''}`));
  const manifestsDirs = [
    path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'GOG.com', 'Galaxy', 'storage'),
    path.join(os.homedir(), '.local', 'share', 'gog', 'galaxy'),
  ];
  const manifests: GameUpsert[] = [];
  for (const dir of manifestsDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        if (!isLikelyGameName(entry.name)) continue;
        const installPath = path.join(dir, entry.name);
        if (!fs.existsSync(installPath)) continue;
        manifests.push({
          externalId: `gog-${stableId(installPath.toLowerCase())}`,
          platform: 'gog',
          name: entry.name,
          installPath,
          isInstalled: true,
        });
      }
    } catch {
      // Dossier illisible : on ignore.
    }
  }
  return dedupe([...registry, ...manifests]);
}

export interface EpicManifestData {
  AppName?: string;
  DisplayName?: string;
  InstallLocation?: string | { path?: string };
  LaunchExecutable?: string;
  InstallSize?: number | string;
}

export function parseEpicManifest(raw: string): GameUpsert | null {
  let data: EpicManifestData;
  try {
    data = JSON.parse(raw) as EpicManifestData;
  } catch {
    return null;
  }
  const name = data.DisplayName || data.AppName;
  const location = typeof data.InstallLocation === 'object' ? data.InstallLocation?.path : data.InstallLocation;
  if (!name || !location || !isLikelyGameName(name)) return null;
  const rawSize = data.InstallSize;
  const sizeBytes = typeof rawSize === 'number' ? rawSize : typeof rawSize === 'string' ? Number(rawSize) || 0 : 0;
  return {
    externalId: `epic-${data.AppName || stableId(name)}`,
    platform: 'epic',
    name,
    installPath: location,
    sizeBytes: Math.max(0, Math.round(sizeBytes)),
    isInstalled: true,
  };
}

export function epicManifestDirs(): string[] {
  const home = os.homedir();
  const dirs = [process.env.EPIC_MANIFESTS_PATH];
  if (process.platform === 'win32') {
    dirs.push(path.join(process.env.PROGRAMDATA || 'C:\\ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'));
  } else if (process.platform === 'darwin') {
    dirs.push(path.join(home, 'Library', 'Application Support', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'));
  } else {
    dirs.push(path.join(process.env.XDG_CONFIG_HOME || path.join(home, '.config'), 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'));
  }
  dirs.push(path.join(home, '.wine', 'drive_c', 'ProgramData', 'Epic', 'EpicGamesLauncher', 'Data', 'Manifests'));
  return dirs.filter((dir): dir is string => Boolean(dir));
}

/** Epic Games Store : manifests `.item` locaux. */
export function scanEpicGames(): GameUpsert[] {
  const games: GameUpsert[] = [];
  for (const dir of epicManifestDirs()) {
    if (!fs.existsSync(dir)) continue;
    try {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.toLowerCase().endsWith('.item')) continue;
        try {
          const game = parseEpicManifest(fs.readFileSync(path.join(dir, entry.name), 'utf8'));
          if (game && game.installPath && fs.existsSync(game.installPath)) games.push(game);
        } catch {
          // Un manifest corrompu ne bloque pas le reste.
        }
      }
    } catch {
      // Dossier illisible : on ignore.
    }
  }
  return dedupe(games);
}

/** Dossiers personnalisés : détecte un jeu par sous-dossier contenant un exécutable. */
export function scanFolderGames(
  platform: PlatformId,
  folders: string[],
  excludedNames: string[] = [],
): GameUpsert[] {
  const games: GameUpsert[] = [];
  const excluded = new Set(excludedNames.map((name) => name.toLowerCase()));
  for (const folder of folders) {
    if (!folder.trim() || !fs.existsSync(folder)) continue;
    try {
      for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
        if (!entry.isDirectory() || excluded.has(entry.name.toLowerCase())) continue;
        if (!isLikelyGameName(entry.name)) continue;
        const installPath = path.join(folder, entry.name);
        if (!hasExecutable(installPath)) continue;
        games.push({
          externalId: `folder-${stableId(installPath.toLowerCase())}`,
          platform,
          name: entry.name,
          installPath,
          isInstalled: true,
        });
      }
    } catch {
      // Dossier illisible : on ignore.
    }
  }
  return dedupe(games);
}

const INSTALLER_EXE = /^(setup|install|uninstall|unins\d*|update|redist|vcredist|dxsetup|directx|autorun|readme)/i;

function hasExecutable(dir: string): boolean {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    return entries.some((entry) => {
      if (entry.isDirectory() && entry.name.toLowerCase().endsWith('.app')) return true;
      if (!entry.isFile()) return false;
      if (process.platform === 'win32') {
        return entry.name.toLowerCase().endsWith('.exe') && !INSTALLER_EXE.test(entry.name);
      }
      try {
        return (fs.statSync(path.join(dir, entry.name)).mode & 0o111) !== 0;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

function dedupe(games: GameUpsert[]): GameUpsert[] {
  const byId = new Map<string, GameUpsert>();
  for (const game of games) byId.set(`${game.platform}:${game.externalId}`, game);
  return [...byId.values()];
}

function powerShell(command: string): string {
  if (process.platform !== 'win32') return '';
  try {
    return execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', command], {
      encoding: 'utf8',
      timeout: 20000,
      windowsHide: true,
    });
  } catch {
    return '';
  }
}

function windowsRoots(): string[] {
  return [
    process.env.PROGRAMFILES || 'C:\\Program Files',
    process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)',
    process.env.PROGRAMDATA || 'C:\\ProgramData',
  ];
}

/** Rockstar Games Launcher : registre + dossiers d'installation standards. */
export function scanRockstarGames(): GameUpsert[] {
  if (process.platform !== 'win32') return [];
  const folders = windowsRoots().flatMap((base) => [
    path.join(base, 'Rockstar Games'),
    path.join(base, 'Rockstar Games', 'Launcher'),
  ]);
  const registry = scanUninstallGames('rockstar', (block) => isPublisher(block, /rockstar/i));
  return dedupe([
    ...registry,
    ...scanFolderGames('rockstar', folders, ['launcher', 'social club', 'redistributables']),
  ]);
}

interface AppxPackage {
  Name?: string;
  InstallLocation?: string;
  IsFramework?: boolean;
  IsResourcePackage?: boolean;
  Publisher?: string;
}

const SYSTEM_PREFIX = /^(microsoft\.|microsoftwindows\.|windows\.)/i;
const SYSTEM_APPS_PATH = /[\\/]Windows[\\/]SystemApps(?:[\\/]|$)/i;
const SYSTEM_HINT = /(xbox|gaming|gamebar|gameoverlay|store|appinstaller|edge|webview|vclibs|net\.native|ui\.xaml|shell|startmenu|search|cortana|phone|framework|runtime|engagement|identity|accounts|credentials|payments|broker|device|drivetest|maps|weather|news|finance|sports|skype|office|onedrive|calculator|paint|photos|media|hevc|av1|aac|defender|certificates)/i;

/** Filtre les paquets Appx système pour ne garder que les jeux probables. */
export function parseAppxPackages(raw: string, requirePathExists = true): GameUpsert[] {
  let packages: AppxPackage | AppxPackage[];
  try {
    packages = JSON.parse(raw) as AppxPackage | AppxPackage[];
  } catch {
    return [];
  }
  const list = Array.isArray(packages) ? packages : [packages];
  const games: GameUpsert[] = [];
  for (const item of list) {
    const name = item.Name;
    const installPath = item.InstallLocation;
    if (!name || !installPath) continue;
    // Les applications intégrées à Windows vivent dans C:\Windows\SystemApps.
    if (SYSTEM_APPS_PATH.test(installPath)) continue;
    if (item.IsFramework || item.IsResourcePackage) continue;
    const lowerName = name.toLowerCase();
    const microsoftGame = isKnownMicrosoftGame(lowerName);
    if (!microsoftGame && !isLikelyGameName(lowerName)) continue;
    if (!microsoftGame && (SYSTEM_PREFIX.test(lowerName) || SYSTEM_HINT.test(lowerName))) continue;
    if (requirePathExists && !fs.existsSync(installPath)) continue;
    const shortName = name.split('.').pop() ?? name;
    games.push({
      externalId: `appx-${stableId(name.toLowerCase())}`,
      platform: 'xbox',
      name: shortName.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').trim() || name,
      installPath,
      isInstalled: true,
    });
  }
  return dedupe(games);
}

/** Xbox / Microsoft Store : paquets Appx installés (best-effort, hors paquets système). */
export function scanXboxGames(): GameUpsert[] {
  const output = powerShell(
    'Get-AppxPackage | Where-Object { $_.InstallLocation -notlike "*\\Windows\\SystemApps\\*" } | Select-Object Name, InstallLocation, IsFramework, IsResourcePackage | ConvertTo-Json -Compress -Depth 3',
  );
  if (!output) return [];
  return parseAppxPackages(output);
}

/** Tous les scanners locaux disponibles (hors Steam). */
export function scanLocalPlatforms(customFolders: Array<{ path: string; platform: PlatformId }>): GameUpsert[] {
  const games: GameUpsert[] = [
    ...scanEpicGames(),
    ...scanGogGames(),
    ...scanUninstallGames('ubisoft', (block) => isPublisher(block, /ubisoft/i)),
    ...scanUninstallGames('ea', (block) => isPublisher(block, /electronic arts|ea games|bioware/i)),
    ...scanUninstallGames('battlenet', (block) => isPublisher(block, /blizzard|activision/i)),
    ...scanRockstarGames(),
    ...scanXboxGames(),
  ];
  const byPlatform = new Map<PlatformId, string[]>();
  for (const folder of customFolders) {
    const list = byPlatform.get(folder.platform) ?? [];
    list.push(folder.path);
    byPlatform.set(folder.platform, list);
  }
  for (const [platform, folders] of byPlatform) {
    games.push(...scanFolderGames(platform, folders));
  }
  return dedupe(games);
}
