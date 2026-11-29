import { describe, expect, it } from 'vitest';
import { parseAppManifest, parseVdf, vdfValue } from '../electron/vdf';

describe('parseVdf', () => {
  it('analyse les clés, les objets imbriqués et les valeurs entre guillemets', () => {
    const input = `
      "libraryfolders"
      {
        "contentstatsid" "-123"
        "0"
        {
          "path" "/home/user/.steam/steam"
          "apps"
          {
            "440" "12345"
          }
        }
      }
    `;
    const root = parseVdf(input);
    expect(vdfValue(root, 'libraryfolders', 'contentstatsid')).toBe('-123');
    expect(vdfValue(root, 'libraryfolders', '0', 'path')).toBe('/home/user/.steam/steam');
    expect(vdfValue(root, 'libraryfolders', '0', 'apps', '440')).toBe('12345');
  });

  it('ignore les commentaires et gère les échappements', () => {
    const root = parseVdf('// commentaire\n"root" { "name" "Jeu \\"Spécial\\"" /* bloc */ "n" "42" }');
    expect(vdfValue(root, 'root', 'name')).toBe('Jeu "Spécial"');
    expect(vdfValue(root, 'root', 'n')).toBe('42');
  });
});

describe('parseAppManifest', () => {
  it('extrait les champs utiles d’un appmanifest', () => {
    const manifest = parseAppManifest(`
      "AppState"
      {
        "appid" "1091500"
        "name" "Cyberpunk 2077"
        "installdir" "Cyberpunk 2077"
        "SizeOnDisk" "51200000000"
        "LastUpdated" "1700000000"
      }
    `);
    expect(manifest).toEqual({
      appid: '1091500',
      name: 'Cyberpunk 2077',
      installDir: 'Cyberpunk 2077',
      sizeOnDisk: 51200000000,
      lastUpdated: 1700000000,
    });
  });

  it('rejette un fichier invalide', () => {
    expect(parseAppManifest('"AppState" { "appid" "abc" }')).toBeNull();
    expect(parseAppManifest('autre chose')).toBeNull();
  });
});
