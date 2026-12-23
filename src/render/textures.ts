import * as THREE from 'three';
import { seeded } from '../core/math';

/** Height field of worn flagstones -> normal map (rgb) + height (a, used for puddles). */
export function stoneTexture(size: number) {
  const r = seeded(7), h = new Float32Array(size * size);
  const grid = (n: number) => Array.from({ length: n * n }, () => r());
  const octs = [8, 16, 32, 64, 128].map(n => ({ n, g: grid(n) }));
  const noise = (u: number, v: number) => {
    let s = 0, a = 0.5;
    for (const { n, g } of octs) {
      const x = u * n, y = v * n, xi = x | 0, yi = y | 0;
      const fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
      const at = (i: number, j: number) => g[(j % n) * n + (i % n)];
      s += a * ((at(xi, yi) * (1 - sx) + at(xi + 1, yi) * sx) * (1 - sy) + (at(xi, yi + 1) * (1 - sx) + at(xi + 1, yi + 1) * sx) * sy);
      a *= 0.5;
    }
    return s;
  };
  const rows = 6, tilt = Array.from({ length: 64 }, () => [r() - 0.5, r() - 0.5, r()]);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size, v = y / size, row = (v * rows) | 0;
    const cu = (u * 4 + (row % 2) * 0.5) % 4, col = cu | 0;
    const fx = cu - col, fy = v * rows - row;
    const n = noise(u, v);
    const edge = Math.min(Math.min(fx, 1 - fx) * 1.5, Math.min(fy, 1 - fy)) + (n - 0.5) * 0.04;
    const joint = Math.min(1, Math.max(0, edge / 0.045));
    const t = tilt[row * 4 + col];
    h[y * size + x] = joint * (0.62 + t[2] * 0.12 + (fx - 0.5) * t[0] * 0.12 + (fy - 0.5) * t[1] * 0.12) + n * 0.3;
  }
  const px = new Uint8Array(size * size * 4), at = (x: number, y: number) => h[((y + size) % size) * size + ((x + size) % size)];
  const k = size / 110;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * k, dy = (at(x, y - 1) - at(x, y + 1)) * k, l = 1 / Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    px[i] = (dx * l * 0.5 + 0.5) * 255; px[i + 1] = (dy * l * 0.5 + 0.5) * 255; px[i + 2] = (l * 0.5 + 0.5) * 255; px[i + 3] = Math.min(255, at(x, y) * 255);
  }
  const tex = new THREE.DataTexture(px, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.generateMipmaps = true; tex.anisotropy = 8;
  tex.minFilter = THREE.LinearMipmapLinearFilter; tex.magFilter = THREE.LinearFilter; tex.needsUpdate = true;
  return tex;
}

export const NOISE = /* glsl */`
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<5;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}`;
