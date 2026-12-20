import * as THREE from 'three';
import type { TreeSpec } from '../map-core/schema';
import { type Atmosphere, treeStyle } from './atmosphere';

/** Hash determinístico (0..1) a partir do id: variação estável entre recargas. */
export function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}

/**
 * Árvores por espécie usando InstancedMesh (um draw call por espécie e parte).
 * Coordenadas de árvore estão em células: world = célula * cell.
 * `rotation` é tratado como radianos; `density` (0.5–1.5) escala a copa.
 */
export function buildTrees(trees: TreeSpec[], cell: number, atmo: Atmosphere): THREE.Group {
  const group = new THREE.Group();
  const bySpecies = new Map<string, TreeSpec[]>();
  for (const t of trees) {
    const list = bySpecies.get(t.species);
    if (list) list.push(t); else bySpecies.set(t.species, [t]);
  }

  const trunkGeo = new THREE.CylinderGeometry(0.6, 0.8, 1, 6);
  const canopyGeo = new THREE.IcosahedronGeometry(1, 1);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  for (const [species, list] of bySpecies) {
    const style = treeStyle(atmo, species);
    const trunk = new THREE.InstancedMesh(trunkGeo,
      new THREE.MeshStandardMaterial({ color: style.trunk, roughness: 0.9 }), list.length);
    const canopy = new THREE.InstancedMesh(canopyGeo,
      new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.8, flatShading: true }), list.length);

    list.forEach((t, i) => {
      const k = 0.85 + hash01(t.id) * 0.3;
      const density = Math.min(Math.max(t.density ?? 1, 0.5), 1.5);
      const h = t.height * k;
      const trunkH = h * 0.55;
      const trunkR = 0.12 * Math.max(t.width, 0.5);
      const r = Math.max(t.width * 0.9, 0.8) * k * density;

      dummy.position.set(t.x * cell, 0, t.z * cell);
      dummy.rotation.set(0, t.rotation ?? 0, 0);
      dummy.scale.set(1, 1, 1);

      dummy.position.y = trunkH / 2;
      dummy.scale.set(trunkR, trunkH, trunkR);
      dummy.updateMatrix();
      trunk.setMatrixAt(i, dummy.matrix);

      dummy.position.y = h * 0.7;
      dummy.scale.set(r, r * 1.1, r);
      dummy.updateMatrix();
      canopy.setMatrixAt(i, dummy.matrix);
      canopy.setColorAt(i, color.set(style.canopy[Math.floor(hash01(t.id + 'c') * style.canopy.length)]));
    });

    trunk.instanceMatrix.needsUpdate = true;
    canopy.instanceMatrix.needsUpdate = true;
    if (canopy.instanceColor) canopy.instanceColor.needsUpdate = true;
    group.add(trunk, canopy);
  }
  return group;
}
