import { useEffect, useState } from 'react';
import type { AppSettings, SettingsPatch } from '../../shared/types';
import { Icon } from '../components/Icon';

interface SettingsPageProps {
  settings: AppSettings;
  steamPathDetected: string | null;
  appVersion: string;
  onSave: (patch: SettingsPatch) => Promise<void>;
  onSync: () => void;
  onOpenExternal: (url: string) => void;
}

const PLATFORM_CHOICES = ['steam', 'epic', 'ubisoft', 'rockstar', 'ea', 'battlenet', 'gog', 'xbox'] as const;

export function SettingsPage({ settings, steamPathDetected, appVersion, onSave, onSync, onOpenExternal }: SettingsPageProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [newFolderPath, setNewFolderPath] = useState('');
  const [newFolderPlatform, setNewFolderPlatform] = useState<(typeof PLATFORM_CHOICES)[number]>('rockstar');

  useEffect(() => setForm(settings), [settings]);

  const update = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await onSave({
        steamPath: form.steamPath,
        steamId: form.steamId,
        steamApiKey: form.steamApiKey,
        syncIntervalMinutes: form.syncIntervalMinutes,
        autoSyncOnStart: form.autoSyncOnStart,
        downloadCovers: form.downloadCovers,
        accent: form.accent,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page settings-page">
      <div className="library-header">
        <div>
          <h2>Paramètres</h2>
          <p>Personnalisez la détection, la synchronisation et l’apparence de NEXUS.</p>
        </div>
      </div>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-violet"><Icon name="gamepad" size={20} /></span>
          <div><h3>Steam</h3><p>Détection locale et bibliothèque en ligne (optionnelle).</p></div>
        </div>
        <div className="settings-fields">
          <label className="field">
            <span>Chemin d’installation Steam <small>(vide = détection automatique)</small></span>
            <input
              type="text"
              value={form.steamPath}
              placeholder={steamPathDetected ?? 'C:\\Program Files (x86)\\Steam'}
              onChange={(event) => update('steamPath', event.target.value)}
            />
            <small className="field-hint">
              {steamPathDetected ? `✓ Détecté automatiquement : ${steamPathDetected}` : '⚠ Aucune installation Steam détectée'}
            </small>
          </label>
          <label className="field">
            <span>SteamID64 <small>(pour les jeux non installés)</small></span>
            <input
              type="text"
              inputMode="numeric"
              value={form.steamId}
              placeholder="76561198000000000"
              onChange={(event) => update('steamId', event.target.value)}
            />
            <small className="field-hint">Votre identifiant public Steam, visible dans votre profil.</small>
          </label>
          <label className="field">
            <span>Clé API Steam <small>(chiffrée dans le trousseau système)</small></span>
            <div className="field-inline">
              <input
                type="password"
                value={form.steamApiKey}
                placeholder="Clé API Web Steam"
                onChange={(event) => update('steamApiKey', event.target.value)}
              />
              {form.steamApiKey ? (
                <button type="button" className="btn btn-ghost" onClick={() => update('steamApiKey', '')}>Effacer</button>
              ) : null}
            </div>
            <small className="field-hint">
              Aucun mot de passe n’est demandé. Obtenez une clé sur
              {' '}<button type="button" className="inline-link" onClick={() => onOpenExternal('https://steamcommunity.com/dev/apikey')}>steamcommunity.com/dev/apikey</button>.
            </small>
          </label>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-blue"><Icon name="sync" size={20} /></span>
          <div><h3>Synchronisation</h3><p>Fréquence de mise à jour de votre bibliothèque.</p></div>
        </div>
        <div className="settings-fields">
          <label className="field">
            <span>Intervalle automatique</span>
            <select value={form.syncIntervalMinutes} onChange={(event) => update('syncIntervalMinutes', Number(event.target.value))}>
              <option value={0}>Désactivée</option>
              <option value={5}>Toutes les 5 minutes</option>
              <option value={15}>Toutes les 15 minutes</option>
              <option value={30}>Toutes les 30 minutes</option>
              <option value={60}>Toutes les heures</option>
              <option value={180}>Toutes les 3 heures</option>
            </select>
          </label>
          <ToggleRow
            label="Synchroniser au démarrage"
            hint="Analyse les bibliothèques dès l’ouverture de NEXUS."
            checked={form.autoSyncOnStart}
            onChange={(value) => update('autoSyncOnStart', value)}
          />
          <ToggleRow
            label="Télécharger les jaquettes"
            hint="Récupère et met en cache les pochettes depuis le CDN Steam."
            checked={form.downloadCovers}
            onChange={(value) => update('downloadCovers', value)}
          />
          <button type="button" className="btn btn-ghost align-start" onClick={onSync}><Icon name="sync" size={16} /> Synchroniser maintenant</button>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-cyan"><Icon name="folder" size={20} /></span>
          <div><h3>Dossiers de jeux personnalisés</h3><p>Pour Rockstar, Xbox ou tout launcher non détecté automatiquement.</p></div>
        </div>
        <div className="settings-fields">
          <div className="custom-folder-list">
            {form.customFolders.length === 0 ? (
              <p className="field-hint">Aucun dossier ajouté. Chaque sous-dossier contenant un exécutable sera détecté comme un jeu.</p>
            ) : (
              form.customFolders.map((folder, index) => (
                <div className="custom-folder-row" key={`${folder.path}-${index}`}>
                  <Icon name="folder" size={16} />
                  <span className="path">{folder.path}</span>
                  <span className="custom-platform">{folder.platform}</span>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Supprimer"
                    onClick={() => update('customFolders', form.customFolders.filter((_, i) => i !== index))}
                  >
                    <Icon name="close" size={15} />
                  </button>
                </div>
              ))
            )}
          </div>
          <div className="field-inline">
            <input
              type="text"
              value={newFolderPath}
              placeholder="C:\\Jeux\\Rockstar ou /home/user/Jeux"
              onChange={(event) => setNewFolderPath(event.target.value)}
            />
            <select value={newFolderPlatform} onChange={(event) => setNewFolderPlatform(event.target.value as AppSettings['customFolders'][number]['platform'])}>
              {PLATFORM_CHOICES.map((id) => <option key={id} value={id}>{id}</option>)}
            </select>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={!newFolderPath.trim()}
              onClick={() => {
                const value = newFolderPath.trim();
                if (!value) return;
                update('customFolders', [...form.customFolders.filter((folder) => folder.path !== value), { path: value, platform: newFolderPlatform }]);
                setNewFolderPath('');
              }}
            >
              <Icon name="plus" size={16} /> Ajouter
            </button>
          </div>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-pink"><Icon name="sparkles" size={20} /></span>
          <div><h3>Apparence</h3><p>Couleur d’accent de l’interface.</p></div>
        </div>
        <div className="accent-picker">
          {(['violet', 'blue', 'cyan'] as const).map((accent) => (
            <button
              type="button"
              key={accent}
              className={`accent-option accent-${accent} ${form.accent === accent ? 'active' : ''}`}
              onClick={() => update('accent', accent)}
            >
              <span className="accent-swatch" />
              {accent === 'violet' ? 'Violet' : accent === 'blue' ? 'Bleu' : 'Cyan'}
              {form.accent === accent ? <Icon name="check" size={15} /> : null}
            </button>
          ))}
        </div>
      </section>

      <div className="settings-footer">
        <button type="button" className="btn btn-primary btn-lg" onClick={() => void save()} disabled={saving}>
          <Icon name="check" size={17} /> {saving ? 'Enregistrement…' : 'Enregistrer les modifications'}
        </button>
        <span className="version-info">NEXUS v{appVersion} · Données stockées localement</span>
      </div>
    </div>
  );
}

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (value: boolean) => void }) {
  return (
    <button type="button" className="toggle-row" onClick={() => onChange(!checked)}>
      <span>
        <strong>{label}</strong>
        <small>{hint}</small>
      </span>
      <span className={`switch ${checked ? 'on' : ''}`} />
    </button>
  );
}
