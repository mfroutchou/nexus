/** Bibliothèque Xbox (titres du compte), via les jetons Xbox Live obtenus par OAuth Microsoft. */
import type { GameUpsert } from './database';
import { isLikelyGameName } from './gameFilter';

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
  const entries = (claims.DisplayClaims as Record<string, unknown> | undefined)?.xui ?? claims.xui;
  const first = Array.isArray(entries) && entries.length > 0 && typeof entries[0] === 'object' && entries[0]
    ? (entries[0] as Record<string, unknown>)
    : {};
  return {
    xuid: typeof first.xid === 'string' ? first.xid : typeof first.xuid === 'string' ? first.xuid : '',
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
  windowsPhoneProductId?: string;
  bingId?: string;
  isBundle?: boolean;
  displayImage?: string;
  images?: Array<{ type?: string; url?: string }>;
  detail?: { shortDescription?: string; description?: string };
  titleHistory?: { visible?: boolean };
}

interface XboxGame extends GameUpsert {
  catalogId?: string;
}

const COVER_PRIORITY = ['boxart', 'poster', 'logo', 'brandedkeyart', 'titledheroart', 'superheroart', 'featurepromotionalsquareart', 'tile'];
const SYSTEM_TITLE = /^(xbox|microsoft store|game pass|gaming services|game bar|xbox app|system app)/i;

function httpsUrl(raw: string | undefined | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value) return null;
  if (value.startsWith('//')) return `https:${value}`;
  if (value.startsWith('http://')) return `https://${value.slice(7)}`;
  return value;
}

function pickCover(title: XboxTitle): string | null {
  const images = title.images || [];
  for (const kind of COVER_PRIORITY) {
    const found = images.find((image) => (image.type || '').toLowerCase() === kind && image.url);
    if (found) return httpsUrl(found.url);
  }
  // Certains titres n'ont que `displayImage` (souvent la jaquette ou le logo).
  const displayed = httpsUrl(title.displayImage);
  if (displayed) return displayed;
  const other = images.find((image) => image.url && !/screenshot/i.test(image.type || ''));
  return other ? httpsUrl(other.url) : null;
}

/** Analyse la réponse TitleHub : uniquement les jeux, avec une vraie jaquette quand elle existe. */
export function parseXboxTitles(payload: unknown): XboxGame[] {
  if (!payload || typeof payload !== 'object') return [];
  const titles = (payload as { titles?: unknown }).titles;
  if (!Array.isArray(titles)) return [];
  const games: XboxGame[] = [];
  for (const item of titles) {
    if (!item || typeof item !== 'object') continue;
    const title = item as XboxTitle;
    // On écarte explicitement les applications, DLC, bundles et titres masqués.
    if (!title.name || String(title.type || '').toLowerCase() !== 'game') continue;
    if (!isLikelyGameName(title.name)) continue;
    if (SYSTEM_TITLE.test(title.name.trim())) continue;
    if (title.isBundle || title.titleHistory?.visible === false) continue;
    const catalogId = title.windowsPhoneProductId || title.bingId || undefined;
    const id = title.titleId || title.pfn || title.serviceConfigId || catalogId || title.name;
    games.push({
      externalId: `xbox-lib-${id}`,
      platform: 'xbox',
      name: title.name,
      description: title.detail?.shortDescription || title.detail?.description || null,
      coverUrl: pickCover(title),
      isInstalled: false,
      catalogId,
    });
  }
  return games;
}

interface CatalogProduct {
  ProductId?: string;
  LocalizedProperties?: Array<{
    ProductTitle?: string;
    Images?: Array<{ ImagePurpose?: string; Uri?: string }>;
  }>;
}

