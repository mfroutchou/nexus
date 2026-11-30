/** Téléchargement et installation de la dernière release (Windows) ou ouverture de la page. */
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { app, shell } from 'electron';
import type { UpdateInfo, UpdateInstallResult, UpdateProgress } from '../shared/types';
import { fetchUpdateInfo } from './updateInfo';

export function checkForUpdate(): Promise<UpdateInfo> {
  return fetchUpdateInfo(app.getVersion(), process.platform, process.arch);
}

async function download(url: string, destination: string, onProgress?: (percent: number) => void): Promise<void> {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'NEXUS/1.6 (Electron)' },
    signal: AbortSignal.timeout(300000),
  });
  if (!response.ok || !response.body) throw new Error(`Téléchargement impossible : HTTP ${response.status}`);
  const total = Number.parseInt(response.headers.get('content-length') || '0', 10) || 0;
  let received = 0;
  let lastPercent = -1;
  const output = fs.createWriteStream(destination);
  for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
    if (!output.write(chunk)) await once(output, 'drain');
    received += chunk.byteLength;
    if (total > 0 && onProgress) {
      const percent = Math.min(99, Math.floor((received / total) * 100));
      if (percent !== lastPercent) {
        lastPercent = percent;
        onProgress(percent);
      }
    }
  }
  output.end();
  await once(output, 'finish');
  onProgress?.(100);
}

/**
 * Sur Windows, un script PowerShell attend la fermeture du PID courant puis lance
 * l'installateur NSIS en silencieux : plus fiable qu'une recherche par nom de processus.
 */
export async function installUpdate(
  info: UpdateInfo,
  onProgress?: (event: UpdateProgress) => void,
): Promise<UpdateInstallResult> {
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

  onProgress?.({ phase: 'downloading', message: 'Téléchargement de la mise à jour…', percent: 0 });
  await download(info.assetUrl, installer, (percent) => {
    onProgress?.({ phase: 'downloading', message: `Téléchargement de la mise à jour… ${percent} %`, percent });
  });

  onProgress?.({ phase: 'installing', message: 'Installation en cours…', percent: 100 });
  const script = path.join(tempDir, 'install.ps1');
  const escapedInstaller = installer.replace(/'/g, "''");
  const escapedScript = script.replace(/'/g, "''");
  const escapedExe = app.getPath('exe').replace(/'/g, "''");
  const body = [
    `$installer = '${escapedInstaller}'`,
    `$started = Get-Date`,
    `while ((Get-Process -Id ${process.pid} -ErrorAction SilentlyContinue) -and ((Get-Date) - $started).TotalSeconds -lt 120) { Start-Sleep -Milliseconds 500 }`,
    `Start-Process -FilePath $installer -ArgumentList '/S' -Wait -ErrorAction SilentlyContinue`,
    `Remove-Item -LiteralPath $installer -Force -ErrorAction SilentlyContinue`,
    `Remove-Item -LiteralPath '${escapedScript}' -Force -ErrorAction SilentlyContinue`,
    `Start-Sleep -Seconds 2`,
    `$candidates = @('${escapedExe}', "$env:LOCALAPPDATA\\NEXUS\\NEXUS.exe", "$env:LOCALAPPDATA\\Programs\\NEXUS\\NEXUS.exe")`,
    `foreach ($candidate in $candidates) { if (Test-Path -LiteralPath $candidate) { Start-Process -FilePath $candidate; break } }`,
  ].join('\r\n');
  fs.writeFileSync(script, body, 'utf8');

  const child = spawn(
    'powershell.exe',
    ['-NoProfile', '-WindowStyle', 'Hidden', '-ExecutionPolicy', 'Bypass', '-File', script],
    { detached: true, stdio: 'ignore', windowsHide: true },
  );
  child.unref();
  setTimeout(() => app.quit(), 700);
  return { started: true, message: 'Mise à jour lancée. NEXUS va redémarrer avec la nouvelle version.' };
}
