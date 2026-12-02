import { ACESFilmicToneMapping, Vector2, WebGLRenderer } from 'three';
import type { Camera, Scene } from 'three';
import type { Settings } from '../profile-data.ts';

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
  private lastFrame = 0;
  private average = 0;
  private windowStart = 0;
  private count = 0;
  private time = 0;
  private readonly drawingSize = new Vector2();
  private readonly resizeObserver: ResizeObserver;
  private readonly intersection: IntersectionObserver;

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
    this.intersection = new IntersectionObserver(([entry]) => {
      this.visible = entry.isIntersecting;
      this.schedule();
    });
    this.intersection.observe(canvas);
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
      this.resolution = 1;
      this.average = 0;
      this.resize();
    }
    this.invalidate();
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
    this.lastFrame = 0;
    this.average = 0;
    this.count = 0;
    this.windowStart = 0;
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
    const elapsed = now - this.lastFrame;
    if (elapsed < 1000 / profile.fps - 1) {
      this.schedule();
      return;
    }
    if (!this.windowStart) this.windowStart = now;
    const continuing = this.lastFrame > 0;
    this.lastFrame = now;
    const delta = continuing ? Math.min(elapsed / 1000, 0.14) : 1 / profile.fps;
    this.time += delta;
    this.renderer.info.reset();
    this.renderer.setScissorTest(false);
    this.renderer.clear(true, true, true);
    this.renderer.setScissorTest(true);
    this.dirty = false;
    const animating = this.draw(this, this.time, delta, { x: 0, y: 0, width: this.width, height: this.height });
    if (!this.canvas.dataset.ready) this.canvas.dataset.ready = 'true';
    this.count++;
    if (continuing && elapsed < 500) {
      this.average = this.average ? this.average * 0.94 + elapsed * 0.06 : elapsed;
    }

    if (now - this.windowStart >= 1000) {
      if (this.settings.stats) {
        const { calls, triangles } = this.renderer.info.render;
        this.onMetrics({ fps: Math.round(this.count * 1000 / (now - this.windowStart)), calls, triangles });
      }
      if (this.settings.quality === 'auto' && this.average > 1000 / profile.fps * 1.24 && this.resolution > 0.68) {
        this.resolution *= 0.86;
        this.resize();
      }
      this.count = 0;
      this.windowStart = now;
    }
    if (this.settings.motion || animating || this.settings.stats || this.dirty) this.schedule();
    else this.lastFrame = 0;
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
