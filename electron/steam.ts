/**
 * Détection locale de Steam : recherche de l'installation, lecture des
 * bibliothèques (libraryfolders.vdf) et des manifests (appmanifest_*.acf).
 * Fonctionne sur Windows, Linux et macOS sans API ni mot de passe.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseAppManifest, parseVdf, vdfValue, type VdfNode } from './vdf';

export interface SteamGameSnapshot {
  externalId: string;
  name: string;
  installPath: string | null;
  sizeBytes: number;
  lastPlayed: number | null;
  coverUrl: string;
}

export function steamCoverUrl(appid: string): string {
  return `https://cdn.cloudflare.steamstatic.com/steam/apps/${appid}/header.jpg`;
}

function windowsRegistryPath(): string | null {
  if (process.platform !== 'win32') return null;
  try {
    const output = execFileSync(
      'reg',
      ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'],
      { encoding: 'utf8', timeout: 3000, windowsHide: true },
    );
    const match = output.match(/SteamPath\s+REG_SZ\s+(.+)/);
    return match ? match[1].trim() : null;
  } catch {
    return null;
  }
}

export function steamCandidates(override?: string): string[] {
  const home = os.homedir();
  const candidates: string[] = [];
  if (override?.trim()) candidates.push(override.trim());
  if (process.env.STEAM_PATH) candidates.push(process.env.STEAM_PATH);

  const registry = windowsRegistryPath();
  if (registry) candidates.push(registry);

  if (process.platform === 'win32') {
    candidates.push('C:\\Program Files (x86)\\Steam', 'C:\\Program Files\\Steam');
    for (const drive of ['D', 'E', 'F', 'G']) {
      candidates.push(`${drive}:\\Steam`, `${drive}:\\Games\\Steam`);
    }
  } else if (process.platform === 'darwin') {
    candidates.push(path.join(home, 'Library', 'Application Support', 'Steam'));
  } else {
    candidates.push(
      path.join(home, '.steam', 'steam'),
      path.join(home, '.local', 'share', 'Steam'),
      path.join(process.env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'Steam'),
      '/usr/share/steam',
      '/opt/steam',
    );
  }
  return [...new Set(candidates)];
}

export function findSteamPath(override?: string): string | null {
  for (const candidate of steamCandidates(override)) {
    try {
      if (fs.statSync(path.join(candidate, 'steamapps')).isDirectory()) return candidate;
    } catch {
      // Candidat absent ou inaccessible : on passe au suivant.
    }
  }
  return null;
}

/** Retourne tous les disques/dossiers de bibliothèque Steam connus. */
export function readLibraryPaths(steamPath: string): string[] {
  const libraries = new Set<string>([steamPath]);
  const vdfFile = path.join(steamPath, 'steamapps', 'libraryfolders.vdf');
  try {
    const contents = fs.readFileSync(vdfFile, 'utf8');
    const root = parseVdf(contents);
    const folders = root.libraryfolders;
    if (typeof folders === 'object') {
      collectLibraryPaths(folders, libraries);
    }
  } catch {
    // Sans libraryfolders.vdf, on se contente du dossier Steam principal.
  }

  return [...libraries].filter((library) => {
    try {
      return fs.statSync(path.join(library, 'steamapps')).isDirectory();
    } catch {
      return false;
    }
  });
}

function collectLibraryPaths(node: VdfNode, output: Set<string>): void {
  for (const value of Object.values(node)) {
    if (typeof value !== 'object') continue;
    // Steam stocke les chemins Windows avec des doubles backslashes dans le VDF.
    const raw = vdfValue(value, 'path');
    if (raw) output.add(raw.replace(/\\\\/g, '\\'));
    if (value.apps && typeof value.apps === 'object') continue;
    collectLibraryPaths(value, output);
  }
}

/** Analyse les appmanifest de toutes les bibliothèques et déduplique les appids. */
export function scanSteamGames(steamPath: string): SteamGameSnapshot[] {
  const games = new Map<string, SteamGameSnapshot>();

  for (const library of readLibraryPaths(steamPath)) {
    const appsDir = path.join(library, 'steamapps');
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(appsDir, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      if (!entry.isFile() || !/^appmanifest_\d+\.acf$/i.test(entry.name)) continue;
      try {
        const manifest = parseAppManifest(fs.readFileSync(path.join(appsDir, entry.name), 'utf8'));
        if (!manifest) continue;
        const installPath = manifest.installDir
          ? path.join(appsDir, 'common', manifest.installDir)
          : null;
        const snapshot: SteamGameSnapshot = {
          externalId: manifest.appid,
          name: manifest.name,
          installPath: installPath && fs.existsSync(installPath) ? installPath : null,
          sizeBytes: manifest.sizeOnDisk,
          lastPlayed: manifest.lastUpdated || null,
          coverUrl: steamCoverUrl(manifest.appid),
        };
        const existing = games.get(manifest.appid);
        if (!existing || snapshot.sizeBytes > existing.sizeBytes) {
          games.set(manifest.appid, snapshot);
        }
      } catch {
        // Un manifest corrompu ne doit pas interrompre le scan complet.
      }
    }
  }

  return [...games.values()].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
