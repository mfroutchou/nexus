/** Téléchargement et mise en cache locale des jaquettes (Steam CDN). */
import fs from 'node:fs';
import path from 'node:path';

export interface CoverTarget {
  id: number;
  platform: string;
  externalId: string;
  coverUrl: string | null;
}

function coverFileName(target: CoverTarget): string {
  const safeId = target.externalId.replace(/[^a-zA-Z0-9._-]/g, '_');
  return `${target.platform}-${safeId}.jpg`;
}

export function coverPathFor(coversDir: string, target: CoverTarget): string {
  return path.join(coversDir, coverFileName(target));
}

/** Télécharge les jaquettes manquantes avec un nombre limité de requêtes parallèles. */
export async function downloadCovers(
  targets: CoverTarget[],
  coversDir: string,
  onSaved?: (id: number, filePath: string) => void,
  concurrency = 4,
): Promise<number> {
  fs.mkdirSync(coversDir, { recursive: true });
  const pending = targets.filter((target) => {
    if (!target.coverUrl) return false;
    return !fs.existsSync(coverPathFor(coversDir, target));
  });

  let cursor = 0;
  let saved = 0;
  const worker = async (): Promise<void> => {
    while (cursor < pending.length) {
      const target = pending[cursor++];
      if (!target) break;
      const destination = coverPathFor(coversDir, target);
      try {
        const response = await fetch(target.coverUrl!, { signal: AbortSignal.timeout(12000) });
        if (!response.ok) continue;
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.byteLength < 1024) continue;
        fs.writeFileSync(destination, buffer);
        saved += 1;
        onSaved?.(target.id, destination);
      } catch {
        // Hors ligne ou CDN indisponible : on garde la jaquette précédente.
      }
    }
  };

  await Promise.all(Array.from({ length: Math.min(concurrency, pending.length) }, worker));
  return saved;
}

export function readCoverDataUrl(filePath: string | null): string | null {
  if (!filePath || !fs.existsSync(filePath)) return null;
  try {
    const buffer = fs.readFileSync(filePath);
    // On détecte le vrai format : les CDN renvoient souvent du PNG dans un fichier .jpg.
    const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer.toString('ascii', 1, 4) === 'PNG';
    const isWebp = buffer.length > 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
    const mime = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}
