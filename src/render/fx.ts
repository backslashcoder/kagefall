import * as THREE from 'three';
import { rand, clamp } from '../core/math';

interface Part { p: THREE.Vector3; v: THREE.Vector3; axis: THREE.Vector3 | null; c: THREE.Color; life: number; max: number; size: number; grow: number; stretch: number; g: number; drag: number; soft: number }
const MAX = 1400;

/** One instanced draw call for every spark, splash, smoke puff and slash flare. */
export class Fx {
  group = new THREE.Group();
  private parts: Part[] = []; private geo = new THREE.InstancedBufferGeometry();
  private aP = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); private aA = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4); private aC = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private temps: { o: THREE.Mesh; t: number; max: number; f: (k: number, m: THREE.Mesh) => void }[] = [];
  private ring = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);

  constructor() {
    const g = this.geo; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, a] of [['aP', this.aP], ['aA', this.aA], ['aC', this.aC]] as const) { a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); }
    g.instanceCount = 0;
    // Premultiplied blending: alpha 0 adds light, alpha 1 covers (smoke).
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: `attribute vec4 aP,aA,aC;varying vec4 c;varying vec2 q;varying float s;
      void main(){vec4 o=viewMatrix*vec4(aP.xyz,1.);vec2 ax=(viewMatrix*vec4(aA.xyz,0.)).xy;float l=length(ax);vec2 u=l>.0001?ax/l:vec2(0.,1.);vec2 r=vec2(u.y,-u.x);
      o.xy+=r*position.x*aP.w+u*position.y*(aP.w+l);c=aC;s=aA.w;q=position.xy;gl_Position=projectionMatrix*o;}`,
      fragmentShader: `varying vec4 c;varying vec2 q;varying float s;void main(){float d=length(q);
      float a=s>.5?pow(max(0.,1.-d),1.6):max(0.,1.-abs(q.x))*pow(max(0.,1.-abs(q.y)),.7);if(a<.004)discard;gl_FragColor=vec4(c.rgb*a,(s>.5?a*c.a:0.));}`,
    }));
    m.frustumCulled = false; m.renderOrder = 5; this.group.add(m);
  }
  add(o: Partial<Part> & { p: THREE.Vector3; c: THREE.Color }) {
    if (this.parts.length >= MAX) this.parts.shift();
    const max = o.max ?? 0.5;
    this.parts.push({ v: new THREE.Vector3(), axis: null, size: 0.02, grow: 0, stretch: 0.03, g: 9, drag: 1.5, soft: 0, ...o, p: o.p.clone(), max, life: max });
  }
  sparks(p: THREE.Vector3, dir: number, n: number, col: number, power = 1, bright = 6) {
    for (let i = 0; i < n; i++) this.add({ p, c: new THREE.Color(col).multiplyScalar(rand(0.4, 1) * bright), v: new THREE.Vector3(dir * rand(-1, 7) + rand(-2, 2), rand(-1.5, 5.5), rand(-2.5, 2.5)).multiplyScalar(power * rand(0.5, 1.2)), max: rand(0.18, 0.6), size: rand(0.006, 0.015), stretch: 0.032 });
  }
  ink(p: THREE.Vector3, dir: number, n: number, col: number) {
    for (let i = 0; i < n; i++) this.add({ p, c: new THREE.Color(col).multiplyScalar(rand(0.3, 1.1)), v: new THREE.Vector3(dir * rand(0.5, 6), rand(-0.5, 4.5), rand(-1.5, 1.5)), max: rand(0.35, 0.8), size: rand(0.012, 0.034), stretch: 0.02, g: 13 });
  }
  flare(p: THREE.Vector3, angle: number, len: number, col: number, w = 0.045, max = 0.16, bright = 4) {
    this.add({ p, axis: new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0).multiplyScalar(len), c: new THREE.Color(col).multiplyScalar(bright), size: w, grow: -w * 0.8 / max, max, g: 0, drag: 0 });
  }
  glow(p: THREE.Vector3, size: number, col: number, max = 0.18, bright = 2.5) { this.add({ p, c: new THREE.Color(col).multiplyScalar(bright * 0.3), size: size * 0.75, max, g: 0, soft: 1, stretch: 0 }); }
  splash(x: number, z: number, n: number, power = 1) {
    const p = new THREE.Vector3(x, 0.04, z);
    for (let i = 0; i < n; i++) { const a = rand(0, 6.28), s = rand(0.4, 1.8) * power; this.add({ p, c: new THREE.Color(0.32, 0.42, 0.58).multiplyScalar(rand(0.4, 1)), v: new THREE.Vector3(Math.cos(a) * s, rand(0.8, 3) * power, Math.sin(a) * s), max: rand(0.2, 0.42), size: rand(0.005, 0.013), stretch: 0.03, g: 12 }); }
  }
  smoke(p: THREE.Vector3, n: number, col: number, size = 0.35, spread = 1.5) {
    for (let i = 0; i < n; i++) this.add({ p: p.clone().add(new THREE.Vector3(rand(-0.2, 0.2), rand(0, 0.15), rand(-0.2, 0.2))), c: new THREE.Color(col).multiplyScalar(0.2), v: new THREE.Vector3(rand(-spread, spread), rand(0.1, 0.9), rand(-0.4, 0.4)), max: rand(0.5, 1.1), size: size * rand(0.5, 1), grow: size, g: -0.3, drag: 2.5, soft: 1, stretch: 0 });
  }
  temp(o: THREE.Mesh, max: number, f: (k: number, m: THREE.Mesh) => void) { this.group.add(o); f(0, o); this.temps.push({ o, t: 0, max, f }); }
  shock(x: number, z: number, r: number, col: number, max = 0.45, bright = 2.5) {
    const m = new THREE.Mesh(this.ring, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, c: { value: new THREE.Color(col).multiplyScalar(bright) } },
      vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 v;uniform float k;uniform vec3 c;void main(){float d=length(v);float w=.16*(1.-k)+.02;float a=smoothstep(w,0.,abs(d-k*.95))*(1.-k);gl_FragColor=vec4(c*a,1.);}' }));
    m.position.set(x, 0.03, z); m.scale.setScalar(r);
    this.temp(m, max, (k, o) => ((o.material as THREE.ShaderMaterial).uniforms.k.value = 1 - (1 - k) ** 3));
  }
  /** Ground telegraph that fills up before a lightning strike. */
  warn(x: number, z: number, r: number, t: number) {
    const m = new THREE.Mesh(this.ring, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 } },
      vertexShader: 'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 v;uniform float k;void main(){float d=length(v);float a=smoothstep(.05,0.,abs(d-.92))*1.6+step(d,k*.92)*.35;gl_FragColor=vec4(vec3(2.4,.30,.12)*a,1.);}' }));
    m.position.set(x, 0.035, z); m.scale.setScalar(r); this.temp(m, t, (k, o) => ((o.material as THREE.ShaderMaterial).uniforms.k.value = k));
  }
  bolt(x: number, z: number) {
    const pts: THREE.Vector3[] = []; for (let i = 0; i <= 16; i++) pts.push(new THREE.Vector3(x + (i ? rand(-0.4, 0.4) * (0.4 + i / 12) : 0), i * 0.95, z + rand(-0.2, 0.2)));
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0), 48, 0.05, 5);
    this.temp(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })), 0.32, (k, o) => { const f = (1 - k) * (k > 0.25 && k < 0.4 ? 0.2 : 1); (o.material as THREE.MeshBasicMaterial).color.setRGB(9 * f, 10 * f, 16 * f); });
    const p = new THREE.Vector3(x, 0.1, z); this.sparks(p, 0, 40, 0xbfd4ff, 1.5, 8); this.glow(p, 1.8, 0x9dbcff, 0.3, 3); this.shock(x, z, 2.4, 0x9dbcff, 0.5, 3); this.smoke(p, 6, 0x40506a);
  }
  update(dt: number) {
    let n = 0;
    this.parts = this.parts.filter(q => (q.life -= dt) > 0);
    for (const q of this.parts) {
      const k = q.life / q.max; q.v.multiplyScalar(Math.exp(-q.drag * dt)); q.v.y -= q.g * dt; q.p.addScaledVector(q.v, dt); q.size = Math.max(0.001, q.size + q.grow * dt);
      if (q.p.y < 0.02 && q.g > 0) { q.p.y = 0.02; q.v.y *= -0.3; q.v.x *= 0.5; q.v.z *= 0.5; }
      const a = q.axis ?? q.v, m = q.axis ? 1 : q.stretch, f = q.soft ? k * k : Math.min(1, k * 2);
      this.aP.setXYZW(n, q.p.x, q.p.y, q.p.z, q.size); this.aA.setXYZW(n, a.x * m, a.y * m, a.z * m, q.soft); this.aC.setXYZW(n, q.c.r * f, q.c.g * f, q.c.b * f, q.g < 0 ? 0.35 * f : 0); n++;
    }
    this.geo.instanceCount = n; this.aP.needsUpdate = this.aA.needsUpdate = this.aC.needsUpdate = true;
    this.temps = this.temps.filter(t => {
      t.t += dt; const k = clamp(t.t / t.max); t.f(k, t.o);
      if (k >= 1) { t.o.removeFromParent(); if (t.o.geometry !== this.ring) t.o.geometry.dispose(); (t.o.material as THREE.Material).dispose(); return false; }
      return true;
    });
  }
}

