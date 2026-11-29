import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { parseEpicLibraryResponse } from '../electron/epicApi';
import { buildAuthorizeUrl, EPIC_REDIRECT_URI, pkceChallenge } from '../electron/epicOAuth';

describe('bibliothèque Epic', () => {
  it('convertit les enregistrements en jeux avec la meilleure jaquette', () => {
    const games = parseEpicLibraryResponse({
      records: [
        {
          namespace: 'oep',
          itemId: 'game-1',
          metadata: {
            title: 'Mon jeu Epic',
            description: 'Un jeu possédé',
            keyImages: [
              { type: 'Thumbnail', url: 'https://cdn.test/small.jpg' },
              { type: 'DieselStoreFrontWide', url: 'https://cdn.test/wide.jpg' },
            ],
          },
        },
        { namespace: 'oep', itemId: 'no-metadata', title: 'Sans jaquette' },
        { namespace: 'oep' },
      ],
      responseMetadata: { nextCursor: null },
    });

    expect(games).toHaveLength(2);
    expect(games[0]).toMatchObject({
      externalId: 'epic-lib-oep:game-1',
      platform: 'epic',
      name: 'Mon jeu Epic',
      coverUrl: 'https://cdn.test/wide.jpg',
      isInstalled: false,
    });
    expect(games[1].coverUrl).toBeNull();
  });

  it('ignore une réponse invalide', () => {
    expect(parseEpicLibraryResponse({ records: null })).toEqual([]);
    expect(parseEpicLibraryResponse(null)).toEqual([]);
  });
});

describe('OAuth Epic', () => {
  it('génère un challenge PKCE S256 stable', () => {
    const verifier = 'verifier-de-test-long-et-aleatoire';
    const expected = createHash('sha256').update(verifier).digest('base64')
      .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
    expect(pkceChallenge(verifier)).toBe(expected);
  });

  it('construit une URL d’autorisation avec la redirection locale', () => {
    const url = new URL(buildAuthorizeUrl('client-123', 'state-456', 'challenge-789'));
    expect(url.origin + url.pathname).toBe('https://www.epicgames.com/id/authorize');
    expect(url.searchParams.get('client_id')).toBe('client-123');
    expect(url.searchParams.get('redirect_uri')).toBe(EPIC_REDIRECT_URI);
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('scope')).toContain('offline_access');
  });
});
