import { ACESFilmicToneMapping, Vector2, WebGLRenderer } from 'three';
import type { Camera, Scene } from 'three';
import type { Settings } from '../profile-data.ts';
import { FrameClock } from './frame-clock.ts';

export type Metrics = { fps: number; calls: number; triangles: number };
export type Viewport = { x: number; y: number; width: number; height: number };

const PROFILES = {
  low: { dpr: 0.9, fps: 30, particles: 18, water: 0 },
  medium: { dpr: 1.3, fps: 60, particles: 40, water: 1 },
  high: { dpr: 1.8, fps: 60, particles: 76, water: 2 },
};
const touchPointer = matchMedia('(pointer: coarse)');

export function renderProfile(quality: Settings['quality']) {
  return PROFILES[quality === 'auto' ? (touchPointer.matches ? 'low' : 'high') : quality];
}

export class Surface {
  readonly renderer: WebGLRenderer;
  readonly canvas: HTMLCanvasElement;
  settings: Settings;
  private frame = 0;
  private disposed = false;
  private lost = false;
  private visible = false;
  private dirty = true;
  private width = 0;
  private height = 0;
  private resolution = 1;
  private readonly clock = new FrameClock();
  private windowStart: number | undefined;
  private count = 0;
  private slowWindows = 0;
  private time = 0;
  private readonly drawingSize = new Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly intersection: IntersectionObserver;
  private visibilityTarget: HTMLElement | null = null;

  constructor(
    canvas: HTMLCanvasElement,
    settings: Settings,
    private readonly draw: (surface: Surface, time: number, delta: number, size: Viewport) => boolean | void,
    private readonly onMetrics: (metrics: Metrics) => void,
  ) {
    this.canvas = canvas;
    this.settings = settings;
    this.renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'default' });
    this.renderer.toneMapping = ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.autoClear = false;
    this.renderer.info.autoReset = false;
    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(canvas);
    // A positive threshold distinguishes edge contact from a visible sliver.
    this.intersection = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (!entry || entry.target !== this.visibilityTarget) return;
      this.visible = entry.intersectionRect.width > 0 && entry.intersectionRect.height > 0;
      this.schedule();
    }, { threshold: 1e-6 });
    this.observeVisibility(canvas);
    document.addEventListener('visibilitychange', this.schedule);
    canvas.addEventListener('webglcontextlost', this.contextLost);
    canvas.addEventListener('webglcontextrestored', this.contextRestored);
    this.resize();
    this.schedule();
  }

  configure(settings: Settings) {
    const qualityChanged = this.settings.quality !== settings.quality;
    this.settings = settings;
    if (qualityChanged) {
      this.pause();
      this.resolution = 1;
      this.resize();
    }
    this.invalidate();
  }

  observeVisibility(target: HTMLElement | null) {
    if (target === this.visibilityTarget) return;
    this.intersection.disconnect();
    this.intersection.takeRecords();
    this.visibilityTarget = target;
    this.visible = false;
    delete this.canvas.dataset.ready;
    this.pause();
    if (target) this.intersection.observe(target);
  }

  invalidate() {
    this.dirty = true;
    this.schedule();
  }

  paint(scene: Scene, camera: Camera, view: Viewport) {
    const y = this.height - view.y - view.height;
    this.renderer.setViewport(view.x, y, view.width, view.height);
    this.renderer.setScissor(view.x, y, view.width, view.height);
    this.renderer.render(scene, camera);
    if (!this.canvas.dataset.ready) this.canvas.dataset.ready = 'true';
  }

  private contextLost = () => {
    this.lost = true;
    delete this.canvas.dataset.ready;
    this.pause();
  };

  private contextRestored = () => {
    this.lost = false;
    this.resize();
    this.invalidate();
  };

  private resize = () => {
    const width = Math.round(this.canvas.clientWidth);
    const height = Math.round(this.canvas.clientHeight);
    const layoutChanged = this.width !== width || this.height !== height;
    this.width = width;
    this.height = height;
    if (!this.width || !this.height) {
      this.pause();
      return;
    }
    if (this.disposed || this.lost) return;
    const profile = renderProfile(this.settings.quality);
    const ratio = Math.max(0.65, Math.min(devicePixelRatio, profile.dpr) * this.resolution);
    const previous = this.renderer.getSize(this.drawingSize);
    const ratioChanged = this.renderer.getPixelRatio() !== ratio;
    const sizeChanged = previous.x !== this.width || previous.y !== this.height;
    if (ratioChanged) this.renderer.setPixelRatio(ratio);
    if (sizeChanged) this.renderer.setSize(this.width, this.height, false);
    if (layoutChanged || ratioChanged || sizeChanged) this.invalidate();
  };

  private canDraw() {
    return !this.disposed && !this.lost && this.visible && !document.hidden && this.width > 0 && this.height > 0;
  }

  private pause() {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.clock.reset();
    this.count = 0;
    this.windowStart = undefined;
    this.slowWindows = 0;
  }

  private schedule = () => {
    if (!this.canDraw()) this.pause();
    else if (!this.frame) this.frame = requestAnimationFrame(this.render);
  };

  private render = (now: number) => {
    this.frame = 0;
    if (!this.canDraw()) {
      this.pause();
      return;
    }
    const profile = renderProfile(this.settings.quality);
    const elapsed = this.clock.advance(now, profile.fps);
    if (elapsed === undefined) {
      this.schedule();
      return;
    }
    if (this.windowStart === undefined) {
      this.windowStart = now;
      this.count = 0;
      this.slowWindows = 0;
    } else {
      this.count++;
    }
    const delta = Math.min(elapsed / 1000, 0.14);
    this.time += delta;
    this.renderer.info.reset();
    this.renderer.setScissorTest(false);
    this.renderer.clear(true, true, true);
    this.renderer.setScissorTest(true);
    this.dirty = false;
    const animating = this.draw(this, this.time, delta, { x: 0, y: 0, width: this.width, height: this.height });
    const duration = now - this.windowStart;
    if (duration >= 1000) {
      const fps = this.count * 1000 / duration;
      if (this.settings.stats) {
        const { calls, triangles } = this.renderer.info.render;
        this.onMetrics({ fps: Math.round(fps), calls, triangles });
      }
      this.slowWindows = fps < profile.fps / 1.24 ? this.slowWindows + 1 : 0;
      if (this.settings.quality === 'auto' && this.slowWindows >= 2 && this.resolution > 0.68) {
        this.slowWindows = 0;
        this.resolution *= 0.86;
        this.resize();
      }
      this.count = 0;
      this.windowStart = now;
    }
    if (this.settings.motion || animating || this.settings.stats || this.dirty) this.schedule();
    else this.pause();
  };

  dispose() {
    this.disposed = true;
    this.pause();
    this.resizeObserver.disconnect();
    this.intersection.disconnect();
    document.removeEventListener('visibilitychange', this.schedule);
    this.canvas.removeEventListener('webglcontextlost', this.contextLost);
    this.canvas.removeEventListener('webglcontextrestored', this.contextRestored);
    delete this.canvas.dataset.ready;
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
