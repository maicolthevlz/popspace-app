import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { SpaceClient } from './space-client';
import { STUDIO_EMPTY, type StudioData } from './studio-models';
import { UiService } from '../services/ui.service';

export interface PlaceDto {
  id: string; name: string; kind: 'plan' | 'encuentro' | 'comida' | 'mirador' | 'foto';
  lat: number; lng: number; time: string; note: string; likes: number; liked: boolean;
  comments: {who: string; text: string; when: string}[]; photos: string[];
}
export interface CapsuleEntry { id: string; kind: string; author: string; text: string | null; has_file: boolean; locked: boolean }
export interface ExperienceDto extends StudioData {
  poll: {id: string; question: string; options: string[]; counts: number[]; total: number; mine: number | null; closed: boolean} | null;
  board: {id: string; name: string; pts: number}[];
  progress: {answers: Record<string, number>; marks: number[]};
  places: PlaceDto[];
  capsule: {opens_at: string; opened: boolean; entries: CapsuleEntry[]} | null;
  reactions: {emoji: string; name: string; at: string}[]; server_now: string; photo_challenge_done: boolean;
}
const EMPTY: ExperienceDto = {...STUDIO_EMPTY, poll: null, board: [], progress: {answers: {}, marks: []}, places: [], capsule: null, reactions: [], server_now: '', photo_challenge_done: false};

@Injectable({providedIn: 'root'})
export class ExperienceClient {
  readonly api = inject(SpaceClient);
  private readonly ui = inject(UiService);
  readonly data = signal<ExperienceDto>(EMPTY);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly dialog = signal<'poll' | 'place' | 'capsule' | 'contribute' | null>(null);
  readonly capsuleUrls = signal<Record<string, string>>({});
  readonly wall = signal<string[]>([]);
  readonly mapPhotos = signal<Record<string, string>>({});
  readonly board = computed(() => this.data().board);
  private generation = 0;
  private loading = false;
  private clockOffset = 0;
  private readonly wallUrls = new Map<string, string>();
  serverTime(): number { return Date.now() + this.clockOffset; }

  constructor() {
    effect(() => { this.api.events(); void this.load(); });
    effect(onCleanup => {
      const code = this.api.shortCode();
      const connected = this.api.connected();
      const generation = ++this.generation;
      this.data.set(EMPTY);
      this.wall.set([]);
      if (!code || !connected) return;
      void this.load(generation);
      const timer = setInterval(() => void this.load(generation), 2000);
      onCleanup(() => {
        clearInterval(timer);
        for (const url of Object.values(this.capsuleUrls())) URL.revokeObjectURL(url);
        this.capsuleUrls.set({});
        for (const url of Object.values(this.mapPhotos())) URL.revokeObjectURL(url);
        this.mapPhotos.set({});
        for (const url of this.wallUrls.values()) URL.revokeObjectURL(url);
        this.wallUrls.clear();
      });
    });
  }

  async load(generation = this.generation): Promise<void> {
    if (this.loading || !this.api.connected()) return;
    this.loading = true;
    try {
      const dto = await this.api.experienceRequest<ExperienceDto>('');
      if (generation !== this.generation) return;
      this.clockOffset = new Date(dto.server_now).getTime() - Date.now();
      this.data.set(dto);
      this.error.set('');
    } catch { this.error.set('Sin conexión. Reintentando…'); }
    finally { this.loading = false; }
  }

  open(dialog: 'poll' | 'place' | 'capsule' | 'contribute'): void {
    if (!this.api.connected()) { this.ui.flash('Entra a un espacio para guardar y compartir con tu grupo'); return; }
    this.dialog.set(dialog);
    this.error.set('');
  }

