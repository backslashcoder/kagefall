import type { Spec } from '../fighter/fighter';
import { tuned, type Move } from '../fighter/moves';

export const HERO: Spec = { name: 'Hero', hp: 100, speed: 6.2, poise: 0, score: 0, trail: 0x9fd0ff, look: { scale: 1, bulk: 1, accent: 0xd81f33, weapon: 'katana', hat: 'none', cloth: 2 } };
export type Kind = 'ronin' | 'lancer' | 'brute' | 'boss';
export interface Pattern { chain: Move[]; min: number; max: number; w: number; phase?: number }
export interface Foe { spec: Spec; patterns: Pattern[]; keep: number; block: number; evade: number; rest: [number, number] }

export const FOES: Record<Kind, Foe> = {
  ronin: {
    spec: { name: 'Ronin', hp: 78, speed: 4.4, poise: 0, score: 200, trail: 0xffc27a, look: { scale: 1, bulk: 1, accent: 0xffa630, weapon: 'katana', hat: 'straw', cloth: 0 } }, keep: 3, block: 0.34, evade: 0.08, rest: [0.7, 1.7],
    patterns: [{ chain: [tuned('l1', 0.46, 1), tuned('l2', 0.24, 1)], min: 0, max: 2, w: 3 }, { chain: [tuned('heavy', 0.68, 0.62)], min: 0.6, max: 2.8, w: 2 }, { chain: [tuned('lunge', 0.6, 0.8)], min: 2, max: 4.6, w: 2 }],
  },
  lancer: {
    spec: { name: 'Lancer', hp: 68, speed: 4.7, poise: 0, score: 250, trail: 0x6ff0df, look: { scale: 1.02, bulk: 0.92, accent: 0x12a695, weapon: 'spear', hat: 'hood', cloth: 0 } }, keep: 4.2, block: 0.05, evade: 0.38, rest: [0.8, 1.6],
    patterns: [{ chain: [tuned('lunge', 0.5, 0.75, 1.2)], min: 1.4, max: 5.2, w: 4 }, { chain: [tuned('lunge', 0.45, 0.55, 1.2), tuned('lunge', 0.3, 0.6, 1.2)], min: 2, max: 4.6, w: 2 }, { chain: [tuned('swing', 0.5, 0.75, 1.2, { armor: false })], min: 0, max: 2.6, w: 3 }],
  },
  brute: {
    spec: { name: 'Brute', hp: 230, speed: 2.9, poise: 62, score: 600, trail: 0xff8b52, look: { scale: 1.24, bulk: 1.42, accent: 0xff5a1f, weapon: 'club', hat: 'helm', cloth: 0 } }, keep: 3, block: 0, evade: 0, rest: [0.9, 1.8],
    patterns: [{ chain: [tuned('slam', 0.82, 1)], min: 0, max: 3, w: 3 }, { chain: [tuned('swing', 0.6, 1)], min: 0, max: 2.7, w: 3 }, { chain: [tuned('swing', 0.6, 0.8), tuned('slam', 0.6, 1)], min: 0, max: 2.7, w: 2 }, { chain: [tuned('leap', 0.95, 0.9)], min: 3, max: 7, w: 2 }],
  },
  boss: {
    spec: { name: 'Kage-Oni', hp: 1800, speed: 4.6, poise: 150, score: 5000, trail: 0xff5130, look: { scale: 1.2, bulk: 1.18, accent: 0xff3a14, weapon: 'odachi', hat: 'oni', cloth: 2 } }, keep: 3.6, block: 0.16, evade: 0.1, rest: [0.6, 1.3],
    patterns: [
      { chain: [tuned('l1', 0.5, 1.3, 1.15, { armor: true }), tuned('l2', 0.28, 1.3, 1.15, { armor: true }), tuned('heavy', 0.5, 0.7, 1.15, { armor: true })], min: 0, max: 2.8, w: 4 },
      { chain: [tuned('lunge', 0.55, 1.05, 1.15, { armor: true })], min: 2.4, max: 6.5, w: 3 }, { chain: [tuned('swing', 0.55, 1, 1.15)], min: 0, max: 2.9, w: 2 },
      { chain: [tuned('leap', 0.95, 0.85, 1.1)], min: 2.5, max: 8, w: 2 }, { chain: [tuned('wave', 0.6, 1)], min: 3.4, max: 12, w: 3, phase: 2 },
      { chain: [tuned('lunge', 0.45, 0.8, 1.15, { armor: true }), tuned('l3', 0.3, 1.1, 1.15, { armor: true }), tuned('slam', 0.5, 0.8, 1.1)], min: 1, max: 5.5, w: 3, phase: 2 },
      { chain: [tuned('wave', 0.5, 1), tuned('wave', 0.4, 1)], min: 3, max: 12, w: 2, phase: 3 }, { chain: [tuned('storm', 0.4, 1)], min: 2.5, max: 12, w: 3, phase: 3 },
    ],
  },
};
export const WAVES: { title: string; foes: Kind[]; reserve?: Kind[] }[] = [
  { title: 'The Gate Watch', foes: ['ronin', 'ronin'] },
  { title: 'Long Reach', foes: ['lancer', 'ronin'], reserve: ['ronin'] },
  { title: 'Iron Mountain', foes: ['brute'], reserve: ['ronin'] },
  { title: 'No Quarter', foes: ['ronin', 'lancer', 'ronin'], reserve: ['lancer', 'brute'] },
  { title: 'Kage-Oni', foes: ['boss'] },
];
export const DIFF = {
  story: { dmg: 0.55, hp: 0.8, pace: 1.35, tokens: 1 }, warrior: { dmg: 1, hp: 1, pace: 1, tokens: 1 }, master: { dmg: 1.5, hp: 1.25, pace: 0.62, tokens: 2 },
};
