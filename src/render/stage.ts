import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded, rand, damp } from '../core/math';
import { NOISE, stoneTexture } from './textures';
import type { Quality } from '../core/settings';

export const ARENA = 11.5;
const FOG = new THREE.Color(0x16202e);
const MOON_DIR = new THREE.Vector3(-0.42, 0.62, 0.38).normalize();

export class Stage {
  scene = new THREE.Scene();
  time = { value: 0 };
  flash = { value: 0 };
  menace = { value: 0 };
  private sun = new THREE.DirectionalLight(0xa9c4ff, 1.8);
  private back = new THREE.DirectionalLight(0x7fa8ff, 2.6);
  private bolt = new THREE.DirectionalLight(0xdce8ff, 0);
  private hemi = new THREE.HemisphereLight(0x4d6a92, 0x191410, 0.9);
  private lamps: { light: THREE.PointLight; base: number; seed: number }[] = [];
  private floor!: THREE.Mesh;
  private mirrorCam = new THREE.PerspectiveCamera();
  private mirrorRT = new THREE.WebGLRenderTarget(512, 512, { type: THREE.HalfFloatType });
  private mirrorMat = { value: new THREE.Matrix4() };
  private mirrorOn = { value: 1 };
  private rain!: THREE.Mesh;
  private rainGeo!: THREE.InstancedBufferGeometry;
  private flashes: number[] = [];
  private nextBolt = 6;
  onThunder: (strength: number) => void = () => {};
  mirrorHidden: THREE.Object3D[] = [];

  constructor(renderer: THREE.WebGLRenderer) {
    const s = this.scene;
    s.fog = new THREE.FogExp2(FOG, 0.026);
    s.background = FOG;
    this.sun.position.copy(MOON_DIR).multiplyScalar(26);
    this.sun.castShadow = true;
    const c = this.sun.shadow.camera;
    c.left = -15; c.right = 15; c.top = 9; c.bottom = -7; c.near = 4; c.far = 50;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.02; this.sun.shadow.radius = 4;
    this.back.position.set(6, 9, -14);
    this.bolt.position.set(-8, 16, -9);
    s.add(this.sun, this.back, this.bolt, this.hemi);
    this.buildSky(); this.buildFloor(); this.buildTemple(); this.buildRain(); this.buildFog(); this.buildLeaves();
    this.buildEnv(renderer);
  }

