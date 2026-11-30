/**
 * Registre des adaptateurs de plateformes.
 * Steam est opérationnel en V1 ; les autres plateformes sont déclarées ici
 * avec le contrat d'intégration, prêtes à être branchées sans toucher au reste
 * de l'application (UI, base de données, synchronisation, launcher).
 */
import type { GameUpsert } from './database';
import type { PlatformId, PlatformStatus } from '../shared/types';
import { findSteamPath, scanSteamGames } from './steam';

export interface PlatformAdapter {
  id: PlatformId;
  name: string;
  status: 'active' | 'available' | 'planned';
  detail: string;
  supportsLocalScan: boolean;
  supportsApi: boolean;
  scan?: () => Promise<GameUpsert[]>;
}

const adapters = new Map<PlatformId, PlatformAdapter>();

export function registerAdapter(adapter: PlatformAdapter): void {
  adapters.set(adapter.id, adapter);
}

export function getAdapters(): PlatformAdapter[] {
  return [...adapters.values()];
}

export function createSteamAdapter(steamPathOverride: string, sessionConnected = false): PlatformAdapter {
  return {
    id: 'steam',
    name: 'Steam',
    status: findSteamPath(steamPathOverride) || sessionConnected ? 'active' : 'available',
    detail: sessionConnected
      ? 'Détection locale + session Steam intégrée'
      : 'Détection locale des bibliothèques et manifests Steam',
    supportsLocalScan: true,
    supportsApi: true,
    scan: async () => {
      const root = findSteamPath(steamPathOverride);
      if (!root) return [];
      return scanSteamGames(root).map((game) => ({
        externalId: game.externalId,
        platform: 'steam' as const,
        name: game.name,
        installPath: game.installPath,
        sizeBytes: game.sizeBytes,
        isInstalled: true,
        lastPlayed: game.lastPlayed,
        coverUrl: game.coverUrl,
      }));
    },
  };
}

export type PlatformConnections = Partial<Record<PlatformId, boolean>>;

/** Déclaration des futures intégrations : il suffit d'implémenter `scan`. */
export function registerDefaultAdapters(steamPathOverride: string, connections: PlatformConnections = {}): void {
  const connected = (id: PlatformId) => Boolean(connections[id]);
  registerAdapter(createSteamAdapter(steamPathOverride, connected('steam')));
  const planned: Array<Omit<PlatformAdapter, 'scan'>> = [
    {
      id: 'epic',
      name: 'Epic Games Store',
      detail: connected('epic')
        ? 'Manifests locaux + bibliothèque Epic en ligne'
        : 'Manifests locaux (connexion Epic optionnelle)',
      status: connected('epic') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: true,
    },
    {
      id: 'ubisoft',
      name: 'Ubisoft Connect',
      detail: connected('ubisoft')
        ? 'Session Ubisoft + détection locale (aucune API publique de bibliothèque)'
        : 'Détection locale via le registre Windows',
      status: connected('ubisoft') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: false,
    },
    {
      id: 'rockstar',
      name: 'Rockstar Games Launcher',
      detail: connected('rockstar')
        ? 'Session Rockstar + détection locale (aucune API publique de bibliothèque)'
        : 'Détection locale (registre et dossiers Windows)',
      status: connected('rockstar') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: false,
    },
    {
      id: 'ea',
      name: 'EA App',
      detail: connected('ea')
        ? 'Session EA + détection locale (aucune API publique de bibliothèque)'
        : 'Détection locale via le registre Windows',
      status: connected('ea') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: false,
    },
    {
      id: 'battlenet',
      name: 'Battle.net',
      detail: connected('battlenet')
        ? 'Session Battle.net + détection locale (aucune API publique de bibliothèque)'
        : 'Détection locale via le registre Windows',
      status: connected('battlenet') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: false,
    },
    {
      id: 'gog',
      name: 'GOG Galaxy',
      detail: connected('gog') ? 'Détection locale + bibliothèque GOG en ligne' : 'Détection locale (connexion GOG optionnelle)',
      status: connected('gog') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: true,
    },
    {
      id: 'xbox',
      name: 'Xbox / Microsoft Store',
      detail: connected('xbox') ? 'Paquets Appx + bibliothèque Xbox en ligne' : 'Paquets Appx (connexion Xbox optionnelle)',
      status: connected('xbox') ? 'active' : 'available',
      supportsLocalScan: true,
      supportsApi: true,
    },
  ];
  for (const adapter of planned) registerAdapter(adapter);
}

export function platformStatuses(
  counts: Map<PlatformId, { total: number; installed: number }>,
): PlatformStatus[] {
  return getAdapters().map((adapter) => {
    const count = counts.get(adapter.id) ?? { total: 0, installed: 0 };
    return {
      id: adapter.id,
      name: adapter.name,
      status: count.total > 0 ? 'active' : adapter.status,
      detail: adapter.detail,
      gameCount: count.total,
      installedCount: count.installed,
    };
  });
}
