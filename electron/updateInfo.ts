/** Lecture de la dernière release GitHub et comparaison de versions (sans effet de bord). */
import type { UpdateInfo } from '../shared/types';

const RELEASES_API = 'https://api.github.com/repos/mfroutchou/nexus/releases/latest';
const RELEASES_PAGE = 'https://github.com/mfroutchou/nexus/releases/latest';

/**
 * Le dépôt est privé : l'API et les binaires GitHub exigent une authentification.
 * On n'envoie donc aucune requête anonyme (elle renverrait 404) et on invite
 * l'utilisateur à installer la nouvelle version depuis GitHub après connexion.
 */
const PRIVATE_REPOSITORY = true;
const PRIVATE_REASON =
  'Dépôt GitHub privé : la mise à jour automatique est désactivée. Télécharge la nouvelle version depuis la page des releases après t’être connecté à GitHub, puis installe-la manuellement.';

export function compareVersions(left: string, right: string): number {
  const parts = (value: string) =>
    value
      .replace(/^v/i, '')
      .split(/[.\-+]/)
      .map((part) => Number.parseInt(part, 10) || 0);
  const a = parts(left);
  const b = parts(right);
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const diff = (a[index] ?? 0) - (b[index] ?? 0);
    if (diff !== 0) return diff > 0 ? 1 : -1;
  }
  return 0;
}

interface GithubAsset {
  name?: string;
  browser_download_url?: string;
}

interface GithubRelease {
  tag_name?: string;
  name?: string;
  body?: string;
  published_at?: string;
  html_url?: string;
  assets?: GithubAsset[];
}

function expectedAsset(platform: string, arch: string): RegExp | null {
  if (platform === 'win32' && arch === 'x64') return /win32-x64\.exe$/i;
  if (platform === 'darwin') return /darwin-arm64\.dmg$/i;
  if (platform === 'linux') return /linux-x86_64\.AppImage$/i;
  return null;
}

/** Convertit la réponse GitHub en informations d'update pour la plateforme courante. */
export function parseLatestRelease(payload: unknown, currentVersion: string, platform: string, arch: string): UpdateInfo {
  const release = (payload && typeof payload === 'object' ? payload : {}) as GithubRelease;
  const tagName = release.tag_name || release.name || '';
  const latestVersion = tagName.replace(/^v/i, '') || '0.0.0';
  const pattern = expectedAsset(platform, arch);
  const asset = pattern ? (release.assets || []).find((item) => item.name && pattern.test(item.name)) : undefined;
  const current = currentVersion.replace(/^v/i, '');
  return {
    currentVersion: current,
    latestVersion,
    tagName,
    publishedAt: release.published_at || null,
    notes: release.body || '',
    releaseUrl: release.html_url || RELEASES_PAGE,
    assetName: asset?.name || null,
    assetUrl: asset?.browser_download_url || null,
    canAutoInstall: platform === 'win32' && arch === 'x64' && Boolean(asset?.browser_download_url),
    updateAvailable: compareVersions(latestVersion, current) > 0,
  };
}

export function fetchUpdateInfo(currentVersion: string, platform: string, arch: string): Promise<UpdateInfo> {
  const current = currentVersion.replace(/^v/i, '');
  if (PRIVATE_REPOSITORY) {
    return Promise.resolve({
      currentVersion: current,
      latestVersion: current,
      tagName: '',
      publishedAt: null,
      notes: '',
      releaseUrl: RELEASES_PAGE,
      assetName: null,
      assetUrl: null,
      canAutoInstall: false,
      updateAvailable: false,
      unavailableReason: PRIVATE_REASON,
    });
  }
  return fetch(RELEASES_API, {
    headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'NEXUS/1.6 (Electron)' },
    signal: AbortSignal.timeout(15000),
  }).then(async (response) => {
    if (!response.ok) throw new Error(`GitHub API : HTTP ${response.status}`);
    return parseLatestRelease(await response.json(), current, platform, arch);
  });
}
