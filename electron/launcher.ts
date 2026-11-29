/** Lancement des jeux et détection best-effort des processus en cours. */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { shell } from 'electron';
import type { Game, LaunchResult } from '../shared/types';

function resolveExecutable(installPath: string): string | null {
  try {
    const stat = fs.statSync(installPath);
    if (stat.isFile()) return installPath;
  } catch {
    return null;
  }

  let entries: string[] = [];
  try {
    entries = fs.readdirSync(installPath);
  } catch {
    return null;
  }

  if (process.platform === 'win32') {
    const executables = entries.filter((entry) => entry.toLowerCase().endsWith('.exe'));
    const preferred = executables.find((entry) =>
      entry.toLowerCase().includes(path.basename(installPath).toLowerCase()),
    );
    const chosen = preferred ?? executables[0];
    return chosen ? path.join(installPath, chosen) : null;
  }

  const executables = entries.filter((entry) => {
    try {
      const stat = fs.statSync(path.join(installPath, entry));
      return stat.isFile() && (stat.mode & 0o111) !== 0;
    } catch {
      return false;
    }
  });
  const preferred = executables.find((entry) =>
    entry.toLowerCase().includes(path.basename(installPath).toLowerCase()),
  );
  return preferred ?? executables[0] ? path.join(installPath, preferred ?? executables[0]!) : null;
}

export async function launchGame(game: Game): Promise<LaunchResult> {
  if (game.platform === 'steam') {
    try {
      await shell.openExternal(`steam://rungameid/${game.externalId}`);
      return {
        ok: true,
        method: 'steam-uri',
        message: 'Ordre de lancement envoyé à Steam.',
      };
    } catch (error) {
      return { ok: false, method: null, message: `Impossible d'ouvrir Steam : ${errorMessage(error)}` };
    }
  }

  if (!game.installPath) {
    return { ok: false, method: null, message: "Chemin d'installation inconnu." };
  }
  const executable = resolveExecutable(game.installPath);
  if (!executable) {
    return { ok: false, method: null, message: 'Aucun exécutable trouvé dans le dossier du jeu.' };
  }
  try {
    const child = spawnDetached(executable, game.installPath);
    child.unref();
    return { ok: true, method: 'executable', message: 'Jeu lancé.' };
  } catch (error) {
    return { ok: false, method: null, message: `Échec du lancement : ${errorMessage(error)}` };
  }
}

function spawnDetached(executable: string, cwd: string): { unref: () => void } {
  // Import différé pour garder ce module testable sans environnement Electron.
  const { spawn } = require('node:child_process') as typeof import('node:child_process');
  return spawn(executable, [], { cwd, detached: true, stdio: 'ignore' });
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Noms de processus probables pour un jeu (meilleur effort, non garanti). */
function processTokens(game: Game): string[] {
  const tokens = new Set<string>();
  if (game.installPath) {
    const base = path.basename(game.installPath).toLowerCase();
    if (base.length >= 4) tokens.add(base);
    try {
      const executable = resolveExecutable(game.installPath);
      if (executable) {
        const exe = path.basename(executable).toLowerCase();
        if (exe.length >= 4) tokens.add(exe.replace(/\.(exe|app|bin)$/i, ''));
      }
    } catch {
      // Ignoré : la détection reste approximative.
    }
  }
  const name = game.name.toLowerCase().replace(/[^a-z0-9]+/g, '');
  if (name.length >= 5) tokens.add(name);
  return [...tokens];
}

export async function isGameRunning(game: Game): Promise<boolean> {
  const tokens = processTokens(game);
  if (tokens.length === 0) return false;
  try {
    const output =
      process.platform === 'win32'
        ? execFileSync('tasklist', ['/FO', 'CSV', '/NH'], { encoding: 'utf8', timeout: 4000, windowsHide: true })
        : execFileSync('ps', ['-eo', 'args='], { encoding: 'utf8', timeout: 4000 });
    const normalized = output.toLowerCase();
    return tokens.some((token) => normalized.includes(token));
  } catch {
    return false;
  }
}

export async function revealGame(game: Game): Promise<void> {
  if (game.installPath) await shell.showItemInFolder(game.installPath);
}
