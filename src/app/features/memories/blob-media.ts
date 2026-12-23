/**
 * Fotos y vídeos de POP MEMORIES con el token del espacio. Los medios son
 * privados (`no-store`), así que se piden con la cabecera de sala y se muestran
 * como `blob:`; sólo se piden cuando el elemento entra en pantalla, y se
 * liberan al salir de la pantalla de recuerdos.
 */
import { Directive, ElementRef, Injectable, OnDestroy, effect, inject, input } from '@angular/core';

import { SpaceClient } from '../../core/api/space-client';

@Injectable()
export class MediaCache implements OnDestroy {
  private readonly api = inject(SpaceClient);
  private readonly urls = new Map<string, Promise<string>>();
  private readonly blobs = new Map<string, Blob>();

  url(path: string): Promise<string> {
    let hit = this.urls.get(path);
    if (!hit) {
      hit = this.blob(path).then((b) => URL.createObjectURL(b));
      hit.catch(() => this.urls.delete(path));
      this.urls.set(path, hit);
    }
    return hit;
  }

  async blob(path: string): Promise<Blob> {
    const cached = this.blobs.get(path);
    if (cached) return cached;
    const b = await this.api.moduleBlob('memories', path);
    this.blobs.set(path, b);
    return b;
  }

  /** Olvida un medio que cambió (vídeo nuevo, recuerdo borrado). */
  forget(path: string): void {
    void this.urls.get(path)?.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
    this.urls.delete(path);
    this.blobs.delete(path);
  }

  ngOnDestroy(): void {
    for (const p of this.urls.values()) void p.then((u) => URL.revokeObjectURL(u)).catch(() => undefined);
    this.urls.clear();
    this.blobs.clear();
  }
}

@Directive({ selector: 'img[appBlobSrc], video[appBlobSrc]' })
export class BlobSrc implements OnDestroy {
  readonly appBlobSrc = input.required<string>();
  private readonly el = inject<ElementRef<HTMLImageElement | HTMLVideoElement>>(ElementRef);
  private readonly cache = inject(MediaCache);
  private observer: IntersectionObserver | null = null;

  constructor() {
    effect(() => {
      const path = this.appBlobSrc();
      this.observer?.disconnect();
      const load = () =>
        void this.cache
          .url(path)
          .then((u) => {
            if (this.appBlobSrc() === path) this.el.nativeElement.src = u;
          })
          .catch(() => this.el.nativeElement.classList.add('is-missing'));
      if (typeof IntersectionObserver === 'undefined') return load();
      this.observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            this.observer?.disconnect();
            load();
          }
        },
        { rootMargin: '300px' },
      );
      this.observer.observe(this.el.nativeElement);
    });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }
}
