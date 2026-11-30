/** Bibliothèque GOG (jeux possédés, installés ou non), d'après les API GOG/Galaxy. */
import type { GameUpsert } from './database';

const OWNED_URL = 'https://embed.gog.com/user/data/games';
const PRODUCTS_URL = 'https://api.gog.com/products';

export function parseGogOwnedIds(payload: unknown): string[] {
  if (!payload || typeof payload !== 'object') return [];
  const owned = (payload as { owned?: unknown }).owned;
  if (!Array.isArray(owned)) return [];
  return owned
    .filter((id): id is string | number => typeof id === 'string' || typeof id === 'number')
    .map((id) => String(id).trim())
    .filter(Boolean);
}

interface GogProduct {
  id?: number | string;
  title?: string;
  description?: { lead?: string; full?: string };
  images?: { background?: string; logo?: string; logo2x?: string };
}

/** Analyse une réponse `api.gog.com/products` (tableau de produits). */
export function parseGogProducts(payload: unknown): GameUpsert[] {
  if (!Array.isArray(payload)) return [];
  const games: GameUpsert[] = [];
  for (const item of payload) {
    if (!item || typeof item !== 'object') continue;
    const product = item as GogProduct;
    const id = product.id;
    const name = product.title;
    if (!id || !name) continue;
    const rawCover = product.images?.logo2x || product.images?.logo || product.images?.background || null;
    const coverUrl = rawCover ? (rawCover.startsWith('//') ? `https:${rawCover}` : rawCover) : null;
    games.push({
      externalId: `gog-lib-${id}`,
      platform: 'gog',
      name,
      description: product.description?.lead || product.description?.full || null,
      coverUrl,
      isInstalled: false,
    });
  }
  return games;
}

function chunks(items: string[], size: number): string[][] {
  const result: string[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

async function getJson(url: string, accessToken: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: 'application/json', 'User-Agent': 'NEXUS/1.4 (Electron)' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`GOG API : HTTP ${response.status}`);
  return response.json();
}

/** Récupère les IDs possédés puis les détails des produits par lots de 50. */
export async function fetchGogLibrary(accessToken: string): Promise<GameUpsert[]> {
  const ids = parseGogOwnedIds(await getJson(OWNED_URL, accessToken));
  const games: GameUpsert[] = [];
  for (const batch of chunks(ids, 50)) {
    const url = new URL(PRODUCTS_URL);
    url.searchParams.set('ids', batch.join(','));
    games.push(...parseGogProducts(await getJson(url.toString(), accessToken)));
  }
  return games;
}
