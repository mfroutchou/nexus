import { describe, expect, it } from 'vitest';
import { parseGogOwnedIds, parseGogProducts } from '../electron/gogApi';
import { buildGogAuthUrl } from '../electron/gogOAuth';

describe('bibliothèque GOG', () => {
  it('extrait les identifiants possédés', () => {
    expect(parseGogOwnedIds({ owned: [1207658691, '1949616134', null] })).toEqual(['1207658691', '1949616134']);
    expect(parseGogOwnedIds({})).toEqual([]);
  });

  it('convertit les produits en jeux avec une jaquette absolue', () => {
    const games = parseGogProducts([
      {
        id: 1207658691,
        title: 'Baldur’s Gate',
        description: { lead: 'Un classique' },
        images: { logo: '//images-3.gog.com/logo.jpg' },
      },
      { title: 'Sans identifiant' },
    ]);
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      externalId: 'gog-lib-1207658691',
      platform: 'gog',
      name: 'Baldur’s Gate',
      coverUrl: 'https://images-3.gog.com/logo.jpg',
      isInstalled: false,
    });
  });

  it('construit l’URL de connexion Galaxy', () => {
    const url = new URL(buildGogAuthUrl());
    expect(url.origin + url.pathname).toBe('https://auth.gog.com/auth');
    expect(url.searchParams.get('redirect_uri')).toBe('https://embed.gog.com/on_login_success?origin=client');
    expect(url.searchParams.get('response_type')).toBe('code');
  });
});
