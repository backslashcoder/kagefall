import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Stage } from './stage';
import { settings } from '../core/settings';
import { clamp, damp } from '../core/math';

const Grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, punch: { value: 0 }, dark: { value: 0 }, hurt: { value: 0 }, bars: { value: 0 }, aspect: { value: 1 } },
  vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 v;uniform sampler2D tDiffuse;uniform float time,punch,dark,hurt,bars,aspect;
  float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
  void main(){vec2 d=v-.5;float r=dot(d,d);vec2 o=d*(r*.006+punch*.022);
    vec3 c=vec3(texture2D(tDiffuse,v+o).r,texture2D(tDiffuse,v).g,texture2D(tDiffuse,v-o).b);
    if(punch>.02){for(int i=1;i<5;i++)c+=texture2D(tDiffuse,v-d*float(i)*.014*punch).rgb;c/=5.;}
    float l=dot(c,vec3(.299,.587,.114));
    c=mix(c,mix(vec3(l)*vec3(.88,.98,1.08),c,1.14),.96);
    c=mix(c,vec3(smoothstep(.12,.75,l))*vec3(1.,.86,.8),dark*.85);
    c*=1.-smoothstep(.16,.62,r*(1.+.25*aspect*.5))*.72;
    c=mix(c,vec3(.55,.015,.01)*(l+.35),hurt*smoothstep(.10,.42,r));
    c+=(h(v+fract(time))-.5)*.028;
    c*=step(bars*.105,v.y)*step(v.y,1.-bars*.105);
    gl_FragColor=vec4(c,1.);}`,
};

export class View {
  renderer: THREE.WebGLRenderer;
  camera = new THREE.PerspectiveCamera(32, 1, 0.1, 160);
  stage: Stage;
  composer: EffectComposer;
  private bloom: UnrealBloomPass;
  grade: ShaderPass;
  private scale = 1;
  private slow = 0;
  private fast = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.25;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.stage = new Stage(this.renderer);
    this.composer = new EffectComposer(this.renderer, new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, samples: settings.quality === 'low' ? 0 : 4 }));
    this.composer.addPass(new RenderPass(this.stage.scene, this.camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.36, 0.55, 0.95);
    this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(Grade); this.composer.addPass(this.grade);
    addEventListener('resize', () => this.resize());
    this.applyQuality();
  }
  applyQuality() { this.scale = 1; this.stage.setQuality(settings.quality); this.resize(); }
  resize() {
    const w = Math.max(2, innerWidth), h = Math.max(2, innerHeight), cap = { low: 1, medium: 1.25, high: 1.75 }[settings.quality];
    const pr = Math.min(devicePixelRatio, cap) * this.scale;
    this.renderer.setPixelRatio(pr); this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(pr); this.composer.setSize(w, h);
    this.stage.resize(w * pr, h * pr);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.grade.uniforms.aspect.value = w / h;
  }
  /** Lower resolution if the device cannot hold ~50 fps, and recover when it can. */
  adapt(dt: number) {
    if (dt > 0.2 || document.hidden) return;
    if (dt > 0.021) { this.slow += dt; this.fast = 0; } else { this.fast += dt; this.slow = Math.max(0, this.slow - dt * 0.5); }
    if (this.slow > 1.5 && this.scale > 0.55) { this.scale *= 0.85; this.slow = 0; this.resize(); }
    if (this.fast > 25 && this.scale < 1) { this.scale = clamp(this.scale * 1.1, 0, 1); this.fast = 0; this.resize(); }
  }
  render(dt: number) {
    const u = this.grade.uniforms;
    u.time.value += dt; u.punch.value *= 1 - damp(9, dt); u.hurt.value *= 1 - damp(3, dt);
    this.camera.updateMatrixWorld();
    this.stage.renderMirror(this.renderer, this.camera);
    this.composer.render(dt);
  }
}
