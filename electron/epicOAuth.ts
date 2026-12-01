/**
 * Connexion Epic via le flux « authorization code » officiel (Epic Account Services).
 * Les identifiants sont ceux de l'application développeur de l'utilisateur :
 * aucun mot de passe Epic n'est manipulé ici.
 *
 * La fenêtre intégrée intercepte l'URI de redirection : aucun serveur local ni
 * copie de code manuelle. Pensez à déclarer exactement `EPIC_REDIRECT_URI` dans
 * le client du Developer Portal.
 */
import { createHash, randomBytes } from 'node:crypto';
import { openOAuthWindow } from './oauthWindow';

export const EPIC_REDIRECT_URI = 'http://localhost:47777/callback';
const AUTHORIZE_URL = 'https://www.epicgames.com/id/authorize';
const TOKEN_URL = 'https://api.epicgames.dev/epic/oauth/v2/token';
const SCOPE = 'basic_profile offline_access';
/** Client public Legendary/Heroic, utilisé pour la connexion simplifiée sans config développeur. */
export const EPIC_DEFAULT_CLIENT_ID = '34a02cf8f4414e29b15921876da36f9a';
export const EPIC_DEFAULT_CLIENT_SECRET = 'daafbccc737745039dffe53d94fc76cf';

export interface EpicTokens {
  accessToken: string;
  refreshToken: string;
  accountId: string;
}

export interface EpicOAuthCredentials {
  clientId: string;
  clientSecret: string;
  deploymentId?: string;
}

function toBase64Url(value: Buffer | string): string {
  return Buffer.from(value)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

/** Challenge PKCE S256, testable sans réseau. */
export function pkceChallenge(verifier: string): string {
  return toBase64Url(createHash('sha256').update(verifier).digest());
}

export function buildAuthorizeUrl(clientId: string, state: string, challenge: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', SCOPE);
  url.searchParams.set('redirect_uri', EPIC_REDIRECT_URI);
  url.searchParams.set('state', state);
  url.searchParams.set('code_challenge', challenge);
  url.searchParams.set('code_challenge_method', 'S256');
  return url.toString();
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  account_id?: string;
  error?: string;
  error_description?: string;
  errorCode?: string;
  errorMessage?: string;
}

async function postToken(body: Record<string, string>, credentials: EpicOAuthCredentials): Promise<EpicTokens> {
  const basic = Buffer.from(`${credentials.clientId}:${credentials.clientSecret}`).toString('base64');
  const params = new URLSearchParams(body);
  if (credentials.deploymentId?.trim()) params.set('deployment_id', credentials.deploymentId.trim());

  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${basic}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': 'NEXUS/1.2 (Electron)',
      Accept: 'application/json',
    },
    body: params.toString(),
    signal: AbortSignal.timeout(20000),
  });
  const data = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!response.ok || data.error || data.errorCode) {
    const detail = data.error_description || data.errorMessage || data.error || data.errorCode || `HTTP ${response.status}`;
    throw new Error(`Epic OAuth : ${detail}`);
  }
  if (!data.access_token) throw new Error('Epic OAuth : jeton d’accès absent de la réponse.');
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    accountId: data.account_id || '',
  };
}

/** Échange le code reçu en jetons d'accès et de rafraîchissement. */
export function exchangeAuthorizationCode(
  code: string,
  verifier: string,
  credentials: EpicOAuthCredentials,
): Promise<EpicTokens> {
  return postToken(
    {
      grant_type: 'authorization_code',
      code,
      redirect_uri: EPIC_REDIRECT_URI,
      code_verifier: verifier,
      scope: SCOPE,
    },
    credentials,
  );
}

/** Renouvelle un jeton d'accès à partir du refresh token chiffré en local. */
export function refreshEpicAccessToken(
  refreshToken: string,
  credentials: EpicOAuthCredentials,
): Promise<EpicTokens> {
  return postToken(
    {
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      scope: SCOPE,
    },
    credentials,
  );
}

async function authorizeWithDefaultClient(): Promise<EpicTokens> {
  const credentials: EpicOAuthCredentials = {
    clientId: EPIC_DEFAULT_CLIENT_ID,
    clientSecret: EPIC_DEFAULT_CLIENT_SECRET,
  };
  const redirectApi = `https://www.epicgames.com/id/api/redirect?clientId=${EPIC_DEFAULT_CLIENT_ID}&responseType=code`;
  let code: string | null = null;

  await openOAuthWindow({
    title: 'Connexion Epic',
    url: `https://www.epicgames.com/id/login?redirectUrl=${encodeURIComponent(redirectApi)}`,
    resolveOnClose: true,
    onNavigate: async (target, window) => {
      if (!target.startsWith('https://www.epicgames.com/id/api/redirect')) return;
      try {
        const text = await window.webContents.executeJavaScript(
          '(() => { try { return document.body?.innerText || ""; } catch { return ""; } })()',
        );
        const parsed = JSON.parse(String(text)) as { authorizationCode?: string; code?: string };
        const found = parsed.authorizationCode || parsed.code;
        if (found && !window.isDestroyed()) {
          code = found;
          window.close();
        }
      } catch {
        // Page pas encore prête ou format inattendu.
      }
    },
  });

  if (!code) {
    throw new Error('Connexion Epic annulée ou code non reçu. Réessaie la connexion dans la fenêtre.');
  }
  return postToken(
    { grant_type: 'authorization_code', code, token_type: 'eg1' },
    credentials,
  );
}

/** Ouvre la connexion Epic dans une fenêtre intégrée, intercepte le code, puis l'échange contre des jetons. */
export async function authorizeWithBrowser(credentials: EpicOAuthCredentials): Promise<EpicTokens> {
  const clientId = credentials.clientId.trim();
  const clientSecret = credentials.clientSecret.trim();
  if (!clientId || !clientSecret) {
    return authorizeWithDefaultClient();
  }
  const clean = { ...credentials, clientId, clientSecret };
  const state = toBase64Url(randomBytes(24));
  const verifier = toBase64Url(randomBytes(48));
  const url = buildAuthorizeUrl(clientId, state, pkceChallenge(verifier));
  const finalUrl = await openOAuthWindow({ title: 'Connexion Epic', url, redirectUri: EPIC_REDIRECT_URI });
  const parsed = new URL(finalUrl);
  const error = parsed.searchParams.get('error');
  const code = parsed.searchParams.get('code');
  if (error) throw new Error(`Epic OAuth : ${parsed.searchParams.get('error_description') || error}`);
  if (!code || parsed.searchParams.get('state') !== state) {
    throw new Error('Epic OAuth : réponse de connexion invalide (state).');
  }
  return exchangeAuthorizationCode(code, verifier, clean);
}
