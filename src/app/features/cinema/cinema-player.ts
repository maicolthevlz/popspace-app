/**
 * POP CINEMA — reproducir y grabar. Las dos cosas recorren el mismo reloj y
 * llaman a `drawFrame` con el mismo `t`. La grabación es en tiempo real con el
 * codificador del propio teléfono (MediaRecorder): no se sube nada.
 */
import { type MusicHandle, startMusic } from './cinema-audio';
import { type Frame, type Music, type RecorderFormat, formatOf, totalMs } from './cinema-model';
import { type Media, type RenderInput, drawFrame } from './cinema-render';

/** Pone cada vídeo en el punto que le toca y sólo deja correr el de la escena visible. */
export function syncVideos(input: RenderInput, t: number, frame: Frame | null, running: boolean): void {
  const active = frame ? input.slots[frame.index] : null;
  const prev = frame && frame.enter < 1 ? input.slots[frame.index - 1] : null;
  for (const [id, m] of input.media) {
    if (!(m instanceof HTMLVideoElement)) continue;
    const slot = [active, prev].find((s) => s?.scene.kind === 'video' && s.scene.card_id === id);
    if (!slot) {
      if (!m.paused) m.pause();
      continue;
    }
    const at = slot.scene.clip_start_ms / 1000 + Math.min(t - slot.start, slot.scene.duration_ms) / 1000;
    const target = m.duration ? Math.min(at, Math.max(0, m.duration - 0.05)) : at;
    if (Math.abs(m.currentTime - target) > 0.35) m.currentTime = target;
    if (running && slot === active && m.paused) void m.play().catch(() => undefined);
    if ((!running || slot !== active) && !m.paused) m.pause();
  }
}

