import type { DashboardStats } from '../../shared/types';
import { formatBytes, formatPlaytime } from '../lib/format';
import { Icon, type IconName } from './Icon';

interface Stat {
  label: string;
  value: string;
  icon: IconName;
  tone: string;
  hint: string;
  onClick?: () => void;
}

export function StatsGrid({ stats, onPlaytimeClick }: { stats: DashboardStats; onPlaytimeClick?: () => void }) {
  const items: Stat[] = [
    { label: 'Jeux possédés', value: String(stats.owned), icon: 'library', tone: 'violet', hint: 'Toutes plateformes' },
    { label: 'Jeux installés', value: String(stats.installed), icon: 'download', tone: 'green', hint: 'Prêts à jouer' },
    { label: 'Non installés', value: String(stats.notInstalled), icon: 'cloud', tone: 'blue', hint: ' Dans votre bibliothèque' },
    { label: 'Plateformes', value: String(stats.connectedPlatforms), icon: 'platforms', tone: 'orange', hint: 'Détectées localement' },
    { label: 'Espace occupé', value: formatBytes(stats.totalSizeBytes), icon: 'drive', tone: 'cyan', hint: 'Sur vos disques' },
    { label: 'Temps de jeu', value: formatPlaytime(stats.totalPlaytimeMinutes), icon: 'clock', tone: 'pink', hint: 'Cliquer pour voir le graphique', onClick: onPlaytimeClick },
  ];

  return (
    <div className="stats-grid">
      {items.map((item) => {
        const clickable = Boolean(item.onClick);
        return (
          <div
            className={`stat-card${clickable ? ' clickable' : ''}`}
            key={item.label}
            onClick={item.onClick}
            role={clickable ? 'button' : undefined}
            tabIndex={clickable ? 0 : undefined}
            onKeyDown={clickable ? (e) => { if (e.key === 'Enter' || e.key === ' ') item.onClick?.(); } : undefined}
          >
            <span className={`stat-icon tone-${item.tone}`}><Icon name={item.icon} size={20} /></span>
            <div className="stat-content">
              <p>{item.label}</p>
              <strong>{item.value}</strong>
              <small>{item.hint}</small>
            </div>
          </div>
        );
      })}
    </div>
  );
}
