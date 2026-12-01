import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BootstrapData, Game, SettingsPatch, SyncEvent } from '../shared/types';
import { GameDetails } from './components/GameDetails';
import { Icon } from './components/Icon';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { Dashboard } from './pages/Dashboard';
import { LibraryPage } from './pages/LibraryPage';
import { PlatformsPage } from './pages/PlatformsPage';
import { SettingsPage } from './pages/SettingsPage';
import type { ToastMessage, ViewId } from './types';

const VIEW_TITLES: Record<ViewId, { title: string; subtitle: string }> = {
  dashboard: { title: 'Accueil', subtitle: 'Bienvenue dans votre espace gaming' },
  library: { title: 'Ma bibliothèque', subtitle: 'Tous vos jeux, toutes vos plateformes' },
  installed: { title: 'Jeux installés', subtitle: 'Les jeux présents sur cet appareil' },
  'not-installed': { title: 'Jeux non installés', subtitle: 'Votre collection à installer' },
  platforms: { title: 'Plateformes', subtitle: 'Launcher et intégrations' },
  favorites: { title: 'Favoris', subtitle: 'Vos jeux préférés' },
  settings: { title: 'Paramètres', subtitle: 'Configuration de NEXUS' },
};

export default function App() {
  const [data, setData] = useState<BootstrapData | null>(null);
  const [view, setView] = useState<ViewId>('dashboard');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Game | null>(null);
  const [covers, setCovers] = useState<Record<number, string>>({});
  const [runningIds, setRunningIds] = useState<Set<number>>(new Set());
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const coversRef = useRef<Record<number, string>>({});

  const refresh = useCallback(async () => {
    try {
      setData(await window.nexus.bootstrap());
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Impossible de charger NEXUS', 'error');
    }
  }, []);

  const notify = useCallback((message: string, tone: ToastMessage['tone'] = 'info') => {
    setToast({ id: Date.now(), message, tone });
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    return window.nexus.onSyncEvent((event: SyncEvent) => {
      if (event.type === 'start') {
        setSyncing(true);
        setSyncMessage('Analyse des bibliothèques…');
      } else if (event.type === 'progress') {
        setSyncMessage(event.message);
      } else {
        setSyncing(false);
        setSyncMessage(null);
        void refresh();
        const msg = event.result.errors.length
          ? `${event.result.message} (${event.result.errors.length} erreur(s))`
          : event.result.message;
        if (msg) notify(msg, event.result.ok ? 'success' : 'error');
      }
    });
  }, [refresh, notify]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!data) return;
    document.documentElement.dataset.accent = data.settings.accent;
  }, [data?.settings.accent]);

  useEffect(() => {
    if (!data) return;
    let cancelled = false;
    const missing = data.games.filter((game) => game.coverPath && !coversRef.current[game.id]);
    if (missing.length === 0) return;
    void (async () => {
      for (const game of missing) {
        const url = await window.nexus.getCover(game.id);
        if (cancelled) return;
        if (url) {
          coversRef.current[game.id] = url;
          setCovers({ ...coversRef.current });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [data?.games]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        document.querySelector<HTMLInputElement>('.search-box input')?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleSync = useCallback(async () => {
    setSyncing(true);
    try {
      const result = await window.nexus.sync();
      await refresh();
      notify(result.errors.length ? `${result.message} (${result.errors.join(' · ')})` : result.message, result.ok ? 'success' : 'error');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Synchronisation impossible', 'error');
    } finally {
      setSyncing(false);
      setSyncMessage(null);
    }
  }, [refresh, notify]);

  const handleToggleFavorite = useCallback(async (game: Game) => {
    await window.nexus.toggleFavorite(game.id);
    await refresh();
    setSelected((current) => (current?.id === game.id ? { ...current, isFavorite: !current.isFavorite } : current));
  }, [refresh]);

  const handleHide = useCallback(async (game: Game) => {
    await window.nexus.setGameHidden(game.id, true);
    await refresh();
    setSelected(null);
    notify(`« ${game.name} » masqué. Restaurable dans Paramètres.`, 'success');
  }, [refresh, notify]);

  const handleRestore = useCallback(async (game: Game) => {
    await window.nexus.setGameHidden(game.id, false);
    await refresh();
    notify(`« ${game.name} » restauré dans la bibliothèque.`, 'success');
  }, [refresh, notify]);

  const handleLaunch = useCallback(async (game: Game) => {
    const result = await window.nexus.launchGame(game.id);
    notify(result.message, result.ok ? 'success' : 'error');
    if (result.ok) setRunningIds((current) => new Set(current).add(game.id));
  }, [notify]);

  const handleSaveSettings = useCallback(async (patch: SettingsPatch) => {
    setData(await window.nexus.updateSettings(patch));
    notify('Paramètres enregistrés.', 'success');
  }, [notify]);

  const games = data?.games ?? [];
  const searched = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return null;
    return games.filter((game) =>
      game.name.toLowerCase().includes(query) ||
      game.platform.includes(query) ||
      game.categories.some((category) => category.toLowerCase().includes(query)),
    );
  }, [games, search]);

  const viewGames = useMemo(() => {
    if (view === 'installed') return games.filter((game) => game.isInstalled);
    if (view === 'not-installed') return games.filter((game) => !game.isInstalled);
    if (view === 'favorites') return games.filter((game) => game.isFavorite);
    return games;
  }, [games, view]);

  if (!data) {
    return (
      <div className="loading-screen">
        <div className="loading-mark"><Icon name="gamepad" size={38} /></div>
        <h1>NEXUS</h1>
        <p>Chargement de votre bibliothèque…</p>
      </div>
    );
  }

  const heading = searched
    ? { title: 'Résultats de recherche', subtitle: `${searched.length} jeu(x) pour « ${search} »` }
    : VIEW_TITLES[view];
  const isCollectionView = searched !== null || ['library', 'installed', 'not-installed', 'favorites'].includes(view);

  const emptyText = view === 'not-installed'
    ? 'Aucun jeu non installé trouvé. Connecte tes comptes (Steam via clé API, Epic, GOG, Xbox) dans les paramètres puis synchronise pour voir tes jeux possédés.'
    : view === 'favorites'
      ? 'Cliquez sur le cœur d’un jeu pour l’ajouter à vos favoris.'
      : 'Lancez une synchronisation pour détecter vos jeux installés.';

  return (
    <div className="app-shell">
      <Sidebar
        active={view}
        onNavigate={setView}
        stats={data.stats}
        syncing={syncing}
        version={data.appVersion}
      />
      <main className="main-area">
        <TopBar
          title={heading.title}
          subtitle={syncMessage ?? heading.subtitle}
          search={search}
          onSearch={setSearch}
          onSync={() => void handleSync()}
          syncing={syncing}
          lastSync={data.sync.lastSyncAt}
          version={data.appVersion}
        />
        <div className="content-scroll">
          {view === 'dashboard' && !searched ? (
            <Dashboard
              data={data}
              covers={covers}
              runningIds={runningIds}
              onSelect={setSelected}
              onToggleFavorite={(game) => void handleToggleFavorite(game)}
              onHide={(game) => void handleHide(game)}
              onNavigate={setView}
              onSync={() => void handleSync()}
            />
          ) : null}
          {isCollectionView ? (
            <LibraryPage
              title={heading.title}
              subtitle={heading.subtitle}
              games={searched ?? viewGames}
              platforms={data.platforms}
              covers={covers}
              runningIds={runningIds}
              allowInstalledFilter={searched !== null || view === 'library'}
              emptyTitle={searched ? 'Aucun résultat' : 'Aucun jeu ici'}
              emptyText={searched ? 'Essayez un autre nom de jeu.' : emptyText}
              onSelect={setSelected}
              onToggleFavorite={(game) => void handleToggleFavorite(game)}
              onHide={(game) => void handleHide(game)}
              onSync={() => void handleSync()}
              onNavigateSettings={() => setView('settings')}
            />
          ) : null}
          {view === 'platforms' && !searched ? (
            <PlatformsPage platforms={data.platforms} onNavigateSettings={() => setView('settings')} />
          ) : null}
          {view === 'settings' && !searched ? (
            <SettingsPage
              settings={data.settings}
              steamPathDetected={data.steamPathDetected}
              appVersion={data.appVersion}
              hiddenGames={data.hiddenGames}
              onSave={handleSaveSettings}
              onSync={() => void handleSync()}
              onOpenExternal={(url) => void window.nexus.openExternal(url)}
              onEpicConnect={async (input) => {
                const result = await window.nexus.epicConnect(input);
                if (result.ok) {
                  await refresh();
                  void handleSync();
                }
                return result;
              }}
              onEpicDisconnect={async () => {
                setData(await window.nexus.epicDisconnect());
              }}
              onGogConnect={async () => {
                const result = await window.nexus.gogConnect();
                if (result.ok) {
                  await refresh();
                  void handleSync();
                }
                return result;
              }}
              onGogDisconnect={async () => {
                setData(await window.nexus.gogDisconnect());
              }}
              onRockstarConnect={async () => {
                const result = await window.nexus.rockstarConnect();
                if (result.ok) await refresh();
                return result;
              }}
              onRockstarDisconnect={async () => {
                setData(await window.nexus.rockstarDisconnect());
              }}
              onSessionConnect={async (platform) => {
                const result = await window.nexus.sessionConnect(platform);
                if (result.ok) await refresh();
                return result;
              }}
              onSessionDisconnect={async (platform) => {
                setData(await window.nexus.sessionDisconnect(platform));
              }}
              onXboxConnect={async (input) => {
                const result = await window.nexus.xboxConnect(input);
                if (result.ok) {
                  await refresh();
                  void handleSync();
                }
                return result;
              }}
              onXboxDisconnect={async () => {
                setData(await window.nexus.xboxDisconnect());
              }}
              onCheckUpdate={async () => window.nexus.checkUpdate()}
              onInstallUpdate={async (info) => window.nexus.installUpdate(info)}
              onUpdateEvent={(listener) => window.nexus.onUpdateEvent(listener)}
              onRestoreGame={(game) => handleRestore(game)}
            />
          ) : null}
        </div>
      </main>

      {selected ? (
        <GameDetails
          game={selected}
          cover={covers[selected.id]}
          onClose={() => setSelected(null)}
          onToggleFavorite={() => void handleToggleFavorite(selected)}
          onHide={() => void handleHide(selected)}
          onLaunch={() => void handleLaunch(selected)}
          onReveal={() => void window.nexus.revealGame(selected.id)}
        />
      ) : null}

      {toast ? (
        <div className={`toast toast-${toast.tone}`} role="status">
          <Icon name={toast.tone === 'error' ? 'alert' : toast.tone === 'success' ? 'check' : 'info'} size={18} />
          <span>{toast.message}</span>
          <button type="button" onClick={() => setToast(null)} aria-label="Fermer"><Icon name="close" size={15} /></button>
        </div>
      ) : null}
    </div>
  );
}
