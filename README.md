# NEXUS — Launcher gaming universel

[![Télécharger la dernière version](https://img.shields.io/badge/T%C3%A9l%C3%A9charger-derni%C3%A8re%20release-8b5cf6?style=for-the-badge&logo=github)](https://github.com/mfroutchou/nexus/releases/latest)

**[👉 Voir la release et télécharger NEXUS](https://github.com/mfroutchou/nexus/releases/latest)**

NEXUS est une application de bureau (Electron + React + TypeScript) qui centralise vos jeux vidéo dans une seule bibliothèque : détection des jeux installés, synchronisation de la collection en ligne, favoris, recherche, filtres et lancement direct.

> Détection **Steam réelle** (Windows / Linux / macOS), détection locale d'**Epic Games Store**, **GOG Galaxy**, **Ubisoft Connect**, **EA App**, **Battle.net** et de dossiers personnalisés (Rockstar, Xbox, autres). Base de données SQLite locale.

## Fonctionnalités de la V1

- **Bibliothèque universelle** : jaquettes, noms, plateforme, recherche instantanée, tri alphabétique / récent / taille / temps de jeu, filtres par plateforme et catégorie, favoris, déduplication.
- **Détection Steam locale** : recherche automatique de l'installation, lecture de `libraryfolders.vdf` (plusieurs disques) et des `appmanifest_*.acf`, taille sur disque et chemin d'installation.
- **Autres plateformes** : Epic Games Store (manifests `.item`), GOG Galaxy (registre et dossiers), Ubisoft Connect, EA App et Battle.net (registre Windows des programmes installés), plus des **dossiers personnalisés** configurables pour Rockstar, Xbox ou n'importe quel launcher. Ces sources permettent de retrouver les jeux **installés** ; l'OAuth officiel sera nécessaire pour les jeux possédés non installés.
- **Bibliothèque en ligne (optionnelle)** : SteamID64 + clé API Web → `GetOwnedGames` pour retrouver les jeux non installés et le temps de jeu. Aucun mot de passe demandé ; la clé est chiffrée dans le trousseau système via `safeStorage`.
- **Launcher** : ouverture de `steam://rungameid/<appid>` ou lancement de l'exécutable local, indication des jeux en cours.
- **Synchronisation** : au démarrage, manuelle et automatique (intervalle configurable), journal des synchronisations, gestion des erreurs.
- **Tableau de bord** : jeux possédés / installés / non installés, plateformes actives, espace disque et temps de jeu.
- **Interface premium** : thème sombre graphite, accents violet / bleu / cyan, navigation complète (Accueil, Bibliothèque, Installés, Non installés, Plateformes, Favoris, Paramètres).
- **Stockage local** : SQLite (`better-sqlite3`) dans le dossier de données de l'application, jaquettes mises en cache.

## Téléchargements

La dernière version est disponible sur la [page des releases](https://github.com/mfroutchou/nexus/releases/latest).

| Système | Fichier |
| --- | --- |
| Windows (installateur) | [NEXUS-1.2.0-win32-x64.exe](https://github.com/mfroutchou/nexus/releases/download/v1.2.0/NEXUS-1.2.0-win32-x64.exe) |
| Windows (portable) | [NEXUS-Portable-1.2.0-x64.exe](https://github.com/mfroutchou/nexus/releases/download/v1.2.0/NEXUS-Portable-1.2.0-x64.exe) |
| Linux (AppImage) | [NEXUS-1.2.0-linux-x86_64.AppImage](https://github.com/mfroutchou/nexus/releases/download/v1.2.0/NEXUS-1.2.0-linux-x86_64.AppImage) |
| Linux (.deb) | [NEXUS-1.2.0-linux-amd64.deb](https://github.com/mfroutchou/nexus/releases/download/v1.2.0/NEXUS-1.2.0-linux-amd64.deb) |
| macOS (.dmg) | [NEXUS-1.2.0-darwin-arm64.dmg](https://github.com/mfroutchou/nexus/releases/download/v1.2.0/NEXUS-1.2.0-darwin-arm64.dmg) |

## Démarrage

```bash
npm install
npm run dev        # Vite (localhost:5173) + Electron
```

Commandes utiles :

```bash
npm test           # tests unitaires (Vitest)
npx tsc --noEmit   # vérification des types
npm run build      # build de production
npm start          # lance l'application compilée
npm run dist:win   # installeur + portable Windows
npm run dist:linux # AppImage / deb / tar.gz
npm run dist:mac   # dmg / zip
```

## Configuration de Steam

- La détection automatique cherche `~/.steam/steam`, `~/.local/share/Steam`, `~/Library/Application Support/Steam`, `C:\Program Files (x86)\Steam` et la clé de registre `HKCU\Software\Valve\Steam`.
- Si Steam est installé ailleurs, renseignez le chemin dans **Paramètres → Steam**.
- Pour voir vos jeux **non installés** et votre temps de jeu, renseignez votre **SteamID64** et une **clé API Web Steam** (https://steamcommunity.com/dev/apikey). La clé est chiffrée localement et n'est jamais envoyée ailleurs qu'à l'API officielle de Steam.

## Architecture

```
shared/types.ts      Types communs (main ↔ renderer)
electron/
  main.ts            Cycle de vie Electron, IPC, ordonnanceur de synchro
  preload.ts         API exposée au renderer via contextBridge
  database.ts        Schéma SQLite et accès aux données
  vdf.ts             Analyseur Valve KeyValue (VDF/ACF)
  steam.ts           Détection locale de Steam (multi-disques)
  steamApi.ts        GetOwnedGames (API officielle, optionnelle)
  adapters.ts        Registre des adaptateurs de plateformes
  covers.ts          Téléchargement/cache des jaquettes
  launcher.ts        Lancement des jeux et détection des processus
  secureStore.ts     Chiffrement des secrets (safeStorage)
src/                 Interface React (pages, composants, styles)
tests/               Tests unitaires Vitest
```

## Ajouter une plateforme

Implémentez `PlatformAdapter` dans `electron/adapters.ts` puis enregistrez-le avec `registerAdapter` : fournissez `scan()` retournant des `GameUpsert[]`. La base de données, l'UI et la synchronisation n'ont pas besoin de modification.

## Roadmap

1. Intégrations officielles : Epic Games, GOG Galaxy, Ubisoft Connect, Rockstar, EA App, Battle.net, Xbox.
2. Authentification OAuth native par plateforme, sans saisie de mot de passe.
3. Statistiques de jeu avancées et historique des sessions.
4. Interface personnalisable (mises en page, thèmes) et raccourcis clavier étendus.
5. Mise à jour automatique de l'application et installateurs signés.

## Sécurité

Aucun mot de passe de compte gaming n'est demandé. Les jetons sont stockés localement et chiffrés lorsque le trousseau système est disponible. Aucune protection de plateforme n'est contournée.

## Licence

MIT © mfroutchou
