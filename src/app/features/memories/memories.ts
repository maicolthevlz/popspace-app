/**
 * POP MEMORIES — "Some moments deserve to stay."
 *
 * Línea temporal hecha de recuerdos que alguien eligió guardar, con lo que el
 * espacio ya tiene (fotos, POPSHOT, lugares, planes y, sólo para su autor, sus
 * mensajes) listo para convertirse en recuerdo con un gesto. Reacciones,
 * favoritos, comentarios, álbumes por referencia, destacados con sus cifras
 * reales, Collage Studio a alta resolución y descarga que respeta a cada autor.
 */
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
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
import { PopDialog } from '../../core/ui/dialog-a11y';
import { PopIcon } from '../../core/ui/pop-icon';
import { shareOrDownload } from '../../core/ui/share-file';
import { BlobSrc, MediaCache } from './blob-media';
import { type CollageTheme, canvasBlob, drawCollage } from './collage';
import {
  type Album,
  type Card,
  type CollageFormat,
  type Highlight,
  type MemoriesView,
  SOURCE_LABEL,
  STYLE_LABEL,
  type Style,
  type Suggestion,
  byDay,
  collageVariants,
  fromLocalInput,
  memoriesError,
  toLocalInput,
} from './memories-model';

type Tab = 'momentos' | 'destacados' | 'albumes' | 'collage';

