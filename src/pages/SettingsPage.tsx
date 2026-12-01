import { useEffect, useState } from 'react';
import type { AccountConnectResult, AppSettings, EpicConnectInput, EpicConnectResult, Game, PlatformId, SettingsPatch, UpdateInfo, UpdateInstallResult, UpdateProgress, XboxConnectInput } from '../../shared/types';
import { Icon } from '../components/Icon';

interface SettingsPageProps {
  settings: AppSettings;
  steamPathDetected: string | null;
  appVersion: string;
  hiddenGames: Game[];
  onSave: (patch: SettingsPatch) => Promise<void>;
  onSync: () => void;
  onOpenExternal: (url: string) => void;
  onEpicConnect: (input: EpicConnectInput) => Promise<EpicConnectResult>;
  onEpicDisconnect: () => Promise<void>;
  onGogConnect: () => Promise<AccountConnectResult>;
  onGogDisconnect: () => Promise<void>;
  onRockstarConnect: () => Promise<AccountConnectResult>;
  onRockstarDisconnect: () => Promise<void>;
  onSessionConnect: (platform: PlatformId) => Promise<AccountConnectResult>;
  onSessionDisconnect: (platform: PlatformId) => Promise<void>;
  onXboxConnect: (input: XboxConnectInput) => Promise<AccountConnectResult>;
  onXboxDisconnect: () => Promise<void>;
  onCheckUpdate: () => Promise<UpdateInfo>;
  onInstallUpdate: (info: UpdateInfo) => Promise<UpdateInstallResult>;
  onUpdateEvent: (listener: (event: UpdateProgress) => void) => () => void;
  onRestoreGame: (game: Game) => Promise<void>;
}

const PLATFORM_CHOICES = ['steam', 'epic', 'ubisoft', 'rockstar', 'ea', 'battlenet', 'gog', 'xbox'] as const;

const SESSION_ROWS: Array<{ id: PlatformId; name: string; detail: string }> = [
  { id: 'steam', name: 'Steam', detail: 'Session Steam locale (la bibliothèque en ligne utilise aussi la clé API).' },
  { id: 'ubisoft', name: 'Ubisoft Connect', detail: 'Connexion sur le site Ubisoft, détection locale des jeux installés.' },
  { id: 'ea', name: 'EA App', detail: 'Connexion sur le site EA, détection locale des jeux installés.' },
  { id: 'battlenet', name: 'Battle.net', detail: 'Connexion sur le site Battle.net, détection locale des jeux installés.' },
];

