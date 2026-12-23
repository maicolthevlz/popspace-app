/**
 * POP CINEMA — "Every moment deserves a movie."
 *
 * Películas hechas con los recuerdos reales del espacio. El servidor propone
 * las escenas por estilo (una receta determinista, sin IA de pago) y guarda la
 * definición; Cinema Studio la edita, la reproduce y la graba en el teléfono con
 * la misma función de dibujo. El cartel sale en PNG. Nada se sube a terceros.
 */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PopIcon } from '../../core/ui/pop-icon';
import { shareOrDownload } from '../../core/ui/share-file';
import { canvasBlob } from '../memories/collage';
import {
  type Aspect,
  type CinemaView,
  type Kind,
  KIND_LABEL,
  MAX_SCENES,
  MAX_TOTAL_MS,
  MOTION_LABEL,
  MUSIC_LABEL,
  type Motion,
  type Music,
  type Project,
  type RecorderFormat,
  STAT_KEYS,
  STYLES,
  STYLE_INFO,
  type Scene,
  type SourceCard,
  type StatKey,
  type Style,
  TRANSITION_LABEL,
  type Transition,
  cinemaError,
  clock,
  newScene,
  outputSize,
  pickRecorderFormat,
  playable,
  sceneProblem,
  timeline,
  totalMs,
} from './cinema-model';
import { CinemaPlayer, type Recording, loadMedia, recordMovie } from './cinema-player';
import { type Media, type RenderInput, drawPoster } from './cinema-render';

interface Draft {
  title: string;
  style: Style;
  aspect: Aspect;
  music: Music;
  scenes: Scene[];
}

const PREVIEW_SHORT_SIDE = 540;

