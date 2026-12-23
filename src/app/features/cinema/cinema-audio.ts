/**
 * POP CINEMA — música ORIGINAL, generada en el teléfono con Web Audio por este
 * código (osciladores y ruido, sin muestras ni pistas de terceros). Así la
 * película puede llevar música sin licencias que no tenemos, y se puede
 * exportar sin audio cuando la persona lo prefiera.
 */
import type { Music } from './cinema-model';

export interface MusicHandle {
  stop(): void;
}

const NOTE = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);
// La menor · Fa · Do · Sol: una progresión sencilla y propia.
const CHORDS = [
  [57, 60, 64],
  [53, 57, 60],
  [48, 52, 55],
  [55, 59, 62],
];

function tone(ac: BaseAudioContext, out: AudioNode, freq: number, at: number, dur: number, type: OscillatorType, level: number, attack = 0.02): void {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(level, at + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + dur + 0.05);
}

function kick(ac: BaseAudioContext, out: AudioNode, at: number, level: number): void {
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.frequency.setValueAtTime(120, at);
  o.frequency.exponentialRampToValueAtTime(42, at + 0.18);
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.3);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + 0.32);
}

let noise: AudioBuffer | null = null;
function hat(ac: BaseAudioContext, out: AudioNode, at: number, level: number): void {
  if (!noise || noise.sampleRate !== ac.sampleRate) {
    noise = ac.createBuffer(1, Math.round(ac.sampleRate * 0.1), ac.sampleRate);
    const d = noise.getChannelData(0);
    let seed = 11;
    for (let i = 0; i < d.length; i++) {
      seed = (seed * 16807) % 2147483647;
      d[i] = (seed / 2147483647) * 2 - 1;
    }
  }
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = 'highpass';
  f.frequency.value = 7000;
  const g = ac.createGain();
  g.gain.setValueAtTime(level, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.06);
  src.connect(f).connect(g).connect(out);
  src.start(at);
  src.stop(at + 0.08);
}

/** Programa un compás `bar` a partir del instante `at` (segundos del contexto). */
function scheduleBar(kind: Exclude<Music, 'none'>, ac: BaseAudioContext, out: AudioNode, bar: number, at: number, barSec: number): void {
  const chord = CHORDS[bar % CHORDS.length];
  if (kind === 'brisa') {
    chord.forEach((m) => tone(ac, out, NOTE(m), at, barSec * 1.05, 'sine', 0.05, barSec * 0.3));
    tone(ac, out, NOTE(chord[0] - 12), at, barSec, 'triangle', 0.04, barSec * 0.2);
    if (bar % 2 === 1) tone(ac, out, NOTE(chord[2] + 12), at + barSec * 0.5, barSec * 0.45, 'sine', 0.025, 0.08);
    return;
  }
  const beat = barSec / 4;
  if (kind === 'pulso') {
    for (let b = 0; b < 4; b++) {
      tone(ac, out, NOTE(chord[0] - 24), at + b * beat, beat * 0.9, 'sine', 0.16);
      if (b % 2 === 0) kick(ac, out, at + b * beat, 0.35);
      hat(ac, out, at + b * beat + beat / 2, 0.05);
    }
    chord.forEach((m) => tone(ac, out, NOTE(m), at + beat, beat * 0.6, 'triangle', 0.035));
    chord.forEach((m) => tone(ac, out, NOTE(m), at + beat * 3, beat * 0.6, 'triangle', 0.035));
    return;
  }
  // latido: dos golpes como un corazón y un colchón suave.
  for (let b = 0; b < 4; b += 2) {
    kick(ac, out, at + b * beat, 0.4);
    kick(ac, out, at + b * beat + beat * 0.32, 0.22);
  }
  chord.forEach((m) => tone(ac, out, NOTE(m - 12), at, barSec, 'sine', 0.04, barSec * 0.25));
}

export const TEMPO: Record<Exclude<Music, 'none'>, number> = { brisa: 70, pulso: 112, latido: 72 };

/** Empieza la música en `out` desde `fromSec` de la película. Devuelve cómo pararla. */
export function startMusic(kind: Music, ac: AudioContext, out: AudioNode, fromSec = 0): MusicHandle {
  if (kind === 'none') return { stop: () => undefined };
  const barSec = (60 / TEMPO[kind]) * 4;
  const master = ac.createGain();
  master.gain.setValueAtTime(0.0001, ac.currentTime);
  master.gain.exponentialRampToValueAtTime(1, ac.currentTime + 0.6);
  master.connect(out);
  const origin = ac.currentTime - fromSec;
  let next = Math.max(0, Math.floor(fromSec / barSec));
  const pump = () => {
    while (origin + next * barSec < ac.currentTime + 0.5) {
      const at = Math.max(ac.currentTime, origin + next * barSec);
      scheduleBar(kind, ac, master, next, at, barSec);
      next++;
    }
  };
  pump();
  const timer = setInterval(pump, 120);
  return {
    stop() {
      clearInterval(timer);
      const now = ac.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value || 0.0001, now);
      master.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
      setTimeout(() => master.disconnect(), 400);
    },
  };
}