  private buildEnv(renderer: THREE.WebGLRenderer) {
    const env = new THREE.Scene();
    env.background = new THREE.Color(0x0b111b);
    const panel = (col: number, i: number, w: number, h: number, p: [number, number, number]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: 2 }));
      m.position.set(...p); m.lookAt(0, 0, 0); env.add(m);
    };
    panel(0x9fc0ff, 5, 5, 5, [-6, 8, 5]); panel(0x5a86d8, 3, 16, 5, [0, 4, -10]);
    panel(0xff8b3a, 5, 1.4, 1.4, [-8, 1, -3]); panel(0xff8b3a, 5, 1.4, 1.4, [8, 1, -3]);
    const gen = new THREE.PMREMGenerator(renderer);
    this.scene.environment = gen.fromScene(env, 0.03).texture;
    this.scene.environmentIntensity = 0.55;
    gen.dispose();
  }

  private buildSky() {
    const sky = new THREE.Mesh(new THREE.PlaneGeometry(190, 90), new THREE.ShaderMaterial({
      depthWrite: false, fog: false, uniforms: { t: this.time, f: this.flash, m: this.menace },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform float t,f,m;${NOISE}
      void main(){vec2 p=(v-.5)*vec2(190.,90.);
        vec3 lo=vec3(.022,.040,.068),hi=vec3(.004,.008,.018);
        vec3 c=mix(lo,hi,smoothstep(.28,.85,v.y));
        vec2 mp=p-vec2(9.5,-2.5);float d=length(mp);
        float face=smoothstep(9.05,8.85,d);
        float crater=fbm(mp*.28+4.)*.75+fbm(mp*.9)*.25;
        float cl=fbm(vec2(p.x*.035+t*.018,p.y*.09+t*.004));
        float cl2=fbm(vec2(p.x*.07-t*.026,p.y*.16)+9.);
        float cover=smoothstep(.42,.75,cl*.65+cl2*.45);
        vec3 moon=mix(vec3(.75,.88,1.1),vec3(1.5,.32,.16),m);
        c+=moon*face*(1.05-.75*smoothstep(.38,.72,crater));
        c+=moon*(.30*exp(-max(d-8.8,0.)*.13)+.05*exp(-d*.028))*(1.-face);
        vec3 cloud=mix(vec3(.018,.028,.045),moon*.22,exp(-d*.055));
        c=mix(c,cloud+f*vec3(.35,.45,.7)*cl2,cover*.86);
        c+=f*vec3(.10,.14,.24)*(.3+cl);
        gl_FragColor=vec4(c,1.);}`,
    }));
    sky.position.set(0, 18, -72); sky.renderOrder = -10; this.scene.add(sky);

    // Receding ridgelines; each layer is paler, which sells the distance.
    [[-60, 15, 0x182638, 3], [-47, 9.5, 0x101b29, 11], [-35, 5.2, 0x0a121c, 23]].forEach(([z, h, col, seed]) => {
      const r = seeded(seed), sh = new THREE.Shape(), ph = [r() * 9, r() * 9, r() * 9];
      sh.moveTo(-90, -12);
      for (let x = -90; x <= 90; x += 0.8) {
        const y = Math.sin(x * 0.055 + ph[0]) * 0.5 + Math.sin(x * 0.13 + ph[1]) * 0.28 + Math.sin(x * 0.31 + ph[2]) * 0.1 + Math.abs(Math.sin(x * 2.1)) * 0.035 + r() * 0.03;
        sh.lineTo(x, h * (0.55 + y * 0.6));
      }
      sh.lineTo(90, -12);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh), new THREE.MeshBasicMaterial({ color: col, fog: false }));
      m.position.z = z; this.scene.add(m);
    });
  }

  private buildFloor() {
    const tex = stoneTexture(1024);
    const mat = new THREE.MeshStandardMaterial({ color: 0x2b313a, roughness: 0.8, metalness: 0.05, envMapIntensity: 0.5 });
    mat.onBeforeCompile = sh => {
      Object.assign(sh.uniforms, { uStone: { value: tex }, uMirror: { value: this.mirrorRT.texture }, uMM: this.mirrorMat, uT: this.time, uOn: this.mirrorOn });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform mat4 uMM;varying vec4 vM;varying vec3 vW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvec4 wp4=modelMatrix*vec4(transformed,1.);vW=wp4.xyz;vM=uMM*wp4;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform sampler2D uStone,uMirror;uniform float uT,uOn;varying vec4 vM;varying vec3 vW;${NOISE}
        vec4 gS;float gP;vec3 gN;
        vec2 ripple(vec2 p){vec2 s=vec2(0.);for(int i=0;i<3;i++){float fi=float(i);vec2 q=p*(1.6+fi*.55)+fi*7.3;vec2 c=floor(q);
          float r=h21(c+fi),t=fract(uT*(.9+r*.4)+r*9.);vec2 o=vec2(h21(c+1.7+floor(uT*(.9+r*.4)+r*9.)),h21(c+5.1))*.5+.25;
          vec2 d=fract(q)-o;float l=length(d);float w=sin((l-t*.42)*70.)*smoothstep(.06,.0,abs(l-t*.42))*(1.-t);s+=d/max(l,.001)*w;}return s;}`)
        .replace('#include <map_fragment>', `#include <map_fragment>
        gS=texture2D(uStone,vW.xz*.16);
        float pn=fbm(vW.xz*.42+3.);
        gP=smoothstep(.50,.64,pn+(.55-gS.a)*.42);
        vec2 rp=ripple(vW.xz);
        diffuseColor.rgb*=mix(.45,1.25,gS.a)*(.8+.4*vn(vW.xz*1.7));
        diffuseColor.rgb*=mix(1.,.28,gP);
        vec3 tn=gS.rgb*2.-1.;
        gN=normalize(vec3(mix(tn.x*1.0,rp.x*.12,gP),1.,mix(-tn.y*1.0,rp.y*.12,gP)));`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(mix(.62,.34,gS.a),.16,gP);')
        .replace('#include <normal_fragment_maps>', 'normal=normalize((viewMatrix*vec4(gN,0.)).xyz);')
        .replace('#include <opaque_fragment>', `
        outgoingLight=outgoingLight/(1.+max(vec3(0.),outgoingLight-.12)*1.6);
        vec3 vd=normalize(cameraPosition-vW);
        float fr=.05+.95*pow(1.-max(dot(vd,vec3(0.,1.,0.)),0.),3.);
        vec2 mu=vM.xy/vM.w+gN.xz*mix(.05,.10,gP);
        vec3 rc=texture2D(uMirror,mu).rgb;
        rc+=texture2D(uMirror,mu+vec2(0.,.012)).rgb+texture2D(uMirror,mu-vec2(0.,.012)).rgb;rc/=3.;
        outgoingLight+=min(rc,vec3(6.))*fr*mix(.30,1.0,gP)*uOn;
        #include <opaque_fragment>`);
    };
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(120, 60).rotateX(-Math.PI / 2), mat);
    this.floor.position.z = -8; this.floor.receiveShadow = true;
    this.scene.add(this.floor);
  }

  private buildTemple() {
    const s = this.scene;
    const wood = new THREE.MeshStandardMaterial({ color: 0x551812, roughness: 0.55 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x10151d, roughness: 0.7 });
    const stone = new THREE.MeshStandardMaterial({ color: 0x3c4550, roughness: 0.75 });
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 1.7, 0.45) });
    const add = (g: THREE.BufferGeometry[], m: THREE.Material, shadow = true) => {
      const mesh = new THREE.Mesh(mergeGeometries(g.map(x => (x.index ? x.toNonIndexed() : x)))!, m);
      mesh.castShadow = mesh.receiveShadow = shadow; s.add(mesh); return mesh;
    };
    const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
    const curved = (w: number, h: number, d: number, lift: number, x: number, y: number, z: number) => {
      const g = new THREE.BoxGeometry(w, h, d, 24, 1, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = Math.abs(p.getX(i)) / (w / 2); p.setY(i, p.getY(i) + lift * k * k * k); }
      g.computeVertexNormals(); return g.translate(x, y, z);
    };

    // Torii gate framing the moon.
    const tz = -8.5;
    add([
      new THREE.CylinderGeometry(0.34, 0.42, 7.6, 20).translate(-4.2, 3.8, tz), new THREE.CylinderGeometry(0.34, 0.42, 7.6, 20).translate(4.2, 3.8, tz),
      box(10.4, 0.5, 0.42, 0, 5.9, tz), curved(12, 0.5, 0.75, 0.45, 0, 7.75, tz), box(0.5, 1.3, 0.36, 0, 6.8, tz),
    ], wood);
    add([curved(12.9, 0.26, 1.05, 0.55, 0, 8.13, tz), new THREE.CylinderGeometry(0.5, 0.56, 0.7, 20).translate(-4.2, 0.35, tz), new THREE.CylinderGeometry(0.5, 0.56, 0.7, 20).translate(4.2, 0.35, tz)], dark);

    // Sacred rope and paper streamers.
    const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-3.9, 5.3, tz + 0.3), new THREE.Vector3(0, 4.1, tz + 0.5), new THREE.Vector3(3.9, 5.3, tz + 0.3));
    add([new THREE.TubeGeometry(curve, 40, 0.09, 8)], new THREE.MeshStandardMaterial({ color: 0x8b7a55, roughness: 1 }));
    const paper: THREE.BufferGeometry[] = [];
    for (let i = 1; i < 6; i++) { const p = curve.getPoint(i / 6); for (let j = 0; j < 3; j++) paper.push(new THREE.PlaneGeometry(0.2, 0.27).translate(p.x + (j % 2 ? 0.09 : -0.02), p.y - 0.28 - j * 0.25, p.z + 0.05)); }
    add(paper, new THREE.MeshStandardMaterial({ color: 0xb9c3cf, side: 2, roughness: 1 }), false);

    // Pagodas in the mist.
    const pagoda = (x: number, z: number, k: number, tiers: number) => {
      const g: THREE.BufferGeometry[] = [], lit: THREE.BufferGeometry[] = [];
      let y = 0;
      for (let i = 0; i < tiers; i++) {
        const w = (4.6 - i * 0.62) * k, h = 1.75 * k;
        g.push(box(w * 0.62, h, w * 0.62, x, y + h / 2, z));
        const roof = new THREE.ConeGeometry(w * 0.86, 0.95 * k, 4, 6).rotateY(Math.PI / 4), p = roof.attributes.position;
        for (let j = 0; j < p.count; j++) { const rr = Math.hypot(p.getX(j), p.getZ(j)) / (w * 0.86); p.setY(j, p.getY(j) + 0.5 * k * rr ** 5 - 0.28 * k * Math.sin(rr * Math.PI)); }
        roof.computeVertexNormals(); g.push(roof.translate(x, y + h + 0.35 * k, z));
        for (const o of [-0.17, 0.17]) lit.push(new THREE.PlaneGeometry(w * 0.13, h * 0.34).translate(x + o * w, y + h * 0.45, z + w * 0.312));
        y += h + 0.4 * k;
      }
      g.push(new THREE.CylinderGeometry(0.05 * k, 0.1 * k, 2.2 * k, 6).translate(x, y + 0.9 * k, z));
      add(g, dark, false); add(lit, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.75, 0.2) }), false);
    };
    pagoda(14.5, -21, 1.45, 5); pagoda(-22, -27, 1.3, 4);

    // Low wall, steps and lantern avenue.
    const wall: THREE.BufferGeometry[] = [], cap: THREE.BufferGeometry[] = [];
    for (const sx of [-1, 1]) { wall.push(box(26, 1.5, 0.5, sx * 19, 0.75, -9.4)); cap.push(new THREE.CylinderGeometry(0.62, 0.62, 26, 3).rotateZ(Math.PI / 2).translate(sx * 19, 1.68, -9.4)); }
    for (let i = 0; i < 4; i++) wall.push(box(8 - i * 0.2, 0.22, 1, 0, 0.11 + i * 0.2, -10.5 - i * 0.8));
    add(wall, stone); add(cap, dark);
    const lantern = (x: number, z: number, k: number, light: number) => {
      const c = (a: number, b: number, h: number, y: number, n = 6) => new THREE.CylinderGeometry(a * k, b * k, h * k, n).translate(x, y * k, z);
      add([c(0.34, 0.42, 0.2, 0.1), c(0.13, 0.17, 0.95, 0.65), c(0.34, 0.2, 0.18, 1.2), c(0.1, 0.56, 0.34, 1.86), new THREE.SphereGeometry(0.1 * k, 8, 6).translate(x, 2.1 * k, z),
        ...[0, 1, 2, 3, 4, 5].map(i => new THREE.BoxGeometry(0.05 * k, 0.42 * k, 0.05 * k).translate(x + Math.sin(i * Math.PI / 3) * 0.26 * k, 1.48 * k, z + Math.cos(i * Math.PI / 3) * 0.26 * k))], stone);
      add([c(0.19, 0.19, 0.38, 1.48)], glow, false);
      if (light) { const l = new THREE.PointLight(0xff8a3c, light, 11, 1.7); l.position.set(x, 1.6 * k, z + 0.45); s.add(l); this.lamps.push({ light: l, base: light, seed: rand(0, 99) }); }
    };
    lantern(-6.8, -3.4, 1.1, 26); lantern(6.8, -3.4, 1.1, 26); lantern(-13, -4.6, 1.1, 18); lantern(13, -4.6, 1.1, 18);
    lantern(-2.7, -9.6, 0.8, 0); lantern(2.7, -9.6, 0.8, 0);

    // Red maples.
    const tree = (x: number, z: number, k: number, seed: number) => {
      const r = seeded(seed), g: THREE.BufferGeometry[] = [], leaves: THREE.Vector3[] = [], up = new THREE.Vector3(0, 1, 0);
      const grow = (p: THREE.Vector3, d: THREE.Vector3, len: number, rad: number, n: number) => {
        const e = p.clone().addScaledVector(d, len), q = new THREE.Quaternion().setFromUnitVectors(up, d);
        g.push(new THREE.CylinderGeometry(rad * 0.66, rad, len * 1.06, 7).translate(0, len / 2, 0).applyQuaternion(q).translate(p.x, p.y, p.z));
        if (n <= 1) for (let i = 0; i < 26; i++) leaves.push(e.clone().add(new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.55, r() - 0.5).multiplyScalar(2.1 * k)));
        if (!n) return;
        for (let i = 0; i < 2 + (n > 2 ? 1 : 0); i++) grow(e, d.clone().add(new THREE.Vector3((r() - 0.5) * 1.7, r() * 0.35, (r() - 0.5) * 1.2)).normalize(), len * (0.66 + r() * 0.18), rad * 0.62, n - 1);
      };
      grow(new THREE.Vector3(x, 0, z), new THREE.Vector3(0.12 * Math.sign(-x), 1, 0).normalize(), 1.9 * k, 0.24 * k, 4);
      add(g, dark);
      const im = new THREE.InstancedMesh(new THREE.CircleGeometry(0.15 * k, 5), new THREE.MeshStandardMaterial({ color: 0xffffff, side: 2, roughness: 0.7 }), leaves.length);
      const o = new THREE.Object3D(), col = new THREE.Color();
      leaves.forEach((p, i) => { o.position.copy(p); o.rotation.set(r() * 6, r() * 6, r() * 6); o.scale.setScalar(0.6 + r() * 0.9); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHSL(0.99 + r() * 0.035, 0.85, 0.14 + r() * 0.16)); });
      im.castShadow = true; s.add(im);
    };
    tree(-10.5, -6.8, 1.15, 5); tree(11.2, -7.2, 1.05, 14);
  }

  private buildRain() {
    const n = 5000, g = new THREE.InstancedBufferGeometry(), r = seeded(3), a = new Float32Array(n * 4);
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    for (let i = 0; i < n * 4; i++) a[i] = r();
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4));
    this.rainGeo = g;
    this.rain = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: this.time, f: this.flash },
      vertexShader: `attribute vec4 seed;uniform float t;varying float a;varying vec2 q;
      void main(){float sp=15.+seed.w*7.;vec3 p=vec3(seed.x*34.-17.,0.,seed.z*20.-13.);
        p.y=mod(seed.y*13.-t*sp,13.)-.2;p.x-=p.y*.13;
        float len=.45+seed.w*.4;vec3 top=p+vec3(-.13,1.,0.)*len;
        vec4 A=viewMatrix*vec4(mix(p,top,position.y),1.);A.x+=position.x*(.004+.0011*-A.z*.5);
        a=.12+.18*seed.w;q=position.xy;gl_Position=projectionMatrix*A;}`,
      fragmentShader: 'uniform float f;varying float a;varying vec2 q;void main(){gl_FragColor=vec4(vec3(.55,.72,1.)*(1.+f*3.),a*(1.-abs(q.x))*q.y);}',
    }));
    this.rain.frustumCulled = false; this.scene.add(this.rain); this.mirrorHidden.push(this.rain);
  }

  private buildFog() {
    for (const [z, y, o, sp] of [[-7, 1.6, 0.5, 0.05], [-13, 2.6, 0.62, 0.03], [-27, 5, 0.8, 0.015], [2.6, 0.45, 0.13, 0.09]]) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(90, 7 + y * 1.5), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, uniforms: { t: this.time, f: this.flash, o: { value: o }, sp: { value: sp } },
        vertexShader: 'varying vec2 v;varying vec3 w;void main(){v=uv;vec4 p=modelMatrix*vec4(position,1.);w=p.xyz;gl_Position=projectionMatrix*viewMatrix*p;}',
        fragmentShader: `varying vec2 v;varying vec3 w;uniform float t,f,o,sp;${NOISE}
        void main(){float n=fbm(vec2(w.x*.16+t*sp*4.,w.y*.34-t*sp));float a=smoothstep(.25,.8,n)*smoothstep(0.,.3,v.y)*smoothstep(1.,.35,v.y)*o;
        float lamp=exp(-pow((abs(w.x)-6.8)*.42,2.))*exp(-w.y*.35);
        gl_FragColor=vec4(vec3(.085,.125,.185)+vec3(.20,.085,.02)*lamp+f*vec3(.12,.16,.25),a);}`,
      }));
      m.position.set(0, y, z); this.scene.add(m); this.mirrorHidden.push(m);
    }
    // Moonlight shafts.
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2 + i * 0.4, 20), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: this.time, k: { value: i * 3.7 } },
        vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: `varying vec2 v;uniform float t,k;${NOISE}void main(){float x=1.-abs(v.x*2.-1.);float a=x*x*smoothstep(0.,.35,v.y)*smoothstep(1.,.6,v.y)*(.5+.5*vn(vec2(t*.15+k,v.y*3.)));gl_FragColor=vec4(vec3(.30,.44,.72)*a*.11,1.);}`,
      }));
      m.position.set(-9 + i * 4.3, 6, -5.5 - i * 0.3); m.rotation.z = -0.42; this.scene.add(m); this.mirrorHidden.push(m);
    }
  }

  private buildLeaves() {
    const n = 90, g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4).map(() => Math.random());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 0, -0.6, 0, 1, 0, 0, 0, 0.6, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('seed', new THREE.InstancedBufferAttribute(a, 4));
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
      side: 2, uniforms: { t: this.time },
      vertexShader: `attribute vec4 seed;uniform float t;varying float l;
      mat3 r(float a,float b){float c=cos(a),s=sin(a),d=cos(b),e=sin(b);return mat3(c,s,0,-s,c,0,0,0,1)*mat3(1,0,0,0,d,e,0,-e,d);}
      void main(){float k=t*(.5+seed.w*.5);vec3 p=vec3(mod(seed.x*32.+k*1.7,32.)-16.,0.,seed.z*9.-6.5);p.y=mod(seed.y*8.-k*.75,8.);
      p.x+=sin(k*2.+seed.x*20.)*.5;vec3 q=r(k*2.3+seed.y*6.,k*3.1)*(position*(.05+.05*seed.w));l=.4+.6*abs(q.y*12.);
      gl_Position=projectionMatrix*viewMatrix*vec4(p+q,1.);}`,
      fragmentShader: 'varying float l;void main(){gl_FragColor=vec4(vec3(.30,.022,.016)*l,1.);}',
    }));
    m.frustumCulled = false; this.scene.add(m);
  }

  setQuality(q: Quality) {
    const size = { low: 1024, medium: 1536, high: 2048 }[q];
    this.sun.shadow.mapSize.set(size, size); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
    this.rainGeo.instanceCount = { low: 1200, medium: 2800, high: 5000 }[q];
    this.mirrorOn.value = q === 'low' ? 0 : 1;
    this.lamps.forEach((l, i) => (l.light.visible = q !== 'low' || i < 2));
  }
  resize(w: number, h: number) { this.mirrorRT.setSize(Math.max(2, w >> 1), Math.max(2, h >> 1)); }

  lightning(strength = 1) {
    this.flashes.push(0, 0.09, 0.2);
    this.flash.value = Math.max(this.flash.value, strength);
    this.onThunder(strength);
  }

  update(dt: number) {
    this.time.value += dt;
    const t = this.time.value;
    this.nextBolt -= dt;
    if (this.nextBolt < 0) { this.nextBolt = rand(9, 20); this.lightning(rand(0.5, 1)); }
    this.flashes = this.flashes.map(f => f - dt).filter(f => { if (f <= 0 && f > -dt) this.flash.value = Math.max(this.flash.value, 0.7); return f > 0; });
    this.flash.value *= 1 - damp(7, dt);
    this.bolt.intensity = this.flash.value * 7;
    this.sun.color.setRGB(0.66 + this.menace.value * 0.34, 0.77 - this.menace.value * 0.3, 1 - this.menace.value * 0.6);
    this.back.color.setRGB(0.5 + this.menace.value * 0.5, 0.66 - this.menace.value * 0.42, 1 - this.menace.value * 0.8);
    for (const l of this.lamps) l.light.intensity = l.base * (0.84 + 0.1 * Math.sin(t * 9 + l.seed) + 0.08 * Math.sin(t * 23 + l.seed * 2));
  }

  /** Planar reflection: render the scene from below the floor. */
  renderMirror(renderer: THREE.WebGLRenderer, cam: THREE.PerspectiveCamera) {
    if (!this.mirrorOn.value) return;
    const m = this.mirrorCam, p = new THREE.Vector3().setFromMatrixPosition(cam.matrixWorld), d = new THREE.Vector3(), u = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
    cam.getWorldDirection(d);
    m.position.set(p.x, -p.y, p.z); m.up.set(-u.x, u.y, -u.z); m.lookAt(p.x + d.x, -p.y - d.y, p.z + d.z);
    m.projectionMatrix.copy(cam.projectionMatrix); m.projectionMatrixInverse.copy(cam.projectionMatrixInverse); m.updateMatrixWorld();
    this.mirrorMat.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const vis = this.mirrorHidden.map(o => o.visible);
    this.mirrorHidden.forEach(o => (o.visible = false)); this.floor.visible = false;
    const auto = renderer.shadowMap.autoUpdate, tone = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setRenderTarget(this.mirrorRT); renderer.clear(); renderer.render(this.scene, m); renderer.setRenderTarget(null);
    renderer.toneMapping = tone;
    renderer.shadowMap.autoUpdate = auto; this.floor.visible = true;
    this.mirrorHidden.forEach((o, i) => (o.visible = vis[i]));
  }
}
