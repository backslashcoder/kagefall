import * as THREE from 'three';
import { type Pose } from './pose';
import { clamp, damp } from '../core/math';

export const L = { torso: 0.27, neck: 0.2, shoulder: 0.175, hip: 0.085, upper: 0.29, fore: 0.3, thigh: 0.445, shin: 0.44, ankle: 0.055 };
export type WeaponKind = 'katana' | 'spear' | 'club' | 'odachi';
export type Hat = 'none' | 'straw' | 'hood' | 'helm' | 'oni';
export interface Look { scale: number; bulk: number; accent: number; weapon: WeaponKind; hat: Hat; cloth: number }
export const WEAPON_TIP: Record<WeaponKind, number> = { katana: 0.96, spear: 1.5, club: 1.12, odachi: 1.42 };
const JN = ['hip', 'chest', 'neck', 'head', 'rs', 're', 'rh', 'ls', 'le', 'lh', 'rp', 'rk', 'rf', 'lp', 'lk', 'lf'] as const;
export type JointName = (typeof JN)[number];
/** Tiny bright highlights would otherwise smear into huge blobs of bloom. */
const CLAMP = ['#include <opaque_fragment>', 'outgoingLight=min(outgoingLight,vec3(2.6));\n#include <opaque_fragment>'] as const;
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), RAD = Math.PI / 180;
const t1 = V(), t2 = V(), t3 = V(), mat4 = new THREE.Matrix4();

const limb = (len: number, r0: number, r1: number, belly = 0) => {
  const pts: THREE.Vector2[] = [], n = 5;
  for (let i = 0; i <= n; i++) { const a = -Math.PI / 2 + (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * r0), Math.sin(a) * r0)); }
  for (let i = 1; i < 7; i++) { const k = i / 7; pts.push(new THREE.Vector2(r0 + (r1 - r0) * k + Math.sin(Math.min(1, k * 1.35) * Math.PI) * belly, len * k)); }
  for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI / 2; pts.push(new THREE.Vector2(Math.max(0.0001, Math.cos(a) * r1), len + Math.sin(a) * r1)); }
  return new THREE.LatheGeometry(pts, 14);
};

function weaponMesh(kind: WeaponKind, accent: number) {
  const g = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xcfdcec, metalness: 0.95, roughness: 0.16, envMapIntensity: 2.4, emissive: accent, emissiveIntensity: 0 });
  steel.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace(...CLAMP); };
  const wrap = new THREE.MeshStandardMaterial({ color: 0x15100e, roughness: 0.8 }), gold = new THREE.MeshStandardMaterial({ color: 0xb98a3e, metalness: 1, roughness: 0.3 });
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, y = 0) => { const o = new THREE.Mesh(geo, m); o.position.y = y; o.castShadow = true; g.add(o); return o; };
  const blade = (len: number, w: number, curve: number) => {
    const s = new THREE.Shape(), n = 14, c = (k: number) => -curve * k * k;
    s.moveTo(-w / 2, 0);
    for (let i = 1; i <= n; i++) s.lineTo(-w / 2 + c(i / n), (len * i) / n);
    for (let i = n; i >= 0; i--) { const k = i / n; s.lineTo(w / 2 * (k > 0.93 ? (1 - k) / 0.07 : 1) + c(k) - (k > 0.93 ? w * 0.4 * (1 - (1 - k) / 0.07) : 0), len * Math.min(k, 0.985)); }
    return new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 1 }).translate(0, 0, -0.003);
  };
  if (kind === 'katana' || kind === 'odachi') {
    const big = kind === 'odachi', tip = WEAPON_TIP[kind], w = big ? 0.075 : 0.034;
    add(blade(tip - 0.08, w, big ? 0.13 : 0.075), steel, 0.08);
    add(new THREE.CylinderGeometry(big ? 0.085 : 0.055, big ? 0.085 : 0.055, 0.014, 18), gold, 0.075);
    add(new THREE.CylinderGeometry(0.019, 0.021, big ? 0.42 : 0.3, 10), wrap, big ? -0.12 : -0.07);
  } else if (kind === 'spear') {
    add(new THREE.CylinderGeometry(0.017, 0.017, 2, 10), wrap, 0.2); add(blade(0.34, 0.055, 0.02), steel, 1.17);
    add(new THREE.CylinderGeometry(0.03, 0.022, 0.09, 10), gold, 1.15);
  } else {
    add(new THREE.CylinderGeometry(0.1, 0.045, 0.95, 8), new THREE.MeshStandardMaterial({ color: 0x20242b, metalness: 0.8, roughness: 0.4 }), 0.62);
    add(new THREE.CylinderGeometry(0.028, 0.03, 0.4, 10), wrap, -0.03);
    for (let i = 0; i < 24; i++) { const a = i * 2.4, y = 0.35 + (i / 24) * 0.68, s = add(new THREE.ConeGeometry(0.022, 0.06, 5), steel, y); const r = 0.055 + (y - 0.15) * 0.052; s.position.x = Math.cos(a) * r; s.position.z = Math.sin(a) * r; s.quaternion.setFromUnitVectors(UP, new THREE.Vector3(Math.cos(a), 0, Math.sin(a))); }
  }
  return { group: g, steel };
}

