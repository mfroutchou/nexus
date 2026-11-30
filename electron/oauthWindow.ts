/** Fenêtre de connexion intégrée : intercepte l'URI de redirection OAuth sans serveur local. */
import { BrowserWindow } from 'electron';

export interface OAuthWindowOptions {
  title: string;
  url: string;
  /** URI exacte à intercepter (origine + chemin), par exemple http://localhost:47777/callback. */
  redirectUri?: string;
  /** Partition Electron pour conserver les cookies (connexions sans code OAuth). */
  partition?: string;
  /** Résoudre automatiquement quand l'utilisateur ferme la fenêtre (connexion manuelle). */
  resolveOnClose?: boolean;
  /** Hook aprèsnavigation, utilisé pour détecter une session Rockstar. */
  onNavigate?: (target: string, window: BrowserWindow) => void | Promise<void>;
  timeoutMs?: number;
}

/** Ouvre la page de connexion et renvoie l'URL finale (code OAuth ou fermeture manuelle). */
export function openOAuthWindow(options: OAuthWindowOptions): Promise<string> {
  return new Promise((resolve, reject) => {
    const window = new BrowserWindow({
      width: 980,
      height: 720,
      title: options.title,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        ...(options.partition ? { partition: options.partition } : {}),
      },
    });
    let settled = false;
    let timer: NodeJS.Timeout | null = null;
    let expected: URL | null = null;
    try {
      if (options.redirectUri) expected = new URL(options.redirectUri);
    } catch {
      // URI invalide : la fenêtre restera ouverte jusqu'à expiration.
    }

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

    const inspect = (target: string, prevent?: () => void): boolean => {
      if (!expected) return false;
      try {
        const parsed = new URL(target);
        if (parsed.origin !== expected.origin || parsed.pathname !== expected.pathname) return false;
        prevent?.();
        finish(() => resolve(target));
        return true;
      } catch {
        return false;
      }
    };

    window.webContents.on('will-navigate', (event, target) => {
      inspect(target, () => event.preventDefault());
    });
    window.webContents.on('will-redirect', (event, target) => {
      inspect(target, () => event.preventDefault());
    });
    window.webContents.on('did-navigate', (_event, target) => {
      inspect(target);
      void options.onNavigate?.(target, window);
    });
    window.once('closed', () => {
      if (options.resolveOnClose) finish(() => resolve(''));
      else finish(() => reject(new Error(`Fenêtre de connexion ${options.title} fermée.`)));
    });
    timer = setTimeout(
      () => finish(() => reject(new Error(`Connexion ${options.title} expirée (5 minutes).`))),
      options.timeoutMs ?? 5 * 60 * 1000,
    );
    timer.unref?.();

    void window.loadURL(options.url).catch((error: unknown) => {
      finish(() => reject(new Error(`Impossible d'ouvrir ${options.title} : ${String(error)}`)));
    });
  });
}
