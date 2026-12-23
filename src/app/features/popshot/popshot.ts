/** POPSHOT — Cámara colectiva: instante fijado por el servidor, captura y collage. */

import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect, ElementRef, ViewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import type { PopShotDto, PopShotPhotoDto } from '../../core/api/dto';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { Haptics } from '../../core/design/haptics';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon } from '../../core/ui/pop-icon';

/** El reparto del póster, sólo cuando no hay espacio conectado. */
const DEMO_CAST = ['Mariana', 'Diego', 'Sofi', 'Camilo', 'Valentina', 'Andrés', 'Santi', 'Vale'];

/** Las opciones de cuenta atrás que el servidor acepta (3–60 s). */
const COUNTDOWNS = [3, 5, 10, 30] as const;

type Perm = 'concedido' | 'denegado' | 'sin_pedir' | 'sin_camara';

@Component({
  selector: 'app-popshot',
  imports: [Photo, PopIcon, FormsModule],
  templateUrl: './popshot.html',
  styleUrl: './popshot.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopShot {
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  private readonly haptics = inject(Haptics);
  protected readonly api = inject(SpaceClient);

  protected readonly hero = PHOTOS.groupBacks;
  protected readonly countdowns = COUNTDOWNS;

  protected readonly prompt = signal('');
  protected readonly secs = signal<number>(5);
  protected readonly busy = signal(false);
  /** Reloj local a 100 ms: la cuenta atrás necesita décimas, no segundos. */
  private readonly now = signal(Date.now());
  protected readonly camera = signal<Perm>('sin_pedir');
  /** Las miniaturas llegan como blob con el token en la cabecera (§15.3). */
  protected readonly tileUrls = signal<Record<string, string>>({});

  constructor() {
    effect(() => {
      const shot = this.api.popshot();
      if (this.cameraActive() && shot && this.phase() === 'abierto' && !this.captured.has(shot.id)) {
        this.captured.add(shot.id); void this.autoCapture();
      }
    });
    inject(DestroyRef).onDestroy(() => this.stopCamera());
    const tick = setInterval(() => this.now.set(Date.now()), 100);
    // Sin pedir nada mientras la pestaña está oculta; la cámara se suelta al ocultarla.
    const poll = setInterval(() => { if (this.api.connected() && !document.hidden) void this.refresh(); }, 2000);
    const onHidden = () => { if (document.hidden) this.stopCamera(); };
    document.addEventListener('visibilitychange', onHidden);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(tick); clearInterval(poll);
      document.removeEventListener('visibilitychange', onHidden);
    });
    if (this.api.connected()) void this.refresh();
    void this.probeCamera();
  }

  /* ── estado del disparo ────────────────────────────────────────────── */

  private readonly lastShot = signal<PopShotDto | null>(null);
  protected readonly shot = computed(() => this.api.popshot() ?? this.lastShot());
  @ViewChild('liveCamera') private liveCamera?: ElementRef<HTMLVideoElement>;
  protected readonly cameraActive = signal(false);
  private stream: MediaStream | null = null;
  private captured = new Set<string>();

  protected async enableCamera(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({video: {facingMode: 'user'}, audio: false});
      this.camera.set('concedido'); this.cameraActive.set(true);
      setTimeout(() => { const video = this.liveCamera?.nativeElement; if (video) { video.srcObject = this.stream; void video.play().catch(() => {}); } });
    } catch { this.camera.set('denegado'); this.ui.flash('No pudimos abrir la cámara. Puedes subir una foto del carrete.'); }
  }
  protected stopCamera(): void { this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.cameraActive.set(false); }
  private async autoCapture(): Promise<void> {
    const video = this.liveCamera?.nativeElement;
    if (!video?.videoWidth) { this.ui.flash('La cámara aún no está lista. Usa el botón de captura.'); return; }
    const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight;
    canvas.getContext('2d')?.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', .9));
    if (!blob) return;
    this.busy.set(true);
    try { await this.api.sendPopshotPhoto(blob); await this.refresh(); this.ui.flash('¡Tu instante quedó guardado!'); }
    catch { this.ui.flash('No pudimos guardar la captura. Puedes volver a subirla.'); }
    finally { this.busy.set(false); }
  }
  protected async download(): Promise<void> {
    await this.hydrateTiles();
    const urls = this.photos().map(p => this.tileUrl(p.id)).filter((url): url is string => !!url);
    if (!urls.length) { this.ui.flash('El collage se forma cuando el grupo sube sus fotos'); return; }
    try {
      const images = await Promise.all(urls.map(url => new Promise<HTMLImageElement>((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = reject; img.src = url; })));
      const columns = images.length > 1 ? 2 : 1; const side = 600; const gap = 12;
      const canvas = document.createElement('canvas'); canvas.width = columns * side + gap * (columns + 1); canvas.height = Math.ceil(images.length / columns) * side + gap * (Math.ceil(images.length / columns) + 1) + 80;
      const ctx = canvas.getContext('2d'); if (!ctx) return;
      ctx.fillStyle = '#F8F4EA'; ctx.fillRect(0, 0, canvas.width, canvas.height);
      images.forEach((img, i) => { const crop = Math.min(img.width, img.height); ctx.drawImage(img, (img.width-crop)/2, (img.height-crop)/2, crop, crop, gap+(i%columns)*(side+gap), gap+Math.floor(i/columns)*(side+gap), side, side); });
      ctx.fillStyle = '#ff4a17'; ctx.font = 'bold 28px sans-serif'; ctx.fillText('POPSPACE / POPSHOT · Un instante, todas las miradas', gap, canvas.height-28, canvas.width-gap*2);
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'));
      if (!blob) return;
      const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'popspace-popshot.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { this.ui.flash('No pudimos crear el collage. Inténtalo otra vez.'); }
  }


  /** Fase REAL: la deriva el servidor del reloj, no un temporizador local. */
  protected readonly phase = computed(() => {
    const s = this.shot();
    if (!s) return 'sin_disparo' as const;
    const t = this.now();
    if (s.closed_at) return 'cerrado' as const;
    if (t < this.api.firesAtLocal(s)) return 'cuenta_atras' as const;
    if (t < this.api.closesAtLocal(s)) return 'abierto' as const;
    return 'cerrado' as const;
  });

  /** Décimas que faltan para el instante compartido. */
  protected readonly remaining = computed(() => {
    const s = this.shot();
    if (!s) return 0;
    return Math.max(0, this.api.firesAtLocal(s) - this.now());
  });

  /** «3…2…1…» del póster: entero hacia arriba, nunca un 0 que no dispara. */
  protected readonly countLabel = computed(() => {
    const ms = this.remaining();
    return String(Math.max(1, Math.ceil(ms / 1000)));
  });

  /** Segundos que quedan para subir, una vez abierta la ventana. */
  protected readonly uploadLeft = computed(() => {
    const s = this.shot();
    if (!s) return 0;
    return Math.max(0, Math.ceil((this.api.closesAtLocal(s) - this.now()) / 1000));
  });

  protected readonly photos = computed<PopShotPhotoDto[]>(() => this.shot()?.photos ?? []);

  protected readonly total = computed(() =>
    this.api.connected() ? (this.shot()?.members_count ?? this.api.members().length) : DEMO_CAST.length);

  /** Quién ya capturó: el check verde del póster es un hecho del servidor. */
  protected readonly roster = computed(() => {
    if (!this.api.connected()) {
      return DEMO_CAST.map((name, i) => ({ name, photo: avatarFor(name), done: i < 6 }));
    }
    const shot = this.shot();
    const shotBy = new Set((shot?.photos ?? []).map(p => p.member_id));
    return this.api.members().map(m => ({
      name: m.display_name,
      photo: avatarFor(m.display_name),
      done: shotBy.has(m.id),
    }));
  });

  protected readonly doneCount = computed(() => this.roster().filter(r => r.done).length);

  protected readonly amHost = computed(() => !this.api.connected() || this.api.isHost());

  protected readonly mine = computed(() => this.shot()?.my_photo_id ?? null);

  /* ── permisos de cámara: un hecho del navegador, no una promesa ─────── */

  private async probeCamera(): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) { this.camera.set('sin_camara'); return; }
    try {
      const q = await navigator.permissions?.query({ name: 'camera' as PermissionName });
      if (q) {
        this.camera.set(q.state === 'granted' ? 'concedido'
          : q.state === 'denied' ? 'denegado' : 'sin_pedir');
        q.onchange = () => this.camera.set(q.state === 'granted' ? 'concedido'
          : q.state === 'denied' ? 'denegado' : 'sin_pedir');
      }
    } catch { /* Safari no expone el permiso de cámara: queda «sin pedir» */ }
  }

  protected readonly cameraLine = computed(() => {
    switch (this.camera()) {
      case 'concedido': return 'Listo para capturar';
      case 'denegado': return 'Permiso denegado en el navegador';
      case 'sin_camara': return 'Este dispositivo no expone cámara';
      default: return 'Se pedirá al capturar';
    }
  });

  /* ── acciones reales ───────────────────────────────────────────────── */

  protected async refresh(): Promise<void> {
    await this.api.loadPopshot();
    try { const history = await this.api.popshotHistory(); this.lastShot.set(history[0] ?? null); }
    catch { /* Keep last successful result. */ }
    void this.hydrateTiles();
  }

  /** Descarga las miniaturas que aún no tenemos como object URL. */
  private async hydrateTiles(): Promise<void> {
    const s = this.shot();
    if (!s) return;
    const have = this.tileUrls();
    const missing = s.photos.filter(p => !have[p.id]);
    if (!missing.length) return;
    const pairs = await Promise.all(missing.map(async p => {
      try { return [p.id, await this.api.photoUrl(s.id, p.id)] as const; }
      catch { return null; }
    }));
    const next = { ...this.tileUrls() };
    for (const pair of pairs) if (pair) next[pair[0]] = pair[1];
    this.tileUrls.set(next);
  }

  protected tileUrl(id: string): string | null { return this.tileUrls()[id] ?? null; }

  /** El anfitrión abre la cámara; el servidor fija el instante compartido. */
  protected async start(): Promise<void> {
    if (!this.api.connected()) {
      this.ui.flash('Demostración · el instante compartido lo fija un espacio real', 3000);
      return;
    }
    if (!this.amHost()) { this.ui.flash('Solo el anfitrión abre un POPSHOT'); return; }
    this.busy.set(true);
    try {
      await this.api.openPopshot(this.prompt(), this.secs());
      this.prompt.set('');
      this.ui.flash('POPSHOT abierto · todos cuentan contra el mismo instante');
    } catch (e) {
      const c = e instanceof Error ? e.message : '';
      this.ui.flash(c.includes('popshot_live') ? 'Ya hay un POPSHOT en curso'
        : c.includes('forbidden') ? 'Solo el anfitrión abre un POPSHOT'
          : 'No se pudo abrir el POPSHOT');
    } finally { this.busy.set(false); }
  }

  /** Captura real: la cámara del dispositivo, o un archivo del carrete. */
  protected async capture(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (!this.api.connected()) {
      this.ui.flash('Demostración · las capturas viajan en un espacio real', 2800);
      return;
    }
    this.busy.set(true);
    try {
      await this.api.sendPopshotPhoto(file, file.name || 'popshot.jpg');
      void this.hydrateTiles();
      this.haptics.fire('success');
      this.ui.flash(this.mine() ? 'Foto reemplazada' : 'Tu ángulo quedó guardado');
    } catch (e) {
      const c = e instanceof Error ? e.message : '';
      this.haptics.fire('error');
      this.ui.flash(c.includes('not_image') ? 'Ese archivo no es una imagen'
        : c.includes('too_large') ? 'La imagen pesa demasiado'
          : c.includes('closed') ? 'La ventana del POPSHOT ya cerró'
            : 'No se pudo subir la foto');
    } finally { this.busy.set(false); }
  }

  protected async close(): Promise<void> {
    if (!this.api.connected()) { this.ui.flash('Demostración · nada que cerrar'); return; }
    if (!this.amHost()) { this.ui.flash('Solo el anfitrión cierra el POPSHOT'); return; }
    try {
      this.lastShot.set(this.api.popshot());
      await this.api.closePopshot();
      await this.refresh();
      this.ui.flash('POPSHOT cerrado · el collage queda en momentos');
    } catch { this.ui.flash('No se pudo cerrar el POPSHOT'); }
  }

  /* ── detalles del resultado (segundo teléfono del póster) ──────────── */

  protected readonly detail = computed(() => {
    const s = this.shot();
    const when = s ? new Date(s.fires_at) : new Date();
    return {
      date: when.toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }),
      time: when.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }),
      people: this.api.connected() ? (s?.members_count ?? 0) : DEMO_CAST.length,
      captures: this.api.connected() ? this.photos().length : 8,
    };
  });

  protected back(): void { void this.router.navigate(['/sala']); }
  protected goGallery(): void { void this.router.navigate(['/galeria']); }

  protected async share(): Promise<void> {
    const url = this.api.joinUrl();
    if (!url) {
      this.ui.flash(this.api.connected()
        ? 'Este espacio es solo con invitación. Crea un enlace de entrada en Accesos'
        : 'Entra a un espacio para compartir el enlace');
      return;
    }
    try { await navigator.clipboard.writeText(url); this.ui.flash('Enlace copiado. El grupo entra para ver sus recuerdos.'); }
    catch { this.ui.flash('No se pudo copiar el enlace'); }
  }

  /** Un disparo sin servidor no existe: el póster se muestra como muestra. */
  protected readonly demoShot: Pick<PopShotDto, 'prompt' | 'author_name'> = {
    prompt: 'Captura una foto grupal al mismo tiempo con todos los participantes.',
    author_name: 'Mariana',
  };
}
