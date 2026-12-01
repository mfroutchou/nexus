export type PlatformId =
  | 'steam'
  | 'epic'
  | 'ubisoft'
  | 'rockstar'
  | 'ea'
  | 'battlenet'
  | 'gog'
  | 'xbox';

export interface Game {
  id: number;
  externalId: string;
  platform: PlatformId;
  name: string;
  description: string | null;
  coverUrl: string | null;
  coverPath: string | null;
  installPath: string | null;
  sizeBytes: number;
  isInstalled: boolean;
  isFavorite: boolean;
  isHidden: boolean;
  playtimeMinutes: number;
  lastPlayed: number | null;
  categories: string[];
  addedAt: number;
  updatedAt: number;
}

export interface PlatformStatus {
  id: PlatformId;
  name: string;
  status: 'active' | 'available' | 'planned';
  detail: string;
  gameCount: number;
  installedCount: number;
}

export interface DashboardStats {
  owned: number;
  installed: number;
  notInstalled: number;
  connectedPlatforms: number;
  totalSizeBytes: number;
  totalPlaytimeMinutes: number;
  favorites: number;
}

export interface SyncStatus {
  running: boolean;
  lastSyncAt: number | null;
  lastResult: SyncResult | null;
}

export interface SyncResult {
  ok: boolean;
  added: number;
  updated: number;
  message: string;
  errors: string[];
}

export interface CustomFolder {
  path: string;
  platform: PlatformId;
}

export interface AppSettings {
  steamPath: string;
  steamApiKey: string;
  steamId: string;
  steamConnected: boolean;
  ubisoftConnected: boolean;
  eaConnected: boolean;
  battlenetConnected: boolean;
  epicClientId: string;
  epicClientSecret: string;
  epicDeploymentId: string;
  epicRefreshToken: string;
  epicConnected: boolean;
  epicAccountId: string;
  rockstarConnected: boolean;
  rockstarAccountId: string;
  gogRefreshToken: string;
  gogConnected: boolean;
  gogUserId: string;
  xboxClientId: string;
  xboxRefreshToken: string;
  xboxConnected: boolean;
  xboxXuid: string;
  syncIntervalMinutes: number;
  autoSyncOnStart: boolean;
  downloadCovers: boolean;
  accent: 'violet' | 'blue' | 'cyan';
  customFolders: CustomFolder[];
}

export interface EpicConnectInput {
  clientId: string;
  clientSecret: string;
  deploymentId?: string;
}

export interface EpicConnectResult {
  ok: boolean;
  message: string;
  accountId: string | null;
}

export interface AccountConnectResult {
  ok: boolean;
  message: string;
  accountId: string | null;
}

export interface XboxConnectInput {
  clientId: string;
}

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  tagName: string;
  publishedAt: string | null;
  notes: string;
  releaseUrl: string;
  assetName: string | null;
  assetUrl: string | null;
  canAutoInstall: boolean;
  updateAvailable: boolean;
  /** Renseigné quand la vérification automatique est indisponible (dépôt privé). */
  unavailableReason?: string | null;
}

export interface UpdateInstallResult {
  started: boolean;
  message: string;
}

export interface UpdateProgress {
  phase: 'checking' | 'downloading' | 'installing' | 'done' | 'error';
  message: string;
  percent?: number;
}

export type SettingsPatch = Partial<AppSettings>;

export interface BootstrapData {
  games: Game[];
  hiddenGames: Game[];
  platforms: PlatformStatus[];
  stats: DashboardStats;
  settings: AppSettings;
  sync: SyncStatus;
  steamPathDetected: string | null;
  appVersion: string;
}

export interface LaunchResult {
  ok: boolean;
  message: string;
  method: 'steam-uri' | 'executable' | 'store-uri' | null;
}

export type SyncEvent =
  | { type: 'start' }
  | { type: 'progress'; message: string }
  | { type: 'done'; result: SyncResult };

export interface PlaytimeHistoryPoint {
  day: string;
  minutes: number;
  gameId: number | null;
}

export interface NexusAPI {
  bootstrap(): Promise<BootstrapData>;
  sync(): Promise<SyncResult>;
  updateSettings(patch: SettingsPatch): Promise<BootstrapData>;
  epicConnect(input: EpicConnectInput): Promise<EpicConnectResult>;
  epicDisconnect(): Promise<BootstrapData>;
  gogConnect(): Promise<AccountConnectResult>;
  gogDisconnect(): Promise<BootstrapData>;
  rockstarConnect(): Promise<AccountConnectResult>;
  rockstarDisconnect(): Promise<BootstrapData>;
  sessionConnect(platform: PlatformId): Promise<AccountConnectResult>;
  sessionDisconnect(platform: PlatformId): Promise<BootstrapData>;
  xboxConnect(input: XboxConnectInput): Promise<AccountConnectResult>;
  xboxDisconnect(): Promise<BootstrapData>;
  checkUpdate(): Promise<UpdateInfo>;
  installUpdate(info: UpdateInfo): Promise<UpdateInstallResult>;
  onUpdateEvent(listener: (event: UpdateProgress) => void): () => void;
  toggleFavorite(gameId: number): Promise<void>;
  setGameHidden(gameId: number, hidden: boolean): Promise<void>;
  getCover(gameId: number): Promise<string | null>;
  getPlaytimeHistory(gameId?: number, days?: number): Promise<PlaytimeHistoryPoint[]>;
  launchGame(gameId: number): Promise<LaunchResult>;
  isGameRunning(gameId: number): Promise<boolean>;
  revealGame(gameId: number): Promise<void>;
  openExternal(url: string): Promise<void>;
  onSyncEvent(listener: (event: SyncEvent) => void): () => void;
}
