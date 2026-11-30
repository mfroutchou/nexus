/** Bibliothèque Xbox (titres du compte), via les jetons Xbox Live obtenus par OAuth Microsoft. */
import type { GameUpsert } from './database';

const USER_AUTH_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const TITLEHUB_URL = 'https://titlehub.xboxlive.com';
const PROFILE_URL = 'https://profile.xboxlive.com/users/me/profile/settings';

interface XblTokenResponse {
  Token?: string;
  error_code?: number;
  message?: string;
}

export interface XboxTokenChain {
  userToken: string;
  xstsToken: string;
  xuid: string;
  uhs: string;
}

function claimsFromJwt(token: string): Record<string, unknown> {
  const part = token.split('.')[1];
  if (!part) return {};
  try {
    return JSON.parse(Buffer.from(part, 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Extrait XUID et user hash des « DisplayClaims » du jeton XSTS. */
export function parseXboxTokenClaims(xstsToken: string): { xuid: string; uhs: string } {
  const claims = claimsFromJwt(xstsToken);
  const entries = claims.xui;
  const first = Array.isArray(entries) && entries.length > 0 && typeof entries[0] === 'object' && entries[0]
    ? (entries[0] as Record<string, unknown>)
    : {};
  return {
    xuid: typeof first.xid === 'string' ? first.xid : '',
    uhs: typeof first.uhs === 'string' ? first.uhs : '',
  };
}

async function postJson(url: string, payload: unknown, contractVersion = '1'): Promise<XblTokenResponse> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      Accept: 'application/json',
      'x-xbl-contract-version': contractVersion,
      'User-Agent': 'NEXUS/1.5 (Electron)',
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await response.json().catch(() => ({}))) as XblTokenResponse;
  if (!response.ok || !data.Token) {
    throw new Error(`Xbox Live : ${data.message || data.error_code || `HTTP ${response.status}`}`);
  }
  return data;
}

/** Échange le jeton d'accès Microsoft contre un jeton utilisateur puis un jeton XSTS. */
export async function buildXboxTokenChain(accessToken: string): Promise<XboxTokenChain> {
  const user = await postJson(USER_AUTH_URL, {
    RelyingParty: 'http://auth.xboxlive.com',
    TokenType: 'JWT',
    Properties: {
      AuthMethod: 'RPS',
      SiteName: 'user.auth.xboxlive.com',
      RpsTicket: `d=${accessToken}`,
    },
  });
  const xsts = await postJson(XSTS_URL, {
    RelyingParty: 'http://xboxlive.com',
    TokenType: 'JWT',
    Properties: { UserTokens: [user.Token], SandboxId: 'RETAIL' },
  });
  const claims = parseXboxTokenClaims(xsts.Token || '');
  return {
    userToken: user.Token || '',
    xstsToken: xsts.Token || '',
    xuid: claims.xuid,
    uhs: claims.uhs,
  };
}

interface XboxTitle {
  name?: string;
  type?: string;
  titleId?: string;
  pfn?: string;
  serviceConfigId?: string;
  images?: Array<{ type?: string; url?: string }>;
}

/** Analyse la réponse TitleHub en jeux NEXUS. */
export function parseXboxTitles(payload: unknown): GameUpsert[] {
  if (!payload || typeof payload !== 'object') return [];
  const titles = (payload as { titles?: unknown }).titles;
  if (!Array.isArray(titles)) return [];
  const games: GameUpsert[] = [];
  for (const item of titles) {
    if (!item || typeof item !== 'object') continue;
    const title = item as XboxTitle;
    if (!title.name || (title.type && title.type !== 'Game')) continue;
    const id = title.pfn || title.titleId || title.serviceConfigId || title.name;
    const image = (title.images || []).find((candidate) => {
      const kind = (candidate.type || '').toLowerCase();
      return kind === 'boxart' || kind === 'poster' || kind === 'tile';
    });
    const coverUrl = image?.url || title.images?.[0]?.url || null;
    games.push({
      externalId: `xbox-lib-${id}`,
      platform: 'xbox',
      name: title.name,
      description: null,
      coverUrl: coverUrl?.startsWith('//') ? `https:${coverUrl}` : coverUrl,
      isInstalled: false,
    });
  }
  return games;
}

function authorizationHeader(chain: XboxTokenChain): string {
  return chain.uhs ? `XBL3.0 x=${chain.uhs};${chain.xstsToken}` : `XBL3.0 x=${chain.xstsToken}`;
}

/** Récupère les titres possédés. Le XUID des claims suffit généralement. */
export async function fetchXboxLibrary(chain: XboxTokenChain): Promise<GameUpsert[]> {
  let xuid = chain.xuid;
  if (!xuid) {
    const response = await fetch(`${PROFILE_URL}?settings=Gamertag`, {
      headers: {
        Authorization: authorizationHeader(chain),
        Accept: 'application/json',
        'x-xbl-contract-version': '2',
        'User-Agent': 'NEXUS/1.5 (Electron)',
      },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Xbox Live : impossible d'obtenir le XUID (HTTP ${response.status}).`);
    const profile = (await response.json()) as { profileUsers?: Array<{ id?: string }> };
    xuid = profile.profileUsers?.[0]?.id || '';
  }
  if (!xuid) throw new Error('Xbox Live : XUID introuvable dans le jeton.');

  const url = new URL(`${TITLEHUB_URL}/users/xuid(${xuid})/titles/titlehistory/decoration/detail,image,scid`);
  url.searchParams.set('maxItems', '1000');
  const response = await fetch(url.toString(), {
    headers: {
      Authorization: authorizationHeader(chain),
      Accept: 'application/json',
      'x-xbl-contract-version': '2',
      'User-Agent': 'NEXUS/1.5 (Electron)',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401) throw new Error('Xbox Live : jeton expiré ou compte non autorisé (reconnecte-toi).');
  if (!response.ok) throw new Error(`Xbox Live : TitleHub HTTP ${response.status}.`);
  return parseXboxTitles(await response.json());
}
