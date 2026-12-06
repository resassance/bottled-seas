import { useMemo } from 'react';
import { useProfile } from '../profile.ts';
import type { Settings } from '../profile-data.ts';
import type { BattleView } from '../render/battle-scene.ts';
import type { ShipModel } from '../render/catalog.ts';
import type { Metrics } from '../render/renderer.ts';
import { useStage } from './useStage.ts';

export type { BattleView };

type Frame = { views: BattleView[]; featured: ShipModel };

async function initialize(canvas: HTMLCanvasElement, settings: Settings, report: (metrics: Metrics) => void) {
  const [{ Surface }, { BattleScene }] = await Promise.all([
    import('../render/renderer.ts'), import('../render/battle-scene.ts'),
  ]);
  const surface = new Surface(canvas, settings, (area, time, delta) => scene.render(area, time, delta), report);
  const scene = new BattleScene();
  return {
    update({ views, featured }: Frame, next: Settings) {
      scene.update(views, next, featured);
      surface.observeVisibility(views.find(({ rect }) => rect)?.rect ?? null);
      surface.configure(next);
    },
    dispose() {
      scene.dispose();
      surface.dispose();
    },
  };
}

export function BattleSea({ views }: { views: BattleView[] }) {
  const settings = useProfile((store) => store.profile.settings);
  const featured = useProfile((store) => store.profile.featured);
  const frame = useMemo(() => ({ views, featured }), [views, featured]);
  const { canvas, metrics } = useStage(initialize, frame, settings);
  return <>
    <canvas ref={canvas} className="sea-canvas" aria-hidden="true" />
    {settings.stats && metrics && <div className="render-stats">
      {metrics.fps} FPS · {metrics.calls} выз. · {metrics.triangles.toLocaleString('ru-RU')} треуг.
    </div>}
  </>;
}
