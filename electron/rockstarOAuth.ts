/**
 * Connexion Rockstar dans une fenêtre intégrée : l'utilisateur saisit ses
 * identifiants sur le site officiel, NEXUS ne lit ni ne stocke le mot de passe.
 * Rockstar n'expose pas d'API publique de bibliothèque : cette session sert
 * uniquement à marquer le compte comme connecté, la détection reste locale.
 */
import { session } from 'electron';
import { openOAuthWindow } from './oauthWindow';

export const ROCKSTAR_LOGIN_URL = 'https://www.rockstargames.com/';
export const ROCKSTAR_PARTITION = 'persist:nexus-rockstar';

export interface RockstarSession {
  accountId: string;
  detail: string;
}

async function findSessionCookie(): Promise<string | null> {
  const allCookies = await session.fromPartition(ROCKSTAR_PARTITION).cookies.get({});
  const cookie = allCookies.find(
    (item) =>
      (item.domain ?? '').toLowerCase().includes('rockstargames.com') &&
      /session|auth|token|sid|rstar|user/i.test(item.name),
  );
  return cookie?.name ?? null;
}

/** Ouvre le site Rockstar, ferme la fenêtre dès que la session est détectée, puis la vérifie. */
export async function authorizeRockstarWithBrowser(): Promise<RockstarSession> {
  await openOAuthWindow({
    title: 'Connexion Rockstar',
    url: ROCKSTAR_LOGIN_URL,
    partition: ROCKSTAR_PARTITION,
    resolveOnClose: true,
    onNavigate: async (_target, window) => {
      await new Promise((resolve) => setTimeout(resolve, 800));
      if (await findSessionCookie()) {
        if (!window.isDestroyed()) window.close();
      }
    },
  });

  const accountId = await findSessionCookie();
  if (!accountId) {
    throw new Error('Aucune session Rockstar détectée. Connectez-vous dans la fenêtre puis fermez-la.');
  }
  return {
    accountId,
    detail: 'Session Rockstar conservée localement ; seuls les jeux installés sont détectés (aucune API publique).',
  };
}

/** Supprime la session Rockstar enregistrée par la fenêtre de connexion. */
export async function clearRockstarSession(): Promise<void> {
  await session.fromPartition(ROCKSTAR_PARTITION).clearStorageData();
}
