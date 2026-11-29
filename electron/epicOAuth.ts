/**
 * Connexion Epic via le flux « authorization code » officiel (Epic Account Services).
 * Les identifiants sont ceux de l'application développeur de l'utilisateur :
 * aucun mot de passe Epic n'est manipulé ici.
 *
 * Le serveur local reçoit le code d'autorisation sur une adresse de bouclage.
 * Pensez à déclarer exactement `EPIC_REDIRECT_URI` dans le client du Developer Portal.
 */
import { createHash, randomBytes } from 'node:crypto';
import http from 'node:http';
import { shell } from 'electron';

export const EPIC_REDIRECT_URI = 'http://localhost:47777/callback';
const AUTHORIZE_URL = 'https://www.epicgames.com/id/authorize';
const TOKEN_URL = 'https://api.epicgames.dev/epic/oauth/v2/token';
const SCOPE = 'basic_profile offline_access';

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

function waitForCode(state: string, authorizeUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timeout: NodeJS.Timeout | null = null;
    const server = http.createServer((request, response) => {
      let url: URL;
      try {
        url = new URL(request.url ?? '/', EPIC_REDIRECT_URI);
      } catch {
        response.writeHead(400).end('Requête invalide');
        return;
      }
      if (url.pathname !== '/callback') {
        response.writeHead(404).end('Introuvable');
        return;
      }
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      response.end(
        '<!doctype html><html lang="fr"><meta charset="utf-8"><title>NEXUS — Epic</title>' +
          '<body style="font-family:system-ui;background:#08080d;color:#f4f4f5;display:grid;place-items:center;height:100vh;margin:0">' +
          '<div style="text-align:center"><h1>Connexion Epic terminée</h1><p>Vous pouvez fermer cette fenêtre et revenir sur NEXUS.</p></div>' +
          '</body></html>',
      );
      finish();
      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      if (error) reject(new Error(`Epic OAuth : ${url.searchParams.get('error_description') || error}`));
      else if (!code || url.searchParams.get('state') !== state) reject(new Error('Epic OAuth : réponse de connexion invalide (state).'));
      else resolve(code);
    });

    const finish = () => {
      if (settled) return;
      settled = true;
      if (timeout) clearTimeout(timeout);
      try {
        server.close();
      } catch {
        // Serveur déjà fermé.
      }
    };

    server.once('error', (error) => {
      finish();
      reject(new Error(`Impossible d'ouvrir le port 47777 : ${error.message}`));
    });
    server.listen(47777, '127.0.0.1', () => {
      void shell.openExternal(authorizeUrl).catch((error: unknown) => {
        finish();
        reject(new Error(`Impossible d'ouvrir le navigateur : ${String(error)}`));
      });
    });
    timeout = setTimeout(() => {
      finish();
      reject(new Error('Connexion Epic expirée (5 minutes).'));
    }, 5 * 60 * 1000);
    timeout.unref?.();
  });
}

/** Ouvre le navigateur, attend le code, puis le convertit en jetons. */
export async function authorizeWithBrowser(credentials: EpicOAuthCredentials): Promise<EpicTokens> {
  if (!credentials.clientId.trim() || !credentials.clientSecret.trim()) {
    throw new Error('Renseignez le Client ID et le Client Secret Epic dans les paramètres.');
  }
  const state = toBase64Url(randomBytes(24));
  const verifier = toBase64Url(randomBytes(48));
  const url = buildAuthorizeUrl(credentials.clientId.trim(), state, pkceChallenge(verifier));
  const code = await waitForCode(state, url);
  return exchangeAuthorizationCode(code, verifier, credentials);
}
