import { settings } from './settings';
import { rand, pick, clamp } from './math';

/** Everything is synthesised at runtime; there are no audio files to load. */
export class Audio {
  ctx: AudioContext | null = null; private master!: GainNode; private sfx!: GainNode; private music!: GainNode; private verb!: ConvolverNode; private noise!: AudioBuffer;
  private next = 0; private step = 0; intensity = 0; private droneF: BiquadFilterNode | null = null; private rainG: GainNode | null = null;

  /** Must be called from a user gesture. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    let c: AudioContext; try { c = new AudioContext(); } catch { return; }
    this.ctx = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18; comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = 0.85; this.master.connect(comp);
    this.sfx = c.createGain(); this.music = c.createGain(); this.sfx.connect(this.master); this.music.connect(this.master);
    this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const b = ir.getChannelData(ch); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.2; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.34; this.verb.connect(vg).connect(this.master);
    const send = c.createGain(); send.gain.value = 0.4; this.sfx.connect(send).connect(this.verb); const ms = c.createGain(); ms.gain.value = 0.7; this.music.connect(ms).connect(this.verb);
    this.volumes(); this.beds(); this.next = c.currentTime + 0.1;
  }
  volumes() { if (!this.ctx) return; this.sfx.gain.value = settings.sfx; this.music.gain.value = settings.music * 0.8; }
  suspend(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }

  private beds() {
    const c = this.ctx!, n = c.createBufferSource(); n.buffer = this.noise; n.loop = true; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2600; f.Q.value = 0.35; this.rainG = c.createGain(); this.rainG.gain.value = 0.045; n.connect(f).connect(this.rainG).connect(this.sfx); n.start();
    this.droneF = c.createBiquadFilter(); this.droneF.type = 'lowpass'; this.droneF.frequency.value = 160; const g = c.createGain(); g.gain.value = 0.11;
    for (const [fr, de] of [[36.71, -5], [36.71, 6], [55, 3], [73.42, -4]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.detune.value = de; o.connect(this.droneF); o.start(); }
    this.droneF.connect(g).connect(this.music);
  }
  private env(t: number, a: number, peak: number, d: number, out: AudioNode) { const g = this.ctx!.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(out); return g; }
  private tone(f0: number, f1: number, dur: number, vol: number, type: OscillatorType = 'sine', at = 0, out: AudioNode = this.sfx) {
    const c = this.ctx!, t = Math.max(c.currentTime, at), o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur); o.connect(this.env(t, 0.002, vol, dur, out)); o.start(t); o.stop(t + dur + 0.05);
  }
  private hiss(f0: number, f1: number, q: number, a: number, dur: number, vol: number, type: BiquadFilterType = 'bandpass', at = 0, out: AudioNode = this.sfx) {
    const c = this.ctx!, t = Math.max(c.currentTime, at), n = c.createBufferSource(); n.buffer = this.noise; const f = c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + dur); n.connect(f).connect(this.env(t, a, vol, dur, out)); n.start(t, Math.random()); n.stop(t + a + dur + 0.05);
  }
  play(id: 'swing' | 'swingHeavy' | 'cut' | 'cutHeavy' | 'thud' | 'clang' | 'parry' | 'step' | 'jump' | 'land' | 'dodge' | 'quake' | 'thunder' | 'bolt' | 'ult' | 'ultHit' | 'gong' | 'ui' | 'uiOk' | 'fall' | 'roar' | 'wave' | 'warn' | 'heal') {
    if (!this.ctx) return; const r = rand(0.92, 1.08), now = this.ctx.currentTime;
    switch (id) {
      case 'swing': this.hiss(900 * r, 3400 * r, 1.6, 0.05, 0.1, 0.32); break;
      case 'swingHeavy': this.hiss(380 * r, 2200 * r, 1.3, 0.08, 0.17, 0.55); this.tone(150, 60, 0.18, 0.15); break;
      case 'cut': this.hiss(5200 * r, 1400, 0.9, 0.002, 0.11, 0.6); this.tone(230 * r, 62, 0.13, 0.6, 'triangle'); this.hiss(700, 240, 1, 0.002, 0.14, 0.5, 'lowpass'); break;
      case 'cutHeavy': this.hiss(6000 * r, 900, 0.7, 0.002, 0.24, 0.85); this.tone(170 * r, 34, 0.36, 1, 'triangle'); this.hiss(900, 120, 1, 0.002, 0.3, 0.9, 'lowpass'); break;
      case 'thud': this.tone(190 * r, 48, 0.16, 0.9); this.hiss(1100, 200, 0.8, 0.002, 0.09, 0.6, 'lowpass'); break;
      case 'clang': case 'parry': { const k = id === 'parry' ? 1.35 : 1; for (const [f, v, d] of [[1180, 0.2, 0.3], [2130, 0.15, 0.42], [3370, 0.1, 0.35], [4810, 0.07, 0.24], [6240, 0.05, 0.2]]) this.tone(f * r * k, f * r * k * 0.995, d * (k > 1 ? 2.4 : 1), v * k); this.hiss(7000, 3000, 0.8, 0.001, 0.05, 0.5); if (k > 1) this.tone(90, 40, 0.4, 0.6); break; }
      case 'step': this.hiss(1500 * r, 700, 0.8, 0.004, 0.06, 0.07); this.tone(110 * r, 60, 0.05, 0.07); break;
      case 'jump': this.hiss(500, 1500, 1, 0.03, 0.1, 0.16); break;
      case 'land': this.tone(120, 45, 0.12, 0.35); this.hiss(1800, 600, 0.6, 0.003, 0.13, 0.2); break;
      case 'dodge': this.hiss(1600, 420, 1.1, 0.03, 0.2, 0.3); break;
      case 'quake': this.tone(110, 24, 0.7, 1.1); this.hiss(600, 70, 0.7, 0.003, 0.6, 0.9, 'lowpass'); break;
      case 'thunder': for (let i = 0; i < 4; i++) this.hiss(rand(160, 420), 45, 0.4, 0.05, rand(1.2, 2.6), rand(0.25, 0.5), 'lowpass', now + 0.25 + i * rand(0.15, 0.4)); break;
      case 'bolt': this.hiss(8000, 300, 0.4, 0.001, 0.4, 0.9); this.tone(90, 25, 0.8, 0.9); break;
      case 'ult': this.hiss(200, 6000, 1.5, 0.4, 0.1, 0.4); this.tone(55, 220, 0.5, 0.4, 'sawtooth'); break;
      case 'ultHit': this.play('cutHeavy'); this.play('parry'); this.tone(80, 22, 1.1, 1.1); break;
      case 'gong': for (const [f, v] of [[98, 0.5], [147.5, 0.25], [221, 0.2], [310, 0.12], [437, 0.08]]) this.tone(f, f * 0.985, 3.4, v); this.hiss(900, 300, 0.7, 0.01, 0.6, 0.12); break;
      case 'ui': this.tone(620, 600, 0.05, 0.09, 'triangle'); break;
      case 'uiOk': this.tone(294, 292, 0.5, 0.2, 'triangle'); this.tone(440, 438, 0.6, 0.12); break;
      case 'fall': this.tone(95, 38, 0.18, 0.5); this.hiss(1300, 300, 0.6, 0.003, 0.2, 0.35); break;
      case 'roar': for (const d of [0, 9, -13]) { this.tone(92 + d, 48 + d / 2, 1.2, 0.3, 'sawtooth'); } this.hiss(500, 180, 1.4, 0.1, 1.1, 0.8); break;
      case 'wave': this.hiss(400, 4200, 2, 0.05, 0.4, 0.5); this.tone(300, 90, 0.4, 0.3, 'sawtooth'); break;
      case 'warn': this.tone(1480, 1470, 0.22, 0.13); this.tone(2217, 2200, 0.16, 0.08); break;
      case 'heal': [440, 587, 880].forEach((f, i) => this.tone(f, f, 0.5, 0.1, 'sine', now + i * 0.08)); break;
    }
  }
  private taiko(t: number, v: number, f = 82) { this.tone(f * 1.7, f * 0.6, 0.34, v, 'sine', t, this.music); this.hiss(480, 130, 0.8, 0.002, 0.08, v * 0.5, 'lowpass', t, this.music); }
  private pluck(t: number, f: number, v: number) { this.tone(f, f * 0.997, 1.1, v, 'triangle', t, this.music); this.tone(f * 2.003, f * 2, 0.4, v * 0.4, 'sine', t, this.music); this.hiss(f * 4, f * 2, 3, 0.001, 0.03, v * 0.6, 'bandpass', t, this.music); }
  /** Adaptive score: call every frame. 0 calm, 1 stalking, 2 fight, 3 boss. */
  update() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    this.droneF!.frequency.value += (150 + this.intensity * 130 - this.droneF!.frequency.value) * 0.02;
    if (this.next < c.currentTime - 0.3) this.next = c.currentTime + 0.05;
    const bpm = [66, 84, 104, 120][this.intensity], six = 60 / bpm / 4, sc = [146.83, 155.56, 196, 220, 233.08, 293.66, 311.13, 392, 440];
    while (this.next < c.currentTime + 0.12) {
      const s = this.step % 16, bar = (this.step / 16) | 0, t = this.next, I = this.intensity;
      if (I === 0 ? s % 8 === 0 && Math.random() < 0.6 : s % 4 === (bar % 2 ? 2 : 0) && Math.random() < 0.45) this.pluck(t, pick(sc) * (Math.random() < 0.3 ? 2 : 1), 0.11);
      if (I >= 1) { if (s === 0) this.taiko(t, 0.55, 62); if (s === 10) this.taiko(t, 0.35, 76); }
      if (I >= 2) { if ([3, 6, 8, 11, 14].includes(s)) this.taiko(t, s === 8 ? 0.5 : 0.27, s === 8 ? 66 : 108); this.hiss(9000, 7000, 1, 0.001, 0.03, s % 4 === 2 ? 0.06 : 0.025, 'highpass', t, this.music); if (s % 2 === 0) this.tone([73.4, 73.4, 77.8, 65.4][bar % 4], 60, six * 1.7, 0.13, 'sawtooth', t, this.music); }
      if (I >= 3) { if (s === 0) for (const k of [1, 1.5, 2.12]) this.tone([146.8, 155.6, 130.8, 138.6][bar % 4] * k, [146.8, 155.6, 130.8, 138.6][bar % 4] * k, six * 15, 0.055, 'sawtooth', t, this.music); if (s === 12 || s === 13 || s === 15) this.taiko(t, 0.4, 90); }
      if (I >= 2 && bar % 8 === 7 && s > 11) this.taiko(t, 0.3 + (s - 11) * 0.06, 120);
      this.step++; this.next += six;
    }
  }
  setIntensity(i: number) { this.intensity = clamp(i, 0, 3) | 0; }
}
