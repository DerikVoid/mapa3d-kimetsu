// Persistência local (somente no navegador). Nunca escreve na ficha original.
import { isVital, type Stat, type Vital, type VitalsBag } from './vitals';
import type { EntitySpec } from '../map-core/schema';

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface TokenOverride {
  x?: number;
  y?: number;
  hidden?: boolean;
  name?: string;
}

export interface TokenState {
  overrides: Record<string, TokenOverride>;
  created: EntitySpec[];
}

export interface Snapshot {
  source: string;
  importedAt: string;
  characters: Record<string, VitalsBag & { name?: string }>;
}

const k = {
  vitals: (m: string) => `mapa3d-kimetsu:vitals:${m}`,
  tokens: (m: string) => `mapa3d-kimetsu:tokens:${m}`,
  notes: (m: string) => `mapa3d-kimetsu:notes:${m}`,
  snapshot: 'mapa3d-kimetsu:snapshot',
};

const defaultStore = (): KeyValueStore | null => {
  try { return typeof localStorage !== 'undefined' ? localStorage : null; } catch { return null; }
};

function readJson<T>(store: KeyValueStore | null, key: string, fallback: T): T {
  try {
    const raw = store?.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}

function writeJson(store: KeyValueStore | null, key: string, value: unknown): void {
  try { store?.setItem(key, JSON.stringify(value)); } catch { /* armazenamento cheio/indisponível */ }
}

export class LocalStore {
  constructor(private readonly store: KeyValueStore | null = defaultStore()) {}

  loadSavedVitals(mapId: string): Record<string, VitalsBag> {
    return readJson(this.store, k.vitals(mapId), {});
  }

  saveVital(mapId: string, entityId: string, stat: Stat, value: Vital): void {
    const all = this.loadSavedVitals(mapId);
    all[entityId] = { ...all[entityId], [stat]: value };
    writeJson(this.store, k.vitals(mapId), all);
  }

  loadTokenState(mapId: string): TokenState {
    return readJson(this.store, k.tokens(mapId), { overrides: {}, created: [] });
  }

  saveTokenState(mapId: string, state: TokenState): void {
    writeJson(this.store, k.tokens(mapId), state);
  }

  loadNotes(mapId: string): string {
    return readJson(this.store, k.notes(mapId), '');
  }

  saveNotes(mapId: string, text: string): void {
    writeJson(this.store, k.notes(mapId), text.slice(0, 2000));
  }

  loadSnapshot(): Snapshot | null {
    return readJson<Snapshot | null>(this.store, k.snapshot, null);
  }

  saveSnapshot(s: Snapshot): void {
    writeJson(this.store, k.snapshot, s);
  }

  clearSnapshot(): void {
    try { this.store?.setItem(k.snapshot, 'null'); } catch { /* ignore */ }
  }
}

/**
 * Valida o arquivo de snapshot exportado manualmente da ficha.
 * Contrato: { format: "nexus-ficha-snapshot", version: 1, characters: { [id]: { hp?, breath?, name? } } }
 * Ajuste este contrato ao formato real de exportação da ficha na próxima etapa.
 */
export function parseSnapshot(json: unknown, sourceName = 'ficha'): Snapshot {
  const issues: string[] = [];
  if (typeof json !== 'object' || json === null) throw new Error('Snapshot inválido: a raiz deve ser um objeto JSON.');
  const o = json as Record<string, unknown>;
  if (o.format !== 'nexus-ficha-snapshot') issues.push('format: esperado "nexus-ficha-snapshot"');
  if (o.version !== 1) issues.push('version: esperado 1');
  const chars = o.characters;
  const characters: Snapshot['characters'] = {};
  if (typeof chars !== 'object' || chars === null || Array.isArray(chars)) issues.push('characters: deve ser um objeto por id');
  else {
    for (const [id, c] of Object.entries(chars as Record<string, unknown>)) {
      if (typeof c !== 'object' || c === null) { issues.push(`characters["${id}"]: deve ser um objeto`); continue; }
      const entry = c as Record<string, unknown>;
      const bag: VitalsBag & { name?: string } = {};
      if (entry.hp !== undefined) { if (isVital(entry.hp)) bag.hp = entry.hp; else issues.push(`characters["${id}"].hp: { current, max } inválido`); }
      if (entry.breath !== undefined) { if (isVital(entry.breath)) bag.breath = entry.breath; else issues.push(`characters["${id}"].breath: { current, max } inválido`); }
      if (typeof entry.name === 'string') bag.name = entry.name;
      characters[id] = bag;
    }
  }
  if (issues.length) throw new Error(`Snapshot inválido:\n - ${issues.join('\n - ')}`);
  return { source: sourceName, importedAt: new Date().toISOString(), characters };
}
