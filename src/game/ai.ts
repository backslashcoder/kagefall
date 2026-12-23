import type { Fighter } from '../fighter/fighter';
import type { Foe, Kind, Pattern } from './roster';
import type { Move } from '../fighter/moves';
import { rand } from '../core/math';

export class Brain {
  cd = rand(0.9, 1.7); private chain: Move[] = []; private plan: Pattern | null = null; private strafe = 0; private strafeT = 0; private blockFor = 0; private seen: Move | null = null; private planT = 0; phase = 1; attacking = false;
  constructor(public me: Fighter, public foe: Foe, public kind: Kind, private pace: number) {}
  release() { this.plan = null; this.chain = []; this.attacking = false; }

  /** `mayAttack` comes from the shared token pool, so the player is never mobbed. */
  update(dt: number, p: Fighter, mayAttack: boolean, others: Fighter[], onTell: (m: Move) => void) {
    const f = this.me, dx = p.x - f.x, d = Math.abs(dx), side = Math.sign(dx) || 1; this.cd -= dt;
    if (!f.alive) { this.attacking = false; return; }
    if (f.state === 'attack') { if (this.chain.length && f.st >= f.move!.cancel) { f.face = side; const m = this.chain.shift()!; f.attack(m); onTell(m); } return; }
    if (!f.free) { this.release(); f.blocking = false; this.cd = Math.max(this.cd, 0.25); return; }
    if (this.attacking) { this.release(); this.cd = rand(...this.foe.rest) * this.pace * (this.phase > 1 ? 0.75 : 1); }
    f.face = side; f.run = false; f.dir = 0;

    // React once to each player swing.
    if (p.state === 'attack' && p.move !== this.seen && d < 2.8 && p.face === -side) {
      this.seen = p.move; const r = Math.random();
      if (r < this.foe.evade / this.pace) { f.dodge(-side); this.cd = Math.min(this.cd, 0.3); return; }
      if (r < (this.foe.evade + this.foe.block) / this.pace) this.blockFor = rand(0.35, 0.7);
    } else if (p.state !== 'attack') this.seen = null;
    this.blockFor -= dt; f.blocking = this.blockFor > 0; if (f.blocking) return;

    if (this.cd <= 0 && mayAttack && p.alive) {
      this.planT -= dt;
      if (!this.plan || this.planT < 0) {
        const o = this.foe.patterns.filter(q => (q.phase ?? 1) <= this.phase), w = o.map(q => q.w * (d >= q.min && d <= q.max ? 3 : 0.5)); let r = rand(0, w.reduce((a, b) => a + b)); this.plan = o[o.length - 1];
        for (let i = 0; i < o.length; i++) { r -= w[i]; if (r <= 0) { this.plan = o[i]; break; } } this.planT = 1.6;
      }
      const { min, max } = this.plan;
      if (d > max * 0.92) { f.dir = side; f.run = d > max + 0.5; } else if (d < min) f.dir = -side;
      else { this.chain = [...this.plan.chain]; const m = this.chain.shift()!; this.attacking = true; f.attack(m); onTell(m); }
      return;
    }
    // Circle at a comfortable distance and avoid standing inside an ally.
    this.strafeT -= dt; if (this.strafeT < 0) { this.strafeT = rand(0.5, 1.3); this.strafe = Math.random() < 0.45 ? 0 : Math.random() < 0.5 ? 1 : -1; }
    const keep = this.foe.keep; if (d > keep + 1.2) { f.dir = side; f.run = d > keep + 2.5; } else if (d < keep - 1) f.dir = -side; else f.dir = this.strafe;
    for (const o of others) if (o !== f && o.alive && Math.abs(o.x - f.x) < 1.2) f.dir = Math.sign(f.x - o.x) || 1;
  }
}