export class CinemaPlayer {
  private raf = 0;
  private startedAt = 0;
  private music: MusicHandle | null = null;
  private audio: AudioContext | null = null;
  t = 0;
  playing = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly input: () => RenderInput | null,
    private readonly onTick: (t: number, playing: boolean) => void,
    private readonly musicOf: () => Music,
  ) {}

  private get total(): number {
    const i = this.input();
    return i ? totalMs(i.slots.map((s) => s.scene)) : 0;
  }

  draw(): void {
    const input = this.input();
    const ctx = this.canvas.getContext('2d');
    if (!input || !ctx) return;
    const frame = drawFrame(ctx, this.canvas.width, this.canvas.height, this.t, input);
    syncVideos(input, this.t, frame, this.playing);
  }

  play(): void {
    if (this.playing) return;
    if (this.t >= this.total - 50) this.t = 0;
    this.playing = true;
    this.startedAt = performance.now() - this.t;
    this.startMusic();
    const loop = () => {
      if (!this.playing) return;
      this.t = Math.min(this.total, performance.now() - this.startedAt);
      this.draw();
      this.onTick(this.t, true);
      if (this.t >= this.total) {
        this.pause();
        return;
      }
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  pause(): void {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    this.music?.stop();
    this.music = null;
    this.draw();
    this.onTick(this.t, false);
  }

  seek(t: number): void {
    this.t = Math.max(0, Math.min(this.total, t));
    if (this.playing) {
      this.startedAt = performance.now() - this.t;
      this.music?.stop();
      this.startMusic();
    }
    this.draw();
    this.onTick(this.t, this.playing);
  }

  private startMusic(): void {
    const kind = this.musicOf();
    if (kind === 'none') return;
    try {
      this.audio ??= new AudioContext();
      void this.audio.resume();
      this.music = startMusic(kind, this.audio, this.audio.destination, this.t / 1000);
    } catch {
      this.music = null; // sin audio: la película sigue en silencio
    }
  }

  destroy(): void {
    this.pause();
    void this.audio?.close();
    this.audio = null;
  }
}

export interface RecordOptions {
  input: RenderInput;
  width: number;
  height: number;
  format: RecorderFormat;
  music: Music;
  withMusic: boolean;
  onProgress: (fraction: number) => void;
  signal: AbortSignal;
}

export interface Recording {
  blob: Blob;
  format: RecorderFormat;
}

/** Graba la película entera, en tiempo real, al formato que el teléfono soporta de verdad. */
export function recordMovie(o: RecordOptions): Promise<Recording> {
  return new Promise((resolve, reject) => {
    const canvas = document.createElement('canvas');
    canvas.width = o.width;
    canvas.height = o.height;
    const ctx = canvas.getContext('2d');
    if (!ctx || typeof canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      reject(new Error('recorder_unavailable'));
      return;
    }
    const fps = 30;
    const chunks: Blob[] = [];
    let cancelled = false;
    let timer = 0;
    const total = totalMs(o.input.slots.map((s) => s.scene));
    const media = o.input.media;
    const stream = canvas.captureStream(fps);
    let audio: AudioContext | null = null;
    let music: MusicHandle | null = null;
    if (o.withMusic && o.music !== 'none') {
      try {
        audio = new AudioContext();
        const dest = audio.createMediaStreamDestination();
        music = startMusic(o.music, audio, dest, 0);
        dest.stream.getAudioTracks().forEach((track) => stream.addTrack(track));
      } catch {
        audio = null; // si el audio no arranca, se graba sin música (y se avisa abajo)
      }
    }
    const light = Math.min(o.width, o.height) < 1000;
    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, { mimeType: o.format.mime, videoBitsPerSecond: light ? 3_500_000 : 8_000_000 });
    } catch {
      cleanup();
      reject(new Error('recorder_unavailable'));
      return;
    }

    function cleanup(): void {
      clearInterval(timer);
      music?.stop();
      void audio?.close();
      stream.getTracks().forEach((t) => t.stop());
      for (const m of media.values()) if (m instanceof HTMLVideoElement) m.pause();
      canvas.width = canvas.height = 0;
    }

    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    recorder.onerror = () => {
      cleanup();
      reject(new Error('recorder_failed'));
    };
    recorder.onstop = () => {
      cleanup();
      if (cancelled) {
        reject(new Error('cancelled'));
        return;
      }
      const format = formatOf(recorder.mimeType || o.format.mime, o.format);
      const blob = new Blob(chunks, { type: format.mime.split(';')[0] });
      if (!blob.size) reject(new Error('recorder_failed'));
      else resolve({ blob, format });
    };
    o.signal.addEventListener('abort', () => {
      cancelled = true;
      if (recorder.state !== 'inactive') recorder.stop();
    });

    const draw = (t: number) => {
      const frame = drawFrame(ctx, o.width, o.height, t, o.input);
      syncVideos(o.input, t, frame, true);
    };
    draw(0);
    recorder.start(1000);
    const started = performance.now();
    timer = window.setInterval(() => {
      const t = performance.now() - started;
      draw(Math.min(t, total));
      o.onProgress(Math.min(1, t / total));
      if (t >= total + 250 && recorder.state === 'recording') {
        clearInterval(timer);
        recorder.stop();
      }
    }, 1000 / fps);
  });
}

/** Carga los medios de las escenas con el tamaño justo para el lienzo. */
export async function loadMedia(
  ids: { id: string; kind: 'photo' | 'video' }[],
  fetchBlob: (id: string) => Promise<Blob>,
  maxSide: number,
  urls: string[],
): Promise<Map<string, Media>> {
  const out = new Map<string, Media>();
  await Promise.all(
    ids.map(async ({ id, kind }) => {
      try {
        const blob = await fetchBlob(id);
        if (kind === 'photo') {
          const full = await createImageBitmap(blob);
          const k = Math.min(1, maxSide / Math.max(full.width, full.height));
          if (k < 1) {
            const small = await createImageBitmap(full, {
              resizeWidth: Math.round(full.width * k),
              resizeHeight: Math.round(full.height * k),
              resizeQuality: 'high',
            });
            full.close();
            out.set(id, small);
          } else out.set(id, full);
        } else {
          const url = URL.createObjectURL(blob);
          urls.push(url);
          const v = document.createElement('video');
          v.muted = true; // el sonido de los vídeos no entra en la película
          v.playsInline = true;
          v.preload = 'auto';
          v.src = url;
          await new Promise<void>((ok) => {
            v.onloadeddata = () => ok();
            v.onerror = () => ok();
            setTimeout(ok, 8000);
          });
          if (v.videoWidth) out.set(id, v);
        }
      } catch {
        // Un medio que no carga deja su escena con fondo liso; la película sigue.
      }
    }),
  );
  return out;
}
