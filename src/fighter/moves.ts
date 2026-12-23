import { clip, type Clip, type Key } from './pose';

export interface Hit {
  t: number; end: number; reach: number; back?: number; lo?: number; hi?: number;
  dmg: number; kb: number; up?: number; stun?: number; kind?: 'cut' | 'blunt'; heavy?: boolean; low?: boolean; unblockable?: boolean;
}
export interface Move {
  name: string; anim: Clip[]; dur: number; cancel: number; hits: Hit[];
  dash?: [t0: number, t1: number, speed: number][]; hop?: [t: number, vy: number, vx: number]; air?: boolean; armor?: boolean;
  trail?: [number, number]; foot?: boolean; meter?: number; event?: { t: number; id: string };
}
const m = (name: string, dur: number, cancel: number, hits: Hit[], keys: Key[], o: Partial<Move> = {}): Move => ({ name, dur, cancel, hits, anim: clip(keys), ...o });

const HI = { hx: -0.08, hy: 0.78, lean: -8, bend: -8, twist: -42, ra: 168, rr: 0.72, ry: 14, wa: 232, grip: 1 };
const FOLLOW = { hx: 0.2, hy: 0.68, lean: 34, bend: 16, twist: 34, ra: 26, rr: 0.94, wa: 22, grip: 1, lfx: 0.52, rfx: -0.42, rfp: 25 };
const GUARD = {};

