import * as THREE from 'three';
import type { View } from '../render/view';
import { Fx } from '../render/fx';
import { ARENA } from '../render/stage';
import { Fighter } from '../fighter/fighter';
import { MOVES, type Hit, type Move, type MoveId } from '../fighter/moves';
import type { Physics } from '../fighter/physics';
import type { Audio } from '../core/audio';
import type { Input } from '../core/input';
import type { Ui } from '../ui/ui';
import { best, save, settings } from '../core/settings';
import { clamp, damp, lerp, rand } from '../core/math';
import { Brain } from './ai';
import { DIFF, FOES, HERO, WAVES, type Kind } from './roster';

export type Mode = 'title' | 'intro' | 'fight' | 'clear' | 'dead' | 'win';
const RANKS = ['D', 'C', 'B', 'A', 'S', 'SS'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Game {
  fx = new Fx(); player!: Fighter; foes: Brain[] = []; mode: Mode = 'title'; paused = false; wave = 0; modeT = 0;
  score = 0; combo = 0; comboT = 0; maxCombo = 0; style = 0; meter = 0; time = 0; taken = 0; kills = 0; parries = 0;
  private freeze = 0; private slow = { t: 0, k: 1 }; private shakeV = 0; private cam = { x: 0, y: 1.4, d: 10, side: 0, ty: 1.2 }; private focus: { t: number; at: () => THREE.Vector3; d: number; side: number; ox?: number } | null = null;
  private li = 0; private ki = 0; private chainT = 0; private reserve: Kind[] = []; private spawnT = 0; private ult = 0; private ultStep = 0; private ultFoes: Brain[] = [];
  private waves: { m: THREE.Mesh; x: number; dir: number; own: boolean; dead: boolean; from: Fighter }[] = []; private strikes: { x: number; t: number }[] = []; private recent: string[] = []; private lookAt = V();
  private crescent = new THREE.RingGeometry(0.72, 1.05, 32, 1, -Math.PI / 2.4, Math.PI / 1.2);

  constructor(private view: View, private ph: Physics, private audio: Audio, private input: Input, private ui: Ui) {
    view.stage.scene.add(this.fx.group); view.stage.onThunder = () => audio.play('thunder'); this.toTitle(true);
  }
  private get scene() { return this.view.stage.scene; }
  private get diff() { return DIFF[settings.difficulty]; }
  private clearField() {
    for (const b of this.foes) b.me.dispose(); this.foes = []; for (const w of this.waves) { w.m.removeFromParent(); (w.m.material as THREE.Material).dispose(); } this.waves = []; this.strikes = []; this.reserve = [];
    this.ult = 0; this.view.grade.uniforms.dark.value = 0; this.view.grade.uniforms.hurt.value = 0; this.freeze = 0; this.slow.t = 0; this.focus = null; this.player?.dispose();
  }
  private makePlayer() {
    this.player = new Fighter(HERO, this.scene, true); const p = this.player; p.rig.bladeGlow(0.05); this.wire(p);
  }
  toTitle(first = false) {
    this.clearField(); this.makePlayer(); this.player.x = 1.55; this.player.face = -1; this.player.set('rest'); this.mode = 'title'; this.modeT = 0; this.paused = false; this.input.playing = false; this.audio.setIntensity(0);
    this.view.grade.uniforms.bars.value = 0; this.view.grade.uniforms.dark.value = 0; if (first) this.cam.d = 9;
  }
  start(wave = 0) {
    this.clearField(); this.makePlayer(); this.player.x = -2; this.player.face = 1;
    if (wave === 0) { this.score = this.time = this.taken = this.maxCombo = this.kills = this.parries = 0; } else this.score = Math.floor(this.score * 0.5);
    this.combo = this.style = 0; this.meter = wave >= WAVES.length - 1 ? 50 : 0; this.wave = wave; this.paused = false; this.input.clear(); this.beginWave();
  }
  private beginWave() {
    const w = WAVES[this.wave], boss = w.foes[0] === 'boss'; this.mode = 'intro'; this.modeT = 0; this.input.playing = !boss; this.audio.setIntensity(boss ? 0 : 1); this.audio.play('gong');
    this.foes = this.foes.filter(b => { if (b.me.deadT > 5.2) { b.me.dispose(); return false; } return true; });
    this.reserve = [...(w.reserve ?? [])]; this.spawnT = 3;
    if (boss) {
      this.player.set('move'); this.player.x = clamp(this.player.x, -6, 1); this.player.face = 1; const b = this.spawn('boss', this.player.x + 6.2); b.me.set('rest'); this.view.stage.lightning(1.4); this.focus = { t: 3.1, at: () => b.me.rig.j.neck, d: 6.4, side: -0.4, ox: -1.35 };
    } else { this.ui.banner(`Wave ${this.wave + 1}`, w.title); w.foes.forEach((k, i) => this.spawn(k, (i % 2 ? -1 : 1) * (ARENA - 1.5 - i * 0.8))); }
    this.ui.boss(null);
  }
  private spawn(kind: Kind, x: number) {
    const foe = FOES[kind], me = new Fighter({ ...foe.spec, hp: Math.round(foe.spec.hp * this.diff.hp) }, this.scene); me.x = x; me.z = kind === 'boss' ? 0 : rand(-0.42, 0.3); me.face = x > this.player.x ? -1 : 1;
    const b = new Brain(me, foe, kind, this.diff.pace); b.cd += this.foes.length * 0.5; this.foes.push(b); this.wire(me); this.fx.smoke(V(x, 0.6, me.z), 16, 0x26303f, 0.6, 1.4); this.fx.shock(x, me.z, 1.6, foe.spec.look.accent, 0.5, 1); return b;
  }
  private wire(f: Fighter) {
    f.onEvent = e => {
      const a = this.audio;
      if (e.type === 'swing') a.play(e.heavy ? 'swingHeavy' : 'swing');
      if (e.type === 'step') { if (f.isPlayer || Math.abs(f.vx) > 3) a.play('step'); this.fx.splash(f.x, f.z, e.heavy ? 5 : 2, e.heavy ? 0.8 : 0.4); }
      if (e.type === 'jump') { a.play('jump'); if (f.y < 0.1) this.fx.splash(f.x, f.z, 10, 1); }
      if (e.type === 'land') { a.play('land'); this.fx.splash(f.x, f.z, e.heavy ? 18 : 9, 1.1); if (e.heavy) this.shake(0.12); }
      if (e.type === 'dodge') { a.play('dodge'); this.fx.splash(f.x, f.z, 14, 1.2); }
      if (e.type === 'bodyfall') { a.play('fall'); this.fx.splash(f.x, f.z, 22, 1.4); this.shake(0.12); }
      if (e.type === 'event') this.moveEvent(f, e.id!);
    };
  }
  private moveEvent(f: Fighter, id: string) {
    const x = f.x + f.face * 1.4 * f.scale;
    if (id === 'dust' || id === 'splash') this.fx.splash(x, f.z, 16, 1.3);
    if (id === 'quake') { this.audio.play('quake'); this.shake(0.5); this.fx.splash(x, f.z, 45, 2.2); this.fx.shock(x, f.z, 3, 0x86a8d8, 0.6, 1.6); this.fx.smoke(V(x, 0.1, f.z), 8, 0x3a4654, 0.5); }
    if (id === 'wave') {
      this.audio.play('wave'); const col = new THREE.Color(f.spec.trail).multiplyScalar(4), m = new THREE.Mesh(this.crescent, new THREE.MeshBasicMaterial({ color: col, transparent: true, side: 2, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.scale.set(f.face * 1.1, 1.25, 1); this.scene.add(m); this.waves.push({ m, x: f.x + f.face * 1.2, dir: f.face, own: false, dead: false, from: f });
    }
    if (id === 'storm') { this.view.stage.lightning(0.8); this.audio.play('roar'); const c = this.player.x; [0, rand(1.8, 2.6), -rand(1.8, 2.6), rand(4, 5.5), -rand(4, 5.5)].forEach((o, i) => { const sx = clamp(c + o, -ARENA, ARENA), t = 0.85 + i * 0.16; this.strikes.push({ x: sx, t }); this.fx.warn(sx, 0, 1.15, t); }); }
  }
  shake(v: number) { this.shakeV = Math.min(1, this.shakeV + v * settings.shake); }
  private stop(t: number) { this.freeze = Math.max(this.freeze, t); }
  private slowmo(t: number, k: number) { this.slow = { t, k }; }

  // ---------------------------------------------------------------- player
  private near(maxD: number, dir = 0) { let b: Brain | null = null, bd = maxD; for (const f of this.foes) if (f.me.alive) { const dx = f.me.x - this.player.x, d = Math.abs(dx); if (d < bd && (!dir || Math.sign(dx) === dir)) { bd = d; b = f; } } return b; }
  private strike(id: MoveId) {
    const p = this.player, ix = this.input.x; if (ix) p.face = ix; else { const n = this.near(5); if (n) p.face = Math.sign(n.me.x - p.x) || p.face; }
    let m: Move = MOVES[id]; const t = this.near(4.2, p.face);
    // Close small gaps automatically so swings connect without overshooting the target.
    if (m.dash && t && id !== 'lunge') { const need = Math.abs(t.me.x - p.x) - 1.15, d = m.dash[0]; m = { ...m, dash: [[d[0], d[1], clamp(need / (d[1] - d[0]), 0.5, 17)]] }; }
    p.attack(m); if (id === 'dive') this.audio.play('swingHeavy');
  }
  private control(dt: number) {
    const p = this.player, i = this.input; p.run = true; p.dir = i.x; this.chainT -= dt; if (this.chainT < 0) this.li = this.ki = 0;
    if (p.free && !i.block && i.x) p.face = i.x;
    p.blocking = i.block && p.state === 'move' && p.grounded; if (p.blocking) { const n = this.near(6); if (n && p.blockT < 0.02) p.face = Math.sign(n.me.x - p.x) || p.face; }
    const a = i.peek(); if (!a) return;
    const h = p.move?.hits, cancelable = p.state === 'attack' && h?.length && (p.st < h[0].t || p.st > h[h.length - 1].end);
    if (a === 'dodge') { if (p.grounded && (p.free || cancelable)) { i.take(); p.dodge(i.x || -p.face); } return; }
    if (a === 'jump') { if (p.free || (p.canAct && p.state === 'attack')) { if (p.jump()) i.take(); } return; }
    if (a === 'ult') { if (this.meter >= 100 && (p.canAct || cancelable) && p.grounded) { i.take(); this.beginUlt(); } else if (this.meter < 100) i.take(); return; }
    if (!p.canAct) return; i.take(); this.chainT = 0.75;
    if (!p.grounded) { if (a === 'kick' || (a === 'heavy' && i.down)) this.strike('dive'); else { this.strike(p.move?.name === 'a1' && p.state === 'attack' ? 'a2' : 'a1'); } return; }
    if (a === 'light') { const t = this.near(2.6); if (t && t.me.state === 'stun') { p.face = Math.sign(t.me.x - p.x) || p.face; this.strike('riposte'); this.li = 0; return; } this.strike((['l1', 'l2', 'l3', 'l4'] as const)[this.li]); this.li = (this.li + 1) % 4; this.ki = 0; }
    else if (a === 'heavy') { if (i.down) this.strike('launch'); else if (this.li >= 2) this.strike('l4'); else if (i.x && !this.near(1.9, i.x)) this.strike('lunge'); else this.strike('heavy'); this.li = this.ki = 0; }
    else { if (i.down) { this.strike('sweep'); this.ki = 0; } else { this.strike((['k1', 'k2', 'k3'] as const)[this.ki]); this.ki = (this.ki + 1) % 3; } this.li = 0; }
  }
  private beginUlt() { this.ult = 0.0001; this.ultStep = 0; this.meter = 0; const p = this.player; const n = this.near(12); if (n) p.face = Math.sign(n.me.x - p.x) || p.face; p.inv = 3; p.attack({ ...MOVES.lunge, dash: [], hits: [], anim: MOVES.lunge.anim.map((k, i) => ({ ...k, t: i < 2 ? i * 0.45 : k.t + 0.4 })), dur: 1.35, cancel: 1.3, trail: [0.4, 0.75] }); this.audio.play('ult'); this.view.stage.lightning(0.8); this.ultFoes = []; }
  private updateUlt(dt: number) {
    const p = this.player, u = this.view.grade.uniforms, was = this.ult; this.ult += dt; const t = this.ult; u.dark.value = lerp(u.dark.value, t < 1.15 ? 1 : 0, damp(16, dt)); p.inv = Math.max(p.inv, 0.6);
    if (was < 0.45 && t >= 0.45) {
      this.ultFoes = this.foes.filter(b => b.me.alive && (b.me.x - p.x) * p.face > -1 && Math.abs(b.me.x - p.x) < 10); const far = this.ultFoes.length ? Math.max(...this.ultFoes.map(b => (b.me.x - p.x) * p.face)) : 3, to = clamp(p.x + p.face * (far + 1.9), -ARENA, ARENA);
      this.fx.flare(V((p.x + to) / 2, 1.1, 0.2), 0, Math.abs(to - p.x) * 0.6, 0xff4050, 0.07, 0.4, 5); p.x = to; this.audio.play('swingHeavy'); this.shake(0.3); this.view.grade.uniforms.punch.value = 1;
    }
    if (t > 0.55 && t < 1.08 && this.ultStep < (t - 0.55) / 0.034) { this.ultStep++; for (const b of this.ultFoes) { const c = b.me.center(V()); c.x += rand(-0.3, 0.3); c.y += rand(-0.5, 0.4); c.z += 0.3; this.fx.flare(c, rand(0, 6.28), rand(1, 2.1), this.ultStep % 3 ? 0xffffff : 0xff3040, 0.02, 0.15, 2.2); } this.audio.play('cut'); this.shake(0.05); }
    if (was < 1.12 && t >= 1.12) { for (const b of this.ultFoes) if (b.me.alive) this.land(p, b.me, { t: 0, end: 0, reach: 9, dmg: 80, kb: 5, up: 6, heavy: true }, true); this.audio.play('ultHit'); this.shake(0.7); }
    if (t > 1.4) { this.ult = 0; u.dark.value = 0; }
  }

  // ---------------------------------------------------------------- hits
  private checkHits(a: Fighter, targets: Fighter[]) {
    if (a.state !== 'attack' || !a.move) return;
    a.move.hits.forEach((h, i) => {
      if (a.st < h.t || a.st > h.end) return;
      targets.forEach((t, k) => {
        const id = `${i}:${k}`; if (!t.alive || a.hitDone.has(id) || t.state === 'down' || t.state === 'rise') return;
        const dx = (t.x - a.x) * a.face, lo = a.y + (h.lo ?? 0) * a.scale, hi = a.y + (h.hi ?? 1.9) * a.scale;
        if (dx > h.reach * a.scale + 0.15 || dx < -(h.back ?? 0.35) * a.scale || t.y > hi || t.y + 1.7 * t.scale < lo) return;
        if (h.low && t.y > 0.35) return;
        a.hitDone.add(id);
        if (t.inv > 0) { if (t.isPlayer && t.state === 'dodge' && t.st < 0.26) this.perfectDodge(); return; }
        this.land(a, t, h);
      });
    });
  }
  private perfectDodge() { if (this.slow.t > 0.2) return; this.slowmo(0.55, 0.3); this.gain(14); this.ui.callout('Perfect Dodge'); this.view.grade.uniforms.punch.value = 0.5; this.addStyle(18, 'dodge'); this.audio.play('warn'); }
  private gain(v: number) { this.meter = clamp(this.meter + v, 0, 100); }
  private addStyle(v: number, tag: string) { const rep = this.recent.filter(r => r === tag).length; this.recent.push(tag); if (this.recent.length > 6) this.recent.shift(); this.style = clamp(this.style + v * (1 - rep * 0.17), 0, 599); this.score += Math.round(v * 3 * (1 + this.combo * 0.05)); }

  private land(a: Fighter, t: Fighter, h: Hit, forced = false) {
    const dir = Math.sign(t.x - a.x) || a.face, at = t.center(V()).lerp(a.rig.j.neck, 0.16); at.z += 0.25; const fromFront = t.face === -dir;
    if (!forced && t.blocking && fromFront && !h.unblockable) {
      if (t.isPlayer && t.blockT < 0.19) {
        this.parries++; t.set('parry', 0.03); t.inv = 0.45; this.audio.play('parry'); this.fx.sparks(at, dir, 60, 0xffd9a0, 1.6, 9); this.fx.glow(at, 1.1, 0xffe2b0, 0.22, 4); this.fx.shock(t.x, t.z, 2.4, 0xffd9a0, 0.4, 2); this.stop(0.13); this.slowmo(0.5, 0.32); this.shake(0.35); this.view.grade.uniforms.punch.value = 0.8; this.input.rumble(0.9, 160);
        this.gain(20); this.addStyle(45, 'parry'); this.ui.callout('Parry');
        const big = a.spec.poise > 0; if (big) a.poise -= a.spec.poise * 0.55; if (!big || a.poise <= 0) { a.stagger(big ? 1.9 : 1.6); a.poise = a.spec.poise; } else { a.vx = dir * -3; }
        return;
      }
      if (!t.isPlayer && (h.heavy || h.kind === 'blunt')) { t.stagger(1); this.audio.play('clang'); this.audio.play('thud'); this.fx.sparks(at, dir, 30, 0xffb060, 1.2); this.ui.callout('Guard Break'); this.stop(0.07); this.shake(0.2); this.addStyle(12, 'break'); return; }
      this.audio.play('clang'); this.fx.sparks(at, dir, 24, 0xffc890); this.fx.glow(at, 0.5, 0xffc890, 0.12, 2.5); t.vx = dir * h.kb * 0.7; t.recoil(-9); this.stop(0.045); this.shake(0.12); this.input.rumble(0.35, 80);
      if (t.isPlayer) this.damage(t, h.dmg * this.diff.dmg * 0.12, a, h, dir, true); return;
    }
    const foe = !t.isPlayer; let dmg = h.dmg * (foe ? 1 : this.diff.dmg); const crit = foe && t.state === 'stun'; if (crit) dmg *= 1.6;
    const col = foe ? t.spec.look.accent : HERO.look.accent, ang = rand(-0.5, 0.5) + (h.up ? 0.9 : 0.25) * dir;
    const blunt = h.kind === 'blunt'; this.audio.play(blunt ? 'thud' : h.heavy ? 'cutHeavy' : 'cut'); if (h.heavy && blunt) this.audio.play('cutHeavy');
    this.fx.sparks(at, dir, h.heavy ? 34 : 16, blunt ? 0xcfe0ff : 0xffe0b8, h.heavy ? 1.5 : 1); this.fx.ink(at, dir, h.heavy ? 40 : 18, col); this.fx.glow(at, h.heavy ? 0.85 : 0.5, blunt ? 0xa8c4ff : 0xffdcb0, 0.13, h.heavy ? 3.4 : 2.4);
    if (!blunt) this.fx.flare(at, ang, h.heavy ? 1.7 : 1.05, 0xffffff, h.heavy ? 0.05 : 0.032, 0.16); if (h.heavy) { this.fx.flare(at, ang + 1.4, 0.8, col, 0.035, 0.2, 4); this.fx.shock(t.x, t.z, 1.9, 0x9fb8e0, 0.4, 1.2); }
    t.rig.hitFlash(foe ? 0.55 : 0.6, foe ? 0xffffff : 0xff5040); this.stop(h.heavy ? 0.1 : 0.05); this.shake(h.heavy ? 0.4 : 0.15); this.view.grade.uniforms.punch.value = Math.max(this.view.grade.uniforms.punch.value, h.heavy ? 0.7 : 0.18);
    if (foe) {
      this.combo++; this.comboT = 2.6; this.maxCombo = Math.max(this.maxCombo, this.combo); this.gain(dmg * 0.34); this.addStyle(dmg * 0.9 + (t.y > 0.3 ? 8 : 0), a.move?.name ?? 'x'); this.input.rumble(h.heavy ? 0.7 : 0.25, h.heavy ? 130 : 50); if (crit) this.ui.callout('Critical');
      t.poise -= dmg * (h.heavy ? 1.5 : 1); const armored = t.spec.poise > 0;
      if (this.damage(t, dmg, a, h, dir)) return;
      if (armored) { if (t.poise <= 0) { t.poise = t.spec.poise; t.stagger(1.7); this.ui.callout('Stagger'); this.audio.play('parry'); } else if (t.state === 'stun') { t.recoil(-10); t.vx = dir * 1.2; } else if (t.state !== 'attack' && t.state !== 'roar') t.hurt(dir * h.kb * 0.35, 0, 0.22, false); else t.recoil(-8); return; }
      t.hurt(dir * h.kb, h.up ?? 0, h.stun ?? 0.42, blunt && !h.heavy);
    } else {
      this.taken += dmg; this.combo = 0; this.style *= 0.45; this.view.grade.uniforms.hurt.value = 1; this.input.rumble(1, 200); this.gain(5);
      if (this.damage(t, dmg, a, h, dir)) return; t.hurt(dir * h.kb * 0.8, h.up && dmg > 15 ? h.up : 0, 0.34, false); t.inv = Math.max(t.inv, 0.3);
    }
  }
  /** Returns true if the blow was fatal. */
  private damage(t: Fighter, dmg: number, a: Fighter, h: Hit, dir: number, chip = false) {
    t.hp -= dmg; if (chip) t.hp = Math.max(1, t.hp); if (t.hp > 0) return false;
    t.die(this.ph, V(dir * (h.kb * 0.45 + 2), (h.up ?? 2) * 0.55 + 2.2, rand(-0.8, 0.8)));
    if (t.isPlayer) { this.mode = 'dead'; this.modeT = 0; this.input.playing = false; this.slowmo(1.4, 0.22); this.focus = { t: 3, at: () => t.rig.j.chest, d: 6, side: 0.3 }; this.audio.play('gong'); this.audio.setIntensity(0); return true; }
    this.kills++; this.score += t.spec.score; this.addStyle(30, 'kill'); const last = !this.reserve.length && !this.foes.some(b => b.me.alive);
    if (last) { const boss = this.wave === WAVES.length - 1; this.slowmo(boss ? 2.4 : 1.1, boss ? 0.14 : 0.2); this.focus = { t: boss ? 2.8 : 1.15, at: () => t.rig.j.chest, d: boss ? 5 : 5.6, side: 0.4 * a.face }; this.mode = boss ? 'win' : 'clear'; this.modeT = 0; this.view.grade.uniforms.punch.value = 1; this.waves.forEach(w => (w.dead = true)); this.strikes = []; if (boss) { this.input.playing = false; this.view.stage.lightning(1.6); this.audio.setIntensity(0); } }
    return true;
  }

  // ---------------------------------------------------------------- loop
  update(real: number) {
    if (this.paused) return;
    let dt = Math.min(real, 0.05); if (this.freeze > 0) { this.freeze -= real; dt *= 0.02; } else if (this.slow.t > 0) { this.slow.t -= real; dt *= this.slow.k; }
    // Substep so slow frames never skip a hit window.
    const n = Math.max(1, Math.ceil(dt / (1 / 90))); for (let i = 0; i < n; i++) this.tick(dt / n);
    this.view.stage.update(dt); this.fx.update(dt); this.modeT += real; this.flow(); this.camera(real); this.hud(real);
  }
  private tick(dt: number) {
    const p = this.player, foes = this.foes.map(b => b.me), fighting = this.mode === 'fight' || this.mode === 'clear' || (this.mode === 'intro' && this.input.playing);
    if (this.mode === 'fight') this.time += dt;
    if (fighting && p.alive && !this.ult) this.control(dt); else if (!this.ult) { p.dir = 0; p.blocking = false; }
    if (this.ult) this.updateUlt(dt);
    p.update(dt); const ed = this.ult && this.ult < 1.12 ? dt * 0.03 : dt;
    if (this.mode === 'fight' || this.mode === 'dead') {
      let busy = this.foes.filter(b => b.attacking).length; const max = this.diff.tokens + (this.foes.filter(b => b.me.alive).length > 3 ? 1 : 0);
      for (const b of this.foes) { const had = b.attacking; b.update(ed, p, this.mode === 'fight' && (had || busy < max), foes, m => this.tell(b.me, m)); if (b.attacking && !had) busy++; if (b.kind === 'boss') this.bossPhase(b); if (b.me.spec.poise && b.me.alive) b.me.poise = Math.min(b.me.spec.poise, b.me.poise + ed * 5); }
    } else for (const f of foes) f.dir = 0;
    for (const f of foes) f.update(ed); this.ph.step(ed);
    if (fighting || this.mode === 'dead') { if (p.alive) this.checkHits(p, foes); for (const f of foes) this.checkHits(f, [p]); }
    // Bodies cannot overlap, except while rolling or airborne.
    const all = [p, ...foes].filter(f => f.alive && f.grounded && f.state !== 'dodge' && f.state !== 'down');
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], d = b.x - a.x, m = (a.isPlayer ? 0.42 : 0.5) * (a.scale + b.scale); if (Math.abs(d) < m) { const o = (m - Math.abs(d)) * 0.5 * (Math.sign(d) || 1) * Math.min(1, dt * 18), wa = a.scale > b.scale ? 0.5 : 1; a.x = clamp(a.x - o * wa, -ARENA, ARENA); b.x = clamp(b.x + o, -ARENA, ARENA); } }
    this.projectiles(ed); this.comboT -= dt; if (this.comboT < 0) this.combo = 0; this.style = Math.max(0, this.style - dt * (this.comboT > 0 ? 7 : 26));
  }
  private tell(f: Fighter, m: Move) { const un = m.hits.some(h => h.unblockable); this.audio.play('warn'); f.rig.eyeGlow(14); setTimeout(() => f.alive && f.rig.eyeGlow(5), 350); const c = f.rig.tip.clone(); c.z += 0.2; const col = un ? 0xff2a18 : 0xffffff; this.fx.flare(c, 0, 0.55, col, 0.02, 0.24, 6); this.fx.flare(c, Math.PI / 2, 0.34, col, 0.016, 0.24, 6); if (un) this.fx.glow(f.center(V()), 1.3, 0xff2a18, 0.45, 1.3); }
  private bossPhase(b: Brain) {
    const k = b.me.hp / b.me.spec.hp, want = k < 0.34 ? 3 : k < 0.67 ? 2 : 1; if (want <= b.phase || !b.me.alive || !b.me.grounded) return;
    b.phase = want; b.release(); b.cd = 1.5; b.me.set('roar', 0.15); b.me.inv = 1.3; b.me.poise = b.me.spec.poise; b.me.rig.bladeGlow(want === 2 ? 1.6 : 3.2); b.me.trail.color(want === 2 ? 0xff5a20 : 0xff2a10, 2.4); b.me.speedMul = want === 3 ? 1.18 : 1.08;
    this.audio.play('roar'); this.view.stage.lightning(1.4); this.shake(0.8); this.fx.shock(b.me.x, 0, 7, 0xff5a28, 0.9, 2.4); this.fx.sparks(b.me.center(V()), 0, 90, 0xff7a30, 1.8, 6); this.slowmo(0.7, 0.4); this.ui.callout(want === 2 ? 'The Blade Ignites' : 'Storm of the Oni'); const p = this.player, d = p.x - b.me.x; if (Math.abs(d) < 4 && p.alive && p.grounded && p.inv <= 0) p.vx = Math.sign(d) * 13;
  }
  private projectiles(dt: number) {
    const p = this.player, live = this.mode === 'fight';
    for (const w of this.waves) {
      w.x += w.dir * 9.5 * dt; w.m.position.set(w.x, 1, 0.05); if (Math.random() < dt * 60) this.fx.add({ p: V(w.x - w.dir * 0.2, rand(0.1, 1.8), rand(-0.2, 0.2)), c: new THREE.Color(w.from.spec.trail).multiplyScalar(3), v: V(-w.dir * rand(0, 2), rand(0, 1), 0), max: 0.35, size: 0.014, g: 1 });
      if (Math.abs(w.x) > ARENA + 3) w.dead = true;
      const h: Hit = { t: 0, end: 0, reach: 1, dmg: w.own ? 34 : 16, kb: 6, up: 3, heavy: true };
      if (live && !w.dead && !w.own && p.alive && Math.abs(w.x - p.x) < 0.45 && p.y < 1.05) {
        if (p.inv > 0) { if (p.state === 'dodge') { this.perfectDodge(); w.x += w.dir * 0.95; } }
        else if (p.blocking && p.face === -w.dir && p.blockT < 0.19) { w.dir *= -1; w.own = true; w.m.scale.x *= -1; p.set('parry', 0.03); p.inv = 0.3; this.audio.play('parry'); this.ui.callout('Reflect'); this.stop(0.1); this.shake(0.3); this.gain(20); this.addStyle(60, 'reflect'); this.fx.sparks(V(w.x, 1.1, 0.2), w.dir, 50, 0xffc080, 1.5, 8); }
        else { const fx = w.from.x; w.from.x = p.x - w.dir * 2; this.land(w.from, p, h); w.from.x = fx; w.dead = true; }
      }
      if (live && w.own && !w.dead && w.from.alive && Math.abs(w.x - w.from.x) < 0.7) { w.dead = true; this.land(p, w.from, h, true); }
    }
    this.waves = this.waves.filter(w => { if (w.dead) { w.m.removeFromParent(); (w.m.material as THREE.Material).dispose(); } return !w.dead; });
    for (const s of this.strikes) { s.t -= dt; if (s.t <= 0) { this.fx.bolt(s.x, 0); this.audio.play('bolt'); this.view.stage.flash.value = Math.max(0.8, this.view.stage.flash.value); this.shake(0.35); if (live && p.alive && p.inv <= 0 && Math.abs(p.x - s.x) < 1.1) { const b = this.foes[0]?.me; if (b) this.land(b, p, { t: 0, end: 0, reach: 1, dmg: 18, kb: 3, up: 5, heavy: true, unblockable: true }); } } }
    this.strikes = this.strikes.filter(s => s.t > 0);
  }
  private flow() {
    const boss = this.wave === WAVES.length - 1, st = this.view.stage; st.menace.value = lerp(st.menace.value, boss && this.mode !== 'title' && this.mode !== 'win' ? 1 : 0, 0.02);
    const bars = this.view.grade.uniforms.bars, cine = (this.mode === 'intro' && boss) || this.mode === 'win' || this.mode === 'dead'; bars.value = lerp(bars.value, cine ? 1 : 0, 0.09); if (bars.value < 0.003) bars.value = 0;
    if (this.mode === 'intro') {
      if (boss) { const b = this.foes[this.foes.length - 1]; if (this.modeT > 1.1 && b.me.state === 'rest') { b.me.set('roar', 0.2); this.audio.play('roar'); this.shake(0.7); st.lightning(1); this.ui.banner('Kage-Oni', 'The shadow that wears the storm', true); } if (this.modeT > 3.2) { this.mode = 'fight'; this.input.playing = true; this.audio.setIntensity(3); this.ui.boss('Kage-Oni'); } }
      else if (this.modeT > 1.5) { this.mode = 'fight'; this.audio.setIntensity(2); }
    } else if (this.mode === 'fight') {
      if (this.reserve.length && this.modeT > this.spawnT) { const alive = this.foes.filter(b => b.me.alive).length; if (alive < 2) { this.spawn(this.reserve.shift()!, this.player.x > 0 ? -ARENA + 1 : ARENA - 1); this.audio.play('gong'); this.spawnT = this.modeT + 2.5; } }
    } else if (this.mode === 'clear' && this.modeT > 3) { const h = Math.min(HERO.hp, this.player.hp + 35); if (h > this.player.hp) { this.audio.play('heal'); this.fx.shock(this.player.x, 0, 1.6, 0x66ffb0, 0.7, 1.4); } this.player.hp = h; this.wave++; this.beginWave(); }
    else if (this.mode === 'dead' && this.modeT > 2.6 && this.modeT < 90) { this.modeT = 100; this.ui.defeat(this.wave); }
    else if (this.mode === 'win' && this.modeT > 5 && this.modeT < 90) { this.modeT = 100; this.finish(); }
  }
  private finish() {
    const bonus = Math.max(0, Math.round((420 - this.time) * 12)) + Math.max(0, Math.round((150 - this.taken) * 25)); this.score += bonus; const k = this.score / 1000, rank = k > 27 ? 'S' : k > 23 ? 'A' : k > 18 ? 'B' : k > 13 ? 'C' : 'D', d = settings.difficulty, rec = !best[d] || best[d]!.score < this.score;
    if (rec) { best[d] = { score: this.score, time: this.time, rank }; save(); }
    this.ui.victory({ score: this.score, time: this.time, combo: this.maxCombo, parries: this.parries, taken: Math.round(this.taken), rank, record: rec });
  }
  private hud(dt: number) {
    const b = this.foes.find(f => f.kind === 'boss'), p = this.player;
    this.ui.hud(dt, { on: this.mode !== 'title' && this.mode !== 'win' && !(this.mode === 'intro' && !this.input.playing), hint: this.wave === 0, hp: Math.max(0, p.hp / HERO.hp), meter: this.meter / 100, score: this.score, combo: this.combo, comboK: clamp(this.comboT / 2.6), rank: this.style < 40 ? '' : RANKS[Math.min(5, (this.style / 100) | 0)], rankK: (this.style % 100) / 100, wave: this.wave, waves: WAVES.length, boss: b ? Math.max(0, b.me.hp / b.me.spec.hp) : 0,
      foes: this.foes.filter(f => f.me.alive && f.kind !== 'boss').map(f => { const v = f.me.rig.j.head.clone(); v.y += 0.42 * f.me.scale; v.project(this.view.camera); return { x: v.x, y: v.y, k: f.me.hp / f.me.spec.hp, show: f.me.hp < f.me.spec.hp }; }) });
  }
  private camera(dt: number) {
    const c = this.cam, cam = this.view.camera, t = performance.now() / 1000, wide = clamp(1.55 / cam.aspect, 1, 2.9); let x, y = 1.75, d, side = 0, ty = 1.35, rate = 5;
    if (this.mode === 'title') { x = 0; d = 6.4 * wide; y = 0.95; ty = 1.45; side = Math.sin(t * 0.13) * 0.07 - 0.1; rate = 2; }
    else if (this.focus) { const f = this.focus; f.t -= dt; const a = f.at(); x = a.x + (f.ox ?? 0); ty = clamp(a.y, 0.5, 2.6); y = ty + 0.15; d = f.d * Math.sqrt(wide); side = f.side; rate = 7; if (f.t <= 0) this.focus = null; }
    else {
      const p = this.player, near = this.foes.filter(b => b.me.alive && Math.abs(b.me.x - p.x) < 10).map(b => b.me.x), lo = Math.min(p.x, ...near), hi = Math.max(p.x, ...near); x = clamp(lerp(p.x, (lo + hi) / 2, 0.62) + p.vx * 0.06, -9.6, 9.6); d = clamp(6.6 + (hi - lo) * 0.62, 7.4, 12) * wide; ty = 1.4 + clamp(p.y * 0.4, 0, 1.3); y = 1.85 + p.y * 0.25 + (d - 7) * 0.06; side = clamp(-p.vx * 0.006, -0.06, 0.06);
    }
    const k = damp(rate, dt); c.x = lerp(c.x, x, k); c.y = lerp(c.y, y, k); c.d = lerp(c.d, d, k * 0.7); c.side = lerp(c.side, side, k); c.ty = lerp(c.ty, ty, k);
    this.shakeV *= 1 - damp(7, dt); const s = this.shakeV * this.shakeV * 0.35 + this.shakeV * 0.03, n = (q: number) => Math.sin(t * 61 + q * 9) * 0.6 + Math.sin(t * 97 + q * 5) * 0.4;
    cam.position.set(c.x + Math.sin(c.side) * c.d + n(1) * s + Math.sin(t * 0.5) * 0.03, Math.max(0.35, c.y + n(2) * s + Math.sin(t * 0.7) * 0.02), Math.cos(c.side) * c.d); this.lookAt.set(c.x + n(3) * s * 0.6, c.ty + n(4) * s * 0.6, 0); cam.lookAt(this.lookAt); cam.rotateZ(n(5) * s * 0.06);
  }
}
