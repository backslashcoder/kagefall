import * as THREE from 'three';
import { Rig, type Look } from './rig';
import { gait, mix, P, POSES, sample, STANCE, type Pose } from './pose';
import type { Move } from './moves';
import { Ragdoll, type Physics } from './physics';
import { Trail } from '../render/fx';
import { clamp, damp, lerp, smooth } from '../core/math';
import { ARENA } from '../render/stage';

export type State = 'move' | 'attack' | 'dodge' | 'hurt' | 'air' | 'down' | 'rise' | 'stun' | 'parry' | 'roar' | 'rest' | 'dead';
export interface Spec { name: string; look: Look; hp: number; speed: number; poise: number; score: number; trail: number }
export type FEvent = { type: 'swing' | 'step' | 'land' | 'jump' | 'dodge' | 'event' | 'bodyfall'; id?: string; heavy?: boolean };

export class Fighter {
  rig: Rig; trail: Trail; x = 0; y = 0; z = 0; vx = 0; vy = 0; face = 1; hp: number; poise: number;
  state: State = 'move'; st = 0; move: Move | null = null; hitDone = new Set<string>(); inv = 0; dir = 0; blocking = false; blockT = 0; run = false;
  buffT = 0; airJumps = 0; stunFor = 0; hurtLow = false; ragdoll: Ragdoll | null = null; deadT = 0; landT = 9; speedMul = 1; opacity = 0; juggle = 0; canCross = false;
  onEvent: (e: FEvent) => void = () => {};
  private pose: Pose = P(); private goal: Pose = P(); private from: Pose = P(); private blend = 9; private blendDur = 0.1;
  private yaw = 0; private phase = 0; private t = Math.random() * 10; private runK = 0; private evt = false; private swung = false; private lean = 0; private shake = 0; private blockK = 0;

  constructor(public spec: Spec, scene: THREE.Object3D, public isPlayer = false) {
    this.rig = new Rig(spec.look); this.trail = new Trail(spec.trail); this.hp = spec.hp; this.poise = spec.poise;
    scene.add(this.rig.group, this.trail.mesh);
  }
  get alive() { return this.state !== 'dead'; }
  get grounded() { return this.y <= 0.001; }
  get free() { return this.state === 'move' || this.state === 'rest' || this.state === 'parry'; }
  get canAct() { return this.free || (this.state === 'attack' && this.st >= this.move!.cancel); }
  get scale() { return this.spec.look.scale; }
  center(o = new THREE.Vector3()) { return o.copy(this.rig.j.chest); }

  set(s: State, blend = 0.09) { Object.assign(this.from, this.pose); while (this.from.spin <= -180) this.from.spin += 360; while (this.from.spin > 180) this.from.spin -= 360; if (this.from.roll > 180) this.from.roll -= 360; if (this.from.roll < -180) this.from.roll += 360; this.blend = 0; this.blendDur = blend; this.state = s; this.st = 0; }
  attack(m: Move) { this.move = m; this.hitDone.clear(); this.evt = this.swung = false; this.set('attack', Math.min(0.07, (m.hits[0]?.t ?? 0.3) * 0.6)); if (this.grounded) this.vx *= 0.3; this.blocking = false; if (m.name === 'dive') { this.vy = -9; this.vx = this.face * 9; } else if (m.air) { this.vy = Math.max(this.vy, 1.6); this.vx *= 0.6; } }
  jump() {
    if (this.grounded) { this.vy = 8.8; this.y = 0.01; this.airJumps = 1; } else if (this.airJumps > 0) { this.airJumps--; this.vy = 7.8; } else return false;
    this.set('move', 0.06); this.onEvent({ type: 'jump' }); return true;
  }
  dodge(dir: number) { this.set('dodge', 0.05); this.dir = dir; this.vx = dir * 11 * this.speedMul; this.inv = Math.max(this.inv, 0.34); this.blocking = false; this.onEvent({ type: 'dodge' }); }
  hurt(kb: number, up: number, stun: number, low: boolean) {
    this.vx = kb; this.shake = 0.18; this.blocking = false; this.hurtLow = low;
    if (up > 0 || !this.grounded) { this.vy = Math.max(up, 2.6) * Math.max(0.45, 1 - this.juggle * 0.09); this.y = Math.max(this.y, 0.02); this.juggle++; if (Math.abs(kb) > 0.1) this.face = kb > 0 ? -1 : 1; this.set('air', 0.08); }
    else { this.stunFor = stun; this.set('hurt', 0.04); }
  }
  stagger(t: number) { this.stunFor = t; this.set('stun', 0.12); this.blocking = false; }
  die(ph: Physics, impulse: THREE.Vector3) { this.set('dead'); this.hp = 0; this.ragdoll = new Ragdoll(ph, this.rig, impulse, this.face); this.rig.eyeGlow(0.4); this.blocking = false; }
  recoil(v: number) { this.lean = v; }

