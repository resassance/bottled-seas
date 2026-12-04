import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FrameClock } from './frame-clock.ts';

test('frame pacing reaches both quality targets across common refresh rates', () => {
  for (const refresh of [60, 75, 90, 120, 144]) {
    for (const fps of [30, 60]) {
      const clock = new FrameClock();
      let drawn = 0;
      for (let tick = 0; tick < refresh * 10; tick++) {
        const jitter = tick % 2 ? -2.4 : 0;
        if (clock.advance(tick * 1000 / refresh + jitter, fps) !== undefined) drawn++;
      }
      assert.ok(Math.abs(drawn - fps * 10) <= 1, `${refresh} Hz, ${fps} FPS: ${drawn} frames`);
    }
  }
});

test('frame pacing draws only once per callback below the target refresh rate', () => {
  const clock = new FrameClock();
  for (let tick = 0; tick < 450; tick++) {
    assert.notEqual(clock.advance(tick * 1000 / 45, 60), undefined);
  }
});

test('animation uses elapsed time between actual draws on a 90 Hz display', () => {
  const clock = new FrameClock();
  const interval = 1000 / 90;
  assert.equal(clock.advance(0, 60), 1000 / 60);
  assert.equal(clock.advance(interval, 60), undefined);
  assert.equal(clock.advance(interval * 2, 60), interval * 2);
  assert.equal(clock.advance(interval * 3, 60), interval * 3 - interval * 2);
});

test('a stalled frame does not cause a burst of catch-up draws', () => {
  const clock = new FrameClock();
  clock.advance(0, 60);
  assert.equal(clock.advance(300, 60), 300);
  assert.equal(clock.advance(307, 60), undefined);
  assert.equal(clock.advance(314, 60), undefined);
  assert.equal(clock.advance(321, 60), 21);
});

test('resuming after idle or changing quality starts a fresh cadence', () => {
  const clock = new FrameClock();
  clock.advance(0, 30);
  clock.reset();
  assert.equal(clock.advance(75, 30), 1000 / 30);
  assert.equal(clock.advance(82, 30), undefined);
  assert.equal(clock.advance(89, 60), 1000 / 60);
  assert.equal(clock.advance(96, 60), undefined);
});
