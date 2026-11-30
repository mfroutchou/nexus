import { describe, expect, it } from 'vitest';
import { parseXboxTitles, parseXboxTokenClaims } from '../electron/xboxApi';
import { buildXboxAuthorizeUrl } from '../electron/xboxOAuth';

function jwt(payload: object): string {
  return `header.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.signature`;
}

describe('bibliothèque Xbox', () => {
  it('extrait XUID et user hash du jeton XSTS', () => {
    const token = jwt({ xui: [{ xid: '2533274790000000', uhs: 'abcdef12' }] });
    expect(parseXboxTokenClaims(token)).toEqual({ xuid: '2533274790000000', uhs: 'abcdef12' });
    expect(parseXboxTokenClaims('invalide')).toEqual({ xuid: '', uhs: '' });
  });

  it('convertit les titres TitleHub en jeux', () => {
    const games = parseXboxTitles({
      titles: [
        {
          name: 'Forza Horizon 5',
          type: 'Game',
          titleId: '12345678',
          images: [{ type: 'BoxArt', url: '//store-images.s-microsoft.com/forza.jpg' }],
        },
        { name: 'Une application', type: 'App' },
      ],
    });
    expect(games).toHaveLength(1);
    expect(games[0]).toMatchObject({
      externalId: 'xbox-lib-12345678',
      platform: 'xbox',
      name: 'Forza Horizon 5',
      coverUrl: 'https://store-images.s-microsoft.com/forza.jpg',
      isInstalled: false,
    });
  });

  it('construit l’URL de connexion Microsoft avec la redirection locale', () => {
    const url = new URL(buildXboxAuthorizeUrl('client-id', 'etat'));
    expect(url.origin + url.pathname).toBe('https://login.live.com/oauth20_authorize.srf');
    expect(url.searchParams.get('redirect_uri')).toBe('http://localhost:47778/callback');
    expect(url.searchParams.get('scope')).toContain('XboxLive.signin');
    expect(url.searchParams.get('state')).toBe('etat');
  });
});
