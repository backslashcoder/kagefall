export type Quality = 'low' | 'medium' | 'high';
export type Difficulty = 'story' | 'warrior' | 'master';
export interface Settings {
  quality: Quality; music: number; sfx: number; shake: number; difficulty: Difficulty;
}
export interface Best { score: number; time: number; rank: string }
const KEY = 'kagefall.v1';
const coarse = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const defaults: Settings = { quality: coarse ? 'low' : 'high', music: 0.6, sfx: 0.8, shake: 1, difficulty: 'warrior' };

function load(): { settings: Settings; best: Partial<Record<Difficulty, Best>> } {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return { settings: { ...defaults, ...raw.settings }, best: raw.best ?? {} };
  } catch {
    return { settings: { ...defaults }, best: {} };
  }
}
const data = load();
export const settings = data.settings;
export const best = data.best;
export function save() {
  // Storage can be unavailable (private windows); the game still plays without it.
  try { localStorage.setItem(KEY, JSON.stringify({ settings, best })); } catch { /* not persisted */ }
}
