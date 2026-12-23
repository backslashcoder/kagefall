export type Action = 'light' | 'heavy' | 'kick' | 'jump' | 'dodge' | 'ult' | 'pause';
export type Nav = 'up' | 'down' | 'left' | 'right' | 'ok' | 'back';
const KEYMAP: Record<string, Action> = { KeyJ: 'light', KeyK: 'heavy', KeyL: 'kick', KeyW: 'jump', ArrowUp: 'jump', Space: 'dodge', KeyU: 'ult', Escape: 'pause', KeyP: 'pause' };
const NAV: Record<string, Nav> = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Escape: 'back' };

export class Input {
  private held = new Set<string>(); private queue: { a: Action; t: number }[] = []; private pad: boolean[] = []; private padX = 0; private padDown = false; private padNavT = 0;
  touchX = 0; touchBlock = false; touchDown = false; playing = false; device: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';
  onNav: (n: Nav) => void = () => {}; onPause: () => void = () => {}; onGesture: () => void = () => {};

  constructor(canvas: HTMLElement) {
    addEventListener('keydown', e => {
      this.onGesture(); this.device = 'keyboard';
      if (this.playing && (e.code in KEYMAP || e.code.startsWith('Arrow'))) e.preventDefault();
      if (e.repeat && this.playing) return;
      this.held.add(e.code);
      if (this.playing) { const a = KEYMAP[e.code]; if (a) this.press(a); }
      else if (NAV[e.code]) { if (!(e.target instanceof HTMLInputElement && (e.code === 'ArrowLeft' || e.code === 'ArrowRight'))) { e.preventDefault(); this.onNav(NAV[e.code]); } }
    });
    addEventListener('keyup', e => this.held.delete(e.code));
    addEventListener('blur', () => { this.held.clear(); });
    canvas.addEventListener('pointerdown', e => { this.onGesture(); if (!this.playing || e.pointerType === 'touch') return; if (e.button === 0) this.press('light'); if (e.button === 2) this.press('heavy'); if (e.button === 1) { e.preventDefault(); this.press('kick'); } });
    addEventListener('pointerdown', () => this.onGesture(), true);
    addEventListener('contextmenu', e => e.preventDefault());
  }
  press(a: Action) { if (a === 'pause') { this.onPause(); return; } this.queue.push({ a, t: 0.2 }); if (this.queue.length > 2) this.queue.shift(); }
  peek(): Action | null { return this.queue[0]?.a ?? null; }
  take() { this.queue.shift(); }
  clear() { this.queue = []; }
  private k(...c: string[]) { return c.some(x => this.held.has(x)); }
  get x() { const v = (this.k('KeyD', 'ArrowRight') ? 1 : 0) - (this.k('KeyA', 'ArrowLeft') ? 1 : 0) || this.padX || this.touchX; return Math.abs(v) < 0.3 ? 0 : Math.sign(v); }
  get down() { return this.k('KeyS', 'ArrowDown') || this.padDown || this.touchDown; }
  get block() { return this.k('KeyI', 'ShiftLeft', 'ShiftRight') || !!this.pad[4] || !!this.pad[6] || this.touchBlock; }

  update(dt: number) {
    this.queue = this.queue.filter(q => (q.t -= dt) > 0);
    const g = navigator.getGamepads?.().find(p => p && p.connected); if (!g) { if (this.pad.length) { this.pad = []; this.padX = 0; this.padDown = false; } return; }
    const b = g.buttons.map(x => x.pressed), was = this.pad, hit = (i: number) => b[i] && !was[i]; this.pad = b;
    this.padX = (b[15] ? 1 : 0) - (b[14] ? 1 : 0) || (Math.abs(g.axes[0]) > 0.35 ? g.axes[0] : 0); this.padDown = b[13] || g.axes[1] > 0.55;
    if (b.some(x => x)) this.device = 'gamepad';
    if (hit(9)) this.onPause();
    if (this.playing) { ([[2, 'light'], [3, 'heavy'], [1, 'kick'], [0, 'jump'], [5, 'dodge'], [7, 'ult']] as [number, Action][]).forEach(([i, a]) => hit(i) && this.press(a)); if (hit(12)) this.press('jump'); return; }
    this.padNavT -= dt; if (hit(0)) this.onNav('ok'); if (hit(1)) this.onNav('back');
    const y = (b[13] ? 1 : 0) - (b[12] ? 1 : 0) || (Math.abs(g.axes[1]) > 0.5 ? Math.sign(g.axes[1]) : 0), x = Math.abs(this.padX) > 0.5 ? Math.sign(this.padX) : 0;
    if (!x && !y) this.padNavT = 0; else if (this.padNavT <= 0) { this.padNavT = 0.22; this.onNav(y ? (y > 0 ? 'down' : 'up') : x > 0 ? 'right' : 'left'); }
  }
  rumble(s: number, ms: number) { if (this.device !== 'gamepad') return; const g = navigator.getGamepads?.().find(p => p?.connected); void g?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, s), weakMagnitude: Math.min(1, s * 0.6) }).catch(() => {}); }
}
