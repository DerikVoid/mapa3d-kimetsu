import * as THREE from 'three';
import type { Structure } from '../map-core/schema';
import { planStructure, type RoofPlan } from './structurePlan';
import { proceduralTexture } from './textures';

export interface BuiltStructure {
  id: string;
  group: THREE.Group;
  pivot: THREE.Group;   // gira na dobradiça da porta
  leaf: THREE.Mesh;     // folha da porta (userData.door = true)
  openAngle: number;
}

/** Monta paredes com vão real, verga, batentes, folha articulada e telhado. */
export function buildStructure(s: Structure, cell: number): BuiltStructure {
  const p = planStructure(s, cell);
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({ color: p.wallColor, map: proceduralTexture('plaster'), roughness: 0.85 });
  const floorMat = new THREE.MeshStandardMaterial({ color: p.floorColor, map: proceduralTexture('wood'), roughness: 0.9 });
  const frameMat = new THREE.MeshStandardMaterial({ color: '#2b1d16', roughness: 0.8 });

  const box = (b: { x: number; y: number; z: number; w: number; h: number; d: number }, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), mat);
    m.position.set(b.x, b.y, b.z);
    group.add(m);
  };

  box(p.floor, floorMat);
  p.walls.forEach((b) => box(b, wallMat));
  p.lintels.forEach((b) => box(b, wallMat));
  p.frames.forEach((b) => box(b, frameMat));

  const d = p.door;
  const pivot = new THREE.Group();
  pivot.position.set(d.hingeX, d.hingeY, d.hingeZ);
  const leafMat = new THREE.MeshStandardMaterial({ color: '#c9b58a', map: proceduralTexture('shoji'), roughness: 0.7 });
  const leaf = new THREE.Mesh(
    d.axisX ? new THREE.BoxGeometry(d.length, d.height, d.thickness) : new THREE.BoxGeometry(d.thickness, d.height, d.length),
    leafMat,
  );
  leaf.position.set(d.leafCenter.x, d.leafCenter.y, d.leafCenter.z);
  leaf.userData = { structureId: s.id, door: true };
  pivot.add(leaf);
  group.add(pivot);

  if (p.roof) group.add(buildRoof(p.roof));
  return { id: s.id, group, pivot, leaf, openAngle: d.openAngle };
}

function buildRoof(r: RoofPlan): THREE.Mesh {
  const cutaway = r.mode === 'cutaway';
  const mat = new THREE.MeshStandardMaterial({
    color: r.color, roughness: 0.8, side: THREE.DoubleSide,
    transparent: cutaway, opacity: cutaway ? 0.35 : 1, depthWrite: !cutaway,
  });
  const geo = r.type === 'hip' ? pyramidGeometry(r.w, r.d, r.rise) : prismGeometry(r.w, r.d, r.rise, r.ridgeAlongX);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(r.x0 + r.w / 2, r.baseY, r.z0 + r.d / 2);
  return mesh;
}

type V3 = [number, number, number];

function toGeometry(tris: V3[][]): THREE.BufferGeometry {
  const positions: number[] = [];
  for (const tri of tris) for (const v of tri) positions.push(v[0], v[1], v[2]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return geo;
}

/** Telhado de duas águas. Cumeeira ao longo do eixo maior. Origem na base central. */
export function prismGeometry(w: number, d: number, rise: number, ridgeAlongX: boolean): THREE.BufferGeometry {
  const L = Math.max(w, d), S = Math.min(w, d);
  const hL = L / 2, hS = S / 2, h = rise;
  // (u ao longo da cumeeira, v transversal) -> (x, y, z)
  const p = (u: number, y: number, v: number): V3 => (ridgeAlongX ? [u, y, v] : [v, y, u]);
  const A = p(-hL, 0, -hS), B = p(hL, 0, -hS), C = p(hL, 0, hS), D = p(-hL, 0, hS);
  const R1 = p(-hL, h, 0), R2 = p(hL, h, 0);
  return toGeometry([
    [A, B, R2], [A, R2, R1],
    [D, C, R2], [D, R2, R1],
    [A, D, R1],
    [B, R2, C],
  ]);
}

/** Telhado de quatro águas (hip): pirâmide sobre a base retangular. */
export function pyramidGeometry(w: number, d: number, rise: number): THREE.BufferGeometry {
  const hw = w / 2, hd = d / 2;
  const P0: V3 = [-hw, 0, -hd], P1: V3 = [hw, 0, -hd], P2: V3 = [hw, 0, hd], P3: V3 = [-hw, 0, hd];
  const apex: V3 = [0, rise, 0];
  return toGeometry([[P0, P1, apex], [P1, P2, apex], [P2, P3, apex], [P3, P0, apex]]);
}
