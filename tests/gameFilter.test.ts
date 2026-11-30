import { describe, expect, it } from 'vitest';
import { isKnownMicrosoftGame, isLikelyGameName } from '../electron/gameFilter';

describe('classification des jeux', () => {
  it('accepte les vrais jeux', () => {
    for (const name of [
      'Cyberpunk 2077',
      'Red Dead Redemption 2',
      'Fortnite',
      'Halo Infinite',
      'Minecraft',
      'The Witcher 3: Wild Hunt',
      'EA SPORTS FC 25',
      'Driver San Francisco',
    ]) {
      expect(isLikelyGameName(name), name).toBe(true);
    }
  });

  it('rejette les applications, launchers et utilitaires', () => {
    for (const name of [
      'Rockstar Games Launcher',
      'Ubisoft Connect',
      'Epic Games Launcher',
      'Google Chrome',
      'Microsoft Teams',
      'Adobe Acrobat',
      'Xbox Game Bar',
      'Realtek High Definition Audio Driver',
      'Microsoft Visual C++ Redistributable',
      'Spotify',
    ]) {
      expect(isLikelyGameName(name), name).toBe(false);
    }
  });

  it('garde les jeux Microsoft même avec le préfixe système', () => {
    expect(isKnownMicrosoftGame('Microsoft.ForzaMotorsport')).toBe(true);
    expect(isKnownMicrosoftGame('Microsoft.WindowsCalculator')).toBe(false);
  });
});
