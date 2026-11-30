import { Icon } from './Icon';
import { formatRelative } from '../lib/format';

interface TopBarProps {
  title: string;
  subtitle: string;
  search: string;
  onSearch: (value: string) => void;
  onSync: () => void;
  syncing: boolean;
  lastSync: number | null;
  version: string;
}

export function TopBar({ title, subtitle, search, onSearch, onSync, syncing, lastSync, version }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="topbar-heading">
        <h1>{title}</h1>
        <p>{subtitle} <span className="version-badge">v{version}</span></p>
      </div>
      <div className="topbar-actions">
        <label className="search-box">
          <Icon name="search" size={18} />
          <input
            type="search"
            placeholder="Rechercher un jeu…"
            value={search}
            onChange={(event) => onSearch(event.target.value)}
          />
          <kbd>⌘ K</kbd>
        </label>
        <div className="last-sync" title={lastSync ? new Date(lastSync).toLocaleString('fr-FR') : 'Aucune synchronisation'}>
          <span className={`status-dot ${syncing ? 'pulse' : ''}`} />
          <span>{syncing ? 'Sync…' : formatRelative(lastSync)}</span>
        </div>
        <button type="button" className="btn btn-primary" onClick={onSync} disabled={syncing}>
          <Icon name="sync" size={17} className={syncing ? 'spin' : ''} />
          <span>{syncing ? 'Sync…' : 'Synchroniser'}</span>
        </button>
      </div>
    </header>
  );
}
