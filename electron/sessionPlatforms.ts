/**
 * Connexions intégrées aux launchers qui n'ont pas d'API publique de bibliothèque.
 * L'utilisateur se connecte sur le site officiel dans une fenêtre Electron :
 * NEXUS ne lit ni ne stocke le mot de passe, seulement la session locale.
 * La détection des jeux reste locale (jeux installés uniquement).
 */
import { session } from 'electron';
import { openOAuthWindow } from './oauthWindow';

export const SESSION_PLATFORM_IDS = ['steam', 'ubisoft', 'ea', 'battlenet'] as const;
export type SessionPlatformId = (typeof SESSION_PLATFORM_IDS)[number];

interface SessionPlatformConfig {
  name: string;
  url: string;
  partition: string;
  domains: string[];
  cookie: RegExp;
}

const CONFIG: Record<SessionPlatformId, SessionPlatformConfig> = {
  steam: {
    name: 'Steam',
    url: 'https://store.steampowered.com/login/',
    partition: 'persist:nexus-steam',
    domains: ['steampowered.com', 'steamcommunity.com'],
    cookie: /steamLoginSecure|steamLogin/i,
  },
  ubisoft: {
    name: 'Ubisoft',
    url: 'https://account.ubisoft.com/en-US/login',
    partition: 'persist:nexus-ubisoft',
    domains: ['ubisoft.com'],
    cookie: /UbiSession|ubi_sid|UbiAuth|auth_token/i,
  },
  ea: {
    name: 'EA',
    url: 'https://www.ea.com/login',
    partition: 'persist:nexus-ea',
    domains: ['ea.com'],
    cookie: /EASFC|ea_session|ORIGIN_SESSION|auth_token/i,
  },
  battlenet: {
    name: 'Battle.net',
    url: 'https://account.battle.net/login',
    partition: 'persist:nexus-battlenet',
    domains: ['battle.net'],
    cookie: /BAY_/i,
  },
};

export function isSessionPlatformId(value: unknown): value is SessionPlatformId {
  return typeof value === 'string' && (SESSION_PLATFORM_IDS as readonly string[]).includes(value);
}

async function findSessionCookie(platform: SessionPlatformId): Promise<string | null> {
  const config = CONFIG[platform];
  const cookies = await session.fromPartition(config.partition).cookies.get({});
  const cookie = cookies.find(
    (item) =>
      config.domains.some((domain) => (item.domain ?? '').toLowerCase().includes(domain)) &&
      config.cookie.test(item.name),
  );
  return cookie?.name ?? null;
}

export interface SessionConnectResult {
  accountId: string;
  detail: string;
}

export async function authorizeSessionPlatform(platform: SessionPlatformId): Promise<SessionConnectResult> {
  const config = CONFIG[platform];
  await openOAuthWindow({
    title: `Connexion ${config.name}`,
    url: config.url,
    partition: config.partition,
    resolveOnClose: true,
    onNavigate: async (_target, window) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      if (await findSessionCookie(platform)) {
        if (!window.isDestroyed()) window.close();
      }
    },
  });

  const accountId = await findSessionCookie(platform);
  if (!accountId) {
    throw new Error(`Aucune session ${config.name} détectée. Connectez-vous dans la fenêtre puis fermez-la.`);
  }
  return {
    accountId,
    detail: `Session ${config.name} conservée localement. La détection reste limitée aux jeux installés (aucune API publique de bibliothèque).`,
  };
}

export async function clearSessionPlatform(platform: SessionPlatformId): Promise<void> {
  await session.fromPartition(CONFIG[platform].partition).clearStorageData();
}
