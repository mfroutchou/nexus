import type { Game } from '../../shared/types';
import { formatBytes, formatPlaytime, platformLabel } from '../lib/format';
import { Icon } from './Icon';

interface GameCardProps {
  game: Game;
  cover?: string;
  running?: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
  onHide: () => void;
}

export function GameCard({ game, cover, running, onSelect, onToggleFavorite, onHide }: GameCardProps) {
  const initials = game.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  return (
    <article className="game-card" onClick={onSelect} role="button" tabIndex={0} onKeyDown={(event) => {
      if (event.key === 'Enter' || event.key === ' ') onSelect();
    }}>
      <div className={`game-cover ${cover ? 'has-cover' : ''}`}>
        {cover ? <img src={cover} alt={`Jaquette de ${game.name}`} loading="lazy" /> : (
          <div className="cover-placeholder"><span>{initials}</span></div>
        )}
        <div className="cover-overlay">
          <span className="platform-tag">{platformLabel(game.platform)}</span>
          <div className="cover-actions">
            <button
              type="button"
              className={`favorite-btn ${game.isFavorite ? 'is-favorite' : ''}`}
              title={game.isFavorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
              onClick={(event) => {
                event.stopPropagation();
                onToggleFavorite();
              }}
            >
              <Icon name="heart" size={17} filled={game.isFavorite} />
            </button>
            <button
              type="button"
              className="favorite-btn hide-btn"
              title="Masquer cette entrée (pas un jeu)"
              onClick={(event) => {
                event.stopPropagation();
                onHide();
              }}
            >
              <Icon name="close" size={16} />
            </button>
          </div>
        </div>
        {running ? <span className="running-tag"><span className="status-dot pulse" /> En cours</span> : null}
      </div>
      <div className="game-card-body">
        <h3 title={game.name}>{game.name}</h3>
        <div className="game-card-meta">
          <span className={game.isInstalled ? 'installed' : 'not-installed'}>
            {game.isInstalled ? 'Installé' : 'Non installé'}
          </span>
          <span>{game.playtimeMinutes > 0 ? formatPlaytime(game.playtimeMinutes) : game.isInstalled ? formatBytes(game.sizeBytes) : '—'}</span>
        </div>
      </div>
    </article>
  );
}