/** Ribbon left by a blade. Samples are smoothed so fast swings stay curved. */
export class Trail {
  mesh: THREE.Mesh; private s: { a: THREE.Vector3; b: THREE.Vector3; t: number }[] = []; private pos: THREE.BufferAttribute; private al: THREE.BufferAttribute; private N = 96; private col = { value: new THREE.Color() };
  constructor(color: number) {
    const g = new THREE.BufferGeometry(); this.pos = new THREE.BufferAttribute(new Float32Array(this.N * 6), 3); this.al = new THREE.BufferAttribute(new Float32Array(this.N * 4), 2);
    g.setAttribute('position', this.pos); g.setAttribute('al', this.al);
    const ix: number[] = []; for (let i = 0; i < this.N - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); g.setIndex(ix);
    this.color(color);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, blending: THREE.AdditiveBlending, uniforms: { c: this.col },
      vertexShader: 'attribute vec2 al;varying vec2 a;void main(){a=al;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: 'varying vec2 a;uniform vec3 c;void main(){float e=clamp(a.y,0.,1.),q=clamp(a.x,0.,1.),k=q*q;gl_FragColor=vec4(mix(c,vec3(1.9),pow(e,22.)*.7)*k*(pow(e,4.)*.6+.03),1.);}' }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4;
  }
  color(c: number, k = 1.5) { this.col.value.set(c).multiplyScalar(k); }
  update(dt: number, on: boolean, base: THREE.Vector3, tip: THREE.Vector3) {
    for (const q of this.s) q.t += dt;
    this.s = this.s.filter(q => q.t < 0.13);
    if (on && dt > 0) this.s.push({ a: base.clone(), b: tip.clone(), t: 0 });
    const n = this.s.length; this.mesh.visible = n > 2; if (n < 3) return;
    const sub = Math.max(1, Math.min(6, Math.floor((this.N - 1) / (n - 1)))), v = new THREE.Vector3(); let i = 0;
    const cr = (f: 'a' | 'b', k: number, t: number) => { const g = (x: number) => this.s[clamp(x, 0, n - 1)][f], p0 = g(k - 1), p1 = g(k), p2 = g(k + 1), p3 = g(k + 2), t2 = t * t, t3 = t2 * t;
      return v.set(0, 0, 0).addScaledVector(p0, -0.5 * t3 + t2 - 0.5 * t).addScaledVector(p1, 1.5 * t3 - 2.5 * t2 + 1).addScaledVector(p2, -1.5 * t3 + 2 * t2 + 0.5 * t).addScaledVector(p3, 0.5 * t3 - 0.5 * t2); };
    for (let k = 0; k < n - 1 && i < this.N; k++) for (let s = 0; s < sub && i < this.N; s++) {
      const t = s / sub; cr('a', k, t); this.pos.setXYZ(i * 2, v.x, v.y, v.z); cr('b', k, t); this.pos.setXYZ(i * 2 + 1, v.x, v.y, v.z);
      const l = clamp(1 - (this.s[k].t + (this.s[k + 1].t - this.s[k].t) * t) / 0.13); this.al.setXY(i * 2, l, 0); this.al.setXY(i * 2 + 1, l, 1); i++;
    }
    this.mesh.geometry.setDrawRange(0, Math.max(0, (i - 1) * 6)); this.pos.needsUpdate = this.al.needsUpdate = true;
  }
  clear() { this.s = []; this.mesh.visible = false; }
}
