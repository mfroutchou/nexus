/** Téléchargement et installation de la dernière release (Windows) ou ouverture de la page. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, shell } from 'electron';
import type { UpdateInfo, UpdateInstallResult } from '../shared/types';
import { fetchUpdateInfo } from './updateInfo';

export function checkForUpdate(): Promise<UpdateInfo> {
  return fetchUpdateInfo(app.getVersion(), process.platform, process.arch);
}

async function download(url: string, destination: string): Promise<void> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'NEXUS/1.6 (Electron)' },
    signal: AbortSignal.timeout(180000),
  });
  if (!response.ok || !response.body) throw new Error(`Téléchargement impossible : HTTP ${response.status}`);
  const output = fs.createWriteStream(destination);
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    if (!output.write(chunk)) await once(output, 'drain');
  }
  output.end();
  await once(output, 'finish');
}

/**
 * Sur Windows, lance l'installateur NSIS en silencieux après la fermeture de NEXUS
 * pour qu'il remplace l'ancienne version sans conflit de fichiers verrouillés.
 */
export async function installUpdate(info: UpdateInfo): Promise<UpdateInstallResult> {
  if (!info.assetUrl) {
    await shell.openExternal(info.releaseUrl);
    return { started: false, message: 'Page des releases ouverte dans le navigateur.' };
  }
  if (process.platform !== 'win32') {
    await shell.openExternal(info.assetUrl);
    return { started: false, message: 'Téléchargement ouvert dans le navigateur.' };
  }

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-update-'));
  const installer = path.join(tempDir, info.assetName || 'NEXUS-update.exe');
  await download(info.assetUrl, installer);

  const script = path.join(tempDir, 'install.cmd');
  const body = [
    '@echo off',
    ':wait',
    'tasklist /FI "IMAGENAME eq NEXUS.exe" | find /I "NEXUS.exe" >nul',
    'if not errorlevel 1 (timeout /t 1 /nobreak >nul & goto wait)',
    `start "" /wait "${installer}" /S`,
    `del "${installer}"`,
    `del "${script}"`,
    'exit',
  ].join('\r\n');
  fs.writeFileSync(script, body, 'ascii');

  const child = spawn('cmd.exe', ['/c', script], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true,
  });
  child.unref();
  setTimeout(() => app.quit(), 400);
  return { started: true, message: 'Mise à jour lancée. NEXUS va redémarrer avec la dernière version.' };
}
