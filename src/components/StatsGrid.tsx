import type { DashboardStats } from '../../shared/types';
import { formatBytes, formatPlaytime } from '../lib/format';
import { Icon, type IconName } from './Icon';

interface Stat {
  label: string;
  value: string;
  icon: IconName;
  tone: string;
  hint: string;
}

export function StatsGrid({ stats }: { stats: DashboardStats }) {
  const items: Stat[] = [
    { label: 'Jeux possédés', value: String(stats.owned), icon: 'library', tone: 'violet', hint: 'Toutes plateformes' },
    { label: 'Jeux installés', value: String(stats.installed), icon: 'download', tone: 'green', hint: 'Prêts à jouer' },
    { label: 'Non installés', value: String(stats.notInstalled), icon: 'cloud', tone: 'blue', hint: ' Dans votre bibliothèque' },
    { label: 'Plateformes', value: String(stats.connectedPlatforms), icon: 'platforms', tone: 'orange', hint: 'Détectées localement' },
    { label: 'Espace occupé', value: formatBytes(stats.totalSizeBytes), icon: 'drive', tone: 'cyan', hint: 'Sur vos disques' },
    { label: 'Temps de jeu', value: formatPlaytime(stats.totalPlaytimeMinutes), icon: 'clock', tone: 'pink', hint: 'Quand disponible' },
  ];

  return (
    <div className="stats-grid">
      {items.map((item) => (
        <div className="stat-card" key={item.label}>
          <span className={`stat-icon tone-${item.tone}`}><Icon name={item.icon} size={20} /></span>
          <div className="stat-content">
            <p>{item.label}</p>
            <strong>{item.value}</strong>
            <small>{item.hint}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
