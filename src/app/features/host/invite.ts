import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SpaceClient } from '../../core/api/space-client';
import { StudioClient } from '../../core/api/studio-client';
import type { Design } from '../../core/api/studio-models';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { spaceArtwork, ProductMode } from '../../core/services/product-mode';
import { PHOTOS, avatarFor, photoSrc } from '../../core/photos';
import { Qr } from '../../core/ui/qr';
import { Photo } from '../../core/ui/photo';
import { PopIcon } from '../../core/ui/pop-icon';

@Component({
  selector: 'app-invite',
  imports: [FormsModule, Qr, Photo, PopIcon],
  templateUrl: './invite.html',
  styleUrl: './invite.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Invite {
  protected readonly api = inject(SpaceClient);
  protected readonly mode = inject(ProductMode);
  protected readonly studio = inject(StudioClient);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  private readonly router = inject(Router);
  protected title = this.state.name();
  protected dates = '12 – 15 Jul 2025';
  protected host = 'Mariana Torres';
  protected message =
    'Nos vamos a Guatapé ☀️\nAventuras, buena compañía y paisajes que no se olvidan. ¿Te unes?';
  protected theme: Design['theme'] = 'aventura';
  protected readonly themes = ['aventura', 'postal', 'atardecer', 'minimal'] as const;
  protected readonly preview = signal(false);
  protected readonly shareOpen = signal(false);
  protected readonly busy = signal(false);
  private readonly localPhoto = signal('');
  protected readonly photo = computed(
    () =>
      this.localPhoto() ||
      this.studio.urls()[this.studio.data().invitation_cover ?? ''] ||
      // photoSrc: esta portada va a un <img> crudo y al generador de pósters,
      // que descarga los bytes. Ninguno de los dos pasa por <app-photo>, así
      // que necesitan la ruta del WebP ya resuelta.
      (this.mode.demo() ? photoSrc(PHOTOS.cover) : spaceArtwork(this.title)),
  );
  protected readonly joinUrl = computed(
    () =>
      this.api.lastLink()?.url ||
      (this.api.connected() ? this.api.joinUrl() : location.origin + '/sala?demo=guatape'),
  );
  protected readonly face = avatarFor('Mariana');
  protected qrStudio(): void {
    void this.router.navigate(['/qr'], {
      queryParams: this.api.connected() ? { code: this.api.shortCode() } : { demo: 'guatape' },
    });
  }

  private readonly savedDesign = computed(() => JSON.stringify(this.studio.data().invitation));
  constructor() {
    effect(() => {
      const raw = this.savedDesign();
      const connected = this.api.connected();
      untracked(() => {
        const d = JSON.parse(raw) as Design | null;
        if (d) {
          this.title = d.title;
          this.dates = d.dates;
          this.host = d.host;
          this.message = d.message;
          this.theme = d.theme;
        } else if (this.api.connected()) {
          this.message = 'Nos espera un buen plan. ¿Te unes?';
          this.title = this.state.name();
          this.host = this.api.me()?.display_name ?? '';
          const space = this.api.space();
          if (space)
            this.dates =
              new Date(space.created_at).toLocaleDateString('es-CO') +
              ' – ' +
              new Date(space.expires_at).toLocaleDateString('es-CO');
        }
      });
    });
  }
  protected back(): void {
    if (this.preview()) this.preview.set(false);
    else void this.router.navigate(['/sala']);
  }
  protected design(): Design {
    return {
      title: this.title,
      dates: this.dates,
      host: this.host,
      message: this.message,
      theme: this.theme,
    };
  }
  protected async cover(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (this.api.connected()) await this.studio.upload(file, 'invitation_cover');
    else {
      if (this.localPhoto()) URL.revokeObjectURL(this.localPhoto());
      this.localPhoto.set(URL.createObjectURL(file));
    }
  }
  protected async create(): Promise<void> {
    if (!this.title.trim() || !this.host.trim() || !this.dates.trim()) {
      this.ui.flash('Completa el título, la fecha y el anfitrión');
      return;
    }
    this.busy.set(true);
    try {
      if (this.api.connected()) {
        if (!(await this.studio.live.act('/studio/invitation', this.design()))) return;
        await this.api.createInvite('entrada');
      }
      this.preview.set(true);
      this.shareOpen.set(true);
    } catch {
      this.ui.flash('No se pudo crear la invitación. Reintenta.');
    } finally {
      this.busy.set(false);
    }
  }
  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.joinUrl());
      this.ui.flash('Enlace copiado');
    } catch {
      this.ui.flash('Puedes copiar el enlace que aparece en pantalla');
    }
  }
  protected whatsapp(): void {
    window.open(
      'https://wa.me/?text=' +
        encodeURIComponent(
          this.title + ' · ' + this.dates + '\n' + this.message + '\n' + this.joinUrl(),
        ),
      '_blank',
      'noopener,noreferrer',
    );
  }
  protected download(): void {
    void this.studio.poster(this.photo(), this.design(), this.joinUrl());
  }
  protected revoke(id: string): void {
    void this.api.revokeInvite(id);
  }
  protected async regenerate(id: string): Promise<void> {
    try {
      await this.api.regenerateInvite(id);
    } catch {
      this.ui.flash('No se pudo regenerar el enlace');
    }
  }
}
