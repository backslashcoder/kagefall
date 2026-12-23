import { best, save, settings, type Difficulty, type Quality } from '../core/settings';
import type { Audio } from '../core/audio';
import type { Input, Nav } from '../core/input';
import { WAVES } from '../game/roster';

export interface Hud { on: boolean; hint: boolean; hp: number; meter: number; score: number; combo: number; comboK: number; rank: string; rankK: number; wave: number; waves: number; boss: number; foes: { x: number; y: number; k: number; show: boolean }[] }
export interface Results { score: number; time: number; combo: number; parries: number; taken: number; rank: string; record: boolean }
export interface Hooks { start: (wave?: number) => void; title: () => void; resume: () => void; quality: () => void }
type Screen = 'title' | 'pause' | 'settings' | 'moves' | 'defeat' | 'victory' | null;
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const $ = <T extends HTMLElement>(s: string) => document.querySelector(s) as T;

export class Ui {
  hooks!: Hooks; screen: Screen = null; private from: Screen = 'title'; private menu = $('#menu'); private chip = 1; private bossChip = 1; private shown = 0; private bars: HTMLElement[] = []; private last: Partial<Record<string, string | number>> = {}; private wave = 0;
  private callT = 0; private banT = 0;
  constructor(private audio: Audio, private input: Input) {
    input.onNav = n => this.nav(n);
    this.menu.addEventListener('pointerover', e => (e.target as HTMLElement).closest<HTMLElement>('button,input')?.focus({ preventScroll: true }));
    this.menu.addEventListener('focusin', () => audio.play('ui'));
    this.menu.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-a]'); if (b) { audio.unlock(); audio.play('uiOk'); this.act(b.dataset.a!, b.dataset.v); } });
    this.menu.addEventListener('input', e => { const i = e.target as HTMLInputElement, k = i.dataset.s as 'music' | 'sfx' | 'shake'; if (!k) return; settings[k] = +i.value; i.style.setProperty('--v', `${+i.value * 100}%`); audio.volumes(); save(); });
    this.touch();
  }
  show(s: Screen) {
    this.screen = s; this.menu.dataset.screen = s ?? ''; this.menu.innerHTML = s ? this[`${s}Screen`]() : ''; this.menu.hidden = !s; this.menu.scrollTop = 0;
    if (s) requestAnimationFrame(() => this.menu.querySelector<HTMLElement>('button.primary,button')?.focus({ preventScroll: true }));
  }
  private act(a: string, v?: string) {
    if (a === 'start') { this.show(null); this.hooks.start(0); }
    else if (a === 'retry') { this.show(null); this.hooks.start(this.wave); }
    else if (a === 'title') { this.hooks.title(); this.show('title'); }
    else if (a === 'resume') { this.show(null); this.hooks.resume(); }
    else if (a === 'open') { this.from = this.screen; this.show(v as Screen); }
    else if (a === 'back') this.show(this.from);
    else if (a === 'diff' || a === 'quality') { if (a === 'diff') settings.difficulty = v as Difficulty; else { settings.quality = v as Quality; this.hooks.quality(); } save(); this.show(this.screen); this.menu.querySelector<HTMLElement>(`[data-a="${a}"][data-v="${v}"]`)?.focus(); requestAnimationFrame(() => this.menu.querySelector<HTMLElement>(`[data-a="${a}"][data-v="${v}"]`)?.focus()); }
  }
  private nav(n: Nav) {
    if (!this.screen) return; const f = [...this.menu.querySelectorAll<HTMLElement>('button,input')], i = f.indexOf(document.activeElement as HTMLElement), cur = f[i];
    if (n === 'ok') { this.audio.unlock(); cur?.click(); return; }
    if (n === 'back') { if (this.screen === 'pause') this.act('resume'); else if (this.screen === 'settings' || this.screen === 'moves') this.act('back'); return; }
    if (cur instanceof HTMLInputElement && (n === 'left' || n === 'right')) { cur.value = String(+cur.value + (n === 'left' ? -0.1 : 0.1)); cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
    const row = cur?.closest('.seg');
    if (row && (n === 'left' || n === 'right')) { const r = [...row.querySelectorAll<HTMLElement>('button')], k = r.indexOf(cur) + (n === 'left' ? -1 : 1); r[k]?.focus(); return; }
    const step = n === 'up' || n === 'left' ? -1 : 1; let k = i; do { k = (k + step + f.length) % f.length; } while (row && f[k] !== cur && f[k].closest('.seg') === row); f[k]?.focus();
  }
  private seg(a: string, cur: string, o: [string, string][]) { return `<div class="seg" role="group">${o.map(([v, l]) => `<button data-a="${a}" data-v="${v}" aria-pressed="${v === cur}">${l}</button>`).join('')}</div>`; }
  private titleScreen() {
    const b = best[settings.difficulty];
    return `<div class="hero"><h1>Kagefall</h1><p class="tag">One blade. One gate. One night of rain.</p>
    <nav><button class="primary" data-a="start">Begin</button><button data-a="open" data-v="moves">Move list</button><button data-a="open" data-v="settings">Settings</button></nav>
    ${this.seg('diff', settings.difficulty, [['story', 'Story'], ['warrior', 'Warrior'], ['master', 'Master']])}
    <p class="best">${b ? `Best ${b.score.toLocaleString()} · Rank ${b.rank} · ${mmss(b.time)}` : 'No victory recorded at this difficulty'}</p></div>`;
  }
  private pauseScreen() { return `<div class="panel"><h2>Paused</h2><nav><button class="primary" data-a="resume">Resume</button><button data-a="open" data-v="moves">Move list</button><button data-a="open" data-v="settings">Settings</button><button data-a="title">Quit to title</button></nav></div>`; }
  private settingsScreen() {
    const sl = (k: 'music' | 'sfx' | 'shake', l: string) => `<label class="row"><span>${l}</span><input type="range" min="0" max="1" step="0.05" value="${settings[k]}" data-s="${k}" style="--v:${settings[k] * 100}%"></label>`;
    return `<div class="panel wide"><h2>Settings</h2><div class="row"><span>Graphics</span>${this.seg('quality', settings.quality, [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']])}</div>${sl('music', 'Music')}${sl('sfx', 'Effects')}${sl('shake', 'Screen shake')}<nav><button class="primary" data-a="back">Done</button></nav></div>`;
  }
  private movesScreen() {
    const pad = this.input.device === 'gamepad', k = pad ? { mv: 'Stick', j: 'A', d: 'RB', b: 'LB', l: 'X', h: 'Y', k: 'B', u: 'RT', dn: '↓' } : { mv: 'A D', j: 'W', d: 'Space', b: 'Shift', l: 'J', h: 'K', k: 'L', u: 'U', dn: 'S' };
    const r = (keys: string[], n: string, t: string) => `<li><span class="keys">${keys.map(x => `<kbd>${x}</kbd>`).join('')}</span><b>${n}</b><i>${t}</i></li>`;
    return `<div class="panel wide"><h2>Move list</h2><ul class="moves">
    ${r([k.mv], 'Run', '')}${r([k.j], 'Jump', 'Press again in the air for a second jump')}${r([k.d], 'Roll', 'Cannot be hit. Roll late for slow motion')}${r([k.b], 'Guard', 'Tap just before a hit lands to parry')}
    ${r([k.l, k.l, k.l, k.l], 'Four Winds', 'Sword combo')}${r([k.l, k.l, k.h], 'Cleave', 'Early combo finisher')}${r([k.h], 'Overhead', 'Breaks guards')}${r([k.mv, k.h], 'Lunge', 'Closes distance')}${r([k.dn, k.h], 'Rising Moon', 'Launches enemies for air combos')}
    ${r([k.k, k.k, k.k], 'Kick chain', 'Breaks guards')}${r([k.dn, k.k], 'Leg sweep', 'Trips')}${r([k.j, k.k], 'Falling Star', 'Diving kick')}${r([k.u], 'Thousand Cuts', 'Needs a full spirit gauge')}</ul>
    <p class="note">A white glint means you can parry the attack. Red means roll or jump.</p><nav><button class="primary" data-a="back">Back</button></nav></div>`;
  }
  private defeatScreen() { return `<div class="panel"><h2>You have fallen</h2><p class="tag">${WAVES[this.wave].title}</p><nav><button class="primary" data-a="retry">Rise again</button><button data-a="title">Quit to title</button></nav></div>`; }
  defeat(wave: number) { this.wave = wave; this.show('defeat'); }
  private res: Results | null = null;
  victory(r: Results) { this.res = r; this.show('victory'); }
  private victoryScreen() { const q = this.res!, l = (a: string, b: string | number) => `<div class="row"><span>${a}</span><b>${b}</b></div>`;
    return `<div class="panel wide"><h2>The storm breaks</h2><div class="rank">${q.rank}</div>${l('Score', q.score.toLocaleString() + (q.record ? ' · New best' : ''))}${l('Time', mmss(q.time))}${l('Longest combo', q.combo)}${l('Parries', q.parries)}${l('Damage taken', q.taken)}<nav><button class="primary" data-a="start">Fight again</button><button data-a="title">Title</button></nav></div>`; }

  banner(a: string, b: string, boss = false) { const e = $('#banner'); e.innerHTML = '<strong></strong><span></span>'; e.children[0].textContent = a; e.children[1].textContent = b; e.className = ''; void e.offsetWidth; e.className = boss ? 'on boss' : 'on'; clearTimeout(this.banT); this.banT = window.setTimeout(() => (e.className = ''), 2600); }
  callout(t: string) { const e = $('#callout'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on'; clearTimeout(this.callT); this.callT = window.setTimeout(() => (e.className = ''), 900); }
  boss(name: string | null) { $('#boss').classList.toggle('on', !!name); if (name) { $('#boss span').textContent = name; this.bossChip = 1; } }
  private put(k: string, v: string | number, f: () => void) { if (this.last[k] !== v) { this.last[k] = v; f(); } }
  hud(dt: number, h: Hud) {
    this.put('on', +h.on, () => document.body.classList.toggle('fighting', h.on)); const sx = (s: string, v: number) => { const q = Math.round(v * 500) / 500; this.put(s, q, () => ($(s).style.transform = `scaleX(${q})`)); };
    this.chip = h.hp > this.chip ? h.hp : Math.max(h.hp, this.chip - dt * 0.35); this.bossChip = Math.max(h.boss, this.bossChip - dt * 0.16);
    sx('#hp i', h.hp); sx('#hp u', this.chip); sx('#meter i', h.meter); sx('#boss i', h.boss); sx('#boss u', this.bossChip); sx('#combo i', h.comboK);
    const hint = h.on && h.hint && this.input.device === 'keyboard'; this.put('hint', +hint, () => $('#hint').classList.toggle('on', hint));
    this.put('full', +(h.meter >= 1), () => $('#meter').classList.toggle('full', h.meter >= 1)); this.put('low', +(h.hp < 0.3), () => $('#hp').classList.toggle('low', h.hp < 0.3));
    this.shown += (h.score - this.shown) * Math.min(1, dt * 9); if (Math.abs(h.score - this.shown) < 1) this.shown = h.score; const s = Math.round(this.shown); this.put('score', s, () => ($('#score b').textContent = s.toLocaleString()));
    this.put('wave', h.wave, () => ($('#score span').textContent = `Wave ${h.wave + 1} of ${h.waves}`));
    this.put('combo', h.combo, () => { const c = $('#combo'); c.classList.toggle('on', h.combo > 1); if (h.combo > 1) { $('#combo b').textContent = String(h.combo); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); } });
    this.put('rank', h.rank, () => { const r = $('#rank'); r.textContent = h.rank; r.dataset.r = h.rank; r.classList.remove('pop'); void r.offsetWidth; if (h.rank) r.classList.add('pop'); });
    h.foes.forEach((f, i) => { const b = (this.bars[i] ??= $('#foes').appendChild(Object.assign(document.createElement('div'), { innerHTML: '<i></i>' }))); b.style.opacity = f.show && h.on ? '1' : '0'; b.style.transform = `translate(${((f.x + 1) / 2) * innerWidth}px,${((1 - f.y) / 2) * innerHeight}px) translate(-50%,-50%)`; (b.firstChild as HTMLElement).style.transform = `scaleX(${Math.max(0, f.k)})`; });
    for (let i = h.foes.length; i < this.bars.length; i++) this.bars[i].style.opacity = '0';
  }
  private touch() {
    if (!matchMedia('(pointer: coarse)').matches) return; document.body.classList.add('touch'); const pad = $('#stick'), knob = pad.firstElementChild as HTMLElement; let id = -1;
    const mv = (e: PointerEvent) => { const r = pad.getBoundingClientRect(), x = (e.clientX - r.left - r.width / 2) / (r.width / 2), y = (e.clientY - r.top - r.height / 2) / (r.height / 2), l = Math.max(1, Math.hypot(x, y)); this.input.touchX = x / l; this.input.touchDown = y / l > 0.55; knob.style.transform = `translate(${(x / l) * 34}px,${(y / l) * 34}px)`; };
    pad.addEventListener('pointerdown', e => { id = e.pointerId; pad.setPointerCapture(id); mv(e); }); pad.addEventListener('pointermove', e => e.pointerId === id && mv(e)); const up = () => { id = -1; this.input.touchX = 0; this.input.touchDown = false; knob.style.transform = ''; }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    document.querySelectorAll<HTMLElement>('#pads button,#tpause').forEach(b => { const a = b.dataset.t!; b.addEventListener('pointerdown', e => { e.preventDefault(); this.input.device = 'touch'; if (a === 'block') this.input.touchBlock = true; else this.input.press(a as 'light'); }); const off = () => { if (a === 'block') this.input.touchBlock = false; }; b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); });
  }
}