class Cloth {
  mesh: THREE.Mesh; private p: THREE.Vector3[]; private o: THREE.Vector3[]; private pos: THREE.BufferAttribute;
  constructor(private n: number, private seg: number, private w: number, color: number, private phase: number) {
    this.p = Array.from({ length: n }, V); this.o = Array.from({ length: n }, V);
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.pos.setUsage(THREE.DynamicDrawUsage); g.setAttribute('position', this.pos);
    const ix: number[] = []; for (let i = 0; i < n - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
    const c = new THREE.Color(color);
    this.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: c, side: 2, roughness: 0.75, emissive: c, emissiveIntensity: 0.28 }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
  }
  reset(a: THREE.Vector3, dir: number) { this.p.forEach((p, i) => { p.set(a.x - dir * i * this.seg, a.y - i * 0.02, a.z); this.o[i].copy(p); }); }
  update(dt: number, a: THREE.Vector3, back: THREE.Vector3, time: number) {
    if (dt <= 0) return;
    if (this.p[0].distanceToSquared(a) > 4) this.reset(a, -back.x || 1);
    const h = Math.min(dt, 1 / 40);
    this.p[0].copy(a);
    for (let i = 1; i < this.n; i++) {
      const p = this.p[i], o = this.o[i], k = i / this.n;
      t1.copy(p).sub(o).multiplyScalar(0.94); o.copy(p); p.add(t1);
      p.x += (back.x * 4 + Math.sin(time * 5 - i * 0.7 + this.phase) * 2.6 - 1.6) * h * h * 4;
      p.y += (-7.5 + Math.sin(time * 6.5 - i * 0.9 + this.phase) * 6) * h * h * (1.3 - k * 0.5) * 1.4;
      p.z += (back.z * 4 + Math.cos(time * 4.2 - i * 0.6 + this.phase) * 3) * h * h * 3;
    }
    for (let it = 0; it < 5; it++) for (let i = 1; i < this.n; i++) {
      t1.copy(this.p[i]).sub(this.p[i - 1]); const d = t1.length() || 1e-4, f = (d - this.seg) / d;
      if (i === 1) this.p[1].addScaledVector(t1, -f); else { this.p[i].addScaledVector(t1, -f * 0.5); this.p[i - 1].addScaledVector(t1, f * 0.5); }
      if (this.p[i].y < 0.03) this.p[i].y = 0.03;
    }
    for (let i = 0; i < this.n; i++) {
      const p = this.p[i], w = this.w * (0.45 + 0.55 * Math.sin(Math.min(1, i / (this.n - 1) + 0.25) * Math.PI * 0.62)), tw = Math.sin(time * 3 + i * 0.5 + this.phase) * 0.5;
      this.pos.setXYZ(i * 2, p.x, p.y + w * Math.cos(tw), p.z + w * Math.sin(tw)); this.pos.setXYZ(i * 2 + 1, p.x, p.y - w * Math.cos(tw), p.z - w * Math.sin(tw));
    }
    this.pos.needsUpdate = true; this.mesh.geometry.computeVertexNormals();
  }
}