  async act(path: string, body?: unknown, form?: FormData): Promise<boolean> {
    if (!this.api.connected()) { this.ui.flash('Entra a un espacio para participar'); return false; }
    if (this.busy()) return false;
    this.busy.set(true);
    const generation = this.generation;
    try {
      const data = await this.api.experienceRequest<ExperienceDto>(path, body, form);
      if (generation === this.generation) { this.data.set(data); this.error.set(''); }
      return true;
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      const message = code.includes('date_outside') ? 'Elige una fecha futura anterior al cierre del espacio.'
        : code.includes('already_sealed') ? 'La cápsula ya está sellada. Su fecha no puede adelantarse.'
        : code.includes('already_answered') ? 'Esta pregunta ya tiene una respuesta guardada.'
        : code.includes('forbidden') ? 'Esta acción corresponde al anfitrión.'
        : code.includes('not_accepting') ? 'Primero programa la cápsula. Los aportes terminan al abrirse.'
        : code.includes('too_large') ? 'El archivo supera el tamaño permitido.'
        : code.includes('unsupported') ? 'Formato no compatible. Usa JPG, PNG, WebP, MP4, WebM, MP3, OGG o WAV.'
        : code.includes('poll_closed') ? 'La encuesta cambió o ya está cerrada.'
        : code.includes('message_not_found') ? 'Ese mensaje ya no está en el chat.'
        : 'No se pudo guardar. Revisa la conexión y vuelve a intentarlo.';
      this.error.set(message); this.ui.flash(message, 3500); return false;
    } finally { this.busy.set(false); }
  }

  /** BLOCK 006: el chat no espera a otras acciones ni comparte su bloqueo.
   * El mismo `clientId` en un reintento no crea un segundo mensaje. */
  async sendChat(text: string, clientId: string): Promise<boolean> {
    if (!this.api.connected()) { this.ui.flash('Entra a un espacio para participar'); return false; }
    const generation = this.generation;
    try {
      const data = await this.api.experienceRequest<ExperienceDto>('/studio/chat', { text, client_id: clientId });
      if (generation === this.generation) this.data.set(data);
      return true;
    } catch { return false; }
  }

  /** BLOCK 006: el autor retira su mensaje; anfitrión y coanfitrión moderan. */
  removeChat(messageId: string): Promise<boolean> {
    return this.act(`/studio/chat/${encodeURIComponent(messageId)}/remove`);
  }

  async loadWall(): Promise<void> {
    if (!this.api.connected()) return;
    const generation = this.generation;
    try {
      const gallery = this.data().gallery.slice(0, 24);
      if (gallery.length) {
        const urls = await Promise.all(gallery.map(async photo => {
          const cached = this.wallUrls.get(photo.id);
          if (cached) return cached;
          const url = await this.api.experienceBlob(photo.raw_path);
          if (generation !== this.generation) { URL.revokeObjectURL(url); return ''; }
          this.wallUrls.set(photo.id, url);
          return url;
        }));
        if (generation === this.generation) this.wall.set(urls.filter(Boolean));
        return;
      }
      const shots = await this.api.popshotHistory();
      const tiles = shots.flatMap(s => s.photos.map(p => ({shot: s.id, id: p.id}))).slice(0, 24);
      const urls = await Promise.all(tiles.map(p => this.api.photoUrl(p.shot, p.id)));
      if (generation === this.generation) this.wall.set(urls);
    } catch { /* Keep the last wall while offline. */ }
  }

  async reveal(): Promise<void> {
    const cap = this.data().capsule;
    if (!cap?.opened) return;
    const generation = this.generation;
    for (const entry of cap.entries.filter(e => e.has_file && !this.capsuleUrls()[e.id])) {
      try {
        const url = await this.api.experienceBlob(`/capsule/entries/${entry.id}/raw`);
        if (generation !== this.generation) { URL.revokeObjectURL(url); return; }
        this.capsuleUrls.update(urls => ({...urls, [entry.id]: url}));
      } catch { this.error.set('No se pudo cargar este recuerdo. Inténtalo de nuevo.'); }
    }
  }

  async loadMapPhotos(): Promise<void> {
    const generation = this.generation;
    for (const id of this.data().places.flatMap(p => p.photos).filter(id => !this.mapPhotos()[id])) {
      try {
        const url = await this.api.experienceBlob(`/places/photos/${id}/raw`);
        if (generation !== this.generation) { URL.revokeObjectURL(url); return; }
        this.mapPhotos.update(urls => ({...urls, [id]: url}));
      } catch { /* Retry on next snapshot. */ }
    }
  }
}
