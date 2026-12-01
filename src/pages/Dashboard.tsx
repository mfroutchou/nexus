import { useEffect, useState } from 'react';
import type { BootstrapData, Game, PlaytimeHistoryPoint } from '../../shared/types';
import type { ViewId } from '../types';
import { GameCard } from '../components/GameCard';
import { Icon } from '../components/Icon';
import { PlaytimeChart } from '../components/PlaytimeChart';
import { StatsGrid } from '../components/StatsGrid';
import { formatRelative } from '../lib/format';

interface DashboardProps {
  data: BootstrapData;
  covers: Record<number, string>;
  runningIds: Set<number>;
  onSelect: (game: Game) => void;
  onToggleFavorite: (game: Game) => void;
  onHide: (game: Game) => void;
  onNavigate: (view: ViewId) => void;
  onSync: () => void;
}

export function Dashboard({ data, covers, runningIds, onSelect, onToggleFavorite, onHide, onNavigate, onSync }: DashboardProps) {
  const [playtimeHistory, setPlaytimeHistory] = useState<PlaytimeHistoryPoint[] | null>(null);
  const favorites = data.games.filter((game) => game.isFavorite).slice(0, 6);
  const recent = [...data.games].sort((a, b) => b.addedAt - a.addedAt).slice(0, 8);
  const activePlatforms = data.platforms.filter((platform) => platform.status === 'active');

  const openPlaytime = async () => {
    try {
      const points = await window.nexus.getPlaytimeHistory(undefined, 30);
      setPlaytimeHistory(points);
    } catch {
      setPlaytimeHistory([]);
    }
  };

  useEffect(() => {
    if (!playtimeHistory) return;
    const id = setInterval(() => { void openPlaytime(); }, 30000);
    return () => clearInterval(id);
  }, [playtimeHistory !== null]);

  return (
    <div className="page dashboard-page">
      <section className="hero">
        <div className="hero-glow" />
        <div className="hero-content">
          <span className="eyebrow"><Icon name="sparkles" size={15} /> VOTRE ESPACE GAMING</span>
          <h2>Toute votre collection.<br /><em>Un seul endroit.</em></h2>
          <p>
            {data.stats.owned > 0
              ? `${data.stats.owned} jeux retrouvés, ${data.stats.installed} installés sur cet appareil.`
              : 'Connectez Steam et retrouvez tous vos jeux dans une bibliothèque unifiée.'}
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => onNavigate('library')}>
              <Icon name="library" size={18} /> Ouvrir ma bibliothèque
            </button>
            <button type="button" className="btn btn-ghost btn-lg" onClick={onSync}>
              <Icon name="sync" size={17} /> Actualiser
            </button>
          </div>
          <div className="hero-meta">
            <span><Icon name="platforms" size={15} /> {activePlatforms.length} plateforme{activePlatforms.length > 1 ? 's' : ''} active{activePlatforms.length > 1 ? 's' : ''}</span>
            <span><Icon name="clock" size={15} /> Dernière sync : {formatRelative(data.sync.lastSyncAt)}</span>
          </div>
        </div>
        <div className="hero-art" aria-hidden="true">
          <div className="art-card art-card-a"><Icon name="gamepad" size={46} /></div>
          <div className="art-card art-card-b"><Icon name="sparkles" size={34} /></div>
          <div className="art-ring" />
        </div>
      </section>

      <StatsGrid stats={data.stats} onPlaytimeClick={() => void openPlaytime()} />

      {data.games.length === 0 ? (
        <section className="empty-state panel">
          <span className="empty-icon"><Icon name="gamepad" size={38} /></span>
          <h3>Aucun jeu détecté pour le moment</h3>
          <p>
            {data.steamPathDetected
              ? 'Votre installation Steam a été trouvée. Lancez une synchronisation pour analyser vos jeux.'
              : 'Steam n’a pas été détecté automatiquement. Indiquez son chemin dans les paramètres.'}
          </p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={onSync}><Icon name="sync" size={16} /> Synchroniser</button>
            <button type="button" className="btn btn-ghost" onClick={() => onNavigate('settings')}><Icon name="settings" size={16} /> Paramètres</button>
          </div>
        </section>
      ) : (
        <>
          {favorites.length > 0 ? (
            <GameSection
              title="Vos favoris"
              subtitle="Les jeux que vous jouez le plus souvent"
              games={favorites}
              covers={covers}
              runningIds={runningIds}
              onSelect={onSelect}
              onToggleFavorite={onToggleFavorite}
              onHide={onHide}
              onSeeAll={() => onNavigate('favorites')}
            />
          ) : null}
          <GameSection
            title="Récemment ajoutés"
            subtitle="Les derniers jeux trouvés dans vos bibliothèques"
            games={recent}
            covers={covers}
            runningIds={runningIds}
            onSelect={onSelect}
            onToggleFavorite={onToggleFavorite}
            onHide={onHide}
            onSeeAll={() => onNavigate('library')}
          />
        </>
      )}
      {playtimeHistory ? (
        <PlaytimeChart title="Temps de jeu (30 derniers jours)" points={playtimeHistory} onClose={() => setPlaytimeHistory(null)} />
      ) : null}
    </div>
  );
}

interface GameSectionProps {
  title: string;
  subtitle: string;
  games: Game[];
  covers: Record<number, string>;
  runningIds: Set<number>;
  onSelect: (game: Game) => void;
  onToggleFavorite: (game: Game) => void;
  onHide: (game: Game) => void;
  onSeeAll: () => void;
}

function GameSection({ title, subtitle, games, covers, runningIds, onSelect, onToggleFavorite, onHide, onSeeAll }: GameSectionProps) {
  return (
    <section className="game-section">
      <div className="section-heading">
        <div>
          <h3>{title}</h3>
          <p>{subtitle}</p>
        </div>
        <button type="button" className="link-btn" onClick={onSeeAll}>Voir tout <Icon name="chevron" size={15} /></button>
      </div>
      <div className="game-grid">
        {games.map((game) => (
          <GameCard
            key={game.id}
            game={game}
            cover={covers[game.id]}
            running={runningIds.has(game.id)}
            onSelect={() => onSelect(game)}
            onToggleFavorite={() => onToggleFavorite(game)}
            onHide={() => onHide(game)}
          />
        ))}
      </div>
    </section>
  );
}