export const MOVES = {
  l1: m('l1', 0.36, 0.2, [{ t: 0.09, end: 0.16, reach: 1.8, dmg: 9, kb: 2.2 }], [
    [0, HI], [0.07, { ...HI, twist: -50, wa: 240 }], [0.13, { hx: 0.18, hy: 0.7, lean: 24, bend: 12, twist: 24, ra: 80, rr: 1, wa: 84, lfx: 0.52, rfx: -0.4, rfp: 20 }, 'in'], [0.19, FOLLOW, 'out'], [0.36, GUARD]],
    { dash: [[0.05, 0.13, 5.5]], trail: [0.06, 0.21] }),
  l2: m('l2', 0.36, 0.2, [{ t: 0.08, end: 0.15, reach: 1.85, dmg: 9, kb: 2.2 }], [
    [0, { ...FOLLOW, ra: 4, ry: -20, wa: -18 }], [0.06, { ...FOLLOW, ra: -8, ry: -30, wa: -30 }], [0.12, { hx: 0.16, hy: 0.76, lean: 12, twist: 6, ra: 92, rr: 1, wa: 100, grip: 0, lfx: 0.45, rfx: -0.3, la: -20 }, 'in'], [0.19, { hx: 0.1, hy: 0.84, lean: -6, twist: -34, ra: 158, rr: 0.92, wa: 196, grip: 0, lfx: 0.42, rfx: -0.32, la: -40, lr: 0.9 }, 'out'], [0.36, GUARD]],
    { dash: [[0.03, 0.12, 5.5]], trail: [0.05, 0.21] }),
  l3: m('l3', 0.46, 0.29, [{ t: 0.12, end: 0.24, reach: 1.9, back: 1.1, dmg: 12, kb: 3 }], [
    [0, { hy: 0.72, lean: 6, twist: -50, ra: 80, ry: 120, rr: 0.9, wa: 90, wy: 140, grip: 0 }], [0.08, { hy: 0.66, lean: 10, twist: -40, ra: 82, ry: 80, rr: 1, wa: 90, wy: 100, grip: 0, spin: 20 }], [0.24, { hy: 0.68, hx: 0.1, lean: 12, twist: 10, ra: 86, ry: 0, rr: 1, wa: 90, wy: 0, grip: 0, spin: -330, la: 80, ly: -110, lr: 0.9, rfx: -0.45, lfx: 0.42 }, 'l'], [0.3, { hy: 0.7, hx: 0.1, lean: 14, twist: 30, ra: 80, ry: -30, wa: 80, wy: -40, rr: 0.95, grip: 0, spin: -360, la: 60, ly: -90, lr: 0.9 }, 'out'], [0.46, { spin: -360 }]],
    { dash: [[0.06, 0.2, 4.5]], trail: [0.08, 0.31] }),
  l4: m('l4', 0.66, 0.46, [{ t: 0.2, end: 0.28, reach: 2.0, hi: 2.4, dmg: 22, kb: 7.5, up: 4.5, heavy: true }], [
    [0, HI], [0.14, { ...HI, hy: 0.86, lean: -18, ra: 176, rr: 0.8, wa: 262, twist: -30, lfy: 0.3, lfx: 0.3 }], [0.24, { ...FOLLOW, hx: 0.3, lean: 44, ra: 62, rr: 1, wa: 74, lfx: 0.66, rfx: -0.5 }, 'in'], [0.29, { ...FOLLOW, hx: 0.32, hy: 0.54, lean: 50, ra: 40, rr: 1, wa: 58, lfx: 0.66, rfx: -0.52, rfp: 45 }, 'out'], [0.46, { ...FOLLOW, hx: 0.3, hy: 0.55, lean: 46, ra: 40, wa: 58, lfx: 0.64, rfx: -0.5, rfp: 45 }], [0.66, GUARD]],
    { dash: [[0.12, 0.25, 8]], trail: [0.14, 0.32], event: { t: 0.25, id: 'dust' } }),
  heavy: m('heavy', 0.78, 0.55, [{ t: 0.31, end: 0.39, reach: 2.1, hi: 2.5, dmg: 30, kb: 8.5, up: 3.8, heavy: true }], [
    [0, HI], [0.24, { ...HI, hx: -0.16, lean: -22, bend: -14, twist: -58, wa: 268, ra: 184, rr: 0.8, hy: 0.7 }, 'out'], [0.35, { ...FOLLOW, hx: 0.34, lean: 46, ra: 66, rr: 1, wa: 78, lfx: 0.7, rfx: -0.52 }, 'in'], [0.41, { ...FOLLOW, hx: 0.34, hy: 0.5, lean: 56, ra: 32, rr: 1, wa: 50, lfx: 0.7, rfx: -0.54, rfp: 50 }, 'out'], [0.58, { ...FOLLOW, hx: 0.33, hy: 0.52, lean: 52, ra: 32, rr: 1, wa: 50, lfx: 0.68, rfx: -0.52, rfp: 50 }], [0.78, GUARD]],
    { dash: [[0.24, 0.35, 11]], trail: [0.25, 0.44], event: { t: 0.36, id: 'dust' } }),
  lunge: m('lunge', 0.56, 0.38, [{ t: 0.1, end: 0.26, reach: 2.15, dmg: 17, kb: 6, heavy: true }], [
    [0, { hx: -0.1, hy: 0.62, lean: 22, twist: -52, ra: 40, ry: 60, rr: 0.5, wa: 90, grip: 0.6 }], [0.08, { hx: -0.12, hy: 0.58, lean: 26, twist: -60, ra: 30, ry: 70, rr: 0.5, wa: 90, grip: 0.4 }], [0.14, { hx: 0.34, hy: 0.6, lean: 34, bend: 2, twist: 48, ra: 88, ry: 0, rr: 1, wa: 90, grip: 0, la: -60, lr: 1, lfx: 0.74, rfx: -0.62, rfp: 50 }, 'out'], [0.34, { hx: 0.34, hy: 0.62, lean: 32, bend: 2, twist: 46, ra: 86, rr: 1, wa: 90, grip: 0, la: -50, lr: 0.95, lfx: 0.72, rfx: -0.6, rfp: 50 }], [0.56, GUARD]],
    { dash: [[0.08, 0.25, 15]], trail: [0.08, 0.3] }),
  launch: m('launch', 0.54, 0.3, [{ t: 0.12, end: 0.22, reach: 1.75, hi: 2.8, dmg: 13, kb: 1.6, up: 8.4, heavy: true }], [
    [0, { hy: 0.56, lean: 42, twist: -30, ra: 5, ry: 30, rr: 0.9, wa: -30, grip: 1 }], [0.09, { hy: 0.5, lean: 46, twist: -44, ra: -20, ry: 40, rr: 0.95, wa: -64, grip: 0.6 }], [0.17, { hx: 0.16, hy: 0.88, lean: 4, twist: 20, ra: 110, rr: 1, wa: 118, grip: 0, la: -30, lfx: 0.4 }, 'in'], [0.24, { hx: 0.12, hy: 0.93, lean: -14, bend: -8, twist: 4, ra: 172, rr: 1, wa: 202, grip: 0, la: -50, lr: 0.9, lfx: 0.36, rfx: -0.2, rfp: 40 }, 'out'], [0.34, { hy: 0.9, lean: -10, ra: 170, rr: 0.96, wa: 200, grip: 0, la: -40, rfx: -0.2, rfp: 30 }], [0.54, GUARD]],
    { dash: [[0.06, 0.16, 5]], trail: [0.09, 0.28] }),
  k1: m('k1', 0.34, 0.2, [{ t: 0.09, end: 0.16, reach: 1.2, dmg: 7, kb: 3, kind: 'blunt' }], [
    [0, { hy: 0.86, lean: 0, rfx: 0.18, rfy: 0.5, rfp: 20 }], [0.06, { hy: 0.88, hx: 0.05, lean: -8, rfx: 0.22, rfy: 0.66, rfp: 10, ra: 0, wa: 40, grip: 0 }], [0.11, { hx: 0.2, hy: 0.88, lean: -26, twist: -20, rfx: 1.04, rfy: 1.0, rfp: -70, lfx: 0.12, ra: -20, rr: 0.8, wa: 20, grip: 0, la: 70 }, 'out'], [0.17, { hx: 0.2, hy: 0.88, lean: -24, rfx: 1.0, rfy: 0.98, rfp: -70, lfx: 0.12, ra: -20, wa: 20, grip: 0 }], [0.34, GUARD]],
    { dash: [[0.04, 0.12, 5]], foot: true, trail: [0.05, 0.16] }),
  k2: m('k2', 0.4, 0.24, [{ t: 0.11, end: 0.19, reach: 1.25, hi: 2.2, dmg: 10, kb: 4, kind: 'blunt' }], [
    [0, { hy: 0.84, twist: -30, rfx: -0.1, rfy: 0.3, grip: 0, ra: 20 }], [0.08, { hy: 0.88, hx: 0.05, lean: -10, spin: 30, rfx: 0.3, rfy: 0.8, rfp: 0, lfx: 0.08, ra: 10, wa: 30, grip: 0 }], [0.14, { hx: 0.16, hy: 0.88, lean: -40, spin: -10, rfx: 0.86, rfy: 1.4, rfp: -20, lfx: 0.06, ra: -40, wa: 0, grip: 0, la: 60 }, 'out'], [0.21, { hx: 0.14, hy: 0.87, lean: -34, spin: -60, rfx: 0.86, rfy: 1.24, rfp: -10, lfx: 0.06, ra: -40, wa: 0, grip: 0 }], [0.4, GUARD]],
    { dash: [[0.04, 0.14, 5]], foot: true, trail: [0.06, 0.2] }),
  k3: m('k3', 0.6, 0.42, [{ t: 0.22, end: 0.32, reach: 1.45, hi: 2.3, dmg: 18, kb: 10, up: 3.6, heavy: true, kind: 'blunt' }], [
    [0, { hy: 0.72, twist: 30, lean: 14, grip: 0 }], [0.14, { hy: 0.9, spin: 190, lean: 6, rfy: 0.45, rfx: 0.1, lfy: 0.2, lfx: 0.05, grip: 0, ra: 30, wa: 40 }, 'in'], [0.24, { hx: 0.1, hy: 0.98, spin: 360, lean: -38, rfx: 1.02, rfy: 1.1, rfp: -80, lfx: -0.06, lfy: 0.2, grip: 0, ra: -30, wa: 10, la: 60, lr: 0.9 }, 'out'], [0.33, { hx: 0.1, hy: 0.92, spin: 360, lean: -34, rfx: 1.0, rfy: 1.05, rfp: -80, lfx: -0.05, lfy: 0.08, grip: 0, ra: -30, wa: 10, la: 60 }], [0.6, { spin: 360 }]],
    { dash: [[0.1, 0.25, 7]], foot: true, trail: [0.12, 0.34] }),
  sweep: m('sweep', 0.5, 0.34, [{ t: 0.12, end: 0.24, reach: 1.35, lo: -0.2, hi: 0.6, dmg: 8, kb: 1.5, up: 3.6, kind: 'blunt', low: true, heavy: true }], [
    [0, { hy: 0.44, lean: 34, grip: 0 }], [0.08, { hy: 0.34, lean: 40, spin: 120, rfx: 0.5, rfy: 0.04, lfx: -0.02, grip: 0, la: 10, lr: 0.9 }], [0.24, { hy: 0.32, lean: 36, spin: 380, rfx: 0.86, rfy: 0.04, lfx: -0.04, grip: 0, la: 10, lr: 0.9, ra: -40, wa: 10 }, 'l'], [0.32, { hy: 0.4, lean: 30, spin: 360, rfx: 0.4, grip: 0 }], [0.5, { spin: 360 }]],
    { foot: true, trail: [0.08, 0.26], event: { t: 0.14, id: 'splash' } }),
  a1: m('a1', 0.34, 0.2, [{ t: 0.07, end: 0.16, reach: 1.8, lo: -0.7, hi: 2.4, dmg: 10, kb: 1.4, up: 3.4 }], [
    [0, { ...HI, hy: 0.9, rfx: -0.2, rfy: 0.3, lfx: 0.2, lfy: 0.5 }], [0.05, { ...HI, hy: 0.9, rfx: -0.25, rfy: 0.3, lfx: 0.2, lfy: 0.5, wa: 245 }], [0.12, { ...FOLLOW, hy: 0.9, ra: 60, wa: 60, rfx: -0.3, rfy: 0.4, lfx: 0.25, lfy: 0.4 }, 'in'], [0.2, { ...FOLLOW, hy: 0.9, ra: 10, wa: -10, rfx: -0.3, rfy: 0.4, lfx: 0.2, lfy: 0.4 }, 'out'], [0.34, { hy: 0.9, rfx: -0.2, rfy: 0.2, lfx: 0.2, lfy: 0.3 }]],
    { air: true, trail: [0.04, 0.22] }),
  a2: m('a2', 0.36, 0.22, [{ t: 0.08, end: 0.2, reach: 1.7, back: 1.4, lo: -0.7, hi: 2.4, dmg: 12, kb: 2.5, up: 3.8 }], [
    [0, { hy: 0.9, ra: 90, ry: 40, rr: 1, wa: 90, wy: 40, grip: 0, rfy: 0.4, lfy: 0.5, roll: 0 }], [0.22, { hy: 0.9, ra: 100, rr: 1, wa: 100, grip: 0, rfy: 0.5, lfy: 0.6, roll: 360, lean: 25 }, 'l'], [0.36, { hy: 0.9, rfy: 0.2, lfy: 0.3, roll: 360 }]],
    { air: true, trail: [0.03, 0.24] }),
  dive: m('dive', 0.9, 0.9, [{ t: 0.06, end: 0.9, reach: 1.1, lo: -0.5, hi: 1.6, dmg: 15, kb: 6, up: 3, kind: 'blunt', heavy: true }], [
    [0, { hy: 0.9, lean: -10, rfx: 0.3, rfy: 0.5, lfx: 0.1, lfy: 0.5, grip: 0, ra: -30 }], [0.08, { hy: 0.86, lean: -34, bend: 10, rfx: 0.66, rfy: 0.16, rfp: -30, lfx: 0.12, lfy: 0.52, lfp: 40, grip: 0, ra: -50, rr: 0.9, wa: -30, la: 60 }, 'out'], [0.9, { hy: 0.86, lean: -34, bend: 10, rfx: 0.66, rfy: 0.16, rfp: -30, lfx: 0.12, lfy: 0.52, lfp: 40, grip: 0, ra: -50, rr: 0.9, wa: -30, la: 60 }]],
    { air: true, foot: true, trail: [0.03, 0.9] }),
  riposte: m('riposte', 0.5, 0.32, [{ t: 0.08, end: 0.18, reach: 2.2, dmg: 34, kb: 7, up: 4.2, heavy: true }], [
    [0, { twist: 40, ra: 100, ry: -60, rr: 0.7, wa: 150, wy: -80, grip: 1, hy: 0.7 }], [0.12, { hx: 0.24, hy: 0.62, lean: 22, twist: -20, ra: 90, ry: 30, rr: 1, wa: 90, wy: 40, grip: 0, lfx: 0.6, rfx: -0.5, la: -40 }, 'in'], [0.2, { hx: 0.24, hy: 0.62, lean: 18, twist: -50, ra: 90, ry: 95, rr: 1, wa: 88, wy: 115, grip: 0, lfx: 0.6, rfx: -0.5, la: -40 }, 'out'], [0.34, { hx: 0.2, hy: 0.64, lean: 18, twist: -48, ra: 86, ry: 95, rr: 0.95, wa: 84, wy: 115, grip: 0, lfx: 0.56, rfx: -0.46 }], [0.5, GUARD]],
    { dash: [[0.02, 0.12, 12]], trail: [0.03, 0.24] }),
  slam: m('slam', 0.95, 0.9, [{ t: 0.32, end: 0.42, reach: 2.1, hi: 2.5, dmg: 24, kb: 8, up: 4, heavy: true }], [
    [0, { ...HI, hy: 0.76 }], [0.26, { ...HI, hx: -0.18, hy: 0.84, lean: -26, bend: -18, ra: 188, rr: 0.9, wa: 252, twist: -10 }, 'out'], [0.36, { ...FOLLOW, hx: 0.3, hy: 0.5, lean: 58, ra: 50, rr: 1, wa: 62, lfx: 0.6, rfx: -0.5, twist: 0 }, 'in'], [0.66, { ...FOLLOW, hx: 0.3, hy: 0.52, lean: 56, ra: 48, rr: 1, wa: 62, lfx: 0.6, rfx: -0.5, twist: 0 }], [0.95, GUARD]],
    { dash: [[0.27, 0.36, 7]], trail: [0.27, 0.45], armor: true, event: { t: 0.35, id: 'quake' } }),
  swing: m('swing', 0.75, 0.7, [{ t: 0.22, end: 0.34, reach: 2.0, dmg: 17, kb: 7, heavy: true }], [
    [0, { twist: -40, ra: 80, ry: 80, rr: 0.9, wa: 90, wy: 100, grip: 0.4 }], [0.18, { twist: -66, hx: -0.1, hy: 0.7, ra: 84, ry: 120, rr: 0.95, wa: 88, wy: 150, grip: 0 }, 'out'], [0.28, { hx: 0.2, hy: 0.64, lean: 20, twist: 30, ra: 82, ry: 0, rr: 1, wa: 86, wy: 0, grip: 0, lfx: 0.55 }, 'in'], [0.38, { hx: 0.2, hy: 0.64, lean: 18, twist: 62, ra: 80, ry: -70, rr: 0.95, wa: 84, wy: -110, grip: 0, lfx: 0.55 }, 'out'], [0.75, GUARD]],
    { dash: [[0.18, 0.3, 8]], trail: [0.18, 0.4], armor: true }),
  leap: m('leap', 1.3, 1.2, [{ t: 0.5, end: 0.8, reach: 2.2, hi: 2.4, dmg: 28, kb: 9, up: 5, heavy: true, unblockable: true }], [
    [0, { hy: 0.5, lean: 34 }], [0.2, { hy: 0.42, lean: 40, ra: -10, wa: -30 }], [0.4, { ...HI, hy: 0.95, lean: -22, ra: 185, wa: 250, rfx: -0.3, rfy: 0.4, lfx: 0.2, lfy: 0.6 }, 'out'], [0.62, { ...HI, hy: 0.92, lean: -10, ra: 180, wa: 240, rfx: -0.3, rfy: 0.4, lfx: 0.2, lfy: 0.6 }], [0.76, { ...FOLLOW, hy: 0.46, lean: 58, ra: 46, rr: 1, wa: 60, lfx: 0.6, rfx: -0.5 }, 'in'], [1.05, { ...FOLLOW, hy: 0.48, lean: 56, ra: 46, rr: 1, wa: 60, lfx: 0.6, rfx: -0.5 }], [1.3, GUARD]],
    { hop: [0.22, 8.6, 0], trail: [0.6, 0.85], armor: true }),
  wave: m('wave', 0.9, 0.85, [], [
    [0, HI], [0.36, { ...HI, hx: -0.16, hy: 0.7, lean: -20, twist: -60, wa: 260 }, 'out'], [0.46, { ...FOLLOW, lean: 36, ra: 60, rr: 1, wa: 60 }, 'in'], [0.55, FOLLOW, 'out'], [0.9, GUARD]],
    { trail: [0.36, 0.58], armor: true, event: { t: 0.44, id: 'wave' } }),
  storm: m('storm', 1.3, 1.2, [], [
    [0, { hy: 0.8 }], [0.3, { hy: 0.9, lean: -10, ra: 180, rr: 1, wa: 180, grip: 0, la: -30, ly: -30, lr: 0.9 }, 'out'], [0.95, { hy: 0.9, lean: -14, head: -26, ra: 180, rr: 1, wa: 180, grip: 0, la: -40, ly: -30, lr: 0.95 }], [1.3, GUARD]],
    { armor: true, event: { t: 0.35, id: 'storm' } }),
} satisfies Record<string, Move>;
export type MoveId = keyof typeof MOVES;

/** Enemy version of a move: stretch the wind-up into a readable tell and rescale damage. */
export function tuned(id: MoveId, wind: number, dmg: number, reach = 1, o: Partial<Move> & { unblockable?: boolean } = {}): Move {
  const b: Move = MOVES[id], strike = b.trail?.[0] ?? b.event?.t ?? b.hits[0].t, k = wind / strike;
  const w = (t: number) => (t <= strike ? t * k : t + wind - strike), { unblockable, ...rest } = o;
  return {
    ...b, dur: w(b.dur) + 0.1, cancel: w(b.cancel), anim: b.anim.map(a => ({ ...a, t: w(a.t) })),
    hits: b.hits.map(h => ({ ...h, t: w(h.t), end: w(h.end), reach: h.reach * reach, dmg: h.dmg * dmg, unblockable: unblockable ?? h.unblockable })),
    dash: b.dash?.map(d => [w(d[0]), w(d[1]), d[2]]), trail: b.trail && [w(b.trail[0]), w(b.trail[1])], hop: b.hop && [w(b.hop[0]), b.hop[1], b.hop[2]],
    event: b.event && { t: w(b.event.t), id: b.event.id }, ...rest,
  };
}
