import { describe, expect, it } from 'vitest';
import { compareVersions, fetchUpdateInfo, parseLatestRelease } from '../electron/updateInfo';

const release = {
  tag_name: 'v1.6.0',
  published_at: '2026-11-30T12:00:00Z',
  body: 'Nouveautés',
  html_url: 'https://github.com/mfroutchou/nexus/releases/tag/v1.6.0',
  assets: [
    { name: 'NEXUS-1.6.0-win32-x64.exe', browser_download_url: 'https://example.test/NEXUS.exe' },
    { name: 'NEXUS-1.6.0-linux-x86_64.AppImage', browser_download_url: 'https://example.test/NEXUS.AppImage' },
  ],
};

describe('mises à jour', () => {
  it('compare les versions numériquement', () => {
    expect(compareVersions('1.6.0', '1.5.1')).toBe(1);
    expect(compareVersions('1.5.1', '1.6.0')).toBe(-1);
    expect(compareVersions('v1.6.0', '1.6.0')).toBe(0);
  });

  it('détecte la release et le binaire Windows', () => {
    const info = parseLatestRelease(release, '1.5.1', 'win32', 'x64');
    expect(info.updateAvailable).toBe(true);
    expect(info.latestVersion).toBe('1.6.0');
    expect(info.assetName).toBe('NEXUS-1.6.0-win32-x64.exe');
    expect(info.canAutoInstall).toBe(true);
    expect(info.releaseUrl).toContain('/releases/tag/v1.6.0');
  });

  it('ne propose pas l’installation automatique sur Linux', () => {
    const info = parseLatestRelease(release, '1.5.1', 'linux', 'x64');
    expect(info.assetName).toBe('NEXUS-1.6.0-linux-x86_64.AppImage');
    expect(info.canAutoInstall).toBe(false);
  });

  it('indique quand la version est déjà à jour', () => {
    expect(parseLatestRelease(release, '1.6.0', 'win32', 'x64').updateAvailable).toBe(false);
  });

  it('vérifie la dernière release quand le dépôt est public', async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () =>
      new Response(JSON.stringify(release), { status: 200, headers: { 'Content-Type': 'application/json' } });
    try {
      const info = await fetchUpdateInfo('1.5.1', 'win32', 'x64');
      expect(info.updateAvailable).toBe(true);
      expect(info.latestVersion).toBe('1.6.0');
      expect(info.unavailableReason ?? null).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
