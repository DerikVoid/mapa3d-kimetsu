// Ocupação de células: terreno bloqueado, perímetro de construções (exceto porta aberta),
// árvores com blocksMovement e outros tokens. Só valida o destino (sem pathfinding no MVP).
import type { MapModel } from './loader';
import type { Structure } from './schema';

export function structureDoorCells(s: Structure): Array<[number, number]> {
  const cells: Array<[number, number]> = [];
  const start = Math.floor(s.door.at);
  const end = Math.floor(s.door.at + s.door.width - 1e-9);
  switch (s.door.side) {
    case 'north': for (let i = start; i <= end; i++) cells.push([s.x + i, s.y]); break;
    case 'south': for (let i = start; i <= end; i++) cells.push([s.x + i, s.y + s.depth - 1]); break;
    case 'west':  for (let i = start; i <= end; i++) cells.push([s.x, s.y + i]); break;
    case 'east':  for (let i = start; i <= end; i++) cells.push([s.x + s.width - 1, s.y + i]); break;
  }
  return cells;
}

/** Conjunto de índices (y * cols + x) bloqueados para movimento. */
export function blockedCells(map: MapModel, doorOpen: Record<string, boolean>): Set<number> {
  const blocked = new Set<number>();
  map.walkable.forEach((ok, idx) => { if (!ok) blocked.add(idx); });

  for (const s of map.structures) {
    const open = new Set(structureDoorCells(s).map(([x, y]) => y * map.cols + x));
    const isOpen = doorOpen[s.id] ?? s.door.open;
    for (let y = s.y; y < s.y + s.depth; y++) {
      for (let x = s.x; x < s.x + s.width; x++) {
        const onEdge = x === s.x || x === s.x + s.width - 1 || y === s.y || y === s.y + s.depth - 1;
        if (!onEdge) continue;
        const idx = y * map.cols + x;
        if (open.has(idx) && isOpen) continue;
        blocked.add(idx);
      }
    }
  }

  for (const t of map.trees) {
    if (t.blocksMovement === false) continue;
    const x = Math.floor(t.x), z = Math.floor(t.z);
    if (x >= 0 && z >= 0 && x < map.cols && z < map.rows) blocked.add(z * map.cols + x);
  }
  return blocked;
}

export type OccupyResult = { ok: true } | { ok: false; reason: string };

export function canOccupy(
  map: MapModel,
  cell: { x: number; y: number },
  blocked: Set<number>,
  occupiedBy: Set<number> = new Set(),
): OccupyResult {
  if (cell.x < 0 || cell.y < 0 || cell.x >= map.cols || cell.y >= map.rows) return { ok: false, reason: 'fora do mapa' };
  const idx = cell.y * map.cols + cell.x;
  if (occupiedBy.has(idx)) return { ok: false, reason: 'célula ocupada por outro token' };
  if (blocked.has(idx)) return { ok: false, reason: 'célula bloqueada (terreno, parede ou árvore)' };
  return { ok: true };
}
