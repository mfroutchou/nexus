/**
 * Lecteur minimal du format Valve KeyValue (VDF).
 * Utilisé pour les `libraryfolders.vdf` et `appmanifest_*.acf` de Steam.
 * Aucune dépendance externe : le format est analysé directement.
 */

export interface VdfNode {
  [key: string]: string | VdfNode;
}

export function parseVdf(input: string): VdfNode {
  let i = 0;
  const length = input.length;

  const skip = (): void => {
    while (i < length) {
      const char = input[i];
      if (/\s/.test(char)) {
        i += 1;
        continue;
      }
      if (char === '/' && input[i + 1] === '/') {
        while (i < length && input[i] !== '\n') i += 1;
        continue;
      }
      if (char === '/' && input[i + 1] === '*') {
        i += 2;
        while (i < length && !(input[i] === '*' && input[i + 1] === '/')) i += 1;
        i += 2;
        continue;
      }
      break;
    }
  };

  const readToken = (): string => {
    skip();
    if (input[i] === '"') {
      i += 1;
      let value = '';
      while (i < length && input[i] !== '"') {
        if (input[i] === '\\') {
          i += 1;
          const escaped = input[i];
          if (escaped === 'n') value += '\n';
          else if (escaped === 't') value += '\t';
          else if (escaped === 'r') value += '\r';
          else if (escaped !== undefined) value += escaped;
          i += 1;
        } else {
          value += input[i];
          i += 1;
        }
      }
      if (i < length) i += 1; // guillemet fermant
      return value;
    }
    const start = i;
    while (i < length && !/[\s{}"]/.test(input[i])) i += 1;
    return input.slice(start, i);
  };

  const parsePairs = (): VdfNode => {
    const node: VdfNode = {};
    skip();
    while (i < length && input[i] !== '}') {
      const before = i;
      const key = readToken();
      if (!key) {
        if (i === before) i += 1;
        continue;
      }
      skip();
      if (input[i] === '{') {
        i += 1;
        node[key] = parsePairs();
        if (i < length && input[i] === '}') i += 1;
      } else {
        node[key] = readToken();
      }
      skip();
      if (i === before) i += 1;
    }
    return node;
  };

  return parsePairs();
}

export function vdfValue(node: VdfNode | undefined, ...path: string[]): string | undefined {
  let current: string | VdfNode | undefined = node;
  for (const key of path) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = current[key];
  }
  return typeof current === 'string' ? current : undefined;
}

export interface SteamManifest {
  appid: string;
  name: string;
  installDir: string;
  sizeOnDisk: number;
  lastUpdated: number;
}

export function parseAppManifest(contents: string): SteamManifest | null {
  const root = parseVdf(contents);
  const state = root.AppState;
  if (typeof state !== 'object') return null;
  const appid = vdfValue(state, 'appid');
  if (!appid || !/^\d+$/.test(appid)) return null;
  return {
    appid,
    name: vdfValue(state, 'name') || `Application ${appid}`,
    installDir: vdfValue(state, 'installdir') || '',
    sizeOnDisk: Number(vdfValue(state, 'SizeOnDisk') ?? 0) || 0,
    lastUpdated: Number(vdfValue(state, 'LastUpdated') ?? 0) || 0,
  };
}
