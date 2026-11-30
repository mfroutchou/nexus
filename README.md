# NEXUS — Launcher gaming universel

> 🔒 **Dépôt privé.** Les liens ci-dessous ne fonctionnent qu’avec un compte GitHub autorisé. La mise à jour automatique est désactivée : les nouvelles versions s’installent manuellement depuis la page des releases.

[![Télécharger la dernière version](https://img.shields.io/badge/T%C3%A9l%C3%A9charger-derni%C3%A8re%20release-8b5cf6?style=for-the-badge&logo=github)](https://github.com/mfroutchou/nexus/releases/latest)

**[👉 Voir la release et télécharger NEXUS](https://github.com/mfroutchou/nexus/releases/latest)**

NEXUS est une application de bureau (Electron + React + TypeScript) qui centralise vos jeux vidéo dans une seule bibliothèque : détection des jeux installés, synchronisation de la collection en ligne, favoris, recherche, filtres et lancement direct.

> Détection **Steam réelle** (Windows / Linux / macOS), détection locale d'**Epic**, **GOG**, **Ubisoft**, **EA**, **Battle.net**, **Rockstar** et **Xbox**, connexions **Epic OAuth**, **GOG Galaxy** et **Xbox** pour les jeux possédés non installés, et dossiers personnalisés pour les autres launchers. Base de données SQLite locale.

## Fonctionnalités de la V1

- **Bibliothèque universelle** : jaquettes, noms, plateforme, recherche instantanée, tri alphabétique / récent / taille / temps de jeu, filtres par plateforme et catégorie, favoris, déduplication.
- **Détection Steam locale** : recherche automatique de l'installation, lecture de `libraryfolders.vdf` (plusieurs disques) et des `appmanifest_*.acf`, taille sur disque et chemin d'installation.
- **Autres plateformes** : Epic Games Store (manifests `.item`), GOG Galaxy (registre et dossiers), Ubisoft Connect, EA App et Battle.net (registre Windows), **Rockstar Games** (registre et dossiers) et **Xbox / Microsoft Store** (paquets Appx), plus des **dossiers personnalisés** configurables pour n'importe quel launcher. Ces sources retrouvent les jeux **installés**.
- **Bibliothèques en ligne (optionnelles)** : SteamID64 + clé API Web → `GetOwnedGames` officiel ; connexion **Epic OAuth** (identifiants développeur), **GOG Galaxy** et **Xbox** (client Azure public + jetons Xbox Live) → bibliothèques complètes, installées ou non. Aucun mot de passe n'est demandé ; jetons et clés sont chiffrés via `safeStorage`.
- **Launcher** : ouverture de `steam://rungameid/<appid>` ou lancement de l'exécutable local, indication des jeux en cours.
- **Synchronisation** : au démarrage, manuelle et automatique (intervalle configurable), journal des synchronisations, gestion des erreurs.
- **Mise à jour manuelle** : vérification désactivée car le dépôt GitHub est privé ; NEXUS indique la version installée et ouvre la page des releases pour installer la nouvelle version après connexion à GitHub.
- **Tableau de bord** : jeux possédés / installés / non installés, plateformes actives, espace disque et temps de jeu.
- **Interface premium** : thème sombre graphite, accents violet / bleu / cyan, navigation complète (Accueil, Bibliothèque, Installés, Non installés, Plateformes, Favoris, Paramètres).
- **Stockage local** : SQLite (`better-sqlite3`) dans le dossier de données de l'application, jaquettes mises en cache.

## Téléchargements

La dernière version est disponible sur la [page des releases](https://github.com/mfroutchou/nexus/releases/latest). **Connecte-toi d’abord à GitHub** : le dépôt et ses fichiers sont privés.

| Système | Fichier |
| --- | --- |
| Windows (installateur) | [NEXUS-1.7.3-win32-x64.exe](https://github.com/mfroutchou/nexus/releases/download/v1.7.3/NEXUS-1.7.3-win32-x64.exe) |
| Windows (portable) | [NEXUS-Portable-1.7.3-x64.exe](https://github.com/mfroutchou/nexus/releases/download/v1.7.3/NEXUS-Portable-1.7.3-x64.exe) |
| Linux (AppImage) | [NEXUS-1.7.3-linux-x86_64.AppImage](https://github.com/mfroutchou/nexus/releases/download/v1.7.3/NEXUS-1.7.3-linux-x86_64.AppImage) |
| Linux (.deb) | [NEXUS-1.7.3-linux-amd64.deb](https://github.com/mfroutchou/nexus/releases/download/v1.7.3/NEXUS-1.7.3-linux-amd64.deb) |
| macOS (.dmg) | [NEXUS-1.7.3-darwin-arm64.dmg](https://github.com/mfroutchou/nexus/releases/download/v1.7.3/NEXUS-1.7.3-darwin-arm64.dmg) |

## Mises à jour

Le dépôt GitHub est **privé** : l’API des releases et les binaires ne sont pas accessibles sans authentification. NEXUS ne peut donc pas télécharger automatiquement une nouvelle version.

1. Connecte-toi à GitHub avec un compte autorisé.
2. Ouvre la [page des releases](https://github.com/mfroutchou/nexus/releases/latest).
3. Télécharge l’installateur Windows, l’AppImage Linux ou le `.dmg` macOS.
4. Installe-le : il remplace l’ancienne version sans toucher aux jeux, favoris ni paramètres (stockés dans le dossier de données de l’application).

L’écran **Paramètres → Mise à jour** affiche la version installée et un bouton **Ouvrir les releases GitHub**. La vérification automatique est volontairement désactivée pour éviter les erreurs 404.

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

## Configuration d’Epic (jeux possédés non installés)

Epic ne propose pas d’API publique officielle équivalente à `GetOwnedGames`. NEXUS utilise donc le flux **OAuth officiel Epic Account Services** pour l’authentification, puis l’endpoint de bibliothèque utilisé par les launchers open-source (Heroic / Legendary).

1. Créez un projet et un **client OAuth** sur le [Developer Portal Epic](https://dev.epicgames.com/portal/).
2. Dans les réglages du client, déclarez exactement l’URL de redirection `http://localhost:47777/callback`.
3. Autorisez le scope `basic_profile` et `offline_access` (nécessaire pour conserver la session).
4. Dans NEXUS : **Paramètres → Epic Games Store**, saisissez le **Client ID** et le **Client Secret**, puis cliquez sur **Se connecter avec Epic**.
5. La fenêtre intégrée à NEXUS s’ouvre, vous validez sur le site officiel, puis NEXUS enregistre les jetons chiffrés. Lancez une **synchronisation** pour charger la bibliothèque.

Les jeux déjà installés restent détectés localement même sans connexion. Le **Client Secret** est chiffré avec `safeStorage` et n’est jamais transmis à un serveur tiers.

## Configuration de GOG (jeux possédés non installés)

Dans **Paramètres → GOG Galaxy**, cliquez sur **Se connecter avec GOG**. Une fenêtre intégrée ouvre la page d'authentification officielle : connectez-vous et acceptez. NEXUS récupère alors la liste des produits possédés via les API utilisées par Galaxy. Aucun mot de passe n'est saisi dans NEXUS ; le jeton de rafraîchissement est chiffré via `safeStorage`.

## Configuration de Xbox (jeux possédés non installés)

Cette intégration est **communautaire** : elle utilise un client Microsoft public et les jetons Xbox Live, pas une API d'entreprise.

1. Ouvrez [Azure Portal → App registrations](https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade) avec votre compte Microsoft.
2. Créez une inscription d'application (types de comptes : *Personal Microsoft accounts* suffisent).
3. Dans **Authentication**, ajoutez la plateforme **Mobile and desktop applications** et l'URI de redirection exacte `http://localhost:47778/callback`.
4. Copiez l'**ID d'application (client ID)**. Ce n'est **ni un PAT, ni un secret** : NEXUS n'en demande aucun.
5. Dans NEXUS : **Paramètres → Xbox**, collez le Client ID puis cliquez sur **Se connecter avec Xbox**. La fenêtre Microsoft intégrée s'ouvre ; validez la connexion.
6. Lancez une **synchronisation** : NEXUS récupère le XUID, appelle TitleHub et ajoute vos titres possédés.

Seuls les titres de type **Game** sont conservés : applications, bundles et entrées masquées sont ignorés et les anciennes entrées obsolètes sont supprimées à la synchronisation. Les jaquettes sont prises dans TitleHub (`BoxArt`, `Poster`, `Logo`, `displayImage`) puis, si besoin, dans le catalogue Microsoft. Le jeton de rafraîchissement est chiffré via `safeStorage`. Les paquets Appx installés restent détectés localement même sans connexion ; les composants système/framework et tout ce qui est installé dans `C:\Windows\SystemApps` (`Xbox`, `Gaming Services`, `UI.Xaml`, `VCLibs`, calculatrice, etc.) sont exclus, tandis que les vrais jeux Microsoft (Minecraft, Forza, Halo, Gears…) sont conservés. Le filtre s'applique aussi aux launchers, utilitaires, navigateurs et applications connus (registre, manifests Epic, dossiers personnalisés). Si une entrée passe encore, le bouton **Masquer** sur la carte ou dans la fiche la retire définitivement ; elle peut être restaurée depuis **Paramètres → Entrées masquées**.

## Limites des autres plateformes

Pour **Rockstar**, **Ubisoft Connect**, **EA App** et **Battle.net**, il n'existe pas d'API publique permettant à une application tierce de lister les jeux possédés. Leur connexion devrait être reproduite (mot de passe / 2FA / endpoints privés), ce que NEXUS refuse de faire. Ces plateformes restent limitées à la **détection des jeux installés** (registre Windows, manifests, dossiers personnalisés).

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

1. Intégrations officielles supplémentaires : Ubisoft Connect, Rockstar, EA App, Battle.net (lorsqu'une API publique existera).
2. Auth OAuth native pour toutes les plateformes qui le permettent, sans saisie de mot de passe.
3. Statistiques de jeu avancées et historique des sessions.
4. Interface personnalisable (mises en page, thèmes) et raccourcis clavier étendus.
5. Mise à jour automatique de l'application et installateurs signés.

## Sécurité

Aucun mot de passe de compte gaming n'est demandé. Les jetons sont stockés localement et chiffrés lorsque le trousseau système est disponible. Aucune protection de plateforme n'est contournée.

## Licence

MIT © mfroutchou


## Connexions intégrées (v1.7.2)

Toutes les connexions utilisent désormais une **fenêtre intégrée à NEXUS**, comme GOG Galaxy : Epic, Xbox, Rockstar, Steam, Ubisoft, EA et Battle.net. Plus besoin de basculer vers le navigateur ni de copier un code. Le mot de passe est saisi sur le site officiel et n'est jamais lu ni stocké par NEXUS ; seule la session locale est conservée, et elle peut être supprimée avec « Déconnecter ».

Epic, GOG et Xbox permettent aussi de récupérer les jeux possédés non installés via leurs API. Steam utilise la clé API Web pour la bibliothèque en ligne. Ubisoft, EA, Battle.net et Rockstar n'exposent pas d'API publique de bibliothèque : après connexion, NEXUS détecte uniquement les jeux installés localement.
