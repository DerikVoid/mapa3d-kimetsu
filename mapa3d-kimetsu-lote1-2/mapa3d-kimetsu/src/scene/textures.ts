import * as THREE from 'three';

// Texturas procedurais leves (canvas), sem arquivos binários. Cacheadas por tipo.
type Kind = 'plaster' | 'wood' | 'shoji' | 'stone';
const cache = new Map<Kind, THREE.CanvasTexture>();

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function proceduralTexture(kind: Kind): THREE.CanvasTexture {
  const hit = cache.get(kind);
  if (hit) return hit;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const rand = rng(kind.length * 9973);

  if (kind === 'plaster') {
    ctx.fillStyle = '#d9d0bd';
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(90,70,50,${rand() * 0.08})`;
      ctx.fillRect(rand() * size, rand() * size, 2, 2);
    }
  } else if (kind === 'wood') {
    ctx.fillStyle = '#6b4a32';
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 6) {
      ctx.fillStyle = `rgba(30,18,10,${0.15 + rand() * 0.2})`;
      ctx.fillRect(x, 0, 1 + rand() * 2, size);
    }
  } else if (kind === 'shoji') {
    ctx.fillStyle = '#ece3c8';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#5a4330';
    ctx.lineWidth = 4;
    for (let i = 0; i <= size; i += 32) {
      ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, size); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, i); ctx.lineTo(size, i); ctx.stroke();
    }
  } else {
    ctx.fillStyle = '#8a8178';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#5b4a35';
    ctx.lineWidth = 3;
    ctx.strokeRect(0, 0, size, size);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(40,30,20,${rand() * 0.15})`;
      ctx.fillRect(rand() * size, rand() * size, 3, 3);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  cache.set(kind, tex);
  return tex;
}
