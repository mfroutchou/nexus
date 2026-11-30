/**
 * Connexion GOG via le flux OAuth de Galaxy. Les identifiants publics du client
 * Galaxy sont documentés par les API non officielles de GOG ; aucun mot de passe
 * n'est manipulé par NEXUS (la connexion se fait dans une fenêtre Electron).
 */
import { BrowserWindow } from 'electron';

const GOG_CLIENT_ID = '46899977096215655';
const GOG_CLIENT_SECRET = '9d85c43b1482497dbbce61f6e4aa173a433796eeae2ca8c5f6129f2dc4de46d9';
const GOG_REDIRECT_URI = 'https://embed.gog.com/on_login_success?origin=client';
const AUTH_URL = 'https://auth.gog.com/auth';
const TOKEN_URL = 'https://auth.gog.com/token';

export interface GogTokens {
  accessToken: string;
  refreshToken: string;
  userId: string;
}

export function buildGogAuthUrl(): string {
  const url = new URL(AUTH_URL);
  url.searchParams.set('client_id', GOG_CLIENT_ID);
  url.searchParams.set('redirect_uri', GOG_REDIRECT_URI);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('layout', 'galaxy');
  return url.toString();
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  user_id?: string;
  error?: string;
  error_description?: string;
  errorCode?: string;
  errorMessage?: string;
}

async function requestToken(params: Record<string, string>): Promise<GogTokens> {
  const url = new URL(TOKEN_URL);
  url.searchParams.set('client_id', GOG_CLIENT_ID);
  url.searchParams.set('client_secret', GOG_CLIENT_SECRET);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);

  const response = await fetch(url.toString(), {
    headers: { Accept: 'application/json', 'User-Agent': 'NEXUS/1.4 (Electron)' },
    signal: AbortSignal.timeout(20000),
  });
  const data = (await response.json().catch(() => ({}))) as TokenResponse;
  if (!response.ok || data.error || data.errorCode) {
    const detail = data.error_description || data.errorMessage || data.error || data.errorCode || `HTTP ${response.status}`;
    throw new Error(`GOG OAuth : ${detail}`);
  }
  if (!data.access_token) throw new Error('GOG OAuth : jeton d’accès absent de la réponse.');
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    userId: String(data.user_id || ''),
  };
}

export function exchangeGogCode(code: string): Promise<GogTokens> {
  return requestToken({
    grant_type: 'authorization_code',
    code,
    redirect_uri: GOG_REDIRECT_URI,
  });
}

export function refreshGogToken(refreshToken: string): Promise<GogTokens> {
  return requestToken({ grant_type: 'refresh_token', refresh_token: refreshToken });
}

/** Ouvre la page de connexion GOG et intercepte le code sur la redirection Galaxy. */
export function authorizeGogWithBrowser(): Promise<string> {
  return new Promise((resolve, reject) => {
    const window = new BrowserWindow({
      width: 980,
      height: 720,
      title: 'Connexion GOG',
      webPreferences: { nodeIntegration: false, contextIsolation: true },
    });
    let settled = false;
    let timer: NodeJS.Timeout | null = null;

    const cleanup = () => {
      if (timer) clearTimeout(timer);
      if (!window.isDestroyed()) window.destroy();
    };
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      cleanup();
      callback();
    };
    const inspect = (target: string) => {
      try {
        const parsed = new URL(target);
        if (parsed.hostname !== 'embed.gog.com' || parsed.pathname !== '/on_login_success') return;
        const code = parsed.searchParams.get('code');
        if (code) finish(() => resolve(code));
        else finish(() => reject(new Error('GOG n’a pas renvoyé de code d’autorisation.')));
      } catch {
        // URL non analysable : on continue d'attendre.
      }
    };

    window.webContents.on('will-navigate', (_event, target) => inspect(target));
    window.webContents.on('did-navigate', (_event, target) => inspect(target));
    window.once('closed', () => finish(() => reject(new Error('Fenêtre de connexion GOG fermée.'))));
    timer = setTimeout(() => finish(() => reject(new Error('Connexion GOG expirée (5 minutes).'))), 5 * 60 * 1000);
    timer.unref?.();

    void window.loadURL(buildGogAuthUrl()).catch((error: unknown) => {
      finish(() => reject(new Error(`Impossible d'ouvrir GOG : ${String(error)}`)));
    });
  });
}
