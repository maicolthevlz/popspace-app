/**
 * ESCANEAR (POLISH BLOCK 004) — read a Popspace QR with the camera, from a
 * photo, or type the code by hand.
 *
 * Rules this screen keeps:
 * - a QR is untrusted input: nothing is opened until the person confirms, and
 *   only links of this installation are treated as invitations
 *   (`classifyScan`);
 * - the camera is asked for only after a tap, and released as soon as a code
 *   is read, the tab is hidden or the screen closes;
 * - where the browser cannot decode QR codes, the screen says so and offers
 *   the photo and manual options that still work, never a fake viewfinder.
 */

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { Haptics } from '../../core/design/haptics';
import { PopIcon } from '../../core/ui/pop-icon';
import { QrDetector, createQrDetector } from '../../core/util/qr-detector';
import { ScanResult, classifyScan } from '../../core/util/qr-payload';

type Phase = 'idle' | 'starting' | 'scanning' | 'denied' | 'nocamera' | 'result';

@Component({
  selector: 'app-scan',
  imports: [FormsModule, PopIcon],
  templateUrl: './scan.html',
  styleUrl: './scan.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Scan implements OnInit, OnDestroy {
  private readonly router = inject(Router);
  private readonly haptics = inject(Haptics);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');

  protected readonly phase = signal<Phase>('idle');
  /** null until probed; false when this browser cannot decode QR codes. */
  protected readonly supported = signal<boolean | null>(null);
  protected readonly torchAvailable = signal(false);
  protected readonly torchOn = signal(false);
  protected readonly result = signal<ScanResult | null>(null);
  protected readonly note = signal('');
  protected readonly copied = signal(false);
  protected manual = '';

  private detector: QrDetector | null = null;
  private stream: MediaStream | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;
  private readonly onVisibility = () => {
    if (document.hidden && this.phase() === 'scanning') this.stopCamera('idle');
  };

  async ngOnInit(): Promise<void> {
    this.detector = await createQrDetector();
    this.supported.set(!!this.detector);
    document.addEventListener('visibilitychange', this.onVisibility);
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.onVisibility);
    this.stopCamera();
  }

  /* ── camera ─────────────────────────────────────────────────────────── */

  protected async startCamera(): Promise<void> {
    if (!this.detector || this.phase() === 'starting') return;
    if (!navigator.mediaDevices?.getUserMedia) {
      this.phase.set('nocamera');
      return;
    }
    this.phase.set('starting');
    this.note.set('');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
    } catch (err) {
      const name = (err as { name?: string }).name ?? '';
      this.phase.set(
        name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'nocamera',
      );
      return;
    }
    this.phase.set('scanning');
    const track = this.stream.getVideoTracks()[0];
    const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
    this.torchAvailable.set(!!caps.torch);
    this.torchOn.set(false);
    // The <video> exists once phase is 'scanning'; wait one frame for it.
    await new Promise((r) => requestAnimationFrame(r));
    const el = this.video()?.nativeElement;
    if (!el) {
      this.stopCamera('idle');
      return;
    }
    el.srcObject = this.stream;
    try {
      await el.play();
    } catch {
      /* autoplay rules: muted + playsinline make this succeed on mobile */
    }
    this.loop();
  }

  private loop(): void {
    this.timer = setTimeout(async () => {
      const el = this.video()?.nativeElement;
      if (this.phase() !== 'scanning' || !el || !this.detector) return;
      if (!this.busy && el.readyState >= 2) {
        this.busy = true;
        try {
          const value = await this.detector.detect(el);
          if (value) {
            this.accept(value);
            return;
          }
        } catch {
          /* a frame that fails to decode is normal; keep looking */
        } finally {
          this.busy = false;
        }
      }
      this.loop();
    }, 220);
  }

  protected async toggleTorch(): Promise<void> {
    const track = this.stream?.getVideoTracks()[0];
    if (!track) return;
    const next = !this.torchOn();
    try {
      await track.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] });
      this.torchOn.set(next);
      this.haptics.fire('tap');
    } catch {
      this.torchAvailable.set(false);
      this.note.set('Esta cámara no deja encender la linterna');
    }
  }

  protected stopCamera(next: Phase | null = null): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    const el = this.video()?.nativeElement;
    if (el) el.srcObject = null;
    this.torchOn.set(false);
    if (next) this.phase.set(next);
  }

  /* ── photo ──────────────────────────────────────────────────────────── */

  protected async fromImage(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!this.detector) {
      this.note.set('Este navegador no puede leer códigos QR desde una foto');
      return;
    }
    if (!file.type.startsWith('image/') || file.size > 15 * 1024 * 1024) {
      this.note.set('Elige una imagen de hasta 15 MB');
      return;
    }
    this.stopCamera();
    this.note.set('');
    try {
      const bitmap = await createImageBitmap(file);
      const value = await this.detector.detect(bitmap);
      bitmap.close();
      if (value) this.accept(value);
      else {
        this.haptics.fire('warning');
        this.note.set('No encontramos un código QR en esa imagen');
      }
    } catch {
      this.haptics.fire('error');
      this.note.set('No se pudo leer esa imagen');
    }
  }

  /* ── manual ─────────────────────────────────────────────────────────── */

  protected submitManual(): void {
    const r = classifyScan(this.manual, location.origin);
    if (r.kind === 'empty') {
      this.note.set('Escribe el código del espacio o pega el enlace');
      return;
    }
    this.show(r);
  }

  /* ── result ─────────────────────────────────────────────────────────── */

  private accept(value: string): void {
    this.stopCamera();
    this.haptics.fire('success');
    this.show(classifyScan(value, location.origin));
  }

  private show(r: ScanResult): void {
    this.copied.set(false);
    this.result.set(r);
    this.phase.set('result');
  }

  /** Only after the person taps: hand the code to the screens that own it. */
  protected open(): void {
    const r = this.result();
    if (!r) return;
    if (r.kind === 'invite') {
      void this.router.navigate(['/enlace'], { queryParams: { t: r.token } });
    } else if (r.kind === 'code') {
      void this.router.navigate(['/entrar'], {
        queryParams: { code: r.code, ...(r.invite ? { inv: r.invite } : {}) },
      });
    }
  }

  protected async copyResult(): Promise<void> {
    const r = this.result();
    const text = r?.kind === 'external' ? r.url : r?.kind === 'text' ? r.text : '';
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(true);
    } catch {
      this.note.set('El navegador bloqueó el portapapeles. Puedes seleccionar el texto');
    }
  }

  protected again(): void {
    this.result.set(null);
    this.note.set('');
    this.phase.set('idle');
  }

  protected back(): void {
    this.stopCamera();
    void this.router.navigate(['/']);
  }
}
