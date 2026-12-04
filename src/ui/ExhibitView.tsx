import { useMemo, useRef } from 'react';
import type { KeyboardEvent, PointerEvent } from 'react';
import { Minus, Plus, RotateCw } from 'lucide-react';
import { useProfile } from '../profile.ts';
import type { Settings } from '../profile-data.ts';
import type { ExhibitBiome } from '../render/biomes.ts';
import type { ShipModel } from '../render/catalog.ts';
import type { Metrics } from '../render/renderer.ts';
import { useStage } from './useStage.ts';

type ExhibitProps = { model: ShipModel; bottled: boolean; workshop?: boolean; biome?: ExhibitBiome };
type View = Omit<ExhibitProps, 'workshop'> & { biome: ExhibitBiome };
type Point = { x: number; y: number };

function initializer(workshop: boolean) {
  return async (canvas: HTMLCanvasElement, settings: Settings, report: (metrics: Metrics) => void) => {
    const [{ Surface }, { Exhibit }, { ShipAssets }] = await Promise.all([
      import('../render/renderer.ts'), import('../render/exhibit.ts'), import('../render/assets.ts'),
    ]);
    const assets = new ShipAssets();
    const exhibit = new Exhibit(assets, workshop);
    let motionTime = 0;
    let surface;
    try {
      surface = new Surface(canvas, settings, (area, _time, delta, size) => {
        if (area.settings.motion) motionTime += delta;
        exhibit.tick(motionTime, area.settings.motion);
        area.paint(exhibit.scene, exhibit.fit(size.width, size.height), size);
      }, report);
    } catch (error) {
      exhibit.dispose();
      assets.dispose();
      throw error;
    }
    return {
      update(view: View, next: Settings) {
        exhibit.update(view.model, view.bottled, view.biome);
        surface.configure(next);
      },
      orbit(dx: number, dy: number) {
        exhibit.orbit(dx, dy);
        surface.invalidate();
      },
      zoom(delta: number) {
        exhibit.zoom(delta);
        surface.invalidate();
      },
      dispose() {
        exhibit.dispose();
        assets.dispose();
        surface.dispose();
      },
    };
  };
}

const startWorkshop = initializer(true);
const startMuseum = initializer(false);

export function ExhibitView({ model, bottled, workshop = false, biome: exhibitBiome }: ExhibitProps) {
  const settings = useProfile((store) => store.profile.settings);
  const biome = useProfile((store) => workshop ? 'cove' : exhibitBiome ?? store.profile.biome);
  const value = useMemo(() => ({ model, bottled, biome }), [model, bottled, biome]);
  const { canvas, stage, metrics, unavailable } = useStage(workshop ? startWorkshop : startMuseum, value, settings);
  const pointers = useRef(new Map<number, Point>());

  function pointerDown(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function pointerMove(event: PointerEvent<HTMLDivElement>) {
    const start = pointers.current.get(event.pointerId);
    if (!start) return;
    const other = [...pointers.current.entries()].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      const before = Math.hypot(start.x - other.x, start.y - other.y);
      const after = Math.hypot(event.clientX - other.x, event.clientY - other.y);
      stage.current?.zoom((before - after) * 4);
    } else {
      const dx = event.clientX - start.x;
      const dy = !workshop && event.pointerType === 'touch' ? 0 : event.clientY - start.y;
      if (dx || dy) stage.current?.orbit(dx, dy);
    }
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }

  function release(event: PointerEvent<HTMLDivElement>) {
    pointers.current.delete(event.pointerId);
  }

  function onKey(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === '+' || event.key === '=' || event.key === '-') {
      event.preventDefault();
      stage.current?.zoom(event.key === '-' ? 120 : -120);
      return;
    }
    const keys: Record<string, [number, number]> = {
      ArrowLeft: [-22, 0], ArrowRight: [22, 0], ArrowUp: [0, -18], ArrowDown: [0, 18],
    };
    const orbit = keys[event.key];
    if (!orbit) return;
    event.preventDefault();
    stage.current?.orbit(...orbit);
  }

  return <div data-biome={biome} className={workshop ? 'exhibit workshop-exhibit' : 'exhibit museum-exhibit'}>
    <div className="exhibit-input" role="group" aria-label="3D-вид корабля. Стрелки поворачивают вид, плюс и минус меняют масштаб."
      tabIndex={unavailable ? -1 : 0} aria-hidden={unavailable || undefined}
      onKeyDown={onKey} onPointerDown={pointerDown} onPointerMove={pointerMove}
      onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
      <canvas ref={canvas} aria-hidden="true" />
    </div>
    {unavailable ? <div className="exhibit-fallback" role="status">3D-просмотр сейчас недоступен.</div> : <>
      {!workshop && <div className="orbit-hint"><RotateCw size={13} /> Поверните модель</div>}
      {!workshop && <div className="zoom-controls" aria-label="Масштаб модели">
        <button type="button" className="icon-button" aria-label="Уменьшить модель" onClick={() => stage.current?.zoom(120)}>
          <Minus size={18} />
        </button>
        <button type="button" className="icon-button" aria-label="Увеличить модель" onClick={() => stage.current?.zoom(-120)}>
          <Plus size={18} />
        </button>
      </div>}
    </>}
    {settings.stats && metrics && <div className="render-stats">
      {metrics.fps} FPS · {metrics.calls} выз. · {metrics.triangles.toLocaleString('ru-RU')} треуг.
    </div>}
  </div>;
}
