import { validateMapFile, type MapFileV3, type Structure, type TreeSpec, type FogSpec, type EntitySpec } from './schema';

export interface ManifestEntry {
  id: string;
  file: string;
  title: string;
  source: string;
}

/** Modelo normalizado usado pela cena (terreno em array plano: índice = y * cols + x). */
export interface MapModel {
  id: string;
  name: string;
  cellMeters: number;
  cols: number;
  rows: number;
  terrain: string[];
  walkable: boolean[];
  structures: Structure[];
  trees: TreeSpec[];
  fog: FogSpec;
  entities: EntitySpec[];
  raw: MapFileV3;
}

export function toMapModel(raw: MapFileV3, id: string): MapModel {
  const total = raw.cols * raw.rows;
  const terrain = new Array<string>(total).fill('terra');
  const walkable = new Array<boolean>(total).fill(true);
  for (const [key, type] of Object.entries(raw.terrain)) {
    const [x, y] = key.split(',').map(Number);
    terrain[y * raw.cols + x] = type;
  }
  // Regra padrão: célula é andável, exceto se walkable === false ou blocked === true.
  for (const [key, meta] of Object.entries(raw.terrainMeta)) {
    const [x, y] = key.split(',').map(Number);
    walkable[y * raw.cols + x] = meta.walkable !== false && meta.blocked !== true;
  }
  return {
    id,
    name: raw.mapName,
    cellMeters: raw.cell,
    cols: raw.cols,
    rows: raw.rows,
    terrain,
    walkable,
    structures: raw.structures,
    trees: raw.trees,
    fog: raw.fog,
    entities: raw.entities ?? [],
    raw,
  };
}

function mapsBase(): string {
  const base = import.meta.env?.BASE_URL ?? '/';
  return `${base.replace(/\/$/, '')}/maps`;
}

export async function loadManifest(): Promise<ManifestEntry[]> {
  const res = await fetch(`${mapsBase()}/manifest.json`);
  if (!res.ok) throw new Error(`Não foi possível ler manifest.json (HTTP ${res.status})`);
  return (await res.json()) as ManifestEntry[];
}

export async function loadMap(entry: ManifestEntry): Promise<MapModel> {
  const res = await fetch(`${mapsBase()}/${entry.file}`);
  if (!res.ok) throw new Error(`Arquivo ${entry.file} não encontrado (HTTP ${res.status})`);
  const json: unknown = await res.json();
  return toMapModel(validateMapFile(json, entry.file), entry.id);
}
