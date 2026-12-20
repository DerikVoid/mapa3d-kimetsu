import { describe, it, expect } from 'vitest';
import { planStructure } from '../src/scene/structurePlan';
import type { Structure } from '../src/map-core/schema';

const base = (over: Partial<Structure> = {}): Structure => ({
  id: 's', name: 'S', x: 10, y: 10, width: 6, depth: 5, floorY: 0, wallHeight: 3.8,
  wallMaterial: '#402f31', floorMaterial: '#9b7953', roofMaterial: '#4d343e',
  roof: { type: 'gable', mode: 'solid', rise: 1.2, overhang: 0.2 },
  door: { side: 'south', at: 2, open: false, width: 1, height: 2.1, hinge: 'start' },
  ...over,
});

const cell = 1.5;
const X0 = 15, X1 = 24, Z0 = 15, Z1 = 22.5;

describe('plano da construção: vão real na parede', () => {
  it('parede com porta vira dois segmentos + verga; as demais ficam inteiras', () => {
    const p = planStructure(base(), cell);
    // norte, oeste e leste inteiros (3) + sul em 2 segmentos = 5
    expect(p.walls).toHaveLength(5);
    expect(p.lintels).toHaveLength(1);
  });

  it('nenhum segmento de parede cobre o vão da porta (lado sul)', () => {
    const p = planStructure(base(), cell);
    const gapS = X0 + 2 * cell, gapE = gapS + cell;
    const southWalls = p.walls.filter((b) => Math.abs(b.z - Z1) < 1e-6);
    for (const b of southWalls) {
      const a = b.x - b.w / 2, c = b.x + b.w / 2;
      const overlaps = a < gapE - 1e-6 && c > gapS + 1e-6;
      expect(overlaps).toBe(false);
    }
  });

  it('folha da porta tem o comprimento do vão e pivô na dobradiça inicial', () => {
    const p = planStructure(base(), cell);
    expect(p.door.length).toBeCloseTo(cell);
    expect(p.door.axisX).toBe(true);
    expect(p.door.hingeX).toBeCloseTo(X0 + 2 * cell);
    expect(p.door.hingeZ).toBeCloseTo(Z1);
    expect(p.door.sign).toBe(1);
    expect(Math.abs(p.door.openAngle)).toBeCloseTo(Math.PI / 2);
  });

  it('dobradiça "end" inverte o sentido da folha', () => {
    const p = planStructure(base({ door: { side: 'south', at: 2, open: false, width: 1, height: 2, hinge: 'end' } }), cell);
    expect(p.door.sign).toBe(-1);
    expect(p.door.hingeX).toBeCloseTo(X0 + 3 * cell);
  });

  it('deslocamento "at" fora da parede é recortado para caber', () => {
    const p = planStructure(base({ door: { side: 'south', at: 99, open: false, width: 1, height: 2 } }), cell);
    expect(p.door.hingeX + p.door.length).toBeLessThanOrEqual(X1 + 1e-6);
  });

  it('porta em parede leste/oeste usa eixo Z', () => {
    const p = planStructure(base({ door: { side: 'east', at: 1, open: false, width: 1, height: 2 } }), cell);
    expect(p.door.axisX).toBe(false);
    expect(p.door.hingeX).toBeCloseTo(X1);
    expect(p.door.hingeZ).toBeCloseTo(Z0 + 1 * cell);
  });
});

describe('telhado', () => {
  it('mode hidden não gera telhado', () => {
    expect(planStructure(base({ roof: { type: 'gable', mode: 'hidden', rise: 1, overhang: 0 } }), cell).roof).toBeNull();
  });

  it('mode solid gera telhado com beiral e cumeeira no eixo maior', () => {
    const r = planStructure(base(), cell).roof!;
    expect(r.w).toBeCloseTo((X1 - X0) + 0.4);
    expect(r.ridgeAlongX).toBe(true);
    expect(r.baseY).toBeCloseTo(3.8);
  });
});
