/**
 * Connexion Microsoft/Xbox via le flux « authorization code » public (client Azure).
 * Aucun secret ni mot de passe n'est manipulé : l'utilisateur fournit uniquement
 * l'ID d'application (client ID) enregistrée avec la redirection locale ci-dessous.
 */
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import { shell } from 'electron';

export const XBOX_REDIRECT_URI = 'http://localhost:47778/callback';
const AUTHORIZE_URL = 'https://login.live.com/oauth20_authorize.srf';
const TOKEN_URL = 'https://login.live.com/oauth20_token.srf';
const SCOPE = 'XboxLive.signin offline_access';

export interface XboxOAuthTokens {
  accessToken: string;
  refreshToken: string;
}

export function buildXboxAuthorizeUrl(clientId: string, state: string): string {
  const url = new URL(AUTHORIZE_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('approval_prompt', 'auto');
  url.searchParams.set('scope', SCOPE);
  url.searchParams.set('redirect_uri', XBOX_REDIRECT_URI);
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

export function exchangeXboxCode(code: string, clientId: string): Promise<XboxOAuthTokens> {
  return postToken(
    { grant_type: 'authorization_code', code, redirect_uri: XBOX_REDIRECT_URI, scope: SCOPE },
    clientId,
  );
}

export function refreshXboxAccessToken(refreshToken: string, clientId: string): Promise<XboxOAuthTokens> {
  return postToken({ grant_type: 'refresh_token', refresh_token: refreshToken, scope: SCOPE }, clientId);
}

function waitForCode(state: string, authorizeUrl: string): Promise<string> {
  return new Promise((resolve, reject) => {
    let settled = false;
    let timeout: NodeJS.Timeout | null = null;
    const server = http.createServer((request, response) => {
      let url: URL;
      try {
        url = new URL(request.url ?? '/', XBOX_REDIRECT_URI);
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
        '<!doctype html><html lang="fr"><meta charset="utf-8"><title>NEXUS — Xbox</title>' +
          '<body style="font-family:system-ui;background:#08080d;color:#f4f4f5;display:grid;place-items:center;height:100vh;margin:0">' +
          '<div style="text-align:center"><h1>Connexion Xbox terminée</h1><p>Vous pouvez fermer cette fenêtre et revenir sur NEXUS.</p></div>' +
          '</body></html>',
      );
      finish();
      const error = url.searchParams.get('error');
      const code = url.searchParams.get('code');
      if (error) reject(new Error(`Microsoft OAuth : ${url.searchParams.get('error_description') || error}`));
      else if (!code || url.searchParams.get('state') !== state) reject(new Error('Microsoft OAuth : réponse de connexion invalide (state).'));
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
      reject(new Error(`Impossible d'ouvrir le port 47778 : ${error.message}`));
    });
    server.listen(47778, '127.0.0.1', () => {
      void shell.openExternal(authorizeUrl).catch((error: unknown) => {
        finish();
        reject(new Error(`Impossible d'ouvrir le navigateur : ${String(error)}`));
      });
    });
    timeout = setTimeout(() => {
      finish();
      reject(new Error('Connexion Xbox expirée (5 minutes).'));
    }, 5 * 60 * 1000);
    timeout.unref?.();
  });
}

/** Ouvre le navigateur Microsoft, attend le code, puis le convertit en jetons. */
export async function authorizeXboxWithBrowser(clientId: string): Promise<XboxOAuthTokens> {
  const cleanId = clientId.trim();
  if (!cleanId) throw new Error('Renseignez le Client ID de votre application Azure dans les paramètres.');
  const state = randomBytes(24).toString('base64url');
  const url = buildXboxAuthorizeUrl(cleanId, state);
  const code = await waitForCode(state, url);
  return exchangeXboxCode(code, cleanId);
}
