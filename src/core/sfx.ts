/**
 * Procedural Web Audio synthesizer for game sound effects.
 *
 * Zero external audio files required, safe in headless/test environments,
 * and persists mute state in localStorage.
 */

export type SfxName =
  | 'jump'
  | 'coin'
  | 'stomp'
  | 'hurt'
  | 'spring'
  | 'iceCrack'
  | 'iceShatter'
  | 'icicleFall'
  | 'checkpoint'
  | 'win';

const MUTE_KEY = 'decodify.muted.v1';

let ctx: AudioContext | null = null;
let muted = readMuted();

function readMuted(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

function getContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean): void {
  muted = value;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(MUTE_KEY, value ? '1' : '0');
    }
  } catch {
    // ignore storage errors
  }
}

export function toggleMute(): boolean {
  setMuted(!muted);
  return muted;
}

function tone(
  audio: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  delay = 0,
): void {
  const now = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(audio.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export function playSfx(name: SfxName): void {
  if (muted) return;
  const audio = getContext();
  if (!audio) return;

  try {
    switch (name) {
      case 'jump':
        tone(audio, 240, 520, 0.12, 'triangle', 0.14);
        break;
      case 'coin':
        tone(audio, 660, 880, 0.07, 'sine', 0.14, 0);
        tone(audio, 990, 1320, 0.11, 'sine', 0.14, 0.06);
        break;
      case 'stomp':
        tone(audio, 200, 90, 0.11, 'square', 0.12);
        break;
      case 'hurt':
        tone(audio, 240, 85, 0.22, 'sawtooth', 0.14);
        break;
      case 'spring':
        tone(audio, 280, 760, 0.18, 'triangle', 0.16);
        break;
      case 'iceCrack':
        tone(audio, 920, 420, 0.06, 'square', 0.08, 0);
        tone(audio, 740, 310, 0.06, 'triangle', 0.08, 0.04);
        break;
      case 'iceShatter':
        tone(audio, 1200, 260, 0.12, 'sawtooth', 0.1, 0);
        tone(audio, 860, 180, 0.14, 'triangle', 0.1, 0.03);
        break;
      case 'icicleFall':
        tone(audio, 1050, 480, 0.14, 'sine', 0.09);
        break;
      case 'checkpoint':
        tone(audio, 392, 392, 0.09, 'triangle', 0.12, 0);
        tone(audio, 587, 587, 0.09, 'triangle', 0.12, 0.08);
        tone(audio, 784, 784, 0.16, 'sine', 0.12, 0.16);
        break;
      case 'win':
        tone(audio, 523, 523, 0.1, 'triangle', 0.14, 0);
        tone(audio, 659, 659, 0.1, 'triangle', 0.14, 0.09);
        tone(audio, 784, 784, 0.1, 'triangle', 0.14, 0.18);
        tone(audio, 1046, 1046, 0.24, 'triangle', 0.16, 0.27);
        break;
    }
  } catch {
    // Never let audio errors interrupt gameplay.
  }
}
