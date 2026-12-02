import {
  BoxGeometry, Color, DynamicDrawUsage, Group, InstancedMesh, Mesh, MeshBasicMaterial,
  Object3D, RingGeometry, SphereGeometry, Vector3,
} from 'three';
import type { ShotResult } from '../game/classic.ts';

const CAPACITY = 76;
const palette = ['#a3ebe3', '#e8ffff', '#ffce7c', '#f79751', '#645167'].map((color) => new Color(color));
type Particle = { pos: Vector3; vel: Vector3; age: number; life: number; size: number; color: number; spin: number };
type Burst = { x: number; z: number; age: number; result: ShotResult; count: number; resolved: boolean };

export class Impact {
  readonly group = new Group();
  private readonly dummy = new Object3D();
  private readonly particles: Particle[] = Array.from({ length: CAPACITY }, () => ({
    pos: new Vector3(), vel: new Vector3(), age: 2, life: 0, size: 0, color: 0, spin: 0,
  }));
  private readonly geometry = new BoxGeometry(1, 1, 1);
  private readonly material = new MeshBasicMaterial();
  private readonly cloud = new InstancedMesh(this.geometry, this.material, CAPACITY);
  private readonly ring = new Mesh(new RingGeometry(0.88, 1, 28),
    new MeshBasicMaterial({ color: 0xa5e5df, transparent: true, depthWrite: false }));
  private readonly shell = new Mesh(new SphereGeometry(0.12, 8, 6),
    new MeshBasicMaterial({ color: 0xffc569 }));
  private readonly flash = new Mesh(new SphereGeometry(0.34, 8, 6),
    new MeshBasicMaterial({ color: 0xffaa52, transparent: true, depthWrite: false }));
  private burst: Burst | undefined;

  constructor() {
    this.cloud.instanceMatrix.setUsage(DynamicDrawUsage);
    this.cloud.frustumCulled = false;
    this.cloud.count = 0;
    this.ring.rotation.x = -Math.PI / 2;
    this.group.add(this.cloud, this.ring, this.shell, this.flash);
    this.stop();
  }

  get active() {
    return this.burst !== undefined;
  }

  start(x: number, z: number, result: ShotResult, count: number) {
    this.burst = { x, z, age: 0, result, count: Math.max(0, Math.min(CAPACITY, Math.floor(count))), resolved: false };
    this.cloud.count = 0;
    this.group.visible = true;
    this.ring.visible = false;
    this.flash.visible = false;
    this.shell.visible = true;
  }

  private release(burst: Burst) {
    this.ring.visible = true;
    this.ring.position.set(burst.x, 0.04, burst.z);
    this.ring.material.color.set(burst.result === 'miss' ? 0xa5e5df : 0xfac479);
    this.flash.visible = burst.result !== 'miss';
    this.flash.position.set(burst.x, 0.12, burst.z);
    this.shell.visible = false;
    this.cloud.count = burst.count;
    for (let index = 0; index < burst.count; index++) {
      const p = this.particles[index];
      const angle = index * 2.39996;
      const speed = 0.55 + Math.random() * (burst.result === 'sunk' ? 3.4 : 1.9);
      p.pos.set(burst.x, 0.05, burst.z);
      p.vel.set(Math.cos(angle) * speed, 0.5 + Math.random() * 2.4, Math.sin(angle) * speed);
      p.age = 0;
      p.life = 0.46 + Math.random() * 0.65;
      p.size = 0.04 + Math.random() * 0.11;
      p.spin = index;
      p.color = burst.result === 'miss' ? index % 2 : 2 + index % 3;
      this.cloud.setColorAt(index, palette[p.color]);
    }
    if (this.cloud.instanceColor) this.cloud.instanceColor.needsUpdate = true;
  }

  tick(delta: number) {
    const burst = this.burst;
    if (!burst) return;
    burst.age += delta;
    const flight = 0.21;
    const progress = Math.min(burst.age / flight, 1);
    if (progress < 1) {
      this.shell.position.set(burst.x - (1 - progress) * 2.2, Math.sin(progress * Math.PI) * 0.7 + 0.1,
        burst.z + (1 - progress) * 1.8);
      return;
    }
    if (!burst.resolved) {
      burst.resolved = true;
      this.release(burst);
    }
    const impactAge = burst.age - flight;
    const ringScale = 0.15 + impactAge * 1.9;
    this.ring.scale.setScalar(ringScale);
    this.ring.material.opacity = Math.max(0, 0.78 - impactAge);
    this.ring.visible = this.ring.material.opacity > 0;
    this.flash.scale.setScalar(0.68 + impactAge * 4.2);
    this.flash.material.opacity = Math.max(0, 0.88 - impactAge * 3.5);
    this.flash.visible = burst.result !== 'miss' && this.flash.material.opacity > 0;
    let colorsChanged = false;
    for (let index = 0; index < this.cloud.count;) {
      const p = this.particles[index];
      p.age += delta;
      p.pos.addScaledVector(p.vel, delta);
      p.vel.y -= delta * 5;
      if (p.pos.y < -0.03 || p.age >= p.life) {
        const tail = --this.cloud.count;
        if (tail !== index) {
          const next = this.particles[tail];
          this.particles[index] = next;
          this.particles[tail] = p;
          this.cloud.setColorAt(index, palette[next.color]);
          colorsChanged = true;
        }
        continue;
      }
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.age * 4, p.age * 6 + p.spin, p.age * 2);
      this.dummy.scale.setScalar(p.size * (1 - p.age / p.life));
      this.dummy.updateMatrix();
      this.cloud.setMatrixAt(index, this.dummy.matrix);
      index++;
    }
    if (this.cloud.count) this.cloud.instanceMatrix.needsUpdate = true;
    if (colorsChanged && this.cloud.instanceColor) this.cloud.instanceColor.needsUpdate = true;
    if (!this.cloud.count && !this.ring.visible && !this.flash.visible) this.stop();
  }

  stop() {
    this.burst = undefined;
    this.group.visible = false;
    this.cloud.count = 0;
  }

  dispose() {
    this.cloud.dispose();
    this.geometry.dispose();
    this.material.dispose();
    for (const mesh of [this.ring, this.shell, this.flash]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