  update(dt: number) {
    this.t += dt; this.st += dt; this.blend += dt; this.inv = Math.max(0, this.inv - dt); this.shake = Math.max(0, this.shake - dt);
    if (this.state === 'dead') {
      this.deadT += dt; this.ragdoll?.update(); if (this.deadT > 4) this.rig.fadeOut(clamp((this.deadT - 4) / 1.2)); this.rig.skin(dt); this.trail.update(dt, false, this.rig.base, this.rig.tip); return;
    }
    this.simulate(dt); this.animate(dt);
    this.yaw = lerp(this.yaw, this.face > 0 ? 0 : Math.PI, damp(26, dt));
    this.lean *= 1 - damp(10, dt); this.pose.lean += this.lean;
    const jx = this.shake > 0 ? Math.sin(this.t * 120) * this.shake * 0.12 : 0;
    this.rig.solve(this.pose, this.x + jx, this.y, this.z, this.yaw); this.rig.skin(dt);
    const m = this.move, on = this.state === 'attack' && !!m?.trail && this.st >= m.trail[0] && this.st <= m.trail[1];
    if (m?.foot) this.trail.update(dt, on, this.rig.j.rk, this.rig.j.rf); else this.trail.update(dt, on, this.rig.base, this.rig.tip);
  }

  private simulate(dt: number) {
    const s = this.state, sp = this.spec.speed * this.speedMul; let want = 0, fr = 14;
    if (s === 'move') { want = this.blocking ? 0 : this.dir * sp * (this.run ? 1 : 0.48); if (!this.grounded) fr = 5; }
    else if (s === 'attack') {
      const m = this.move!; fr = this.grounded ? 12 : 1.5; want = this.grounded ? 0 : this.vx;
      for (const d of m.dash ?? []) if (this.st >= d[0] && this.st < d[1]) { want = this.face * d[2]; fr = 60; }
      if (m.hop && this.st >= m.hop[0] && !this.evt) { this.evt = true; this.vy = m.hop[1]; this.vx = m.hop[2]; this.y = 0.02; this.onEvent({ type: 'jump' }); }
      if (m.event && this.st >= m.event.t && !this.evt) { this.evt = true; this.onEvent({ type: 'event', id: m.event.id }); }
      if (m.trail && this.st >= m.trail[0] && !this.swung) { this.swung = true; this.onEvent({ type: 'swing', heavy: m.hits[0]?.heavy }); }
      if (this.st >= m.dur) this.set('move', 0.1);
    } else if (s === 'dodge') { want = this.dir * 7.5; fr = 6; if (this.st > 0.36) { this.set('move', 0.1); this.vx *= 0.6; } }
    else if (s === 'hurt') { fr = 7; if (this.st > this.stunFor) this.set('move', 0.14); }
    else if (s === 'stun') { fr = 6; if (this.st > this.stunFor) this.set('move', 0.2); }
    else if (s === 'air') fr = 0.6;
    else if (s === 'down') { fr = 5; if (this.st > (this.isPlayer ? 0.35 : 0.65)) { this.set('rise', 0.3); this.inv = 0.7; } }
    else if (s === 'rise') { if (this.st > 0.42) this.set('move', 0.2); }
    else if (s === 'parry') { if (this.st > 0.3) this.set('move', 0.15); }
    else if (s === 'roar') { if (this.st > 1.3) this.set('move', 0.25); }
    if (s === 'air') want = this.vx;
    this.vx = lerp(this.vx, want, damp(fr, dt)); this.x += this.vx * dt;
    const lim = ARENA; if (Math.abs(this.x) > lim) { this.x = clamp(this.x, -lim, lim); if (s === 'air' && Math.abs(this.vx) > 4) this.vx *= -0.4; }
    if (this.y > 0 || this.vy > 0) {
      this.vy -= (s === 'air' ? 19 : this.vy < 0 ? 27 : 22) * dt; this.y += this.vy * dt;
      if (this.y <= 0) {
        this.y = 0; const v = this.vy; this.vy = 0; this.landT = 0;
        if (s === 'air') { this.set('down', 0.1); this.juggle = 0; this.vx *= 0.5; this.onEvent({ type: 'bodyfall' }); }
        else { this.onEvent({ type: 'land', heavy: v < -9 }); if (s === 'attack' && this.move!.air) this.set('move', 0.06); }
      }
    }
    this.landT += dt; this.blockT = this.blocking ? this.blockT + dt : 0;
  }

