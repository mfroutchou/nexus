/**
 * Intégration optionnelle de l'API Web Steam (GetOwnedGames).
 * Aucun mot de passe n'est demandé : seule une clé API personnelle et un
 * SteamID64, saisis par l'utilisateur, sont utilisés. Les jetons sont
 * chiffrés localement par Electron (safeStorage) avant stockage.
 */
import { steamCoverUrl } from './steam';

export interface OwnedSteamGame {
  externalId: string;
  name: string;
  playtimeMinutes: number;
  lastPlayed: number | null;
  coverUrl: string;
}

interface OwnedGamesResponse {
  response?: {
    games?: Array<{
      appid: number;
      name?: string;
      playtime_forever?: number;
      rtime_last_played?: number;
      img_header_url?: string;
    }>;
  };
}

export async function fetchOwnedGames(apiKey: string, steamId: string): Promise<OwnedSteamGame[]> {
  if (!apiKey.trim() || !steamId.trim()) return [];
  const url = new URL('https://api.steampowered.com/IPlayerService/GetOwnedGames/v1/');
  url.searchParams.set('key', apiKey.trim());
  url.searchParams.set('steamid', steamId.trim());
  url.searchParams.set('include_appinfo', '1');
  url.searchParams.set('include_played_free_games', '1');
  url.searchParams.set('format', 'json');

  const response = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!response.ok) {
    throw new Error(`Steam Web API : HTTP ${response.status}`);
  }
  const data = (await response.json()) as OwnedGamesResponse;
  const games = data.response?.games ?? [];
  return games
    .filter((game) => Number.isFinite(game.appid))
    .map((game) => {
      const appid = String(game.appid);
      return {
        externalId: appid,
        name: game.name || `Application ${appid}`,
        playtimeMinutes: game.playtime_forever ?? 0,
        lastPlayed: game.rtime_last_played || null,
        coverUrl: game.img_header_url || steamCoverUrl(appid),
      };
    });
}
