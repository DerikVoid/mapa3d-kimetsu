import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateMapFile } from '../src/map-core/schema';
import { toMapModel } from '../src/map-core/loader';

const DIR = join(__dirname, '..', 'public', 'maps');
const manifest: Array<{ id: string; file: string }> = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf-8'));
const load = (file: string) => validateMapFile(JSON.parse(readFileSync(join(DIR, file), 'utf-8')), file);

describe('dados reais dos 12 mapas', () => {
  for (const e of manifest) {
    it(`${e.id} valida e normaliza`, () => {
      const raw = load(e.file);
      const m = toMapModel(raw, e.id);
      expect(m.terrain).toHaveLength(raw.cols * raw.rows);
      expect(m.walkable).toHaveLength(raw.cols * raw.rows);
    });
  }

  it('Ep. 4-5 tem 429 árvores em coordenadas de célula dentro da grade', () => {
    const raw = load('episodio-4-5-selecao-final-monte-fujikasane.json');
    expect(raw.trees).toHaveLength(429);
    for (const t of raw.trees) {
      expect(t.x).toBeGreaterThanOrEqual(0); expect(t.x).toBeLessThanOrEqual(raw.cols);
      expect(t.z).toBeGreaterThanOrEqual(0); expect(t.z).toBeLessThanOrEqual(raw.rows);
    }
  });

  it('mapas sem árvores ainda validam (trees vazio)', () => {
    expect(load('episodio-12-interior-mansao-tsuzumi-2.json').trees).toEqual([]);
  });

  it('portas com hinge/height do Ep. 4-5 são aceitas', () => {
    const raw = load('episodio-4-5-selecao-final-monte-fujikasane.json');
    expect(raw.structures.some((s) => s.door.hinge === 'start' && s.door.height === 2.1)).toBe(true);
  });
});

describe('validação de trees, fog e entities', () => {
  const base = {
    formatVersion: 3, mapName: 'T', cell: 1, cols: 10, rows: 10, bg: null,
    terrain: {}, terrainMeta: {}, structures: [], trees: [], treeOptions: {}, fog: {},
  };

  it('rejeita árvore fora da grade', () => {
    const bad = { ...base, trees: [{ id: 'a', species: 'cedar', x: 99, z: 1, height: 5, width: 2 }] };
    expect(() => validateMapFile(bad)).toThrow(/fora da grade/);
  });

  it('rejeita fog.color que não é texto', () => {
    expect(() => validateMapFile({ ...base, fog: { color: 123 } })).toThrow(/fog\.color/);
  });

  it('rejeita entidade com hp mal formado', () => {
    const bad = { ...base, entities: [{ id: 'e', name: 'E', x: 1, y: 1, hp: { current: 'x', max: 3 } }] };
    expect(() => validateMapFile(bad)).toThrow(/hp/);
  });

  it('aceita entidade válida', () => {
    const ok = { ...base, entities: [{ id: 'e', name: 'E', kind: 'npc', x: 1, y: 1, hp: { current: 4, max: 6 } }] };
    expect(() => validateMapFile(ok)).not.toThrow();
  });
});
