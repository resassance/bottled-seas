import type { ShotResult } from '../game/classic.ts';

let audio: AudioContext | undefined;
let impactNoise: AudioBuffer | undefined;
let coastNoise: AudioBuffer | undefined;

function activateAudio(fromGesture = false) {
  if (typeof window === 'undefined' || !window.AudioContext || document.visibilityState === 'hidden') return;
  if (!fromGesture && navigator.userActivation?.hasBeenActive === false) return;
  try {
    if (!audio || audio.state === 'closed') audio = new window.AudioContext();
    if (audio.state !== 'running') void audio.resume().catch(() => {});
    return audio;
  } catch {
    return undefined;
  }
}

export function primeAudio() {
  activateAudio(true);
}

function noiseBuffer(context: AudioContext, seconds: number, tide = false) {
  const sampleRate = 16_000;
  const buffer = context.createBuffer(1, sampleRate * seconds, sampleRate);
  const samples = buffer.getChannelData(0);
  let seed = 382_831;
  let filtered = 0;
  for (let index = 0; index < samples.length; index++) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    const white = (seed >>> 0) / 2 ** 31 - 1;
    filtered += (white - filtered) * .16;
    if (!tide) {
      samples[index] = white * .58 + filtered * .42;
      continue;
    }
    const phase = index / samples.length * 2 * Math.PI;
    const swell = .4 + .2 * Math.sin(phase * 2 - .7) + .24 * Math.sin(phase * 3 + .8);
    const seam = Math.min(1, index / 480, (samples.length - 1 - index) / 480);
    samples[index] = (filtered * .7 + white * .3) * swell * seam;
  }
  return buffer;
}

function tone(context: AudioContext, time: number, duration: number,
  from: number, to: number, strength: number, type: OscillatorType = 'sine') {
  const volume = context.createGain();
  const oscillator = context.createOscillator();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(from, time);
  oscillator.frequency.exponentialRampToValueAtTime(to, time + duration);
  volume.gain.setValueAtTime(.0001, time);
  volume.gain.linearRampToValueAtTime(strength, time + .01);
  volume.gain.exponentialRampToValueAtTime(.0001, time + duration);
  oscillator.connect(volume).connect(context.destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    volume.disconnect();
  };
  oscillator.start(time);
  oscillator.stop(time + duration);
}

function splash(context: AudioContext, time: number, duration: number, cutoff: number, strength: number) {
  impactNoise ??= noiseBuffer(context, 1);
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const volume = context.createGain();
  source.buffer = impactNoise;
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(cutoff, time);
  filter.frequency.exponentialRampToValueAtTime(cutoff * .45, time + duration);
  volume.gain.setValueAtTime(.0001, time);
  volume.gain.linearRampToValueAtTime(strength, time + .018);
  volume.gain.exponentialRampToValueAtTime(.0001, time + duration);
  source.connect(filter).connect(volume).connect(context.destination);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    volume.disconnect();
  };
  source.start(time, 0, duration);
}

export function playShot(result: ShotResult) {
  const context = activateAudio();
  if (!context) return;
  const time = context.currentTime;
  switch (result) {
    case 'miss':
      splash(context, time, .26, 1450, .11);
      tone(context, time, .17, 244, 102, .06);
      break;
    case 'hit':
      splash(context, time, .18, 2100, .13);
      tone(context, time, .18, 148, 53, .105, 'triangle');
      tone(context, time + .008, .078, 608, 246, .04, 'triangle');
      break;
    case 'sunk':
      splash(context, time, .48, 710, .17);
      splash(context, time + .09, .24, 1550, .09);
      tone(context, time, .37, 106, 31, .12, 'triangle');
      tone(context, time + .15, .2, 74, 29, .08);
      break;
  }
}

export function playBottleReveal() {
  const context = activateAudio();
  if (!context) return;
  const time = context.currentTime;
  splash(context, time, .12, 1850, .045);
  tone(context, time + .04, .18, 523, 523, .038);
  tone(context, time + .12, .24, 659, 659, .034);
  tone(context, time + .19, .32, 784, 784, .031);
}

export function startCoastAmbience(): () => void {
  let release: (() => void) | undefined;

  function update() {
    if (document.visibilityState === 'hidden') {
      release?.();
      release = undefined;
      return;
    }
    start();
  }

  function start(event?: Event) {
    if (release || (!event?.isTrusted && !navigator.userActivation?.hasBeenActive && !audio)) return;
    const context = activateAudio(event?.isTrusted);
    if (!context) return;
    coastNoise ??= noiseBuffer(context, 8, true);
    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const volume = context.createGain();
    source.buffer = coastNoise;
    source.loop = true;
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(940, context.currentTime);
    volume.gain.setValueAtTime(0, context.currentTime);
    volume.gain.linearRampToValueAtTime(.19, context.currentTime + .28);
    source.connect(filter).connect(volume).connect(context.destination);
    source.start();
    release = () => {
      source.stop();
      source.disconnect();
      filter.disconnect();
      volume.disconnect();
    };
  }

  if (typeof window === 'undefined' || !window.AudioContext) return () => {};
  window.addEventListener('pointerup', start, true);
  window.addEventListener('keydown', start, true);
  document.addEventListener('visibilitychange', update);
  update();
  return () => {
    window.removeEventListener('pointerup', start, true);
    window.removeEventListener('keydown', start, true);
    document.removeEventListener('visibilitychange', update);
    release?.();
    release = undefined;
  };
}
