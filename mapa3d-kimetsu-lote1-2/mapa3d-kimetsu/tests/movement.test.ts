import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateMapFile } from '../src/map-core/schema';
import { toMapModel, type MapModel } from '../src/map-core/loader';
import { blockedCells, canOccupy, structureDoorCells } from '../src/map-core/movement';

const DIR = join(__dirname, '..', 'public', 'maps');
const loadModel = (file: string): MapModel =>
  toMapModel(validateMapFile(JSON.parse(readFileSync(join(DIR, file), 'utf-8')), file), file);

describe('movimento: destino válido e bloqueios', () => {
  const model = loadModel('episodio-7-asakusa-encontro-nas-sombras.json');
  const s = model.structures[0];

  it('perímetro da construção bloqueia, com exceção da porta aberta', () => {
    const doorCell = structureDoorCells(s)[0];
    const idx = doorCell[1] * model.cols + doorCell[0];
    expect(blockedCells(model, { [s.id]: true }).has(idx)).toBe(false);
    expect(blockedCells(model, { [s.id]: false }).has(idx)).toBe(true);
  });

  it('célula interna da construção não é bloqueada pelo perímetro', () => {
    const interior = (s.y + 1) * model.cols + (s.x + 1);
    expect(blockedCells(model, {}).has(interior)).toBe(false);
  });

  it('fora da grade é rejeitado', () => {
    const r = canOccupy(model, { x: -1, y: 0 }, new Set());
    expect(r.ok).toBe(false);
  });

  it('outro token na célula é rejeitado', () => {
    const occupied = new Set([2 * model.cols + 2]);
    const r = canOccupy(model, { x: 2, y: 2 }, new Set(), occupied);
    expect(r).toEqual({ ok: false, reason: 'célula ocupada por outro token' });
  });

  it('árvore com blocksMovement bloqueia a célula da árvore', () => {
    const model4 = loadModel('episodio-4-5-selecao-final-monte-fujikasane.json');
    const t = model4.trees.find((tree) => tree.blocksMovement !== false)!;
    const idx = Math.floor(t.z) * model4.cols + Math.floor(t.x);
    expect(blockedCells(model4, {}).has(idx)).toBe(true);
  });
});
