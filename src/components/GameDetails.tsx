import { useEffect, useState } from 'react';
import type { Game, PlaytimeHistoryPoint } from '../../shared/types';
import { formatBytes, formatDate, formatPlaytime, platformLabel } from '../lib/format';
import { Icon } from './Icon';
import { PlaytimeChart } from './PlaytimeChart';

interface GameDetailsProps {
  game: Game;
  cover?: string;
  onClose: () => void;
  onToggleFavorite: () => void;
  onHide: () => void;
  onLaunch: () => void;
  onReveal: () => void;
}

export function GameDetails({ game, cover, onClose, onToggleFavorite, onHide, onLaunch, onReveal }: GameDetailsProps) {
  const [running, setRunning] = useState(false);
  const [playtimeHistory, setPlaytimeHistory] = useState<PlaytimeHistoryPoint[] | null>(null);
  const initials = game.name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();

  useEffect(() => {
    let active = true;
    void window.nexus.isGameRunning(game.id).then((value) => {
      if (active) setRunning(value);
    });
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      active = false;
      window.removeEventListener('keydown', onKey);
    };
  }, [game.id, onClose]);

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div className="game-details" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-label={game.name}>
        <button type="button" className="modal-close" onClick={onClose} aria-label="Fermer">
          <Icon name="close" size={19} />
        </button>
        <div className="details-hero">
          {cover ? (
            <img src={cover} alt="" className="details-backdrop" />
          ) : null}
          <div className="details-hero-content">
            <div className="details-cover">
              {cover ? <img src={cover} alt="" /> : <span className="details-cover-initials">{initials}</span>}
            </div>
            <div className="details-heading">
              <div className="badges">
                <span className="platform-tag">{platformLabel(game.platform)}</span>
                <span className={game.isInstalled ? 'badge-installed' : 'badge-not-installed'}>
                  {game.isInstalled ? 'Installé' : 'Non installé'}
                </span>
                {running ? <span className="badge-running"><span className="status-dot pulse" /> En cours</span> : null}
              </div>
              <h2>{game.name}</h2>
              <p>
                {game.isInstalled
                  ? 'Jeu détecté dans votre bibliothèque locale. Lancez-le directement depuis NEXUS.'
                  : 'Jeu possédé détecté via votre compte. Lancez son installation depuis la plateforme concernée.'}
              </p>
            </div>
          </div>
        </div>

        <div className="details-body">
          <div className="details-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={onLaunch}>
              <Icon name={game.isInstalled ? 'play' : 'download'} size={17} filled={game.isInstalled} />
              {game.isInstalled ? 'Lancer le jeu' : 'Installer'}
            </button>
            <button
              type="button"
              className={`btn btn-ghost btn-lg ${game.isFavorite ? 'is-favorite' : ''}`}
              onClick={onToggleFavorite}
            >
              <Icon name="heart" size={17} filled={game.isFavorite} />
              {game.isFavorite ? 'Dans les favoris' : 'Ajouter aux favoris'}
            </button>
            {game.installPath ? (
              <button type="button" className="btn btn-ghost btn-lg" onClick={onReveal} title={game.installPath}>
                <Icon name="folder" size={17} />
                Ouvrir le dossier
              </button>
            ) : null}
            <button type="button" className="btn btn-ghost btn-lg" onClick={onHide} title="Masquer cette entrée (pas un jeu)">
              <Icon name="close" size={17} />
              Masquer
            </button>
          </div>

          <div className="details-section">
            <h3>Informations</h3>
            <div className="details-grid">
              <div><span>Plateforme</span><strong>{platformLabel(game.platform)}</strong></div>
              <div><span>Espace disque</span><strong>{game.isInstalled ? formatBytes(game.sizeBytes) : '—'}</strong></div>
              <div
                role="button"
                tabIndex={0}
                style={{ cursor: 'pointer' }}
                onClick={async () => {
                  try { setPlaytimeHistory(await window.nexus.getPlaytimeHistory(game.id, 30)); }
                  catch { setPlaytimeHistory([]); }
                }}
                onKeyDown={async (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    try { setPlaytimeHistory(await window.nexus.getPlaytimeHistory(game.id, 30)); }
                    catch { setPlaytimeHistory([]); }
                  }
                }}
              >
                <span>Temps de jeu</span><strong>{formatPlaytime(game.playtimeMinutes)}</strong>
              </div>
              <div><span>Dernière session</span><strong>{formatDate(game.lastPlayed)}</strong></div>
              <div><span>Ajouté le</span><strong>{formatDate(game.addedAt)}</strong></div>
              <div className="wide"><span>Chemin d’installation</span><strong className="path">{game.installPath ?? 'Non installé sur cet appareil'}</strong></div>
            </div>
          </div>

          {game.categories.length > 0 ? (
            <div className="details-section">
              <h3>Catégories</h3>
              <div className="category-list">
                {game.categories.map((category) => <span key={category}>{category}</span>)}
              </div>
            </div>
          ) : null}
          {playtimeHistory ? (
            <div className="details-section">
              <PlaytimeChart title="Temps de jeu (30 derniers jours)" points={playtimeHistory} onClose={() => setPlaytimeHistory(null)} embedded />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