/** Jaquettes du catalogue Microsoft, utilisées quand TitleHub ne fournit rien. */
export function parseDisplayCatalog(payload: unknown): Map<string, string> {
  const result = new Map<string, string>();
  if (!payload || typeof payload !== 'object') return result;
  const products = (payload as { Products?: unknown }).Products;
  if (!Array.isArray(products)) return result;
  for (const item of products) {
    if (!item || typeof item !== 'object') continue;
    const product = item as CatalogProduct;
    if (!product.ProductId) continue;
    const localized = product.LocalizedProperties?.[0];
    const images = localized?.Images || [];
    const ordered = [...images].sort((left, right) => {
      const rank = (purpose: string) => {
        const value = purpose.toLowerCase();
        return COVER_PRIORITY.indexOf(value) === -1 ? 99 : COVER_PRIORITY.indexOf(value);
      };
      return rank(left.ImagePurpose || '') - rank(right.ImagePurpose || '');
    });
    const cover = httpsUrl(ordered.find((image) => image.Uri)?.Uri);
    if (cover) result.set(product.ProductId, cover);
  }
  return result;
}

async function enrichCovers(games: XboxGame[]): Promise<void> {
  const missing = games.filter((game) => !game.coverUrl && game.catalogId);
  for (let index = 0; index < missing.length; index += 20) {
    const batch = missing.slice(index, index + 20);
    const url = new URL('https://displaycatalog.mp.microsoft.com/v7.0/products');
    url.searchParams.set('bigIds', batch.map((game) => game.catalogId!).join(','));
    url.searchParams.set('market', 'US');
    url.searchParams.set('languages', 'en-US');
    try {
      const response = await fetch(url.toString(), {
        headers: { Accept: 'application/json', 'User-Agent': 'NEXUS/1.5 (Electron)' },
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) continue;
      const covers = parseDisplayCatalog(await response.json());
      for (const game of batch) {
        const cover = covers.get(game.catalogId!);
        if (cover) game.coverUrl = cover;
      }
    } catch {
      // Catalogue indisponible : on garde la jaquette TitleHub si elle existe.
    }
  }
}

function authorizationHeader(chain: XboxTokenChain): string {
  if (!chain.uhs || !chain.xstsToken) {
    throw new Error('Xbox Live : jeton XSTS incomplet (uhs manquant). Reconnecte-toi à Xbox.');
  }
  return `XBL3.0 x=${chain.uhs};${chain.xstsToken}`;
}

/** Récupère les titres possédés. Utilise le XUID des claims, puis profile, puis users/me. */
export async function fetchXboxLibrary(chain: XboxTokenChain): Promise<GameUpsert[]> {
  let xuid = chain.xuid;
  if (!xuid) {
    try {
      const response = await fetch(`${PROFILE_URL}?settings=Gamertag`, {
        headers: {
          Authorization: authorizationHeader(chain),
          Accept: 'application/json',
          'x-xbl-contract-version': '2',
          'User-Agent': 'NEXUS/1.5 (Electron)',
        },
        signal: AbortSignal.timeout(20000),
      });
      if (response.ok) {
        const profile = (await response.json()) as { profileUsers?: Array<{ id?: string }> };
        xuid = profile.profileUsers?.[0]?.id || '';
      }
    } catch {
      // On tentera users/me ci-dessous.
    }
  }

  const userPath = xuid ? `users/xuid(${xuid})` : 'users/me';
  const url = new URL(`${TITLEHUB_URL}/${userPath}/titles/titlehistory/decoration/detail,image,scid`);
  url.searchParams.set('maxItems', '1000');
  const response = await fetch(url.toString(), {
    headers: {
      Authorization: authorizationHeader(chain),
      Accept: 'application/json',
      'x-xbl-contract-version': '2',
      'x-xbl-client-name': 'XboxApp',
      'x-xbl-client-type': 'UWA',
      'x-xbl-client-version': '39.39.22001.0',
      'User-Agent': 'NEXUS/1.5 (Electron)',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (response.status === 401) throw new Error('Xbox Live : jeton expiré ou compte non autorisé. Reconnecte-toi à Xbox. Si ça persiste, vérifie que ton compte Microsoft a bien un profil Xbox/Gamertag sur xbox.com.');
  if (!response.ok) throw new Error(`Xbox Live : TitleHub HTTP ${response.status} (XUID ${xuid || 'me'}).`);
  const games = parseXboxTitles(await response.json());
  await enrichCovers(games);
  return games;
}
