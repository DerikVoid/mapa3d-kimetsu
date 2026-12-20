import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateMapFile, MapValidationError } from '../src/map-core/schema';
import { toMapModel } from '../src/map-core/loader';

const MAPS_DIR = join(__dirname, '..', 'public', 'maps');
const manifest: Array<{ id: string; file: string; title: string }> =
  JSON.parse(readFileSync(join(MAPS_DIR, 'manifest.json'), 'utf-8'));

describe('mapas existentes (12 JSONs copiados)', () => {
  it('manifest lista 12 mapas', () => {
    expect(manifest).toHaveLength(12);
  });

  for (const entry of manifest) {
    it(`valida e normaliza ${entry.id}`, () => {
      const raw = JSON.parse(readFileSync(join(MAPS_DIR, entry.file), 'utf-8'));
      const map = validateMapFile(raw, entry.file);
      const model = toMapModel(map, entry.id);
      expect(model.terrain).toHaveLength(map.cols * map.rows);
      expect(model.cellMeters).toBeGreaterThan(0);
      expect(model.name).toBe(entry.title);
    });
  }
});

describe('mensagens de erro', () => {
  const base = {
    formatVersion: 3, mapName: 'Teste', cell: 1.5, cols: 10, rows: 10, bg: null,
    terrain: { '0,0': 'madeira' }, terrainMeta: { '0,0': { moveCost: 1, walkable: true } },
    structures: [], trees: [], treeOptions: {}, fog: {},
  };

  it('aceita mapa mínimo válido', () => {
    expect(() => validateMapFile(base)).not.toThrow();
  });

  it('informa campo ausente com caminho', () => {
    const bad = { ...base, cols: undefined };
    try { validateMapFile(bad, 'x.json'); throw new Error('não lançou'); }
    catch (e) {
      expect(e).toBeInstanceOf(MapValidationError);
      expect((e as MapValidationError).issues.join('\n')).toMatch(/cols/);
    }
  });

  it('rejeita formatVersion diferente de 3', () => {
    expect(() => validateMapFile({ ...base, formatVersion: 2 })).toThrow(/formatVersion/);
  });

  it('rejeita célula de terreno fora da grade', () => {
    expect(() => validateMapFile({ ...base, terrain: { '99,0': 'terra' } })).toThrow(/fora da grade/);
  });

  it('rejeita porta com lado inválido', () => {
    const s = { id: 'a', name: 'A', x: 0, y: 0, width: 2, depth: 2, floorY: 0, wallHeight: 3,
      wallMaterial: '#000', floorMaterial: '#000', roofMaterial: '#000',
      roof: { type: 'japanese', mode: 'hidden', rise: 1, overhang: 0 },
      door: { side: 'up', at: 0, open: false, width: 1 } };
    expect(() => validateMapFile({ ...base, structures: [s] })).toThrow(/door\.side/);
  });
});
