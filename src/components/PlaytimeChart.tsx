import { formatPlaytime } from '../lib/format';
import type { PlaytimeHistoryPoint } from '../../shared/types';

interface PlaytimeChartProps {
  title: string;
  points: PlaytimeHistoryPoint[];
  onClose: () => void;
  embedded?: boolean;
}

export function PlaytimeChart({ title, points, onClose, embedded = false }: PlaytimeChartProps) {
  const maxMinutes = Math.max(1, ...points.map((p) => p.minutes));
  const content = (
    <div className={embedded ? 'panel' : 'panel'} style={{ maxWidth: 760, width: embedded ? '100%' : '90vw', maxHeight: embedded ? 'none' : '80vh', overflow: 'auto', padding: 20 }} onClick={(e) => e.stopPropagation()}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
        <h3 style={{ margin: 0 }}>{title}</h3>
        <button type="button" className="btn btn-ghost" onClick={onClose}>Fermer</button>
      </div>
      {points.length === 0 ? (
        <p className="field-hint" style={{ marginTop: 12 }}>Aucune session enregistrée sur cette période.</p>
      ) : (
        <div style={{ marginTop: 16 }}>
          {points.map((point) => {
            const w = Math.max(2, Math.round((point.minutes / maxMinutes) * 100));
            return (
              <div key={`${point.day}-${point.gameId ?? 'all'}`} style={{ display: 'grid', gridTemplateColumns: '90px 1fr 90px', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <span style={{ fontSize: 12, opacity: 0.8 }}>{point.day}</span>
                <div style={{ height: 10, borderRadius: 999, background: 'rgba(255,255,255,0.08)', overflow: 'hidden' }}>
                  <div style={{ width: `${w}%`, height: '100%', background: 'var(--accent, #7c3aed)' }} />
                </div>
                <span style={{ fontSize: 12, textAlign: 'right' }}>{formatPlaytime(point.minutes)}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
  if (embedded) return content;
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" onClick={onClose}>
      {content}
    </div>
  );
}
