// Contrato do arquivo de mapa (formatVersion 3), compatível com os JSONs existentes.
// Campos desconhecidos são preservados; campos conhecidos são validados quando presentes.

export type Side = 'north' | 'south' | 'east' | 'west';

/** Metadados por célula (esparsos: todo campo é opcional). */
export interface TerrainMeta {
  moveCost?: number;
  walkable?: boolean;
  blocked?: boolean;
  blocksVision?: boolean;
  cover?: boolean;
  height?: number;
  shape?: string;
  orientation?: string;
  tint?: string;
  wisteria?: unknown;
  [extra: string]: unknown;
}

export interface RoofSpec {
  type: string;          // gable | hip | japanese (aceito; fallback gable)
  mode: string;          // solid | cutaway | hidden
  rise: number;
  overhang: number;
}

export interface DoorSpec {
  side: Side;
  at: number;            // deslocamento em células a partir do início da parede
  open: boolean;
  width: number;         // em células
  height?: number;       // altura da abertura (padrão 2)
  hinge?: 'start' | 'end';
}

export interface Structure {
  id: string;
  name: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  floorY: number;
  wallHeight: number;
  wallMaterial: string;
  floorMaterial: string;
  roofMaterial: string;
  roof: RoofSpec;
  door: DoorSpec;
}

/** Árvore: x/z em coordenadas de célula (fracionárias). */
export interface TreeSpec {
  id: string;
  species: string;
  x: number;
  z: number;
  height: number;
  width: number;
  density?: number;
  rotation?: number;
  blocksMovement?: boolean;
}

export interface FogSpec {
  enabled?: boolean;
  color?: string;
  density?: number;
}

export interface Vital {
  current: number;
  max: number;
}

/** Entidade (token) embutida no mapa. Vitais são opcionais (fallback na cadeia). */
export interface EntitySpec {
  id: string;
  name: string;
  kind?: 'npc' | 'monster' | 'player';
  x: number;
  y: number;
  size?: number;
  hidden?: boolean;
  linkId?: string;
  hp?: Vital;
  breath?: Vital;
}

export interface MapFileV3 {
  formatVersion: 3;
  mapName: string;
  cell: number;
  cols: number;
  rows: number;
  bg: string | null;
  terrain: Record<string, string>;
  terrainMeta: Record<string, TerrainMeta>;
  structures: Structure[];
  trees: TreeSpec[];
  treeOptions: Record<string, unknown>;
  fog: FogSpec;
  entities?: EntitySpec[];
}

