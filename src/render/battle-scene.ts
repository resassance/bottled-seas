import { DirectionalLight, HemisphereLight, OrthographicCamera, Scene } from 'three';
import type { Mesh } from 'three';
import { BOARD_SIZE } from '../game/classic.ts';
import type { Ship, Shot } from '../game/classic.ts';
import type { Settings } from '../profile-data.ts';
import { ShipAssets } from './assets.ts';
import type { ShipDetail } from './assets.ts';
import { SHIP_CATALOG } from './catalog.ts';
import type { ShipModel } from './catalog.ts';
import { Impact } from './impact.ts';
import { createWater } from './water.ts';
import { renderProfile, Surface } from './renderer.ts';

export type BattleView = {
  id: 'player' | 'enemy';
  size?: number;
  ships: Ship[];
  shots: Shot[];
  rect: HTMLElement | null;
  models?: Readonly<Record<number, ShipModel>>;
};

const MODELS: ShipModel[] = ['rowboat', 'schooner', 'frigate', 'galleon'];

class Sea {
  readonly scene = new Scene();
  readonly camera = new OrthographicCamera(-5, 5, 5, -5, 0.01, 30);
  readonly water = createWater(10);
  rect: HTMLElement | null = null;
  private readonly fleet = new Map<number, {
    mesh: Mesh; model: ShipModel; detail: ShipDetail; ship: Ship; sunkAt: number | null;
  }>();
  private readonly impacts: Impact[] = [];
  private lastShotCount = 0;
  private time = 0;

  constructor(private readonly assets: ShipAssets, private readonly hiddenFleet: boolean) {
    this.camera.position.set(0, 12, 0);
    this.camera.up.set(0, 0, -1);
    this.camera.lookAt(0, 0, 0);
    this.water.position.y = -0.03;
    const sun = new DirectionalLight(0xffcf8e, 2.2);
    sun.position.set(-4, 8, 5);
    this.scene.add(this.water, new HemisphereLight(0xd3eff9, 0x38605c, 2), sun);
  }

  update(view: BattleView, settings: Settings, featured?: ShipModel) {
    this.rect = view.rect;
    const size = view.size ?? BOARD_SIZE;
    const half = size / 2;
    const center = half - 0.5;
    if (this.camera.right !== half) {
      this.camera.left = this.camera.bottom = -half;
      this.camera.right = this.camera.top = half;
      this.camera.updateProjectionMatrix();
    }
    const previousCount = this.lastShotCount;
    if (!view.rect || view.shots.length < previousCount || !settings.effects) {
      for (const impact of this.impacts) impact.stop();
    }
    this.lastShotCount = view.shots.length;
    for (const [id, old] of this.fleet) {
      if (view.ships.some((ship) => ship.id === id)) continue;
      this.scene.remove(old.mesh);
      this.fleet.delete(id);
    }
    const cosmetic = SHIP_CATALOG.find((ship) => ship.id === featured);
    const detail = renderProfile(settings.quality).water === 2 ? 'full' : 'board';
    for (const ship of view.ships) {
      const model = view.models?.[ship.id] ?? (cosmetic?.length === ship.length ? cosmetic.id : MODELS[ship.length - 1]);
      let item = this.fleet.get(ship.id);
      if (!item || item.model !== model || item.detail !== detail) {
        if (item) this.scene.remove(item.mesh);
        const mesh = this.assets.createShip(model, detail);
        this.scene.add(mesh);
        item = { mesh, model, detail, ship, sunkAt: null };
        this.fleet.set(ship.id, item);
      }
      const cross = ship.orientation === 'vertical';
      const offset = (ship.length - 1) / 2;
      item.mesh.position.set(ship.start.col - center + (cross ? 0 : offset), 0,
        ship.start.row - center + (cross ? offset : 0));
      item.mesh.scale.set(Math.max(0.88, ship.length * 0.89), 1.25, 1.48);
      item.mesh.rotation.y = cross ? -Math.PI / 2 : 0;
      const sunk = this.hiddenFleet || view.shots.some((shot) => shot.result === 'sunk' && shot.shipId === ship.id);
      item.sunkAt = sunk ? (item.sunkAt ?? this.time) : null;
    }
    if (!settings.effects || !view.rect || view.shots.length <= previousCount) return;
    const shots = view.shots.slice(Math.max(previousCount, view.shots.length - 3));
    const particles = Math.max(1, Math.floor(renderProfile(settings.quality).particles / shots.length));
    shots.forEach((shot, index) => {
      let impact = this.impacts[index];
      if (!impact) {
        impact = new Impact();
        this.impacts[index] = impact;
        this.scene.add(impact.group);
      }
      impact.start(shot.cell.col - center, shot.cell.row - center, shot.result, particles);
    });
    for (const impact of this.impacts.slice(shots.length)) impact.stop();
  }

  render(surface: Surface, target: DOMRect, time: number, delta: number) {
    if (!this.rect) return;
    const rect = this.rect.getBoundingClientRect();
    if (!rect.width || rect.bottom < 0 || rect.top > window.innerHeight) return;
    const { settings } = surface;
    const profile = renderProfile(settings.quality);
    this.time = time;
    this.water.material.uniforms.time.value = settings.motion ? time : 0;
    this.water.material.uniforms.detail.value = profile.water;
    for (const { mesh, ship, sunkAt } of this.fleet.values()) {
      const sink = sunkAt === null ? 0 : settings.effects && settings.motion
        ? Math.max(0, Math.min(1, (time - sunkAt - 0.2) / 0.8)) : 1;
      mesh.position.y = -sink * 1.5 + (settings.motion ? Math.sin(time * 1.8 + ship.id) * 0.029 : 0);
      mesh.rotation.z = sink * 0.27;
      mesh.visible = sink < 1;
    }
    let animating = false;
    for (const impact of this.impacts) {
      if (settings.effects) impact.tick(delta);
      else impact.stop();
      if (impact.active) animating = true;
    }
    surface.paint(this.scene, this.camera, {
      x: Math.round(rect.left - target.left), y: Math.round(rect.top - target.top),
      width: Math.round(rect.width), height: Math.round(rect.height),
    });
    return animating;
  }

  dispose() {
    this.water.geometry.dispose();
    this.water.material.dispose();
    for (const impact of this.impacts) impact.dispose();
  }
}

export class BattleScene {
  private readonly assets = new ShipAssets();
  private readonly seas = { player: new Sea(this.assets, false), enemy: new Sea(this.assets, true) };

  update(views: BattleView[], settings: Settings, featured: ShipModel) {
    for (const view of views) this.seas[view.id].update(view, settings, view.id === 'player' ? featured : undefined);
    for (const id of ['player', 'enemy'] as const) {
      if (views.every((view) => view.id !== id)) {
        this.seas[id].update({ id, ships: [], shots: [], rect: null }, settings);
      }
    }
  }

  render(surface: Surface, time: number, delta: number) {
    const rect = surface.canvas.getBoundingClientRect();
    const playerActive = this.seas.player.render(surface, rect, time, delta);
    const enemyActive = this.seas.enemy.render(surface, rect, time, delta);
    return Boolean(playerActive || enemyActive);
  }

  dispose() {
    this.seas.player.dispose();
    this.seas.enemy.dispose();
    this.assets.dispose();
  }
}