@Component({
  selector: 'app-memories',
  imports: [FormsModule, PopDialog, PopIcon, BlobSrc],
  providers: [MediaCache],
  templateUrl: './memories.html',
  styleUrl: './memories.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Memories {
  protected readonly api = inject(SpaceClient);
  private readonly router = inject(Router);
  private readonly media = inject(MediaCache);

  protected readonly styleLabel = STYLE_LABEL;
  protected readonly sourceLabel = SOURCE_LABEL;
  protected readonly styles: Style[] = ['cinta', 'polaroid', 'sello', 'limpio'];

  protected readonly view = signal<MemoriesView | null>(null);
  protected readonly loading = signal(true);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly notice = signal('');
  protected readonly tab = signal<Tab>('momentos');
  protected readonly highlights = signal<Highlight[]>([]);

  constructor() {
    void this.load();
    effect(() => {
      const tick = this.api.moduleTick()['memories'];
      if (tick) untracked(() => void this.load(true));
    });
  }

  async load(quiet = false): Promise<void> {
    if (!quiet) this.loading.set(true);
    try {
      this.view.set(await this.api.moduleRequest<MemoriesView>('memories'));
      if (this.tab() === 'destacados') await this.loadHighlights();
      this.error.set('');
    } catch (e) {
      this.error.set(memoriesError(e));
    } finally {
      this.loading.set(false);
    }
  }

  private async run(call: () => Promise<MemoriesView>, done?: string): Promise<boolean> {
    this.busy.set(true);
    try {
      this.view.set(await call());
      this.error.set('');
      if (done) this.flash(done);
      if (this.tab() === 'destacados') void this.loadHighlights();
      return true;
    } catch (e) {
      this.error.set(memoriesError(e));
      if ((e as Error).message === 'version_conflict') await this.load(true);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  private flash(text: string): void {
    this.notice.set(text);
    setTimeout(() => this.notice() === text && this.notice.set(''), 2600);
  }

  protected toCinema(): void {
    void this.router.navigate(['/cinema'], { queryParams: { code: this.api.shortCode() } });
  }

  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected setTab(t: Tab): void {
    this.tab.set(t);
    if (t === 'destacados') void this.loadHighlights();
    if (t === 'collage') void this.renderPreview();
  }

  private async loadHighlights(): Promise<void> {
    try {
      this.highlights.set(await this.api.moduleRequest<Highlight[]>('memories', '/highlights'));
    } catch (e) {
      this.error.set(memoriesError(e));
    }
  }

  protected readonly days = computed(() => byDay(this.view()?.cards ?? []).reverse());
  protected readonly cardById = computed(() => new Map((this.view()?.cards ?? []).map((c) => [c.id, c])));
  protected mediaPath(c: Card): string {
    return `/cards/${c.id}/media?v=${c.version}`;
  }
  protected suggestionPhoto(s: Suggestion): string {
    return `/photo/${s.source_ref}`;
  }
  protected tilt(i: number): number {
    return [-1.4, 0.9, -0.6, 1.3, -1, 0.5][i % 6];
  }
  protected dayLabel(day: string): string {
    const [y, m, d] = day.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  protected timeLabel(iso: string): string {
    return new Date(iso).toLocaleTimeString('es-CO', { hour: 'numeric', minute: '2-digit' });
  }
  protected longLabel(iso: string): string {
    return `${this.dayLabel(toLocalInput(iso).slice(0, 10))}, ${this.timeLabel(iso)}`;
  }
  protected reactionList(c: Card): { emoji: string; n: number }[] {
    return (this.view()?.reactions ?? []).map((emoji) => ({ emoji, n: c.reactions[emoji] ?? 0 }));
  }

  // ─────────────────────────────── detalle ───────────────────────────────
  protected readonly openId = signal<string | null>(null);
  protected readonly opened = computed(() => {
    const id = this.openId();
    return id ? (this.cardById().get(id) ?? null) : null;
  });
  protected readonly commentText = signal('');

  protected open(c: Card): void {
    this.openId.set(c.id);
    this.commentText.set('');
  }

  protected react(c: Card, emoji: string | null): void {
    void this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/cards/${c.id}/react`, 'POST', { emoji }));
  }

  protected toggleFavorite(c: Card): void {
    void this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/cards/${c.id}/favorite`, 'POST'));
  }

  protected toggleHighlight(c: Card): void {
    void this.run(
      () => this.api.moduleRequest<MemoriesView>('memories', `/cards/${c.id}/highlight`, 'POST'),
      c.highlighted ? 'Ya no está entre los destacados' : 'Destacado para todos',
    );
  }

  protected async sendComment(c: Card): Promise<void> {
    const body = this.commentText().trim();
    if (!body) return;
    if (await this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/cards/${c.id}/comments`, 'POST', { body }))) {
      this.commentText.set('');
    }
  }

  protected deleteComment(id: string): void {
    void this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/comments/${id}`, 'DELETE'));
  }

  protected async deleteCard(c: Card): Promise<void> {
    if (!confirm(`¿Quitar «${c.title}» de los recuerdos? Las fotos del espacio no se borran.`)) return;
    if (await this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/cards/${c.id}`, 'DELETE'), 'Recuerdo quitado')) {
      this.media.forget(this.mediaPath(c));
      this.openId.set(null);
    }
  }

  protected async attachVideo(c: Card, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    this.busy.set(true);
    try {
      this.view.set(await this.api.moduleUpload<MemoriesView>('memories', `/cards/${c.id}/video`, form));
      this.flash('Vídeo guardado');
    } catch (e) {
      this.error.set(memoriesError(e));
    } finally {
      this.busy.set(false);
    }
  }

  // ───────────────────────────── crear / editar ─────────────────────────────
  protected readonly sheet = signal<'card' | 'album' | 'pick' | null>(null);
  protected readonly editing = signal<Card | null>(null);
  protected readonly from = signal<Suggestion | null>(null);
  protected readonly fTitle = signal('');
  protected readonly fBody = signal('');
  protected readonly fWhen = signal('');
  protected readonly fPlace = signal('');
  protected readonly fPeople = signal<Set<string>>(new Set());
  protected readonly fStyle = signal<Style>('cinta');
  protected readonly fDownload = signal(true);
  private pendingVideo: File | null = null;
  private clientKey = '';

  protected newCard(s: Suggestion | null = null): void {
    this.editing.set(null);
    this.from.set(s);
    this.fTitle.set(s?.title ?? '');
    this.fBody.set(s?.body ?? '');
    this.fWhen.set(toLocalInput(s?.happened_at ?? new Date().toISOString()));
    this.fPlace.set(s?.place_id ?? '');
    this.fPeople.set(new Set());
    this.fStyle.set(s?.has_photo ? 'polaroid' : 'cinta');
    this.fDownload.set(true);
    this.pendingVideo = null;
    this.clientKey = crypto.randomUUID();
    this.sheet.set('card');
  }

  protected editCard(c: Card): void {
    this.editing.set(c);
    this.from.set(null);
    this.fTitle.set(c.title);
    this.fBody.set(c.body);
    this.fWhen.set(toLocalInput(c.happened_at));
    this.fPlace.set(c.place_id ?? '');
    this.fPeople.set(new Set(c.people.map((p) => p.id)));
    this.fStyle.set(c.style);
    this.fDownload.set(c.allow_download);
    this.sheet.set('card');
  }

  protected togglePerson(id: string): void {
    const next = new Set(this.fPeople());
    if (next.has(id)) next.delete(id);
    else next.add(id);
    this.fPeople.set(next);
  }

  protected pickVideo(event: Event): void {
    this.pendingVideo = (event.target as HTMLInputElement).files?.[0] ?? null;
  }

  protected async saveCard(): Promise<void> {
    const title = this.fTitle().trim();
    if (!title) return;
    const base = {
      title,
      body: this.fBody().trim(),
      happened_at: fromLocalInput(this.fWhen()),
      people: [...this.fPeople()],
      style: this.fStyle(),
    };
    const e = this.editing();
    if (e) {
      const ok = await this.run(
        () =>
          this.api.moduleRequest<MemoriesView>('memories', `/cards/${e.id}`, 'PATCH', {
            ...base,
            version: e.version,
            place_id: this.fPlace() || null,
            clear_place: !this.fPlace(),
            ...(e.author_id === this.myId() ? { allow_download: this.fDownload() } : {}),
          }),
        'Recuerdo actualizado',
      );
      if (ok) this.sheet.set(null);
      return;
    }
    const s = this.from();
    const before = new Set((this.view()?.cards ?? []).map((c) => c.id));
    const ok = await this.run(
      () =>
        this.api.moduleRequest<MemoriesView>('memories', '/cards', 'POST', {
          ...base,
          source: s?.source ?? (this.pendingVideo ? 'video' : 'note'),
          source_ref: s?.source_ref ?? null,
          place_id: this.fPlace() || null,
          allow_download: this.fDownload(),
          client_key: this.clientKey,
        }),
      'Recuerdo guardado',
    );
    if (!ok) return;
    this.sheet.set(null);
    const created = (this.view()?.cards ?? []).find((c) => !before.has(c.id));
    if (created && this.pendingVideo) {
      const form = new FormData();
      form.append('file', this.pendingVideo);
      this.pendingVideo = null;
      await this.run(() => this.api.moduleUpload<MemoriesView>('memories', `/cards/${created.id}/video`, form), 'Vídeo guardado');
    }
  }

  protected readonly myId = computed(() => this.api.me()?.id ?? '');

  // ─────────────────────────────── álbumes ───────────────────────────────
  protected readonly albumOpen = signal<string | null>(null);
  protected readonly openedAlbum = computed(() => this.view()?.albums.find((a) => a.id === this.albumOpen()) ?? null);
  protected readonly aTitle = signal('');
  protected readonly aDesc = signal('');
  protected readonly aCards = signal<string[]>([]);
  protected readonly aEditing = signal<Album | null>(null);
  private albumKey = '';

  protected newAlbum(): void {
    this.aEditing.set(null);
    this.aTitle.set('');
    this.aDesc.set('');
    this.aCards.set([]);
    this.albumKey = crypto.randomUUID();
    this.sheet.set('album');
  }

  protected editAlbum(a: Album): void {
    this.aEditing.set(a);
    this.aTitle.set(a.title);
    this.aDesc.set(a.description);
    this.aCards.set([...a.card_ids]);
    this.sheet.set('album');
  }

  protected toggleAlbumCard(id: string): void {
    const list = this.aCards();
    this.aCards.set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  }

  protected async saveAlbum(): Promise<void> {
    const title = this.aTitle().trim();
    if (!title) return;
    const a = this.aEditing();
    const body = { title, description: this.aDesc().trim(), card_ids: this.aCards() };
    const ok = a
      ? await this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/albums/${a.id}`, 'PATCH', body), 'Álbum actualizado')
      : await this.run(
          () => this.api.moduleRequest<MemoriesView>('memories', '/albums', 'POST', { ...body, client_key: this.albumKey }),
          'Álbum creado',
        );
    if (ok) this.sheet.set(null);
  }

  protected moveInAlbum(a: Album, index: number, delta: -1 | 1): void {
    const ids = [...a.card_ids];
    const j = index + delta;
    if (j < 0 || j >= ids.length) return;
    [ids[index], ids[j]] = [ids[j], ids[index]];
    void this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/albums/${a.id}`, 'PATCH', { card_ids: ids }));
  }

  protected removeFromAlbum(a: Album, id: string): void {
    void this.run(() =>
      this.api.moduleRequest<MemoriesView>('memories', `/albums/${a.id}`, 'PATCH', { card_ids: a.card_ids.filter((x) => x !== id) }),
    );
  }

  protected async deleteAlbum(a: Album): Promise<void> {
    if (!confirm(`¿Borrar el álbum «${a.title}»? Los recuerdos siguen en la línea temporal.`)) return;
    if (await this.run(() => this.api.moduleRequest<MemoriesView>('memories', `/albums/${a.id}`, 'DELETE'), 'Álbum borrado')) {
      this.albumOpen.set(null);
    }
  }

  protected addToAlbum(c: Card, a: Album): void {
    if (a.card_ids.includes(c.id)) return;
    void this.run(
      () => this.api.moduleRequest<MemoriesView>('memories', `/albums/${a.id}`, 'PATCH', { card_ids: [...a.card_ids, c.id] }),
      `Añadido a «${a.title}»`,
    );
  }

  protected async exportZip(albumId?: string): Promise<void> {
    this.busy.set(true);
    try {
      const blob = await this.api.moduleBlob('memories', albumId ? `/export?album_id=${albumId}` : '/export');
      await shareOrDownload(blob, `pop-memories-${this.api.shortCode()}.zip`, 'Nuestros recuerdos');
    } catch (e) {
      this.error.set(memoriesError(e));
    } finally {
      this.busy.set(false);
    }
  }

  // ───────────────────────────── Collage Studio ─────────────────────────────
  private readonly preview = viewChild<ElementRef<HTMLCanvasElement>>('preview');
  protected readonly collagePick = signal<string[]>([]);
  protected readonly cFormat = signal<CollageFormat>('4:5');
  protected readonly cTheme = signal<CollageTheme>('papel');
  protected readonly cVariant = signal(0);
  protected readonly cTitle = signal('');
  protected readonly rendering = signal(false);
  protected readonly formats: CollageFormat[] = ['4:5', '9:16', '1:1'];
  protected readonly themes: CollageTheme[] = ['papel', 'miel', 'noche'];

  /** Sólo fotos cuyo autor permite descargar, o propias. */
  protected readonly collageable = computed(() => (this.view()?.cards ?? []).filter((c) => c.media === 'photo' && c.can_download));
  protected readonly variants = computed(() => collageVariants(this.collagePick().length || 1));

  protected toggleCollage(id: string): void {
    const list = this.collagePick();
    if (list.includes(id)) this.collagePick.set(list.filter((x) => x !== id));
    else if (list.length < 9) this.collagePick.set([...list, id]);
    void this.renderPreview();
  }

  protected setCollage<K extends 'format' | 'theme' | 'variant'>(k: K, v: K extends 'format' ? CollageFormat : K extends 'theme' ? CollageTheme : number): void {
    if (k === 'format') this.cFormat.set(v as CollageFormat);
    if (k === 'theme') this.cTheme.set(v as CollageTheme);
    if (k === 'variant') this.cVariant.set(v as number);
    void this.renderPreview();
  }

  private async bitmaps(): Promise<ImageBitmap[]> {
    const cards = this.collagePick()
      .map((id) => this.cardById().get(id))
      .filter((c): c is Card => !!c);
    return Promise.all(cards.map(async (c) => createImageBitmap(await this.media.blob(this.mediaPath(c)))));
  }

  private collageInput(images: ImageBitmap[], scale: number) {
    const v = this.view();
    return {
      images,
      format: this.cFormat(),
      variant: this.cVariant(),
      theme: this.cTheme(),
      title: this.cTitle().trim() || v?.space_title || 'Nuestros recuerdos',
      subtitle: `POP MEMORIES · ${new Date().toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })}`,
      scale,
    };
  }

  protected async renderPreview(): Promise<void> {
    await Promise.resolve();
    const canvas = this.preview()?.nativeElement;
    if (!canvas || !this.collagePick().length) return;
    try {
      const images = await this.bitmaps();
      await drawCollage(canvas, this.collageInput(images, 0.25));
      images.forEach((i) => i.close());
    } catch (e) {
      this.error.set(memoriesError(e));
    }
  }

  protected async exportCollage(type: 'image/png' | 'image/jpeg'): Promise<void> {
    if (!this.collagePick().length) return;
    this.rendering.set(true);
    try {
      const images = await this.bitmaps();
      const canvas = document.createElement('canvas');
      await drawCollage(canvas, this.collageInput(images, 1));
      images.forEach((i) => i.close());
      const blob = await canvasBlob(canvas, type);
      canvas.width = canvas.height = 0;
      const how = await shareOrDownload(blob, `pop-collage-${this.api.shortCode()}.${type === 'image/png' ? 'png' : 'jpg'}`, 'Nuestro collage');
      if (how === 'saved') this.flash('Collage guardado');
    } catch {
      this.error.set('No se pudo crear el collage en este teléfono. Prueba con menos fotos.');
    } finally {
      this.rendering.set(false);
    }
  }
}