export class MapValidationError extends Error {
  readonly issues: string[];
  constructor(source: string, issues: string[]) {
    super(`Mapa inválido (${source}):\n - ${issues.join('\n - ')}`);
    this.name = 'MapValidationError';
    this.issues = issues;
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const SIDES: readonly string[] = ['north', 'south', 'east', 'west'];

export function validateMapFile(raw: unknown, source = 'mapa'): MapFileV3 {
  const issues: string[] = [];
  if (!isObj(raw)) throw new MapValidationError(source, ['a raiz do arquivo deve ser um objeto JSON']);

  const where = (path: string, key: string) => (path ? `${path}.${key}` : key);
  const str = (o: Obj, k: string, path: string, allowEmpty = false) => {
    const v = o[k];
    if (typeof v !== 'string' || (!allowEmpty && v.trim() === '')) issues.push(`${where(path, k)}: texto obrigatório ausente ou inválido`);
    return typeof v === 'string' ? v : '';
  };
  const num = (o: Obj, k: string, path: string, opts: { positive?: boolean; int?: boolean } = {}) => {
    const v = o[k];
    if (typeof v !== 'number' || !Number.isFinite(v)) { issues.push(`${where(path, k)}: número obrigatório ausente ou inválido`); return 0; }
    if (opts.positive && v <= 0) issues.push(`${where(path, k)}: deve ser maior que zero (recebido ${v})`);
    if (opts.int && !Number.isInteger(v)) issues.push(`${where(path, k)}: deve ser inteiro (recebido ${v})`);
    return v;
  };
  const optNum = (o: Obj, k: string, path: string) => {
    if (k in o && o[k] !== undefined && (typeof o[k] !== 'number' || !Number.isFinite(o[k] as number)))
      issues.push(`${where(path, k)}: deve ser número quando presente`);
  };

  if (raw.formatVersion !== 3) issues.push(`formatVersion: esperado 3, recebido ${String(raw.formatVersion)}`);
  str(raw, 'mapName', '');
  num(raw, 'cell', '', { positive: true });
  const cols = num(raw, 'cols', '', { positive: true, int: true });
  const rows = num(raw, 'rows', '', { positive: true, int: true });
  if (raw.bg !== null && typeof raw.bg !== 'string') issues.push('bg: deve ser null ou texto');
  if (!isObj(raw.treeOptions)) issues.push('treeOptions: deve ser um objeto');

  if (!isObj(raw.terrain)) issues.push('terrain: deve ser um objeto "x,y" -> tipo');
  else {
    for (const [key, val] of Object.entries(raw.terrain)) {
      const m = /^(\d+),(\d+)$/.exec(key);
      if (!m) { issues.push(`terrain["${key}"]: chave deve estar no formato "x,y"`); continue; }
      if (Number(m[1]) >= cols || Number(m[2]) >= rows) issues.push(`terrain["${key}"]: fora da grade ${cols}x${rows}`);
      if (typeof val !== 'string' || val === '') issues.push(`terrain["${key}"]: tipo de terreno inválido`);
    }
  }

  if (!isObj(raw.terrainMeta)) issues.push('terrainMeta: deve ser um objeto "x,y" -> metadados');
  else {
    for (const [key, meta] of Object.entries(raw.terrainMeta)) {
      const p = `terrainMeta["${key}"]`;
      if (!isObj(meta)) { issues.push(`${p}: deve ser um objeto`); continue; }
      if ('moveCost' in meta && typeof meta.moveCost !== 'number') issues.push(`${p}.moveCost: deve ser número`);
      for (const flag of ['walkable', 'blocked', 'blocksVision', 'cover'])
        if (flag in meta && typeof meta[flag] !== 'boolean') issues.push(`${p}.${flag}: deve ser booleano`);
      if ('height' in meta && typeof meta.height !== 'number') issues.push(`${p}.height: deve ser número`);
    }
  }

  // trees (opcional nos mapas antigos, mas lista quando presente)
  if (!Array.isArray(raw.trees)) issues.push('trees: deve ser uma lista');
  else {
    raw.trees.forEach((t, i) => {
      const p = `trees[${i}]`;
      if (!isObj(t)) { issues.push(`${p}: deve ser um objeto`); return; }
      str(t, 'id', p); str(t, 'species', p);
      const x = num(t, 'x', p), z = num(t, 'z', p);
      if (x < 0 || z < 0 || x > cols || z > rows) issues.push(`${p}: posição (${x}, ${z}) fora da grade ${cols}x${rows}`);
      num(t, 'height', p, { positive: true }); num(t, 'width', p, { positive: true });
      optNum(t, 'density', p); optNum(t, 'rotation', p);
      if ('blocksMovement' in t && typeof t.blocksMovement !== 'boolean') issues.push(`${p}.blocksMovement: deve ser booleano`);
    });
  }

  // fog (opcional; objeto vazio é válido)
  if (!isObj(raw.fog)) issues.push('fog: deve ser um objeto');
  else {
    if ('enabled' in raw.fog && typeof raw.fog.enabled !== 'boolean') issues.push('fog.enabled: deve ser booleano');
    if ('color' in raw.fog && typeof raw.fog.color !== 'string') issues.push('fog.color: deve ser texto (ex.: "#151b28")');
    optNum(raw.fog, 'density', 'fog');
  }

  if (!Array.isArray(raw.structures)) issues.push('structures: deve ser uma lista');
  else {
    const ids = new Set<string>();
    raw.structures.forEach((s, i) => {
      const p = `structures[${i}]`;
      if (!isObj(s)) { issues.push(`${p}: deve ser um objeto`); return; }
      const id = str(s, 'id', p);
      if (ids.has(id)) issues.push(`${p}.id: id duplicado "${id}"`);
      ids.add(id);
      str(s, 'name', p);
      const x = num(s, 'x', p), y = num(s, 'y', p);
      const w = num(s, 'width', p, { positive: true }), d = num(s, 'depth', p, { positive: true });
      num(s, 'floorY', p); num(s, 'wallHeight', p, { positive: true });
      str(s, 'wallMaterial', p); str(s, 'floorMaterial', p); str(s, 'roofMaterial', p);
      if (x < 0 || y < 0 || x + w > cols || y + d > rows)
        issues.push(`${p}: área (${x},${y}) ${w}x${d} sai da grade ${cols}x${rows}`);
      if (!isObj(s.roof)) issues.push(`${p}.roof: deve ser um objeto`);
      else { str(s.roof, 'type', `${p}.roof`); str(s.roof, 'mode', `${p}.roof`); num(s.roof, 'rise', `${p}.roof`); num(s.roof, 'overhang', `${p}.roof`); }
      if (!isObj(s.door)) issues.push(`${p}.door: deve ser um objeto`);
      else {
        if (!SIDES.includes(s.door.side as string)) issues.push(`${p}.door.side: use north | south | east | west`);
        num(s.door, 'at', `${p}.door`); num(s.door, 'width', `${p}.door`, { positive: true });
        optNum(s.door, 'height', `${p}.door`);
        if ('hinge' in s.door && s.door.hinge !== 'start' && s.door.hinge !== 'end') issues.push(`${p}.door.hinge: use start | end`);
        if (typeof s.door.open !== 'boolean') issues.push(`${p}.door.open: deve ser booleano`);
      }
    });
  }

  // entities embutidas (opcional)
  if ('entities' in raw && raw.entities !== undefined) {
    if (!Array.isArray(raw.entities)) issues.push('entities: deve ser uma lista');
    else {
      const eids = new Set<string>();
      raw.entities.forEach((e, i) => {
        const p = `entities[${i}]`;
        if (!isObj(e)) { issues.push(`${p}: deve ser um objeto`); return; }
        const id = str(e, 'id', p);
        if (eids.has(id)) issues.push(`${p}.id: id duplicado "${id}"`);
        eids.add(id);
        str(e, 'name', p);
        const x = num(e, 'x', p), y = num(e, 'y', p);
        if (x < 0 || y < 0 || x >= cols || y >= rows) issues.push(`${p}: posição (${x},${y}) fora da grade`);
        if ('kind' in e && !['npc', 'monster', 'player'].includes(e.kind as string)) issues.push(`${p}.kind: use npc | monster | player`);
        optNum(e, 'size', p);
        for (const vk of ['hp', 'breath'] as const) {
          const v = e[vk];
          if (v !== undefined && (!isObj(v) || typeof v.current !== 'number' || typeof v.max !== 'number'))
            issues.push(`${p}.${vk}: esperado { current: número, max: número }`);
        }
      });
    }
  }

  if (issues.length) throw new MapValidationError(source, issues);
  return raw as unknown as MapFileV3;
}
