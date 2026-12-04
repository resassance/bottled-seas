export class FrameClock {
  private fps = 0;
  private lastDraw: number | undefined;
  private nextDraw = 0;

  advance(now: number, fps: number) {
    if (this.fps !== fps) {
      this.reset();
      this.fps = fps;
    }
    const interval = 1000 / fps;
    const last = this.lastDraw;
    if (last !== undefined && now + 1 < this.nextDraw) return;
    if (last === undefined || now - this.nextDraw >= 2 * interval) {
      this.nextDraw = now + interval;
    } else {
      this.nextDraw += interval;
    }
    this.lastDraw = now;
    return last === undefined ? interval : now - last;
  }

  reset() {
    this.lastDraw = undefined;
  }
}
