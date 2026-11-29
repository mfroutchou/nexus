export type ViewId =
  | 'dashboard'
  | 'library'
  | 'installed'
  | 'not-installed'
  | 'platforms'
  | 'favorites'
  | 'settings';

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'success' | 'error' | 'info';
}
