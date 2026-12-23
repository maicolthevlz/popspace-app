import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { qrCanvas } from '../util/qr-render';
import { ExperienceClient } from './experience-client';
import { SpaceClient } from './space-client';
import { UiService } from '../services/ui.service';
import type { PopIconName } from '../ui/pop-icon';
import type { AgendaItem, Design } from './studio-models';
import { ProductMode, spaceArtwork } from '../services/product-mode';

@Injectable({ providedIn: 'root' })
export class StudioClient {
  readonly live = inject(ExperienceClient);
  private readonly mode = inject(ProductMode);
  readonly api = inject(SpaceClient);
  readonly ui = inject(UiService);
  readonly data = computed(() => this.live.data());
  readonly urls = signal<Record<string, string>>({});
  readonly dialog = signal<'agenda' | 'checklist' | 'quote' | 'message' | null>(null);
  readonly editing = signal<AgendaItem | null>(null);
  readonly agendaKind = signal<PopIconName>('mountain');
  readonly currentActivity = computed(
    () =>
      this.data().agenda.find(
        (a) =>
          Date.parse(a.starts_at) <= this.live.serverTime() &&
          Date.parse(a.ends_at) > this.live.serverTime(),
      ) ?? null,
  );
  private generation = 0;
  private pending = new Set<string>();
  constructor() {
    effect((onCleanup) => {
      this.api.shortCode();
      this.api.connected();
      this.generation++;
      onCleanup(() => {
        for (const u of Object.values(this.urls())) URL.revokeObjectURL(u);
        this.urls.set({});
      });
    });
    effect(() => {
      const paths = this.data().gallery.map((p) => p.raw_path);
      const cover = this.data().invitation_cover;
      if (cover) paths.push(cover);
      untracked(() => void this.hydrate(paths));
    });
  }
  async hydrate(paths: string[]): Promise<void> {
    const generation = this.generation;
    await Promise.all(
      paths
        .filter((p) => !this.urls()[p] && !this.pending.has(p))
        .map(async (path) => {
          this.pending.add(path);
          try {
            const url = await this.api.experienceBlob(path);
            if (generation !== this.generation) {
              URL.revokeObjectURL(url);
              return;
            }
            this.urls.update((urls) => ({ ...urls, [path]: url }));
          } catch {
            /* Retry on a later refresh. */
          } finally {
            this.pending.delete(path);
          }
        }),
    );
  }
  open(mode: 'agenda' | 'checklist' | 'quote' | 'message', entry: AgendaItem | null = null): void {
    this.editing.set(entry);
    this.dialog.set(mode);
  }
  async upload(
    file: File,
    kind: 'gallery_photo' | 'invitation_cover' = 'gallery_photo',
    album = 'Momentos',
    caption = '',
  ): Promise<boolean> {
    const form = new FormData();
    form.append('file', file);
    form.append('kind', kind);
    form.append('album', album);
    form.append('caption', caption);
    return this.live.act('/studio/upload', {}, form);
  }
  async download(photosOnly = false): Promise<void> {
    if (!this.api.connected()) {
      this.ui.flash('Entra a tu espacio para descargar sus recuerdos');
      return;
    }
    try {
      const url = await this.api.experienceBlob(
        '/studio/export' + (photosOnly ? '?photos_only=true' : ''),
      );
      this.save(url, photosOnly ? 'popspace-fotos.zip' : 'popspace-recuerdos.zip');
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      this.ui.flash('No se pudo preparar la descarga. Vuelve a intentarlo.');
    }
  }
  save(url: string, filename: string): void {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
  }
  async shareLocation(status?: 'aqui' | 'camino' | 'por_unirse'): Promise<void> {
    if (!this.api.connected()) {
      this.ui.flash('Entra a tu espacio para compartir tu ubicación');
      return;
    }
    const own = this.data().presence.find((p) => p.author_id === this.api.me()?.id);
    const currentStatus = status ?? own?.status ?? 'por_unirse';
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          timeout: 8000,
          maximumAge: 30000,
        }),
      );
      if (
        await this.live.act('/studio/presence', {
          status: currentStatus,
          note: own?.note ?? '',
          lat: position.coords.latitude,
          lng: position.coords.longitude,
        })
      )
        this.ui.flash('Ubicación compartida con tu grupo');
    } catch {
      if (status === 'aqui') {
        await this.live.act('/studio/presence', { status: 'aqui', note: 'En el evento ahora' });
        this.ui.flash('Llegada registrada. La ubicación no se compartió.');
      } else this.ui.flash('No se pudo obtener la ubicación. Revisa el permiso del navegador.');
    }
  }
  clearLocation(): void {
    const own = this.data().presence.find((p) => p.author_id === this.api.me()?.id);
    if (own) void this.live.act('/studio/presence', { status: own.status, note: own.note });
  }
  qr(link: string): void {
    this.save(qrCanvas(link, 800).toDataURL('image/png'), 'popspace-qr.png');
  }
  async poster(photo: string, design: Design, link?: string): Promise<void> {
    try {
      await document.fonts.ready;
      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src =
          !this.mode.demo() && photo.startsWith('photos/')
            ? this.urls()[this.data().invitation_cover ?? ''] || spaceArtwork(design.title)
            : photo;
      });
      const canvas = document.createElement('canvas');
      canvas.width = 1000;
      canvas.height = 1500;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = {
        aventura: '#fff5df',
        postal: '#fffaf0',
        atardecer: '#ffe9d1',
        minimal: '#fffdf8',
      }[design.theme];
      ctx.fillRect(0, 0, 1000, 1500);
      const margin = design.theme === 'postal' ? 28 : 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(margin, 120, 1000 - margin * 2, 880);
      ctx.clip();
      const scale = Math.max(1000 / image.width, 880 / image.height);
      ctx.drawImage(
        image,
        (1000 - image.width * scale) / 2,
        120 + (880 - image.height * scale) / 2,
        image.width * scale,
        image.height * scale,
      );
      const gradient = ctx.createLinearGradient(0, 350, 0, 1000);
      gradient.addColorStop(0, '#0000');
      gradient.addColorStop(1, '#000b');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 120, 1000, 880);
      ctx.restore();
      ctx.font = 'italic 900 78px "Bricolage Grotesque", sans-serif';
      ctx.fillStyle = '#111';
      ctx.fillText('POP', 50, 91);
      ctx.fillStyle = '#ff500b';
      ctx.fillText('SPACE', 210, 91);
      const wrap = (text: string, x: number, y: number, width: number, height: number) => {
        let line = '';
        for (const word of text.split(' ')) {
          const next = line + word + ' ';
          if (ctx.measureText(next).width > width && line) {
            ctx.fillText(line, x, y);
            y += height;
            line = word + ' ';
          } else line = next;
        }
        ctx.fillText(line, x, y);
      };
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 110px Caveat, cursive';
      wrap(design.title, 50, 650, 880, 105);
      ctx.fillStyle = '#ff580c';
      ctx.fillRect(50, 910, 800, 62);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 32px Georgia';
      ctx.fillText(design.dates, 72, 953, 760);
      ctx.fillStyle = '#161512';
      ctx.font = 'bold 38px Georgia';
      ctx.fillText('Organiza ' + design.host, 50, 1070, 890);
      ctx.font = '34px Caveat, cursive';
      wrap(design.message, 50, 1140, 590, 43);
      if (link) {
        // Same renderer as the screen and the exports: level H, 4-module quiet zone.
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(qrCanvas(link, 250), 710, 1120, 250, 250);
        ctx.imageSmoothingEnabled = true;
      }
      ctx.fillStyle = '#ff500b';
      ctx.font = 'bold 42px Caveat, cursive';
      ctx.fillText('Juntos mientras sucede ♡', 50, 1430);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (blob) {
        const url = URL.createObjectURL(blob);
        this.save(url, 'popspace-' + design.theme + '.png');
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      this.ui.flash('No se pudo crear la imagen. Inténtalo otra vez.');
    }
  }
}