@Component({
  selector: 'app-cinema',
  imports: [FormsModule, PopIcon],
  templateUrl: './cinema.html',
  styleUrl: './cinema.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Cinema implements OnDestroy {
  protected readonly api = inject(SpaceClient);
  private readonly router = inject(Router);

  protected readonly styles = STYLES;
  protected readonly styleInfo = STYLE_INFO;
  protected readonly kindLabel = KIND_LABEL;
  protected readonly transitionLabel = TRANSITION_LABEL;
  protected readonly motionLabel = MOTION_LABEL;
  protected readonly musicLabel = MUSIC_LABEL;
  protected readonly statKeys = STAT_KEYS;
  protected readonly aspects: Aspect[] = ['9:16', '16:9', '1:1'];
  protected readonly transitions: Transition[] = ['cut', 'fade', 'slide', 'zoom'];
  protected readonly motions: Motion[] = ['still', 'in', 'out', 'left', 'right'];
  protected readonly musics: Music[] = ['none', 'pulso', 'brisa', 'latido'];
  protected readonly addable: Kind[] = ['photo', 'video', 'text', 'stats', 'places', 'title', 'credits'];
  protected readonly clock = clock;
  protected readonly maxTotal = MAX_TOTAL_MS;
  protected readonly Math = Math;

  protected readonly view = signal<CinemaView | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');

  constructor() {
    void this.load();
    effect(() => {
      const tick = this.api.moduleTick()['cinema'];
      if (tick) untracked(() => void this.load(true));
    });
  }

  ngOnDestroy(): void {
    this.closeStudio();
  }

  async load(quiet = false): Promise<void> {
    if (!quiet) this.loading.set(true);
    try {
      this.view.set(await this.api.moduleRequest<CinemaView>('cinema'));
      this.error.set('');
      // Si nadie está editando, la película abierta se pone al día sola.
      const open = this.project();
      if (open && !this.dirty()) this.resetDraft(open);
    } catch (e) {
      this.error.set(cinemaError(e));
    } finally {
      this.loading.set(false);
    }
  }

  private async run(call: () => Promise<CinemaView>, done?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      this.view.set(await call());
      this.error.set('');
      if (done) this.flash(done);
      return true;
    } catch (e) {
      this.error.set(cinemaError(e));
      if ((e as Error).message === 'version_conflict') {
        await this.load(true);
        const p = this.project();
        if (p) this.resetDraft(p);
      }
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private flash(text: string): void {
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 2600);
  }

  protected back(): void {
    if (this.openId()) {
      if (this.dirty() && !confirm('Hay cambios sin guardar en la película. ¿Salir igual?')) return;
      this.closeStudio();
      return;
    }
    void this.router.navigate(['/sala']);
  }

  protected toMemories(): void {
    void this.router.navigate(['/memories'], { queryParams: { code: this.api.shortCode() } });
  }

  // ─────────────────────────────── lista ───────────────────────────────
  protected readonly newStyle = signal<Style>('story');
  protected readonly newAspect = signal<Aspect>('9:16');
  protected readonly finale = computed(() => {
    const v = this.view();
    return v?.finale_id ? (v.projects.find((p) => p.id === v.finale_id) ?? null) : null;
  });
  protected readonly others = computed(() => (this.view()?.projects ?? []).filter((p) => !p.is_finale));
  protected readonly mediaCount = computed(() => (this.view()?.cards ?? []).filter((c) => c.media).length);

  protected async create(): Promise<void> {
    const before = new Set((this.view()?.projects ?? []).map((p) => p.id));
    const ok = await this.run(
      () =>
        this.api.moduleRequest<CinemaView>('cinema', '/projects', 'POST', {
          style: this.newStyle(),
          aspect: this.newAspect(),
          auto: true,
          client_key: crypto.randomUUID(),
        }),
      'Película propuesta. Ajústala a tu gusto.',
    );
    const made = ok ? this.view()?.projects.find((p) => !before.has(p.id)) : null;
    if (made) void this.openStudio(made);
  }

  protected async makeFinale(): Promise<void> {
    const ok = await this.run(
      () => this.api.moduleRequest<CinemaView>('cinema', '/finale', 'POST', { aspect: this.newAspect() }),
      'La película final está lista',
    );
    const f = ok ? this.finale() : null;
    if (f) void this.openStudio(f);
  }

  // ─────────────────────────────── studio ───────────────────────────────
  protected readonly openId = signal<string | null>(null);
  protected readonly project = computed(() => this.view()?.projects.find((p) => p.id === this.openId()) ?? null);
  protected readonly draft = signal<Draft | null>(null);
  private savedJson = '';
  protected readonly selected = signal(0);
  protected readonly t = signal(0);
  protected readonly playing = signal(false);
  protected readonly preparing = signal(false);
  private readonly stage = viewChild<ElementRef<HTMLCanvasElement>>('stage');
  private player: CinemaPlayer | null = null;
  private media = new Map<string, Media>();
  private mediaUrls: string[] = [];
  private loadedFor = '';

  protected readonly editable = computed(() => !!this.project()?.can_edit && !!this.view()?.space_open);
  protected readonly dirty = computed(() => {
    const d = this.draft();
    return !!d && JSON.stringify(d) !== this.savedJson;
  });
  protected readonly cardMap = computed(() => new Map((this.view()?.cards ?? []).map((c) => [c.id, c])));
  protected readonly placeIds = computed(() => new Set((this.view()?.places ?? []).map((p) => p.id)));
  protected readonly scenes = computed(() => {
    const d = this.draft();
    const missing = this.project()?.missing_cards ?? [];
    return d ? playable(d.scenes, missing) : [];
  });
  protected readonly total = computed(() => totalMs(this.draft()?.scenes ?? []));
  protected readonly problems = computed(() => {
    const cards = this.cardMap();
    const places = this.placeIds();
    return (this.draft()?.scenes ?? []).map((s) => sceneProblem(s, cards, places));
  });
  protected readonly canSave = computed(
    () => this.dirty() && this.problems().every((p) => !p) && this.total() <= MAX_TOTAL_MS && (this.draft()?.scenes.length ?? 0) > 0,
  );
  protected readonly current = computed(() => this.draft()?.scenes[this.selected()] ?? null);
  protected readonly blockedTitles = computed(() =>
    (this.project()?.blocked_cards ?? []).map((id) => this.cardMap().get(id)?.title ?? 'Un recuerdo'),
  );

  private resetDraft(p: Project): void {
    const d: Draft = { title: p.title, style: p.style, aspect: p.aspect, music: p.music, scenes: structuredClone(p.scenes) };
    this.savedJson = JSON.stringify(d);
    this.draft.set(d);
    this.selected.set(Math.min(this.selected(), Math.max(0, d.scenes.length - 1)));
    void this.prepare();
  }

  protected async openStudio(p: Project): Promise<void> {
    this.openId.set(p.id);
    this.selected.set(0);
    this.t.set(0);
    this.result.set(null);
    this.resetDraft(p);
  }

  private closeStudio(): void {
    this.cancelExport();
    this.player?.destroy();
    this.player = null;
    this.releaseMedia();
    this.openId.set(null);
    this.draft.set(null);
    this.playing.set(false);
  }

  private releaseMedia(): void {
    for (const m of this.media.values()) {
      if (m instanceof ImageBitmap) m.close();
      else m.removeAttribute('src');
    }
    this.mediaUrls.forEach((u) => URL.revokeObjectURL(u));
    this.mediaUrls = [];
    this.media = new Map();
    this.loadedFor = '';
  }

  /** Carga los medios que la película usa y prepara el lienzo de vista previa. */
  private async prepare(): Promise<void> {
    await Promise.resolve();
    const d = this.draft();
    const v = this.view();
    if (!d || !v) return;
    const need = new Map<string, 'photo' | 'video'>();
    for (const s of d.scenes) {
      const c = s.card_id ? this.cardMap().get(s.card_id) : undefined;
      if (c?.media) need.set(c.id, c.media);
    }
    const cover = v.cards.find((c) => c.media === 'photo');
    if (cover) need.set(cover.id, 'photo');
    const key = [...need.keys()].sort().join(',');
    if (key !== this.loadedFor) {
      this.preparing.set(true);
      const missing = [...need].filter(([id]) => !this.media.has(id)).map(([id, kind]) => ({ id, kind }));
      const max = Math.max(outputSize(d.aspect, false).w, outputSize(d.aspect, false).h) * 1.15;
      const loaded = await loadMedia(missing, (id) => this.api.moduleBlob('memories', `/cards/${id}/media`), max, this.mediaUrls);
      for (const [id, m] of loaded) this.media.set(id, m);
      this.loadedFor = key;
      this.preparing.set(false);
    }
    this.sizeStage();
  }

  private renderInput(): RenderInput | null {
    const d = this.draft();
    const v = this.view();
    if (!d || !v) return null;
    return { project: { style: d.style, title: d.title }, view: v, slots: timeline(this.scenes()), media: this.media };
  }

  private sizeStage(): void {
    const canvas = this.stage()?.nativeElement;
    const d = this.draft();
    if (!canvas || !d) return;
    const o = outputSize(d.aspect, false);
    const k = PREVIEW_SHORT_SIDE / Math.min(o.w, o.h);
    canvas.width = Math.round(o.w * k);
    canvas.height = Math.round(o.h * k);
    this.player ??= new CinemaPlayer(
      canvas,
      () => this.renderInput(),
      (t, playing) => {
        this.t.set(t);
        this.playing.set(playing);
      },
      () => this.draft()?.music ?? 'none',
    );
    this.player.seek(this.t());
  }

  protected togglePlay(): void {
    if (!this.player) return;
    if (this.player.playing) this.player.pause();
    else this.player.play();
  }

  protected seek(value: string | number): void {
    this.player?.seek(Number(value));
  }

  protected selectScene(i: number): void {
    this.selected.set(i);
    const slots = timeline(this.draft()?.scenes ?? []);
    if (slots[i]) this.player?.seek(slots[i].start + Math.min(700, slots[i].scene.duration_ms / 2));
  }

  // ─────────────────────────────── edición ───────────────────────────────
  protected patch(change: Partial<Draft>): void {
    const d = this.draft();
    if (!d) return;
    this.draft.set({ ...d, ...change });
    if (change.aspect) {
      this.player?.destroy();
      this.player = null;
    }
    void this.prepare();
  }

  protected patchScene(change: Partial<Scene>): void {
    const d = this.draft();
    const i = this.selected();
    if (!d || !d.scenes[i]) return;
    const scenes = d.scenes.map((s, j) => (j === i ? { ...s, ...change } : s));
    this.draft.set({ ...d, scenes });
    if (change.card_id) void this.prepare();
    else this.player?.seek(this.t());
  }

  protected toggleStat(k: StatKey): void {
    const s = this.current();
    if (!s) return;
    this.patchScene({ stats: s.stats.includes(k) ? s.stats.filter((x) => x !== k) : [...s.stats, k] });
  }

  protected togglePlace(id: string): void {
    const s = this.current();
    if (!s) return;
    this.patchScene({ place_ids: s.place_ids.includes(id) ? s.place_ids.filter((x) => x !== id) : [...s.place_ids, id].slice(0, 8) });
  }

  protected cardsFor(kind: 'photo' | 'video'): SourceCard[] {
    return (this.view()?.cards ?? []).filter((c) => c.media === kind);
  }

  protected addScene(kind: Kind): void {
    const d = this.draft();
    if (!d || d.scenes.length >= MAX_SCENES) return;
    const card = kind === 'photo' || kind === 'video' ? (this.cardsFor(kind)[0] ?? null) : null;
    if ((kind === 'photo' || kind === 'video') && !card) {
      this.error.set(kind === 'photo' ? 'No hay recuerdos con foto todavía.' : 'No hay recuerdos con vídeo todavía.');
      return;
    }
    const s = newScene(kind, card);
    if (kind === 'places') s.place_ids = (this.view()?.places ?? []).slice(0, 8).map((p) => p.id);
    if (kind === 'title') s.title = d.title;
    const at = Math.min(d.scenes.length, this.selected() + 1);
    const scenes = [...d.scenes.slice(0, at), s, ...d.scenes.slice(at)];
    this.draft.set({ ...d, scenes });
    this.selectScene(at);
    void this.prepare();
  }

  protected moveScene(delta: -1 | 1): void {
    const d = this.draft();
    const i = this.selected();
    const j = i + delta;
    if (!d || j < 0 || j >= d.scenes.length) return;
    const scenes = [...d.scenes];
    [scenes[i], scenes[j]] = [scenes[j], scenes[i]];
    this.draft.set({ ...d, scenes });
    this.selectScene(j);
  }

  protected removeScene(): void {
    const d = this.draft();
    if (!d || d.scenes.length <= 1) return;
    const scenes = d.scenes.filter((_, j) => j !== this.selected());
    this.draft.set({ ...d, scenes });
    this.selectScene(Math.min(this.selected(), scenes.length - 1));
  }

  /** Quita las escenas cuyo recuerdo ya no existe (para poder guardar). */
  protected dropMissing(): void {
    const d = this.draft();
    if (!d) return;
    this.draft.set({ ...d, scenes: this.scenes() });
    this.selectScene(0);
  }

  protected async save(): Promise<void> {
    const p = this.project();
    const d = this.draft();
    if (!p || !d) return;
    const ok = await this.run(
      () =>
        this.api.moduleRequest<CinemaView>('cinema', `/projects/${p.id}`, 'PATCH', {
          version: p.version,
          title: d.title.trim() || p.title,
          style: d.style,
          aspect: d.aspect,
          music: d.music,
          scenes: d.scenes,
        }),
      'Película guardada',
    );
    const fresh = ok ? this.project() : null;
    if (fresh) this.resetDraft(fresh);
  }

  protected async regenerate(): Promise<void> {
    const p = this.project();
    if (!p) return;
    if (this.dirty() && !confirm('Proponer de nuevo reemplaza tus cambios de escenas. ¿Seguir?')) return;
    if (!this.dirty() && !confirm('Se propondrán las escenas otra vez con lo que hay hoy en el espacio. ¿Seguir?')) return;
    const ok = await this.run(
      () => this.api.moduleRequest<CinemaView>('cinema', `/projects/${p.id}/regenerate`, 'POST', { version: p.version }),
      'Escenas propuestas de nuevo',
    );
    const fresh = ok ? this.project() : null;
    if (fresh) this.resetDraft(fresh);
  }

  protected async remove(): Promise<void> {
    const p = this.project();
    if (!p || !confirm(`¿Borrar la película «${p.title}»? Los recuerdos no se tocan.`)) return;
    if (await this.run(() => this.api.moduleRequest<CinemaView>('cinema', `/projects/${p.id}`, 'DELETE'), 'Película borrada')) {
      this.closeStudio();
    }
  }

  // ─────────────────────────────── exportar ───────────────────────────────
  protected readonly light = signal(false);
  protected readonly withMusic = signal(true);
  protected readonly progress = signal<number | null>(null);
  protected readonly result = signal<(Recording & { name: string }) | null>(null);
  private abort: AbortController | null = null;

  protected readonly recorder = computed<RecorderFormat | null>(() => {
    const d = this.draft();
    if (typeof MediaRecorder === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') return null;
    return pickRecorderFormat((m) => MediaRecorder.isTypeSupported(m), !!d && d.music !== 'none' && this.withMusic());
  });

  protected async exportVideo(): Promise<void> {
    const d = this.draft();
    const fmt = this.recorder();
    const input = this.renderInput();
    if (!d || !fmt || !input || this.progress() !== null) return;
    this.player?.pause();
    this.result.set(null);
    this.abort = new AbortController();
    const size = outputSize(d.aspect, this.light());
    this.progress.set(0);
    try {
      const rec = await recordMovie({
        input,
        width: size.w,
        height: size.h,
        format: fmt,
        music: d.music,
        withMusic: this.withMusic(),
        onProgress: (f) => this.progress.set(f),
        signal: this.abort.signal,
      });
      const slug = (d.title || 'pelicula').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
      this.result.set({ ...rec, name: `pop-cinema-${slug || 'pelicula'}.${rec.format.ext}` });
    } catch (e) {
      const code = (e as Error).message;
      if (code !== 'cancelled') {
        this.error.set(
          code === 'recorder_unavailable'
            ? 'Este navegador no puede grabar vídeo. Puedes guardar el cartel.'
            : 'No se pudo grabar la película en este teléfono. Prueba la calidad ligera.',
        );
      }
    } finally {
      this.progress.set(null);
      this.abort = null;
      this.player?.seek(this.t());
    }
  }

  protected cancelExport(): void {
    this.abort?.abort();
  }

  protected async shareResult(): Promise<void> {
    const r = this.result();
    if (!r) return;
    const how = await shareOrDownload(r.blob, r.name, this.draft()?.title ?? 'Nuestra película');
    if (how === 'saved') this.flash('Película guardada');
  }

  protected sizeLabel(bytes: number): string {
    return bytes > 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.round(bytes / 1024)} kB`;
  }

  protected async exportPoster(): Promise<void> {
    const d = this.draft();
    const input = this.renderInput();
    if (!d || !input) return;
    this.busy.set(true);
    try {
      const canvas = document.createElement('canvas');
      const date = new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });
      await drawPoster(canvas, { ...input, date });
      const blob = await canvasBlob(canvas, 'image/png');
      canvas.width = canvas.height = 0;
      const how = await shareOrDownload(blob, 'pop-cinema-cartel.png', d.title);
      if (how === 'saved') this.flash('Cartel guardado');
    } catch {
      this.error.set('No se pudo crear el cartel en este teléfono.');
    } finally {
      this.busy.set(false);
    }
  }

  protected sceneWidth(s: Scene): number {
    return Math.max(56, Math.round(s.duration_ms / 60));
  }
}
