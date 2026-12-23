import { lerp } from '../core/math';
/**
 * A pose is a flat set of numbers, so any two poses can be blended.
 * Angles are degrees: 0 = straight down, 90 = forward, 180 = straight up.
 * Hands are polar (angle + reach) so interpolating them always travels in an arc.
 */
export interface Pose {
  hx: number; hy: number; lean: number; bend: number; twist: number; head: number; roll: number; spin: number;
  ra: number; ry: number; rr: number; la: number; ly: number; lr: number; wa: number; wy: number; grip: number;
  rfx: number; rfy: number; rfp: number; lfx: number; lfy: number; lfp: number;
}
export const STANCE: Pose = {
  hx: 0, hy: 0.8, lean: 9, bend: 7, twist: -14, head: -8, roll: 0, spin: 0,
  ra: 48, ry: 12, rr: 0.66, la: 58, ly: -14, lr: 0.62, wa: 122, wy: 0, grip: 1,
  rfx: -0.34, rfy: 0, rfp: 0, lfx: 0.27, lfy: 0, lfp: 0,
};
export const KEYS = Object.keys(STANCE) as (keyof Pose)[];
export const P = (o: Partial<Pose> = {}): Pose => ({ ...STANCE, ...o });
export function mix(out: Pose, a: Pose, b: Pose, t: number) { for (const k of KEYS) out[k] = lerp(a[k], b[k], t); return out; }

export type Ease = 'l' | 'in' | 'out' | 'io' | 'back';
const EASE: Record<Ease, (t: number) => number> = {
  l: t => t, in: t => t * t * t, out: t => 1 - (1 - t) ** 3, io: t => t * t * (3 - 2 * t),
  back: t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2,
};
export type Key = [t: number, pose: Partial<Pose>, ease?: Ease];
export interface Clip { t: number; pose: Pose; ease: Ease }
export const clip = (keys: Key[]): Clip[] => keys.map(([t, p, e]) => ({ t, pose: P(p), ease: e ?? 'io' }));
export function sample(out: Pose, c: Clip[], t: number) {
  if (t <= c[0].t) return Object.assign(out, c[0].pose);
  for (let i = 1; i < c.length; i++) if (t < c[i].t) {
    return mix(out, c[i - 1].pose, c[i].pose, EASE[c[i].ease]((t - c[i - 1].t) / (c[i].t - c[i - 1].t)));
  }
  return Object.assign(out, c[c.length - 1].pose);
}

/** Procedural gait. Phase advances with distance travelled, so planted feet do not slide. */
export function gait(out: Pose, phase: number, speed: number, dir: number, run: number) {
  const stride = lerp(0.24, 0.46, run), foot = (p: number) => {
    p = ((p % 1) + 1) % 1;
    return p < 0.5 ? { x: lerp(stride, -stride, p * 2), y: 0, a: lerp(-8, 38 * run, p * 2) }
      : { x: lerp(-stride, stride, (p - 0.5) * 2), y: Math.sin((p - 0.5) * 2 * Math.PI) * lerp(0.09, 0.36, run), a: lerp(55 * run + 10, -12, (p - 0.5) * 2) };
  };
  const r = foot(phase), l = foot(phase + 0.5), s = Math.sin(phase * Math.PI * 2);
  Object.assign(out, STANCE, {
    hx: 0.05 * run, hy: 0.81 + Math.abs(Math.cos(phase * Math.PI * 2)) * lerp(0.02, 0.06, run) - 0.01, lean: lerp(9 + dir * 3, 27, run), bend: lerp(7, 9, run),
    twist: lerp(-14, 0, run) + s * lerp(4, 20, run), head: lerp(-8, -24, run),
    rfx: r.x, rfy: r.y, rfp: r.a, lfx: l.x, lfy: l.y, lfp: l.a,
    ra: lerp(48, -42 + s * 10, run), rr: lerp(0.66, 0.86, run), ry: lerp(12, 18, run), wa: lerp(122, -78 + s * 6, run), grip: 1 - run,
    la: lerp(58, 25 - s * 62, run), lr: lerp(0.62, 0.72, run),
  });
  return out;
}

export const POSES = {
  jump: P({ hy: 0.9, lean: 8, rfx: -0.18, rfy: 0.12, rfp: 45, lfx: 0.22, lfy: 0.42, lfp: 20, ra: -20, rr: 0.8, wa: -50, grip: 0, la: 100, lr: 0.7 }),
  fall: P({ hy: 0.86, lean: 16, rfx: -0.32, rfy: 0.24, rfp: 30, lfx: 0.24, lfy: 0.1, lfp: 20, ra: 120, rr: 0.8, wa: 165, grip: 0, la: 125, lr: 0.75, ly: -40 }),
  land: P({ hy: 0.55, lean: 30, hx: 0.05, ra: 20, wa: 60, grip: 0, la: 40 }),
  block: P({ hy: 0.72, lean: 4, bend: 4, twist: 12, ra: 82, rr: 0.62, ry: 0, wa: 168, wy: 0, grip: 0, la: 112, lr: 0.68, ly: 8, lfx: 0.3, rfx: -0.4 }),
  parry: P({ hy: 0.76, lean: -4, twist: 38, ra: 112, rr: 0.92, wa: 140, grip: 0, la: 20, lr: 0.6 }),
  hurtHi: P({ hx: -0.12, hy: 0.76, lean: -24, bend: -16, head: -30, twist: 25, ra: 20, rr: 0.8, wa: 50, grip: 0, la: 65, lr: 0.8 }),
  hurtLo: P({ hx: -0.18, hy: 0.7, lean: 34, bend: 26, head: 18, twist: -20, ra: 25, rr: 0.5, wa: 40, grip: 0, la: 30, lr: 0.45 }),
  stun: P({ hx: -0.05, hy: 0.7, lean: 24, bend: 30, head: 30, ra: 4, rr: 0.95, wa: 20, grip: 0, la: 2, lr: 0.95 }),
  air: P({ hy: 0.85, roll: -70, lean: -14, bend: -14, head: -18, ra: 100, rr: 0.85, wa: 130, grip: 0, la: 140, lr: 0.85, ly: -30, rfx: 0.1, rfy: 0.12, lfx: 0.36, lfy: 0.3 }),
  down: P({ hy: 0.14, roll: -90, lean: 0, bend: 0, head: 0, twist: 0, ra: 55, rr: 0.95, ry: 80, wa: 70, wy: 70, grip: 0, la: 50, ly: -80, lr: 0.95, rfx: 0.02, rfy: -0.66, lfx: 0.32, lfy: -0.42, rfp: 30 }),
  kneel: P({ hy: 0.44, lean: 26, bend: 14, head: -10, ra: 20, rr: 0.9, wa: 60, grip: 0, la: 40, lr: 0.8, rfx: -0.42, rfp: 50, lfx: 0.3 }),
  roar: P({ hy: 0.78, lean: -14, bend: -14, head: -34, twist: 0, ra: 60, ry: 62, rr: 0.95, wa: 80, wy: 60, grip: 0, la: 60, ly: -62, lr: 0.95, rfx: -0.38, lfx: 0.38 }),
  rest: P({ hy: 0.9, lean: 2, bend: 3, head: 4, twist: -20, ra: 14, rr: 0.96, ry: 25, wa: 26, wy: 20, grip: 0, la: 8, lr: 0.94, ly: -30, rfx: -0.14, lfx: 0.12 }),
};
