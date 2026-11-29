/** Chiffrement des secrets avec le trousseau système (Electron safeStorage). */
import { safeStorage } from 'electron';

export function encryptSecret(plain: string): string {
  if (!plain) return '';
  if (!safeStorage.isEncryptionAvailable()) return `plain:${plain}`;
  return `enc:${safeStorage.encryptString(plain).toString('base64')}`;
}

export function decryptSecret(stored: string): string {
  if (!stored) return '';
  if (stored.startsWith('plain:')) return stored.slice(6);
  if (!stored.startsWith('enc:')) return stored; // Valeurs historiques non chiffrées.
  try {
    return safeStorage.decryptString(Buffer.from(stored.slice(4), 'base64'));
  } catch {
    return '';
  }
}
