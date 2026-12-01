/**
 * Bibliothèque Epic (jeux possédés, installés ou non).
 * Endpoint communautaire utilisé par les launchers open-source : Epic ne propose
 * pas d'API officielle publique équivalente à GetOwnedGames de Steam.
 */
import type { GameUpsert } from './database';

const LIBRARY_URL = 'https://library-service.live.use1a.on.epicgames.com/library/api/public/items';

interface LibraryKeyImage {
  type?: string;
  url?: string;
}

interface LibraryRecord {
  namespace?: string;
  itemId?: string;
  catalogItemId?: string;
  title?: string;
  metadata?: {
    title?: string;
    displayName?: string;
    description?: string;
    keyImages?: LibraryKeyImage[];
  };
}

interface LibraryResponse {
  records?: LibraryRecord[];
  responseMetadata?: { nextCursor?: string | null };
}

const COVER_PRIORITY = ['DieselStoreFrontWide', 'OfferImageWide', 'Thumbnail', 'Feature'];

/** Analyse une page de bibliothèque, isolée pour les tests. */
export function parseEpicLibraryResponse(payload: unknown): GameUpsert[] {
  if (!payload || typeof payload !== 'object') return [];
  const records = (payload as LibraryResponse).records;
  if (!Array.isArray(records)) return [];

  const games: GameUpsert[] = [];
  for (const record of records) {
    if (!record || typeof record !== 'object') continue;
    const id = record.itemId || record.catalogItemId;
    const name = record.metadata?.title || record.title || record.metadata?.displayName || id;
    if (!id || !name) continue;
    const namespace = record.namespace || 'epic';
    const images = record.metadata?.keyImages ?? [];
    const cover =
      COVER_PRIORITY.map((type) => images.find((image) => image?.type === type && image.url)?.url).find(Boolean) ||
      images.find((image) => image?.url)?.url ||
      null;
    games.push({
      externalId: `epic-lib-${namespace}:${id}`,
      platform: 'epic',
      name,
      description: record.metadata?.description ?? null,
      coverUrl: cover,
      isInstalled: false,
    });
  }
  return games;
}

/** Récupère toutes les pages de la bibliothèque avec le jeton d'accès fourni. */
export async function fetchEpicLibrary(accessToken: string): Promise<GameUpsert[]> {
  const games: GameUpsert[] = [];
  let cursor: string | null = null;
  let pages = 0;

  do {
    const url = new URL(LIBRARY_URL);
    url.searchParams.set('includeMetadata', 'true');
    if (cursor) url.searchParams.set('cursor', cursor);
    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `bearer ${accessToken}`,
        'User-Agent': 'NEXUS/1.2 (Electron)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) {
      const hint = response.status === 401 || response.status === 403
        ? ' (jeton invalide ou accès refusé — essaie de te reconnecter à Epic, ou utilise l’option avancée Client OAuth personnalisé)'
        : '';
      throw new Error(`Epic Library API : HTTP ${response.status}${hint}`);
    }
    const payload: unknown = await response.json();
    games.push(...parseEpicLibraryResponse(payload));
    const metadata = (payload as LibraryResponse).responseMetadata;
    cursor = metadata?.nextCursor ?? null;
    pages += 1;
  } while (cursor && pages < 50);

  return games;
}
