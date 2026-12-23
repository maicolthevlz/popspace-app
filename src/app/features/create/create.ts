import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { PALETTES } from '../../core/palettes';
import { SpaceType } from '../../core/models/domain';
import { SpaceClient } from '../../core/api/space-client';
import { StudioClient } from '../../core/api/studio-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';
import type { AccessMode } from '../../core/api/dto';
import { Photo } from '../../core/ui/photo';
import { ProductMode } from '../../core/services/product-mode';
import { PHOTOS } from '../../core/photos';
@Component({
  selector: 'app-create',
  imports: [FormsModule, PopIcon, Photo],
  templateUrl: './create.html',
  styleUrl: './create.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Create {
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  private readonly api = inject(SpaceClient);
  private readonly studio = inject(StudioClient);
  protected readonly mode = inject(ProductMode);
  protected coverFile: File | null = null;
  protected readonly customCover = signal('');
  protected chooseCover(event: Event): void {
    const input = event.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (!f) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type) || f.size > 8 * 1024 * 1024) {
      this.error.set('Elige una imagen JPG, PNG o WebP de hasta 8 MB.');
      return;
    }
    if (this.customCover()) URL.revokeObjectURL(this.customCover());
    this.coverFile = f;
    this.customCover.set(URL.createObjectURL(f));
  }
  protected start = '';
  protected end = '';
  protected about = '';
  protected surprise = false;
  protected readonly access = signal<AccessMode>('abierto');
  protected readonly accessOptions: { key: AccessMode; label: string; hint: string; icon: PopIconName }[] = [
    { key: 'abierto', label: 'Con el código', hint: 'Basta el enlace o el código', icon: 'link' },
    { key: 'por_invitacion', label: 'Solo invitados', hint: 'Cada quien con su invitación', icon: 'lock' },
  ];
  protected readonly attempted = signal(false);
  protected readonly error = signal('');
  protected readonly typeChips = (Object.keys(PALETTES) as SpaceType[]).map((id) => ({
    id,
    emoji: PALETTES[id].emoji,
    label: PALETTES[id].label,
  }));
  protected readonly durations = [
    { key: '24 horas', label: 'Un día', hint: '24 horas', secs: 86400 },
    { key: '7 días', label: 'Una semana', hint: '7 días', secs: 604800 },
    { key: '30 días', label: 'Sin afán', hint: '30 días', secs: 2592000 },
  ];
  protected readonly cover = computed(
    () =>
      this.customCover() ||
      (this.state.type() === 'partido'
        ? PHOTOS.football
        : ['cumple', 'evento', 'reunion'].includes(this.state.type())
          ? PHOTOS.dinner
          : PHOTOS.cover),
  );
  protected readonly previewTitle = computed(
    () => this.state.name().trim() || PALETTES[this.state.type()].label,
  );
  protected dateLabel(): string {
    if (!this.start) return 'Un buen plan está por empezar';
    const fmt = (v: string) =>
      new Date(v + 'T12:00:00').toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    return fmt(this.start) + (this.end && this.end !== this.start ? ' – ' + fmt(this.end) : '');
  }
  protected goHome(): void {
    void this.router.navigate(['/']);
  }
  protected async create(): Promise<void> {
    if (this.state.creating()) return;
    this.attempted.set(true);
    this.error.set('');
    if (this.state.name().trim().length < 3) {
      this.error.set('Dale un nombre de al menos 3 caracteres.');
      document.getElementById('cr-name')?.focus();
      return;
    }
    if (!this.state.guest().trim()) {
      this.error.set('Escribe tu nombre para que el grupo sepa quién organiza.');
      document.getElementById('cr-host')?.focus();
      return;
    }
    if (this.end && (!this.start || this.end < this.start)) {
      this.error.set('La fecha de fin debe ser igual o posterior al inicio.');
      document.getElementById('cr-end')?.focus();
      return;
    }
    if (this.mode.demo()) {
      await this.router.navigate(['/creado'], { queryParams: { demo: 'guatape' } });
      return;
    }
    this.state.creating.set(true);
    try {
      await this.api.createSpace({
        title: this.state.name().trim(),
        emoji: this.state.emoji(),
        type: this.state.type(),
        lifespan_secs: this.durations.find((d) => d.key === this.state.duration())?.secs ?? 604800,
        host_name: this.state.guest().trim(),
        description: this.about.trim() || null,
        starts_on: this.start || null,
        ends_on: this.end || null,
        access_mode: this.access(),
        surprise_photos: this.surprise,
      });
      await this.studio.live.act('/studio/invitation', {
        title: this.state.name().trim(),
        dates: this.start ? this.dateLabel() : 'Fechas por confirmar',
        host: this.state.guest().trim(),
        message: 'Nos espera un buen plan. ¿Te unes?',
        theme: 'aventura',
      });
      if (this.coverFile) await this.studio.upload(this.coverFile, 'invitation_cover');
      await this.router.navigate(['/creado'], { queryParams: { code: this.api.shortCode() } });
    } catch {
      this.error.set('No pudimos crear el espacio. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      this.state.creating.set(false);
    }
  }
}
