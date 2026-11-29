import type { DashboardStats } from '../../shared/types';
import type { ViewId } from '../types';
import { Icon, type IconName } from './Icon';

interface SidebarProps {
  active: ViewId;
  onNavigate: (view: ViewId) => void;
  stats: DashboardStats;
  syncing: boolean;
  version: string;
}

interface NavItem {
  id: ViewId;
  label: string;
  icon: IconName;
  badge?: keyof DashboardStats;
}

const groups: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'Principal',
    items: [
      { id: 'dashboard', label: 'Accueil', icon: 'home' },
      { id: 'library', label: 'Ma bibliothèque', icon: 'library', badge: 'owned' },
    ],
  },
  {
    title: 'Collection',
    items: [
      { id: 'installed', label: 'Jeux installés', icon: 'download', badge: 'installed' },
      { id: 'not-installed', label: 'Non installés', icon: 'cloud', badge: 'notInstalled' },
      { id: 'favorites', label: 'Favoris', icon: 'heart', badge: 'favorites' },
      { id: 'platforms', label: 'Plateformes', icon: 'platforms' },
    ],
  },
];

export function Sidebar({ active, onNavigate, stats, syncing, version }: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="brand" onClick={() => onNavigate('dashboard')} role="button" tabIndex={0}>
        <span className="brand-mark">
          <Icon name="gamepad" size={22} />
        </span>
        <span className="brand-text">
          <strong>NEXUS</strong>
          <small>GAMING HUB</small>
        </span>
      </div>

      <nav className="sidebar-nav">
        {groups.map((group) => (
          <div className="nav-group" key={group.title}>
            <p className="nav-group-title">{group.title}</p>
            {group.items.map((item) => (
              <button
                type="button"
                key={item.id}
                className={`nav-item ${active === item.id ? 'active' : ''}`}
                onClick={() => onNavigate(item.id)}
              >
                <Icon name={item.icon} size={19} />
                <span>{item.label}</span>
                {item.badge ? <span className="nav-badge">{stats[item.badge]}</span> : null}
              </button>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <button type="button" className={`nav-item ${active === 'settings' ? 'active' : ''}`} onClick={() => onNavigate('settings')}>
          <Icon name="settings" size={19} />
          <span>Paramètres</span>
        </button>
        <div className="sync-indicator">
          <span className={`status-dot ${syncing ? 'pulse' : ''}`} />
          <span>{syncing ? 'Synchronisation…' : 'Bibliothèque à jour'}</span>
          <small>v{version}</small>
        </div>
      </div>
    </aside>
  );
}
