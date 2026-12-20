import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { MapModel } from '../map-core/loader';
import { TAISHO_NIGHT, type Atmosphere } from './atmosphere';
import { buildStructure, type BuiltStructure } from './structures';
import { buildTrees } from './trees';

export interface TokenView {
  id: string;
  name: string;
  x: number;
  y: number;
  size: number;
  hidden: boolean;
  selected: boolean;
  color: string;
}

export interface SceneEvents {
  onDoorClick(structureId: string): void;
  onGroundClick(cell: { x: number; y: number }): void;
  onTokenClick(tokenId: string): void;
}

const CLICK_TOLERANCE_PX = 5;

/** Cena 3D: terreno instanciado, árvores, construções, névoa, tokens e interações. */
export class MapScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly controls: OrbitControls;
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly mapRoot = new THREE.Group();
  private readonly tokenRoot = new THREE.Group();
  private structures = new Map<string, BuiltStructure>();
  private terrainMeshes: THREE.InstancedMesh[] = [];
  private map: MapModel | null = null;
  private frame = 0;
  private disposed = false;
  private downAt: { x: number; y: number } | null = null;
  private readonly atmo: Atmosphere;
  private readonly events: SceneEvents;
  private readonly canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement, events: SceneEvents, atmo: Atmosphere = TAISHO_NIGHT) {
    this.canvas = canvas;
    this.atmo = atmo;
    this.events = events;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    this.scene.background = new THREE.Color(atmo.background);
    this.scene.add(new THREE.HemisphereLight(atmo.ambient, '#0b0b10', atmo.ambientIntensity));
    const moon = new THREE.DirectionalLight(atmo.moonColor, atmo.moonIntensity);
    moon.position.set(-60, 90, -40);
    this.scene.add(moon);
    const lantern = new THREE.PointLight(atmo.lanternColor, atmo.lanternIntensity, 40, 1.5);
    lantern.position.set(0, 6, 0);
    this.scene.add(lantern);
    this.scene.add(this.mapRoot, this.tokenRoot);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 1000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;

    canvas.addEventListener('pointerdown', this.onDown);
    canvas.addEventListener('pointerup', this.onUp);
    window.addEventListener('resize', this.onResize);
    this.onResize();
    this.loop();
  }

  setMap(map: MapModel, doorOpen: Record<string, boolean>): void {
    this.map = map;
    this.clear(this.mapRoot);
    this.terrainMeshes = [];
    this.structures.clear();

    this.buildTerrain(map);
    this.mapRoot.add(buildTrees(map.trees, map.cellMeters, this.atmo));
    for (const s of map.structures) {
      const built = buildStructure(s, map.cellMeters);
      this.structures.set(s.id, built);
      this.mapRoot.add(built.group);
      this.setDoorOpen(s.id, doorOpen[s.id] ?? s.door.open);
    }

    const fog = map.fog ?? {};
    this.scene.fog = fog.enabled === false
      ? null
      : new THREE.FogExp2(fog.color ?? this.atmo.fogColor, fog.density ?? this.atmo.fogDensity);

    const c = map.cellMeters;
    const cx = (map.cols * c) / 2, cz = (map.rows * c) / 2;
    this.controls.target.set(cx, 0, cz);
    this.camera.position.set(cx + map.cols * 0.35, Math.max(map.cols, map.rows) * 0.55, cz + map.rows * 0.9);
    this.controls.update();
  }

  setDoorOpen(structureId: string, open: boolean): void {
    const built = this.structures.get(structureId);
    if (built) built.pivot.rotation.y = open ? built.openAngle : 0;
  }

  setTokens(views: TokenView[]): void {
    if (!this.map) return;
    this.clear(this.tokenRoot);
    for (const v of views) this.tokenRoot.add(this.buildToken(v, this.map.cellMeters));
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.canvas.removeEventListener('pointerdown', this.onDown);
    this.canvas.removeEventListener('pointerup', this.onUp);
    window.removeEventListener('resize', this.onResize);
    this.controls.dispose();
    this.clear(this.mapRoot);
    this.clear(this.tokenRoot);
    this.renderer.dispose();
  }

  private buildTerrain(map: MapModel): void {
    const groups = new Map<string, number[]>();
    map.terrain.forEach((type, i) => {
      const list = groups.get(type);
      if (list) list.push(i); else groups.set(type, [i]);
    });
    const c = map.cellMeters;
    const geo = new THREE.BoxGeometry(c * 0.98, 0.2, c * 0.98);
    const dummy = new THREE.Object3D();
    for (const [type, indices] of groups) {
      const mat = new THREE.MeshStandardMaterial({ color: this.atmo.palette[type] ?? '#444444', roughness: 0.95 });
      const mesh = new THREE.InstancedMesh(geo, mat, indices.length);
      indices.forEach((idx, n) => {
        const x = idx % map.cols, y = Math.floor(idx / map.cols);
        dummy.position.set((x + 0.5) * c, -0.1, (y + 0.5) * c);
        dummy.updateMatrix();
        mesh.setMatrixAt(n, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.userData.terrain = true;
      this.terrainMeshes.push(mesh);
      this.mapRoot.add(mesh);
    }
  }

  private buildToken(v: TokenView, c: number): THREE.Group {
    const g = new THREE.Group();
    g.userData.tokenId = v.id;
    const r = Math.max(0.3, v.size * c * 0.42);
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(r, r * 1.05, 0.5, 28),
      new THREE.MeshStandardMaterial({
        color: v.color, roughness: 0.5, transparent: v.hidden, opacity: v.hidden ? 0.45 : 1,
      }),
    );
    base.position.y = 0.25;
    base.userData.tokenId = v.id;
    g.add(base);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r * 1.15, r * 1.3, 40),
      new THREE.MeshBasicMaterial({ color: this.atmo.palette.token, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.06;
    ring.visible = v.selected;
    g.add(ring);

    const label = makeLabel(v.name);
    label.position.y = r * 2.2 + 1.2;
    label.scale.set(4, 1, 1);
    g.add(label);

    g.position.set((v.x + v.size / 2) * c, 0, (v.y + v.size / 2) * c);
    return g;
  }

  private onDown = (e: PointerEvent): void => { this.downAt = { x: e.clientX, y: e.clientY }; };

  private onUp = (e: PointerEvent): void => {
    if (!this.map || !this.downAt) return;
    const moved = Math.hypot(e.clientX - this.downAt.x, e.clientY - this.downAt.y);
    this.downAt = null;
    if (moved > CLICK_TOLERANCE_PX) return; // foi arrasto da câmera
    const rect = this.canvas.getBoundingClientRect();
    this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const pickables: THREE.Object3D[] = [this.tokenRoot, ...this.terrainMeshes];
    for (const built of this.structures.values()) pickables.push(built.leaf);
    const hit = this.raycaster.intersectObjects(pickables, true)[0];
    if (!hit) return;

    const token = findAncestor(hit.object, (o) => o.userData.tokenId !== undefined);
    if (token) { this.events.onTokenClick(token.userData.tokenId as string); return; }
    const door = findAncestor(hit.object, (o) => o.userData.door === true);
    if (door) { this.events.onDoorClick(door.userData.structureId as string); return; }
    if (hit.object.userData.terrain && hit.point) {
      const c = this.map.cellMeters;
      const x = Math.floor(hit.point.x / c), y = Math.floor(hit.point.z / c);
      if (x >= 0 && y >= 0 && x < this.map.cols && y < this.map.rows) this.events.onGroundClick({ x, y });
    }
  };

  private onResize = (): void => {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };

  /** Remove filhos e libera geometria/material. Texturas de rótulo próprias são liberadas. */
  private clear(root: THREE.Group): void {
    while (root.children.length) {
      const child = root.children.pop()!;
      child.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh || o instanceof THREE.Sprite) {
          if (o instanceof THREE.Mesh || o instanceof THREE.InstancedMesh) o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          for (const m of mats) {
            if (m.userData.ownTexture && 'map' in m && m.map) m.map.dispose();
            m.dispose();
          }
        }
      });
    }
  }

  private loop = (): void => {
    if (this.disposed) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
    this.frame = requestAnimationFrame(this.loop);
  };
}

function findAncestor(obj: THREE.Object3D, pred: (o: THREE.Object3D) => boolean): THREE.Object3D | null {
  for (let o: THREE.Object3D | null = obj; o; o = o.parent) if (pred(o)) return o;
  return null;
}

function makeLabel(text: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256; canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = 'rgba(7,9,15,0.75)';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#e8e2d6';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text.slice(0, 18), 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
  mat.userData.ownTexture = true;
  return new THREE.Sprite(mat);
}