export class Rig {
  group = new THREE.Group();
  j = Object.fromEntries(JN.map(n => [n, V()])) as Record<JointName, THREE.Vector3>;
  wdir = V(); fwd = new THREE.Vector3(1, 0, 0); rfd = V(); lfd = V();
  tip = V(); base = V();
  weapon: THREE.Group; steel: THREE.MeshStandardMaterial; dropped = false;
  private flash = { value: 0 }; private rimK = { value: 1 }; private flashCol = { value: new THREE.Color(1, 1, 1) };
  private seg: { m: THREE.Mesh; a: JointName; b: JointName }[] = [];
  private headG = new THREE.Group(); private feet: THREE.Mesh[] = []; private cloths: Cloth[] = []; private pads: THREE.Mesh[] = [];
  private eyes: THREE.MeshBasicMaterial; private accent: THREE.Color;
  private time = Math.random() * 10;

  constructor(public look: Look) {
    const b = look.bulk, accent = (this.accent = new THREE.Color(look.accent));
    const body = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.36, metalness: 0.25, envMapIntensity: 1.25 });
    body.onBeforeCompile = s => {
      Object.assign(s.uniforms, { uF: this.flash, uR: { value: accent }, uK: this.rimK, uFC: this.flashCol });
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uF,uK;uniform vec3 uR,uFC;')
        .replace('#include <emissivemap_fragment>', `float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),2.6);
        totalEmissiveRadiance+=(mix(vec3(.30,.46,.80),uR,.45)*rim*.62*uK)+uFC*uF*(.25+rim*1.6);`).replace(...CLAMP);
    };
    const part = (a: JointName, bn: JointName, len: number, r0: number, r1: number, belly = 0) => {
      const m = new THREE.Mesh(limb(len, r0 * b, r1 * b, belly * b), body); m.castShadow = true; m.scale.setScalar(look.scale); this.group.add(m); this.seg.push({ m, a, b: bn });
    };
    part('hip', 'chest', L.torso, 0.082, 0.092, 0.004); part('chest', 'neck', L.torso, 0.094, 0.066, 0.028); part('neck', 'head', L.neck, 0.04, 0.04);
    for (const s of ['r', 'l'] as const) {
      part('neck', `${s}s`, L.shoulder, 0.052, 0.054);
      part(`${s}s`, `${s}e`, L.upper, 0.052, 0.038, 0.008); part(`${s}e`, `${s}h`, L.fore, 0.04, 0.029, 0.009);
      part(`${s}p`, `${s}k`, L.thigh, 0.076, 0.05, 0.01); part(`${s}k`, `${s}f`, L.shin, 0.051, 0.032, 0.014);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044 * b, 12, 10), body); hand.scale.setScalar(look.scale); hand.castShadow = true; this.group.add(hand); this.pads.push(hand);
      const foot = new THREE.Mesh(new THREE.CapsuleGeometry(0.036 * b, 0.13, 4, 10).rotateZ(Math.PI / 2).translate(0.055, -0.012, 0), body); foot.scale.setScalar(look.scale); foot.castShadow = true; this.group.add(foot); this.feet.push(foot);
    }
    // Head: local +x is the way the face points.
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.128, 28, 22), body); head.scale.set(0.95, 1.12, 0.9); head.castShadow = true;
    this.eyes = new THREE.MeshBasicMaterial({ color: accent.clone().multiplyScalar(5) });
    this.headG.add(head);
    for (const z of [-1, 1]) { const e = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.045, 4, 8), this.eyes); e.position.set(0.106, 0.018, z * 0.052); e.rotation.set(0, z * -0.5, 0); e.rotateX(Math.PI / 2 - z * 0.28); this.headG.add(e); }
    this.buildHat(look, body); this.headG.scale.setScalar(look.scale * (look.bulk > 1.2 ? 1.05 : 1)); this.group.add(this.headG);
    const w = weaponMesh(look.weapon, look.accent); this.weapon = w.group; this.steel = w.steel; this.weapon.scale.setScalar(look.scale); this.group.add(this.weapon);
    for (let i = 0; i < look.cloth; i++) { const c = new Cloth(look.hat === 'oni' ? 13 : 11, 0.105 * look.scale, 0.07 * look.scale, look.accent, i * 2.1); this.cloths.push(c); this.group.add(c.mesh); }
    if (look.cloth) { const s = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.034, 10, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: accent, roughness: 0.75, emissive: accent, emissiveIntensity: 0.22 })); s.position.y = -0.155; s.castShadow = true; this.headG.add(s); }
  }

  private buildHat(l: Look, body: THREE.Material) {
    const h = this.headG, add = (g: THREE.BufferGeometry, m: THREE.Material) => { const o = new THREE.Mesh(g, m); o.castShadow = true; h.add(o); return o; };
    const straw = new THREE.MeshStandardMaterial({ color: 0x6b532c, roughness: 0.95, side: 2 }), iron = new THREE.MeshStandardMaterial({ color: 0x252b35, metalness: 0.85, roughness: 0.35, side: 2 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xc08a35, metalness: 1, roughness: 0.28 }), red = new THREE.MeshStandardMaterial({ color: l.accent, roughness: 0.35, metalness: 0.2 });
    if (l.hat === 'straw') { add(new THREE.ConeGeometry(0.33, 0.17, 28, 1, true), straw).position.y = 0.125; add(new THREE.TorusGeometry(0.325, 0.01, 6, 28).rotateX(Math.PI / 2), straw).position.y = 0.043; }
    if (l.hat === 'hood') { add(new THREE.SphereGeometry(0.15, 20, 14, 0, Math.PI * 2, 0, 1.75), red).position.set(-0.022, 0.012, 0); add(new THREE.ConeGeometry(0.06, 0.2, 10).rotateZ(1.9), red).position.set(-0.17, 0.06, 0); }
    if (l.hat === 'helm' || l.hat === 'oni') {
      add(new THREE.SphereGeometry(0.152, 22, 12, 0, Math.PI * 2, 0, 1.45), iron).position.y = 0.028; add(new THREE.CylinderGeometry(0.155, 0.225, 0.13, 22, 1, true, Math.PI * 1.0, Math.PI * 1.0), iron).position.y = -0.02;
      const oni = l.hat === 'oni', hornPts = (z: number) => new THREE.CatmullRomCurve3([[0.09, 0.1, z * 0.05], [0.14, 0.2, z * 0.12], [0.12, 0.32, z * 0.17], [0.04, oni ? 0.46 : 0.38, z * 0.16]].map(p => new THREE.Vector3(...(p as [number, number, number]))));
      for (const z of [-1, 1]) { const g = new THREE.TubeGeometry(hornPts(z), 16, 0.026, 8), p = g.attributes.position; const c = hornPts(z); for (let i = 0; i < p.count; i++) { const k = Math.floor(i / 9) / 16, q = c.getPointAt(k), f = 1 - k * 0.92; p.setXYZ(i, q.x + (p.getX(i) - q.x) * f, q.y + (p.getY(i) - q.y) * f, q.z + (p.getZ(i) - q.z) * f); } add(g, gold); }
      if (oni) { add(new THREE.SphereGeometry(0.136, 20, 12, Math.PI * 0.5, Math.PI, 1.62, 0.85), red).rotation.y = Math.PI; for (const z of [-1, 1]) { const f = add(new THREE.ConeGeometry(0.012, 0.055, 6), gold); f.position.set(0.122, -0.05, z * 0.035); } }
    }
    if (l.bulk > 1.15) for (const i of [0, 1]) { const p = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 8, 0, Math.PI * 2, 0, 1.35), iron); p.castShadow = true; p.scale.setScalar(l.scale); this.group.add(p); this.pads[2 + i] = p; }
    void body;
  }

  private ik(a: THREE.Vector3, target: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3, mid: THREE.Vector3, end: THREE.Vector3) {
    const d = t1.copy(target).sub(a), len = clamp(d.length(), Math.abs(l1 - l2) + 0.03, l1 + l2 - 0.002); d.normalize();
    const c = clamp((l1 * l1 + len * len - l2 * l2) / (2 * l1 * len), -1, 1);
    t2.copy(pole).addScaledVector(d, -pole.dot(d)).normalize();
    end.copy(a).addScaledVector(d, len); mid.copy(a).addScaledVector(d, l1 * c).addScaledVector(t2, l1 * Math.sqrt(1 - c * c));
  }

  /** Solve joints for a pose. `yaw` runs 0 (facing right) to PI (facing left). */
  solve(p: Pose, x: number, y: number, z: number, yaw: number) {
    const j = this.j, a = p.lean * RAD, a2 = (p.lean + p.bend) * RAD, a3 = (p.lean + p.bend + p.head) * RAD, tw = p.twist * RAD;
    j.hip.set(p.hx, p.hy, 0); j.chest.set(p.hx + Math.sin(a) * L.torso, p.hy + Math.cos(a) * L.torso, 0);
    j.neck.set(j.chest.x + Math.sin(a2) * L.torso, j.chest.y + Math.cos(a2) * L.torso, 0);
    j.head.set(j.neck.x + Math.sin(a3) * L.neck, j.neck.y + Math.cos(a3) * L.neck, 0);
    const sx = Math.sin(tw) * L.shoulder, sz = Math.cos(tw) * L.shoulder;
    j.rs.set(j.neck.x + sx, j.neck.y - 0.045, sz); j.ls.set(j.neck.x - sx, j.neck.y - 0.045, -sz);
    j.rp.set(p.hx + sx * 0.25, p.hy - 0.02, L.hip); j.lp.set(p.hx - sx * 0.25, p.hy - 0.02, -L.hip);
    const arm = L.upper + L.fore, dir = (o: THREE.Vector3, an: number, yw: number) => { an *= RAD; yw *= RAD; return o.set(Math.sin(an) * Math.cos(yw), -Math.cos(an), Math.sin(an) * Math.sin(yw)); };
    const pole = new THREE.Vector3(-0.7, -0.55, 0.45), tgt = V();
    dir(this.wdir, p.wa, p.wy);
    tgt.copy(j.rs).addScaledVector(dir(t3, p.ra, p.ry), p.rr * arm); this.ik(j.rs, tgt, L.upper, L.fore, pole, j.re, j.rh);
    pole.z = -0.45; tgt.copy(j.ls).addScaledVector(dir(t3, p.la, p.ly), p.lr * arm);
    if (p.grip > 0) tgt.lerp(t3.copy(j.rh).addScaledVector(this.wdir, this.look.weapon === 'spear' ? 0.38 : -0.13), p.grip);
    this.ik(j.ls, tgt, L.upper, L.fore, pole, j.le, j.lh);
    const knee = new THREE.Vector3(1, 0.12, 0.12);
    this.ik(j.rp, tgt.set(p.rfx, p.rfy + L.ankle, 0.1), L.thigh, L.shin, knee, j.rk, j.rf); knee.z = -0.12;
    this.ik(j.lp, tgt.set(p.lfx, p.lfy + L.ankle, -0.1), L.thigh, L.shin, knee, j.lk, j.lf);
    this.rfd.set(Math.cos(p.rfp * RAD), -Math.sin(p.rfp * RAD), 0); this.lfd.set(Math.cos(p.lfp * RAD), -Math.sin(p.lfp * RAD), 0);
    this.fwd.set(Math.cos((p.lean + p.bend + p.head) * RAD * 0.6), -Math.sin((p.lean + p.bend + p.head) * RAD * 0.6), 0.16);

    const cr = Math.cos(-p.roll * RAD), sr = Math.sin(-p.roll * RAD), cs = Math.cos(p.spin * RAD), ss = Math.sin(p.spin * RAD), cy = Math.cos(yaw), sy = Math.sin(yaw), s = this.look.scale;
    const rot = (v: THREE.Vector3, px: number, py: number) => {
      const vx = v.x - px, vy = v.y - py; const rx = vx * cr - vy * sr + px, ry = vx * sr + vy * cr + py;
      const qx = rx * cs - v.z * ss, qz = rx * ss + v.z * cs; v.set(qx * cy, ry, qz + qx * sy);
    };
    for (const n of JN) { const v = j[n]; if (n !== 'hip') rot(v, p.hx, p.hy); }
    rot(j.hip, p.hx, p.hy);
    for (const n of JN) { const v = j[n]; v.multiplyScalar(s); v.x += x; v.y = Math.max(0.03, v.y + y); v.z += z; }
    for (const v of [this.wdir, this.fwd, this.rfd, this.lfd]) rot(v, 0, 0);
    this.fwd.normalize();
    const k = WEAPON_TIP[this.look.weapon] * s;
    this.tip.copy(j.rh).addScaledVector(this.wdir, k); this.base.copy(j.rh).addScaledVector(this.wdir, k * (this.look.weapon === 'spear' ? 0.6 : 0.3));
  }

  /** Move the meshes onto the current joints (from `solve` or from a ragdoll). */
  skin(dt: number) {
    const j = this.j; this.time += dt;
    for (const s of this.seg) { s.m.position.copy(j[s.a]); s.m.quaternion.setFromUnitVectors(UP, t1.copy(j[s.b]).sub(j[s.a]).normalize()); }
    this.pads[0].position.copy(j.rh); this.pads[1].position.copy(j.lh);
    if (this.pads[2]) { this.pads[2].position.copy(j.rs); this.pads[3].position.copy(j.ls); t1.copy(j.neck).sub(j.chest).normalize(); for (const i of [2, 3]) this.pads[i].quaternion.setFromUnitVectors(UP, t2.copy(this.pads[i].position).sub(j.neck).normalize().multiplyScalar(0.7).add(t1).normalize()); }
    [this.rfd, this.lfd].forEach((d, i) => { const f = this.feet[i]; f.position.copy(i ? j.lf : j.rf); f.quaternion.setFromUnitVectors(t1.set(1, 0, 0), t2.copy(d).normalize()); });
    t1.copy(j.head).sub(j.neck).normalize(); t2.copy(this.fwd).addScaledVector(t1, -this.fwd.dot(t1)).normalize(); t3.crossVectors(t2, t1);
    this.headG.position.copy(j.head).addScaledVector(t1, 0.035 * this.look.scale); this.headG.quaternion.setFromRotationMatrix(mat4.makeBasis(t2, t1, t3));
    if (!this.dropped) {
      this.weapon.position.copy(j.rh); t3.set(0, 0, 1).addScaledVector(this.wdir, -this.wdir.z);
      if (t3.lengthSq() < 0.01) t3.set(1, 0, 0).addScaledVector(this.wdir, -this.wdir.x);
      t3.normalize(); if (this.fwd.x < 0) t3.negate(); t1.crossVectors(this.wdir, t3); this.weapon.quaternion.setFromRotationMatrix(mat4.makeBasis(t1, this.wdir, t3));
    }
    const back = new THREE.Vector3(-this.fwd.x, 0, -this.fwd.z * 0.3);
    this.cloths.forEach((c, i) => c.update(dt, t3.copy(j.neck).lerp(j.head, 0.12).addScaledVector(back, 0.08 * this.look.scale).add(t2.set(0, 0, (i - 0.5) * 0.07)), back, this.time));
    this.flash.value *= 1 - damp(14, dt);
  }
  hitFlash(v = 1, color = 0xffffff) { this.flash.value = v; this.flashCol.value.set(color); }
  bladeGlow(v: number) { this.steel.emissiveIntensity = v; }
  eyeGlow(v: number) { this.eyes.color.copy(this.accent).multiplyScalar(v); }
  fadeOut(k: number) { this.group.position.y = -k * 0.5; this.eyeGlow(0); this.rimK.value = 1 - k; }
  dispose() {
    this.group.removeFromParent();
    this.group.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) { m.geometry.dispose(); (m.material as THREE.Material).dispose(); } });
  }
}
