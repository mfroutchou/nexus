/**
 * Connexion Microsoft/Xbox via flux OAuth public.
 * Par défaut, utilise le client Microsoft public (pas d'app Azure à créer).
 * Un Client ID Azure personnalisé peut être fourni en option (flux localhost).
 */
import { randomBytes } from 'node:crypto';
import { openOAuthWindow } from './oauthWindow';

export const XBOX_DEFAULT_CLIENT_ID = '00000000402b5328';
export const XBOX_DESKTOP_REDIRECT_URI = 'https://login.live.com/oauth20_desktop.srf';
export const XBOX_REDIRECT_URI = 'http://localhost:47778/callback';
const AUTHORIZE_URL = 'https://login.live.com/oauth20_authorize.srf';
const TOKEN_URL = 'https://login.live.com/oauth20_token.srf';
const SCOPE = 'XboxLive.signin offline_access';

export interface XboxOAuthTokens {
  accessToken: string;
  refreshToken: string;
}

function resolveConfig(clientId?: string): { clientId: string; redirectUri: string } {
  const clean = (clientId ?? '').trim();
  if (clean && clean !== XBOX_DEFAULT_CLIENT_ID) {
    return { clientId: clean, redirectUri: XBOX_REDIRECT_URI };
  }
  return { clientId: XBOX_DEFAULT_CLIENT_ID, redirectUri: XBOX_DESKTOP_REDIRECT_URI };
}

export function buildXboxAuthorizeUrl(clientId: string, state: string, redirectUri = XBOX_REDIRECT_URI): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('approval_prompt', 'auto');
  url.searchParams.set('scope', SCOPE);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('state', state);
  return url.toString();
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

async function postToken(body: Record<string, string>, clientId: string): Promise<XboxOAuthTokens> {
  const params = new URLSearchParams(body);
  params.set('client_id', clientId);
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'User-Agent': 'NEXUS/1.5 (Electron)',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!response.ok || data.error) {
    const detail = data.error_description || data.error || `HTTP ${response.status}`;
    throw new Error(`Microsoft OAuth : ${detail}`);
  }
  if (!data.access_token) throw new Error('Microsoft OAuth : jeton d’accès absent de la réponse.');
  return { accessToken: data.access_token, refreshToken: data.refresh_token || '' };
}

export function exchangeXboxCode(code: string, clientId: string, redirectUri = XBOX_REDIRECT_URI): Promise<XboxOAuthTokens> {
  return postToken(
    { grant_type: 'authorization_code', code, redirect_uri: redirectUri, scope: SCOPE },
    clientId,
  );
}

export function refreshXboxAccessToken(refreshToken: string, clientId: string): Promise<XboxOAuthTokens> {
  const resolved = resolveConfig(clientId);
  return postToken({ grant_type: 'refresh_token', refresh_token: refreshToken, scope: SCOPE }, resolved.clientId);
}

/** Ouvre la connexion Microsoft dans une fenêtre intégrée, intercepte le code, puis l'échange. */
export async function authorizeXboxWithBrowser(clientId?: string): Promise<XboxOAuthTokens> {
  const resolved = resolveConfig(clientId);
  const state = randomBytes(24).toString('base64url');
  const url = buildXboxAuthorizeUrl(resolved.clientId, state, resolved.redirectUri);
  const finalUrl = await openOAuthWindow({
    title: 'Connexion Xbox',
    url,
    redirectUri: resolved.redirectUri,
  });
  const parsed = new URL(finalUrl);
  const error = parsed.searchParams.get('error');
  const code = parsed.searchParams.get('code');
  if (error) throw new Error(`Microsoft OAuth : ${parsed.searchParams.get('error_description') || error}`);
  if (!code || parsed.searchParams.get('state') !== state) {
    throw new Error('Microsoft OAuth : réponse de connexion invalide (state).');
  }
  return exchangeXboxCode(code, resolved.clientId, resolved.redirectUri);
}