export function SettingsPage({
  settings,
  steamPathDetected,
  appVersion,
  hiddenGames,
  onSave,
  onSync,
  onOpenExternal,
  onEpicConnect,
  onEpicDisconnect,
  onGogConnect,
  onGogDisconnect,
  onRockstarConnect,
  onRockstarDisconnect,
  onSessionConnect,
  onSessionDisconnect,
  onXboxConnect,
  onXboxDisconnect,
  onCheckUpdate,
  onInstallUpdate,
  onUpdateEvent,
  onRestoreGame,
}: SettingsPageProps) {
  const [form, setForm] = useState<AppSettings>(settings);
  const [saving, setSaving] = useState(false);
  const [epicBusy, setEpicBusy] = useState(false);
  const [epicMessage, setEpicMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [gogBusy, setGogBusy] = useState(false);
  const [gogMessage, setGogMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [rockstarBusy, setRockstarBusy] = useState(false);
  const [rockstarMessage, setRockstarMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [sessionBusy, setSessionBusy] = useState<PlatformId | null>(null);
  const [sessionMessage, setSessionMessage] = useState<{ platform: PlatformId; text: string; ok: boolean } | null>(null);
  const [xboxBusy, setXboxBusy] = useState(false);
  const [xboxMessage, setXboxMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [updateMessage, setUpdateMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgress | null>(null);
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
        epicClientId: form.epicClientId,
        epicClientSecret: form.epicClientSecret,
        epicDeploymentId: form.epicDeploymentId,
        xboxClientId: form.xboxClientId,
        syncIntervalMinutes: form.syncIntervalMinutes,
        autoSyncOnStart: form.autoSyncOnStart,
        downloadCovers: form.downloadCovers,
        accent: form.accent,
      });
    } finally {
      setSaving(false);
    }
  };

  const connectEpic = async () => {
    setEpicBusy(true);
    setEpicMessage(null);
    try {
      const result = await onEpicConnect({
        clientId: form.epicClientId,
        clientSecret: form.epicClientSecret,
        deploymentId: form.epicDeploymentId,
      });
      setEpicMessage({ text: result.message, ok: result.ok });
    } catch (error) {
      setEpicMessage({ text: error instanceof Error ? error.message : 'Connexion Epic impossible.', ok: false });
    } finally {
      setEpicBusy(false);
    }
  };

  const disconnectEpic = async () => {
    setEpicBusy(true);
    try {
      await onEpicDisconnect();
      setEpicMessage({ text: 'Compte Epic déconnecté.', ok: true });
    } finally {
      setEpicBusy(false);
    }
  };

  const connectGog = async () => {
    setGogBusy(true);
    setGogMessage(null);
    try {
      const result = await onGogConnect();
      setGogMessage({ text: result.message, ok: result.ok });
    } catch (error) {
      setGogMessage({ text: error instanceof Error ? error.message : 'Connexion GOG impossible.', ok: false });
    } finally {
      setGogBusy(false);
    }
  };

  const disconnectGog = async () => {
    setGogBusy(true);
    try {
      await onGogDisconnect();
      setGogMessage({ text: 'Compte GOG déconnecté.', ok: true });
    } finally {
      setGogBusy(false);
    }
  };

  const connectRockstar = async () => {
    setRockstarBusy(true);
    setRockstarMessage(null);
    try {
      const result = await onRockstarConnect();
      setRockstarMessage({ text: result.message, ok: result.ok });
    } catch (error) {
      setRockstarMessage({ text: error instanceof Error ? error.message : 'Connexion Rockstar impossible.', ok: false });
    } finally {
      setRockstarBusy(false);
    }
  };

  const disconnectRockstar = async () => {
    setRockstarBusy(true);
    try {
      await onRockstarDisconnect();
      setRockstarMessage({ text: 'Session Rockstar supprimée.', ok: true });
    } finally {
      setRockstarBusy(false);
    }
  };

  const connectSession = async (platform: PlatformId) => {
    setSessionBusy(platform);
    setSessionMessage(null);
    try {
      const result = await onSessionConnect(platform);
      setSessionMessage({ platform, text: result.message, ok: result.ok });
    } catch (error) {
      setSessionMessage({
        platform,
        text: error instanceof Error ? error.message : 'Connexion impossible.',
        ok: false,
      });
    } finally {
      setSessionBusy(null);
    }
  };

  const disconnectSession = async (platform: PlatformId) => {
    setSessionBusy(platform);
    try {
      await onSessionDisconnect(platform);
      setSessionMessage({ platform, text: 'Session supprimée.', ok: true });
    } finally {
      setSessionBusy(null);
    }
  };

  const isSessionConnected = (platform: PlatformId) => {
    if (platform === 'steam') return settings.steamConnected;
    if (platform === 'ubisoft') return settings.ubisoftConnected;
    if (platform === 'ea') return settings.eaConnected;
    if (platform === 'battlenet') return settings.battlenetConnected;
    return false;
  };

  const connectXbox = async () => {
    setXboxBusy(true);
    setXboxMessage(null);
    try {
      const result = await onXboxConnect({ clientId: form.xboxClientId });
      setXboxMessage({ text: result.message, ok: result.ok });
    } catch (error) {
      setXboxMessage({ text: error instanceof Error ? error.message : 'Connexion Xbox impossible.', ok: false });
    } finally {
      setXboxBusy(false);
    }
  };

  const disconnectXbox = async () => {
    setXboxBusy(true);
    try {
      await onXboxDisconnect();
      setXboxMessage({ text: 'Compte Xbox déconnecté.', ok: true });
    } finally {
      setXboxBusy(false);
    }
  };

  const checkUpdate = async () => {
    setCheckingUpdate(true);
    setUpdateMessage(null);
    try {
      const info = await onCheckUpdate();
      setUpdateInfo(info);
      if (!info.unavailableReason && !info.updateAvailable) {
        setUpdateMessage({ text: `Vous avez la dernière version (${info.latestVersion}).`, ok: true });
      }
    } catch (error) {
      setUpdateMessage({ text: error instanceof Error ? error.message : 'Vérification impossible.', ok: false });
    } finally {
      setCheckingUpdate(false);
    }
  };

  const installUpdate = async () => {
    if (!updateInfo) return;
    setInstallingUpdate(true);
    setUpdateMessage(null);
    try {
      const result = await onInstallUpdate(updateInfo);
      setUpdateMessage({ text: result.message, ok: true });
    } catch (error) {
      setUpdateMessage({ text: error instanceof Error ? error.message : 'Mise à jour impossible.', ok: false });
    } finally {
      setInstallingUpdate(false);
    }
  };

  useEffect(() => {
    void checkUpdate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => onUpdateEvent(setUpdateProgress), [onUpdateEvent]);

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
          <span className="settings-icon tone-blue"><Icon name="gamepad" size={20} /></span>
          <div>
            <h3>Epic Games Store <small className={`connection-badge ${settings.epicConnected ? 'online' : ''}`}>{settings.epicConnected ? 'Connecté' : 'Non connecté'}</small></h3>
            <p>Connexion simple pour récupérer tous tes jeux Epic, installés ou non.</p>
          </div>
        </div>
        <div className="settings-fields">
          <div className="field-hint">
            Clique sur <strong>Se connecter avec Epic</strong> : la fenêtre Epic s’ouvre dans NEXUS. Ton mot de passe reste sur le site officiel Epic ; NEXUS ne le lit pas et ne le stocke pas. Après connexion, lance une synchronisation pour charger toute ta bibliothèque.
            {settings.epicAccountId ? <><br />Compte connecté : <code>{settings.epicAccountId}</code></> : null}
          </div>
          <details className="field-hint">
            <summary>Option avancée : client OAuth Epic personnalisé</summary>
            <div style={{ marginTop: 8 }}>
              Optionnel. Si la connexion simple ne fonctionne pas, crée un client OAuth sur{' '}
              <button type="button" className="inline-link" onClick={() => onOpenExternal('https://dev.epicgames.com/portal/')}>dev.epicgames.com/portal</button>
              {' '}avec la redirection <code>http://localhost:47777/callback</code>, puis renseigne ces champs.
            </div>
            <label className="field" style={{ marginTop: 8 }}>
              <span>Client ID Epic</span>
              <input type="text" value={form.epicClientId} placeholder="Optionnel" onChange={(event) => update('epicClientId', event.target.value)} />
            </label>
            <label className="field">
              <span>Client Secret Epic</span>
              <div className="field-inline">
                <input type="password" value={form.epicClientSecret} placeholder="Optionnel" onChange={(event) => update('epicClientSecret', event.target.value)} />
                {form.epicClientSecret ? <button type="button" className="btn btn-ghost" onClick={() => update('epicClientSecret', '')}>Effacer</button> : null}
              </div>
            </label>
            <label className="field">
              <span>Deployment ID <small>(facultatif)</small></span>
              <input type="text" value={form.epicDeploymentId} placeholder="Optionnel" onChange={(event) => update('epicDeploymentId', event.target.value)} />
            </label>
          </details>
          {epicMessage ? <p className={`settings-notice ${epicMessage.ok ? 'success' : 'error'}`}>{epicMessage.text}</p> : null}
          <div className="field-inline">
            <button type="button" className="btn btn-primary" disabled={epicBusy} onClick={() => void connectEpic()}>
              <Icon name="gamepad" size={16} /> {epicBusy ? 'Connexion…' : settings.epicConnected ? 'Reconnecter Epic' : 'Se connecter avec Epic'}
            </button>
            {settings.epicConnected ? (
              <button type="button" className="btn btn-ghost" disabled={epicBusy} onClick={() => void disconnectEpic()}>Déconnecter</button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-cyan"><Icon name="gamepad" size={20} /></span>
          <div>
            <h3>GOG Galaxy <small className={`connection-badge ${settings.gogConnected ? 'online' : ''}`}>{settings.gogConnected ? 'Connecté' : 'Non connecté'}</small></h3>
            <p>Pour récupérer aussi vos jeux GOG possédés mais non installés.</p>
          </div>
        </div>
        <div className="settings-fields">
          <div className="field-hint">
            Une fenêtre de connexion GOG s'ouvre ; NEXUS ne demande <strong>aucun mot de passe</strong> et utilise le client Galaxy public.
            {settings.gogUserId ? <><br />Compte connecté : <code>{settings.gogUserId}</code></> : null}
          </div>
          {gogMessage ? <p className={`settings-notice ${gogMessage.ok ? 'success' : 'error'}`}>{gogMessage.text}</p> : null}
          <div className="field-inline">
            <button type="button" className="btn btn-ghost" disabled={gogBusy} onClick={() => void connectGog()}>
              <Icon name="gamepad" size={16} /> {gogBusy ? 'Connexion…' : settings.gogConnected ? 'Reconnecter GOG' : 'Se connecter avec GOG'}
            </button>
            {settings.gogConnected ? (
              <button type="button" className="btn btn-ghost" disabled={gogBusy} onClick={() => void disconnectGog()}>Déconnecter</button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-blue"><Icon name="gamepad" size={20} /></span>
          <div>
            <h3>Rockstar Games <small className={`connection-badge ${settings.rockstarConnected ? 'online' : ''}`}>{settings.rockstarConnected ? 'Connecté' : 'Non connecté'}</small></h3>
            <p>Connexion simplifiée dans une fenêtre intégrée, comme GOG Galaxy.</p>
          </div>
        </div>
        <div className="settings-fields">
          <div className="field-hint">
            Connectez-vous sur le site officiel dans la fenêtre qui s'ouvre : elle se ferme dès que la session est détectée (sinon fermez-la manuellement). Votre mot de passe reste sur le site Rockstar : NEXUS ne le lit pas et ne le stocke pas.
            <br />Rockstar n’offre pas d’API publique de bibliothèque : seuls les jeux installés localement sont ajoutés, même après connexion.
          </div>
          {rockstarMessage ? <p className={`settings-notice ${rockstarMessage.ok ? 'success' : 'error'}`}>{rockstarMessage.text}</p> : null}
          <div className="field-inline">
            <button type="button" className="btn btn-ghost" disabled={rockstarBusy} onClick={() => void connectRockstar()}>
              <Icon name="gamepad" size={16} /> {rockstarBusy ? 'Connexion…' : settings.rockstarConnected ? 'Reconnecter Rockstar' : 'Se connecter avec Rockstar'}
            </button>
            {settings.rockstarConnected ? (
              <button type="button" className="btn btn-ghost" disabled={rockstarBusy} onClick={() => void disconnectRockstar()}>Déconnecter</button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-blue"><Icon name="gamepad" size={20} /></span>
          <div>
            <h3>Xbox <small className={`connection-badge ${settings.xboxConnected ? 'online' : ''}`}>{settings.xboxConnected ? 'Connecté' : 'Non connecté'}</small></h3>
            <p>Connexion simple pour récupérer vos jeux Xbox possédés, installés ou non.</p>
          </div>
        </div>
        <div className="settings-fields">
          <div className="field-hint">
            Clique sur <strong>Se connecter avec Xbox</strong> : la fenêtre Microsoft s’ouvre dans NEXUS, comme GOG Galaxy. Ton mot de passe reste sur le site officiel Microsoft ; NEXUS ne le lit pas et ne le stocke pas.
            {settings.xboxXuid ? <><br />XUID connecté : <code>{settings.xboxXuid}</code></> : null}
          </div>
          <details className="field-hint">
            <summary>Option avancée : Client ID Azure personnalisé</summary>
            <div style={{ marginTop: 8 }}>
              Optionnel. Si la connexion simple ne fonctionne pas, crée une app dans{' '}
              <button type="button" className="link-button" onClick={() => onOpenExternal('https://portal.azure.com/#blade/Microsoft_AAD_RegisteredApps/ApplicationsListBlade')}>Azure → App registrations</button>
              , ajoute la plateforme <strong>Mobile and desktop applications</strong> avec <code>http://localhost:47778/callback</code>, puis colle l’ID client ici.
            </div>
            <label className="field" style={{ marginTop: 8 }}>
              <span>Client ID Azure (optionnel)</span>
              <input
                type="text"
                value={form.xboxClientId}
                onChange={(event) => update('xboxClientId', event.target.value)}
                placeholder="Laisse vide pour la connexion simple"
                autoComplete="off"
                spellCheck={false}
              />
            </label>
          </details>
          {xboxMessage ? <p className={`settings-notice ${xboxMessage.ok ? 'success' : 'error'}`}>{xboxMessage.text}</p> : null}
          <div className="field-inline">
            <button type="button" className="btn btn-primary" disabled={xboxBusy} onClick={() => void connectXbox()}>
              <Icon name="gamepad" size={16} /> {xboxBusy ? 'Connexion…' : settings.xboxConnected ? 'Reconnecter Xbox' : 'Se connecter avec Xbox'}
            </button>
            {settings.xboxConnected ? (
              <button type="button" className="btn btn-ghost" disabled={xboxBusy} onClick={() => void disconnectXbox()}>Déconnecter</button>
            ) : null}
          </div>
        </div>
      </section>

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-blue"><Icon name="gamepad" size={20} /></span>
          <div><h3>Connexions intégrées</h3><p>Comme GOG Galaxy : connexion sur le site officiel, sans navigateur externe.</p></div>
        </div>
        <div className="settings-fields">
          <div className="field-hint">
            La fenêtre de connexion s’ouvre dans NEXUS. Ton mot de passe reste sur le site officiel : NEXUS ne le lit pas et ne le stocke pas. Ces launchers n’exposent pas d’API publique de bibliothèque, donc seuls les jeux installés sont détectés.
          </div>
          <div className="custom-folder-list">
            {SESSION_ROWS.map((row) => {
              const connected = isSessionConnected(row.id);
              const busy = sessionBusy === row.id;
              const message = sessionMessage?.platform === row.id ? sessionMessage : null;
              return (
                <div className="custom-folder-row" key={row.id}>
                  <Icon name="gamepad" size={16} />
                  <span className="path">
                    <strong>{row.name}</strong>
                    <small className="field-hint">{row.detail}</small>
                  </span>
                  <span className={`connection-badge ${connected ? 'online' : ''}`}>{connected ? 'Connecté' : 'Non connecté'}</span>
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void connectSession(row.id)}>
                    {busy ? 'Connexion…' : connected ? 'Reconnecter' : 'Se connecter'}
                  </button>
                  {connected ? (
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void disconnectSession(row.id)}>
                      Déconnecter
                    </button>
                  ) : null}
                  {message ? <p className={`settings-notice ${message.ok ? 'success' : 'error'}`}>{message.text}</p> : null}
                </div>
              );
            })}
          </div>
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
          <span className="settings-icon tone-cyan"><Icon name="close" size={20} /></span>
          <div><h3>Entrées masquées</h3><p>Les éléments qui n’étaient pas des jeux peuvent être restaurés ici.</p></div>
        </div>
        <div className="custom-folder-list">
          {hiddenGames.length === 0 ? (
            <p className="field-hint">Aucune entrée masquée.</p>
          ) : (
            hiddenGames.map((game) => (
              <div className="custom-folder-row" key={game.id}>
                <Icon name="gamepad" size={16} />
                <span className="path">{game.name}</span>
                <span className="custom-platform">{game.platform}</span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => void onRestoreGame(game)}
                >
                  Restaurer
                </button>
              </div>
            ))
          )}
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

      <section className="settings-section panel">
        <div className="settings-section-head">
          <span className="settings-icon tone-green"><Icon name="sync" size={20} /></span>
          <div>
            <h3>
              Mise à jour{' '}
              <small className={`connection-badge ${updateInfo?.updateAvailable ? 'online' : ''}`}>
                {updateInfo?.unavailableReason ? 'Manuelle' : updateInfo?.updateAvailable ? `v${updateInfo.latestVersion} disponible` : 'À jour'}
              </small>
            </h3>
            <p>
              {updateInfo?.unavailableReason
                ? 'Vérification automatique indisponible.'
                : updateInfo?.updateAvailable
                  ? 'Une nouvelle version de NEXUS est disponible.'
                  : 'NEXUS vérifie automatiquement les nouvelles versions sur GitHub.'}
            </p>
          </div>
        </div>
        <div className="settings-fields">
          <div className="field-hint">
            Version installée : <code>{appVersion}</code>
            {updateInfo && !updateInfo.unavailableReason ? <> · Dernière version : <code>{updateInfo.latestVersion}</code></> : null}
            <br />
            {updateInfo?.unavailableReason ? (
              updateInfo.unavailableReason
            ) : updateInfo?.updateAvailable ? (
              updateInfo.canAutoInstall
                ? 'Windows : NEXUS télécharge l’installateur, ferme l’application, installe la mise à jour puis redémarre automatiquement.'
                : 'Sur Linux/macOS, le téléchargement s’ouvre dans le navigateur. Installe le fichier téléchargé pour remplacer l’ancienne version (tes données sont conservées).'
            ) : (
              'Windows : installation automatique. Linux/macOS : téléchargement du fichier de mise à jour.'
            )}
            {updateInfo?.notes ? <><br />Notes : {updateInfo.notes.split('\n').slice(0, 3).join(' · ')}</> : null}
          </div>
          {updateInfo?.updateAvailable && !updateInfo.unavailableReason ? (
            <p className="settings-notice success">
              Nouvelle version {updateInfo.latestVersion} prête. {updateInfo.canAutoInstall ? 'Clique sur « Télécharger et installer ».' : 'Clique sur « Télécharger la mise à jour ».'}
            </p>
          ) : null}
          {updateMessage ? <p className={`settings-notice ${updateMessage.ok ? 'success' : 'error'}`}>{updateMessage.text}</p> : null}
          {updateProgress ? (
            <div className="update-progress">
              <div className="update-progress-label">
                <span>{updateProgress.message}</span>
                {typeof updateProgress.percent === 'number' ? <span>{updateProgress.percent} %</span> : null}
              </div>
              <div className="update-progress-track">
                <div className="update-progress-bar" style={{ width: `${updateProgress.percent ?? (updateProgress.phase === 'downloading' ? 4 : 100)}%` }} />
              </div>
            </div>
          ) : null}
          <div className="field-inline">
            {updateInfo?.unavailableReason ? (
              <button type="button" className="btn btn-primary" onClick={() => onOpenExternal(updateInfo.releaseUrl)}>
                <Icon name="external" size={16} /> Ouvrir les releases GitHub
              </button>
            ) : (
              <>
                {updateInfo?.updateAvailable ? (
                  <button type="button" className="btn btn-primary" disabled={installingUpdate} onClick={() => void installUpdate()}>
                    <Icon name="download" size={16} />{' '}
                    {installingUpdate
                      ? 'Mise à jour en cours…'
                      : updateInfo.canAutoInstall
                        ? 'Télécharger et installer'
                        : 'Télécharger la mise à jour'}
                  </button>
                ) : null}
                <button type="button" className="btn btn-ghost" disabled={checkingUpdate} onClick={() => void checkUpdate()}>
                  <Icon name="sync" size={16} /> {checkingUpdate ? 'Vérification…' : 'Vérifier les mises à jour'}
                </button>
                <button type="button" className="link-button" onClick={() => onOpenExternal(updateInfo?.releaseUrl || 'https://github.com/mfroutchou/nexus/releases/latest')}>
                  Voir la release
                </button>
              </>
            )}
          </div>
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
