import { useMemo, useState } from 'react';
import type { Game, PlatformStatus } from '../../shared/types';
import { GameCard } from '../components/GameCard';
import { Icon } from '../components/Icon';

type SortKey = 'name' | 'recent' | 'size' | 'playtime';

interface LibraryPageProps {
  title: string;
  subtitle: string;
  games: Game[];
  platforms: PlatformStatus[];
  covers: Record<number, string>;
  runningIds: Set<number>;
  allowInstalledFilter?: boolean;
  emptyTitle: string;
  emptyText: string;
  onSelect: (game: Game) => void;
  onToggleFavorite: (game: Game) => void;
  onHide: (game: Game) => void;
  onSync: () => void;
  onNavigateSettings: () => void;
}

export function LibraryPage({
  title,
  subtitle,
  games,
  platforms,
  covers,
  runningIds,
  allowInstalledFilter = false,
  emptyTitle,
  emptyText,
  onSelect,
  onToggleFavorite,
  onHide,
  onSync,
  onNavigateSettings,
}: LibraryPageProps) {
  const [sort, setSort] = useState<SortKey>('name');
  const [platform, setPlatform] = useState<string>('all');
  const [onlyInstalled, setOnlyInstalled] = useState(false);

  const platformChoices = useMemo(
    () => platforms.filter((item) => item.gameCount > 0),
    [platforms],
  );
  const categories = useMemo(
    () => [...new Set(games.flatMap((game) => game.categories))].sort(),
    [games],
  );
  const [category, setCategory] = useState('all');

  const visible = useMemo(() => {
    const list = games.filter((game) => {
      if (platform !== 'all' && game.platform !== platform) return false;
      if (category !== 'all' && !game.categories.includes(category)) return false;
      if (onlyInstalled && !game.isInstalled) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (sort === 'recent') return b.addedAt - a.addedAt;
      if (sort === 'size') return b.sizeBytes - a.sizeBytes;
      if (sort === 'playtime') return b.playtimeMinutes - a.playtimeMinutes;
      return a.name.localeCompare(b.name, 'fr');
    });
  }, [games, platform, category, onlyInstalled, sort]);

  return (
    <div className="page library-page">
      <div className="library-header">
        <div>
          <h2>{title}</h2>
          <p>{subtitle}</p>
        </div>
        <span className="count-pill">{visible.length} jeu{visible.length > 1 ? 'x' : ''}</span>
      </div>

      <div className="filter-bar">
        <div className="filter-row">
          <span className="filter-label"><Icon name="filter" size={16} /> Plateforme</span>
          <button type="button" className={`chip ${platform === 'all' ? 'active' : ''}`} onClick={() => setPlatform('all')}>Toutes</button>
          {platformChoices.map((item) => (
            <button type="button" key={item.id} className={`chip ${platform === item.id ? 'active' : ''}`} onClick={() => setPlatform(item.id)}>
              {item.name}
            </button>
          ))}
        </div>
        <div className="filter-row secondary">
          <label className="select-wrap">
            <span>Tri</span>
            <select value={sort} onChange={(event) => setSort(event.target.value as SortKey)}>
              <option value="name">Ordre alphabétique</option>
              <option value="recent">Ajout récent</option>
              <option value="size">Taille</option>
              <option value="playtime">Temps de jeu</option>
            </select>
          </label>
          {categories.length > 0 ? (
            <label className="select-wrap">
              <span>Catégorie</span>
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                <option value="all">Toutes</option>
                {categories.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          ) : null}
          {allowInstalledFilter ? (
            <button type="button" className={`toggle-chip ${onlyInstalled ? 'active' : ''}`} onClick={() => setOnlyInstalled(!onlyInstalled)}>
              <span className="switch" /> Installés uniquement
            </button>
          ) : null}
        </div>
      </div>

      {visible.length === 0 ? (
        <section className="empty-state panel">
          <span className="empty-icon"><Icon name="gamepad" size={36} /></span>
          <h3>{emptyTitle}</h3>
          <p>{emptyText}</p>
          <div className="empty-actions">
            <button type="button" className="btn btn-primary" onClick={onSync}><Icon name="sync" size={16} /> Synchroniser</button>
            <button type="button" className="btn btn-ghost" onClick={onNavigateSettings}><Icon name="settings" size={16} /> Paramètres</button>
          </div>
        </section>
      ) : (
        <div className="game-grid library-grid">
          {visible.map((game) => (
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
      )}
    </div>
  );
}
