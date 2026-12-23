import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { WEAPON_TIP, type JointName, type Rig } from './rig';

const UP = new THREE.Vector3(0, 1, 0), DOLL = 0x00020001, STATIC = 0x0001ffff;
export class Physics {
  world!: RAPIER.World; private acc = 0;
  async init() {
    await RAPIER.init();
    this.world = new RAPIER.World({ x: 0, y: -13, z: 0 });
    const add = (d: RAPIER.ColliderDesc) => this.world.createCollider(d.setCollisionGroups(STATIC).setFriction(0.9));
    add(RAPIER.ColliderDesc.cuboid(60, 1, 30).setTranslation(0, -1, 0));
    for (const x of [-15, 15]) add(RAPIER.ColliderDesc.cuboid(0.5, 10, 30).setTranslation(x, 10, 0));
    add(RAPIER.ColliderDesc.cuboid(60, 10, 0.5).setTranslation(0, 10, 2.6)); add(RAPIER.ColliderDesc.cuboid(60, 10, 0.5).setTranslation(0, 10, -4));
  }
  step(dt: number) {
    this.acc = Math.min(this.acc + dt, 0.05);
    while (this.acc >= 1 / 120) { this.world.timestep = 1 / 120; this.world.step(); this.acc -= 1 / 120; }
  }
}

interface Bone { body: RAPIER.RigidBody; a: JointName; b: JointName; len: number }
/** Ten jointed capsules plus the dropped weapon; writes its result back into the rig's joints. */
export class Ragdoll {
  private bones: Bone[] = []; private weapon: RAPIER.RigidBody; private q = new THREE.Quaternion(); private rs = new THREE.Vector3(); private ls = new THREE.Vector3();
  constructor(private ph: Physics, private rig: Rig, impulse: THREE.Vector3, private face: number) {
    const s = rig.look.scale, j = rig.j, w = ph.world;
    const bone = (a: JointName, b: JointName, r: number, mass: number) => {
      const d = j[b].clone().sub(j[a]), len = Math.max(0.05, d.length()), q = new THREE.Quaternion().setFromUnitVectors(UP, d.normalize());
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(j[a].x, Math.max(j[a].y, 0.08), j[a].z).setRotation(q).setLinearDamping(0.25).setAngularDamping(2.2).setCcdEnabled(true));
      w.createCollider(RAPIER.ColliderDesc.capsule(Math.max(0.01, len / 2 - r * 0.4), r).setTranslation(0, len / 2, 0).setMass(mass).setFriction(0.8).setRestitution(0.05).setCollisionGroups(DOLL), body);
      const o = { body, a, b, len }; this.bones.push(o); return o;
    };
    const link = (p: Bone, c: Bone, at: THREE.Vector3, limits?: [number, number]) => {
      const local = (b: Bone) => { const t = b.body.translation(), r = b.body.rotation(); return at.clone().sub(new THREE.Vector3(t.x, t.y, t.z)).applyQuaternion(new THREE.Quaternion(r.x, r.y, r.z, r.w).invert()); };
      const data = limits ? RAPIER.JointData.revolute(local(p), { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }) : RAPIER.JointData.spherical(local(p), { x: 0, y: 0, z: 0 });
      if (limits) { data.limitsEnabled = true; data.limits = limits; }
      w.createImpulseJoint(data, p.body, c.body, true);
    };
    const torso = bone('hip', 'neck', 0.1 * s, 9), head = bone('neck', 'head', 0.12 * s, 2.2); link(torso, head, j.neck);
    // Knees and elbows only bend the way a body allows.
    const f = face > 0 ? 1 : -1, lim = (a: number, b: number): [number, number] => (f > 0 ? [a, b] : [-b, -a]);
    for (const k of ['r', 'l'] as const) {
      const ua = bone(`${k}s`, `${k}e`, 0.045 * s, 1.4), fa = bone(`${k}e`, `${k}h`, 0.04 * s, 1), th = bone(`${k}p`, `${k}k`, 0.06 * s, 3), sh = bone(`${k}k`, `${k}f`, 0.05 * s, 2);
      link(torso, ua, j[`${k}s`]); link(ua, fa, j[`${k}e`], lim(-0.1, 2.4)); link(torso, th, j[`${k}p`]); link(th, sh, j[`${k}k`], lim(-2.4, 0.05));
    }
    for (const b of this.bones) {
      const hi = b === torso || b === head ? 1.12 : 0.9;
      b.body.setLinvel({ x: impulse.x * hi, y: impulse.y * hi, z: impulse.z }, true);
      b.body.setAngvel({ x: (Math.random() - 0.5) * 4, y: 0, z: -impulse.x * 0.55 + (Math.random() - 0.5) * 3 }, true);
    }
    const p = rig.weapon.position, wq = rig.weapon.quaternion, len = WEAPON_TIP[rig.look.weapon] * s;
    this.weapon = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, Math.max(0.15, p.y), p.z + 0.1).setRotation(wq).setCcdEnabled(true).setAngularDamping(0.6));
    w.createCollider(RAPIER.ColliderDesc.cuboid(0.03, len / 2, 0.02).setTranslation(0, len / 2, 0).setMass(1.2).setRestitution(0.3).setCollisionGroups(DOLL), this.weapon);
    this.weapon.setLinvel({ x: impulse.x * 0.6, y: impulse.y + 2.5, z: 0.5 }, true); this.weapon.setAngvel({ x: 1, y: 2, z: 9 * -f }, true);
    rig.dropped = true;
  }
  update() {
    const j = this.rig.j, v = new THREE.Vector3();
    for (const b of this.bones) {
      const t = b.body.translation(), r = b.body.rotation(); this.q.set(r.x, r.y, r.z, r.w);
      j[b.a].set(t.x, t.y, t.z); j[b.b].copy(v.set(0, b.len, 0).applyQuaternion(this.q)).add(j[b.a]);
      if (b.a === 'rs') this.rs.copy(j.rs); if (b.a === 'ls') this.ls.copy(j.ls);
      if (b.a === 'neck') this.rig.fwd.set(this.face, 0, 0.25).applyQuaternion(this.q);
      if (b.a === 'rk') this.rig.rfd.set(this.face, 0, 0).applyQuaternion(this.q); if (b.a === 'lk') this.rig.lfd.set(this.face, 0, 0).applyQuaternion(this.q);
    }
    const tb = this.bones[0], t = tb.body.translation(); j.hip.set(t.x, t.y, t.z); j.chest.copy(j.hip).lerp(j.neck, 0.5);
    j.rs.copy(this.rs); j.ls.copy(this.ls);
    const wt = this.weapon.translation(), wr = this.weapon.rotation(); this.rig.weapon.position.set(wt.x, wt.y, wt.z); this.rig.weapon.quaternion.set(wr.x, wr.y, wr.z, wr.w);
  }
  dispose() { for (const b of this.bones) this.ph.world.removeRigidBody(b.body); this.ph.world.removeRigidBody(this.weapon); }
}