  private animate(dt: number) {
    const g = this.goal, s = this.state;
    if (s === 'attack') sample(g, this.move!.anim, this.st);
    else if (s === 'move') {
      if (!this.grounded) { const k = clamp((4 - this.vy) / 8); mix(g, POSES.jump, POSES.fall, smooth(k)); }
      else {
        const v = this.vx * this.face, av = Math.abs(v) / this.scale, runT = this.run && av > 2.6 && v > 0 ? 1 : 0; this.runK = lerp(this.runK, runT, damp(12, dt));
        const stride = lerp(0.24, 0.46, this.runK), old = this.phase; this.phase += (v / this.scale / (4 * stride)) * dt;
        if (av > 0.35) {
          gait(g, this.phase, av, Math.sign(v), this.runK); const k = clamp((av - 0.35) / 0.8); if (k < 1) mix(g, STANCE, { ...g }, k);
          if (Math.floor(old * 2) !== Math.floor(this.phase * 2)) this.onEvent({ type: 'step', heavy: this.runK > 0.5 });
        } else Object.assign(g, STANCE);
        const b = Math.sin(this.t * 2.4); g.hy += b * 0.008; g.bend += b * 1.6; g.ra += b * 2; g.wa += Math.sin(this.t * 1.7) * 2.5;
        this.blockK = lerp(this.blockK, this.blocking ? 1 : 0, damp(30, dt)); if (this.blockK > 0.01) mix(g, { ...g }, POSES.block, this.blockK);
        if (this.landT < 0.18) mix(g, { ...g }, POSES.land, (1 - this.landT / 0.18) * 0.8);
      }
    } else if (s === 'dodge') {
      const k = clamp(this.st / 0.36), fwd = this.dir === this.face;
      Object.assign(g, STANCE, { hy: 0.42 + Math.sin(k * Math.PI) * 0.12, lean: 40, bend: 40, head: 30, roll: (fwd ? 1 : -1) * 360 * smooth(k), rfx: 0.12, rfy: 0.05, lfx: 0.24, lfy: 0.08, ra: 60, rr: 0.6, wa: 40, grip: 0, la: 60, lr: 0.5 });
    } else if (s === 'hurt') { const k = clamp(this.st / Math.max(0.1, this.stunFor)); mix(g, this.hurtLow ? POSES.hurtLo : POSES.hurtHi, STANCE, smooth(clamp((k - 0.35) / 0.65))); }
    else if (s === 'air') { Object.assign(g, POSES.air); g.roll = lerp(-40, -100, clamp((6 - this.vy) / 12)); g.la += Math.sin(this.t * 14) * 14; g.rfx += Math.sin(this.t * 11) * 0.1; }
    else if (s === 'rise') mix(g, POSES.down, POSES.kneel, smooth(clamp(this.st / 0.32)));
    else { Object.assign(g, s === 'down' ? POSES.down : s === 'stun' ? POSES.stun : s === 'parry' ? POSES.parry : s === 'roar' ? POSES.roar : POSES.rest); if (s === 'roar') { g.lean += Math.sin(this.t * 60) * 1.2; } if (s === 'stun') { g.lean += Math.sin(this.t * 4) * 6; } if (s === 'rest') { const b = Math.sin(this.t * 1.5); g.hy += b * 0.006; g.bend += b * 1.5; } }
    if (this.blend < this.blendDur) mix(this.pose, this.from, g, smooth(this.blend / this.blendDur)); else Object.assign(this.pose, g);
  }
  dispose() { this.ragdoll?.dispose(); this.rig.dispose(); this.trail.mesh.removeFromParent(); this.trail.mesh.geometry.dispose(); }
}
