// Plano geométrico puro das construções (sem Three.js): paredes com vão real, verga,
// folha da porta articulada e telhado. Testável em Node.
import type { Structure } from '../map-core/schema';

export const WALL_THICKNESS = 0.35;
export const FRAME_THICKNESS = 0.12;

export interface Box {
  x: number; y: number; z: number;   // centro
  w: number; h: number; d: number;   // tamanhos
}

export interface RoofPlan {
  type: string;
  mode: string;
  x0: number; z0: number;            // canto mínimo (já com beiral)
  w: number; d: number;
  baseY: number;
  rise: number;
  ridgeAlongX: boolean;
  color: string;
}

export interface DoorPlan {
  hingeX: number; hingeY: number; hingeZ: number;
  axisX: boolean;                    // true: porta em parede norte/sul
  length: number;
  height: number;
  sign: 1 | -1;                      // direção da folha a partir da dobradiça
  leafCenter: { x: number; y: number; z: number }; // posição local da folha no pivô
  openAngle: number;                 // rotação Y aberta (radianos)
  thickness: number;
}

export interface StructurePlan {
  id: string;
  walls: Box[];
  lintels: Box[];
  frames: Box[];                     // batentes de madeira em volta do vão
  floor: Box;
  roof: RoofPlan | null;
  door: DoorPlan;
  wallColor: string;
  floorColor: string;
  wallHeight: number;
  floorY: number;
}

const EPS = 1e-6;

export function planStructure(s: Structure, cell: number): StructurePlan {
  const T = WALL_THICKNESS;
  const X0 = s.x * cell, X1 = (s.x + s.width) * cell;
  const Z0 = s.y * cell, Z1 = (s.y + s.depth) * cell;
  const H = s.wallHeight, F = s.floorY;
  const doorH = Math.min(s.door.height ?? 2, H - 0.2);
  const doorW = s.door.width * cell;
  const hinge = s.door.hinge ?? 'start';

  const alongX = s.door.side === 'north' || s.door.side === 'south';
  const runStart = alongX ? X0 : Z0;
  const runEnd = alongX ? X1 : Z1;
  const gapS = Math.min(Math.max(runStart + s.door.at * cell, runStart), runEnd - doorW);
  const gapE = gapS + doorW;

  const walls: Box[] = [];
  const lintels: Box[] = [];

  const addRun = (fixed: number, start: number, end: number, withGap: boolean) => {
    const yMid = F + H / 2;
    const push = (a: number, b: number) => {
      if (b - a <= EPS) return;
      if (alongX) walls.push({ x: (a + b) / 2, y: yMid, z: fixed, w: b - a, h: H, d: T });
      else walls.push({ x: fixed, y: yMid, z: (a + b) / 2, w: T, h: H, d: b - a });
    };
    if (!withGap) { push(start - (alongX ? T / 2 : 0), end + (alongX ? T / 2 : 0)); return; }
    push(start, gapS);
    push(gapE, end);
    const lh = H - doorH;
    if (lh > EPS) {
      const y = F + doorH + lh / 2;
      if (alongX) lintels.push({ x: (gapS + gapE) / 2, y, z: fixed, w: gapE - gapS, h: lh, d: T });
      else lintels.push({ x: fixed, y, z: (gapS + gapE) / 2, w: T, h: lh, d: gapE - gapS });
    }
  };

  const side = s.door.side;
  addRun(Z0, X0, X1, side === 'north');
  addRun(Z1, X0, X1, side === 'south');
  addRun(X0, Z0, Z1, side === 'west');
  addRun(X1, Z0, Z1, side === 'east');

  // Batentes: moldura de madeira ao redor do vão, na face interna da parede.
  const frames: Box[] = [];
  const fy = F + doorH / 2;
  const fixed = side === 'north' ? Z0 : side === 'south' ? Z1 : side === 'west' ? X0 : X1;
  if (alongX) {
    frames.push({ x: gapS, y: fy, z: fixed, w: FRAME_THICKNESS, h: doorH, d: T + 0.04 });
    frames.push({ x: gapE, y: fy, z: fixed, w: FRAME_THICKNESS, h: doorH, d: T + 0.04 });
  } else {
    frames.push({ x: fixed, y: fy, z: gapS, w: T + 0.04, h: doorH, d: FRAME_THICKNESS });
    frames.push({ x: fixed, y: fy, z: gapE, w: T + 0.04, h: doorH, d: FRAME_THICKNESS });
  }

  // Folha da porta: pivô na dobradiça; folha fechada alinhada ao vão.
  const hingeAlong = hinge === 'end' ? gapE : gapS;
  const sign: 1 | -1 = hinge === 'end' ? -1 : 1;
  const half = doorW / 2;
  const door: DoorPlan = alongX
    ? { hingeX: hingeAlong, hingeY: F, hingeZ: fixed, axisX: true, length: doorW, height: doorH, sign,
        leafCenter: { x: sign * half, y: doorH / 2, z: 0 }, openAngle: sign * Math.PI / 2, thickness: 0.2 }
    : { hingeX: fixed, hingeY: F, hingeZ: hingeAlong, axisX: false, length: doorW, height: doorH, sign,
        leafCenter: { x: 0, y: doorH / 2, z: sign * half }, openAngle: sign * Math.PI / 2, thickness: 0.2 };

  const floor: Box = { x: (X0 + X1) / 2, y: F + 0.15, z: (Z0 + Z1) / 2, w: X1 - X0, h: 0.3, d: Z1 - Z0 };

  const ov = Math.max(0, s.roof.overhang);
  const w = X1 - X0 + ov * 2, d = Z1 - Z0 + ov * 2;
  const roof: RoofPlan | null = s.roof.mode === 'hidden' ? null : {
    type: s.roof.type,
    mode: s.roof.mode,
    x0: X0 - ov, z0: Z0 - ov, w, d,
    baseY: F + H,
    rise: Math.max(0.1, s.roof.rise),
    ridgeAlongX: w >= d,
    color: s.roofMaterial,
  };

  return {
    id: s.id,
    walls, lintels, frames, floor, roof, door,
    wallColor: s.wallMaterial,
    floorColor: s.floorMaterial,
    wallHeight: H,
    floorY: F,
  };
}
