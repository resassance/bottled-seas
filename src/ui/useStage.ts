import { useEffect, useRef, useState } from 'react';
import type { Settings } from '../profile-data.ts';
import type { Metrics } from '../render/renderer.ts';

type Stage<T> = {
  update: (value: T, settings: Settings) => void;
  dispose: () => void;
};

export function useStage<T, S extends Stage<T>>(
  initialize: (canvas: HTMLCanvasElement, settings: Settings, report: (metrics: Metrics) => void) => Promise<S>,
  value: T,
  settings: Settings,
) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<S | null>(null);
  const latest = useRef({ value, settings });
  const [metrics, setMetrics] = useState<Metrics>();
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    latest.current = { value, settings };
    stage.current?.update(value, settings);
  }, [value, settings]);

  useEffect(() => {
    let active = true;
    const element = canvas.current;
    if (!element) return;
    function contextLost() {
      setUnavailable(true);
      setMetrics(undefined);
    }
    function contextRestored() {
      setUnavailable(false);
    }
    element.addEventListener('webglcontextlost', contextLost);
    element.addEventListener('webglcontextrestored', contextRestored);
    void initialize(element, latest.current.settings, (value) => { if (active) setMetrics(value); }).then((instance) => {
      if (!active) {
        instance.dispose();
        return;
      }
      stage.current = instance;
      instance.update(latest.current.value, latest.current.settings);
    }).catch(() => {
      if (active) setUnavailable(true);
    });
    return () => {
      active = false;
      element.removeEventListener('webglcontextlost', contextLost);
      element.removeEventListener('webglcontextrestored', contextRestored);
      stage.current?.dispose();
      stage.current = null;
    };
  }, [initialize]);

  return { canvas, stage, metrics, unavailable };
}
