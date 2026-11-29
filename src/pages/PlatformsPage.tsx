import type { PlatformStatus } from '../../shared/types';
import { Icon } from '../components/Icon';

interface PlatformsPageProps {
  platforms: PlatformStatus[];
  onNavigateSettings: () => void;
}

export function PlatformsPage({ platforms, onNavigateSettings }: PlatformsPageProps) {
  return (
    <div className="page platforms-page">
      <div className="library-header">
        <div>
          <h2>Plateformes connectées</h2>
          <p>Les launcher pris en charge par NEXUS et leur état d’intégration.</p>
        </div>
      </div>

      <div className="platform-grid">
        {platforms.map((platform) => (
          <article className="platform-card" key={platform.id}>
            <div className="platform-card-top">
              <span className={`platform-logo platform-${platform.id}`}>{platform.name.slice(0, 2).toUpperCase()}</span>
              <span className={`platform-status status-${platform.status}`}>
                {platform.status === 'active' ? 'Active' : platform.status === 'available' ? 'Détectable' : 'À venir'}
              </span>
            </div>
            <h3>{platform.name}</h3>
            <p>{platform.detail}</p>
            <div className="platform-card-stats">
              <span><strong>{platform.gameCount}</strong> jeux</span>
              <span><strong>{platform.installedCount}</strong> installés</span>
            </div>
            <div className="platform-progress">
              <div style={{ width: platform.status === 'active' ? '100%' : platform.status === 'available' ? '55%' : '12%' }} />
            </div>
          </article>
        ))}
      </div>

      <div className="info-banner panel">
        <Icon name="info" size={20} />
        <div>
          <strong>Une plateforme manque ?</strong>
          <p>L’architecture d’adaptateurs de NEXUS permet d’ajouter de nouveaux launcher sans modifier l’interface ni la base de données.</p>
        </div>
        <button type="button" className="btn btn-ghost" onClick={onNavigateSettings}>Configurer Steam <Icon name="chevron" size={15} /></button>
      </div>
    </div>
  );
}
