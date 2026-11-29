export function formatBytes(bytes: number): string {
  if (!bytes || bytes < 0) return '—';
  const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 100 || unit === 0 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function formatPlaytime(minutes: number): string {
  if (!minutes) return '—';
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  if (hours === 0) return `${remaining} min`;
  return remaining ? `${hours} h ${remaining}` : `${hours} h`;
}

export function formatDate(timestamp: number | null): string {
  if (!timestamp) return '—';
  return new Date(timestamp * (timestamp < 1e11 ? 1000 : 1)).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatRelative(timestamp: number | null): string {
  if (!timestamp) return 'Jamais';
  const ms = timestamp < 1e11 ? timestamp * 1000 : timestamp;
  const elapsed = Date.now() - ms;
  if (elapsed < 0) return 'À l’instant';
  const minutes = Math.floor(elapsed / 60000);
  if (minutes < 1) return 'À l’instant';
  if (minutes < 60) return `Il y a ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Il y a ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `Il y a ${days} j`;
  return formatDate(timestamp);
}

export function platformLabel(id: string): string {
  const labels: Record<string, string> = {
    steam: 'Steam',
    epic: 'Epic Games',
    ubisoft: 'Ubisoft Connect',
    rockstar: 'Rockstar',
    ea: 'EA App',
    battlenet: 'Battle.net',
    gog: 'GOG Galaxy',
    xbox: 'Xbox',
  };
  return labels[id] ?? id;
}
