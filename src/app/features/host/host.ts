/**
 * HOST CENTER — middle phone of the nov-2026 reference poster.
 *
 * "Tú controlas el momento. Nosotros ponemos el espacio": cover with the host's
 * portrait and crown, the participants card, the two access switches, and the
 * four control tiles (invitar · duración · anuncios · controles).
 *
 * Every switch here is a REAL decision in a real space — `access_mode` and
 * freezing are server state. Where the backend has no endpoint yet the control
 * says which block brings it instead of toggling a lie.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Cover } from '../../core/ui/cover';
import { Photo } from '../../core/ui/photo';
import { PopIcon } from '../../core/ui/pop-icon';
import { Haptics } from '../../core/design/haptics';
import type { SpaceUpdateDto } from '../../core/api/dto';

const DEMO_CAST = ['Mariana', 'Santi', 'Vale', 'Camila', 'Juan', 'Laura', 'Andrés', 'Sofía'];
const FACES_SHOWN = 5;

@Component({
  selector: 'app-host',
  imports: [Cover, Photo, FormsModule, PopIcon],
  templateUrl: './host.html',
  styleUrl: './host.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Host {
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);
  private readonly haptics = inject(Haptics);

  protected readonly cover = PHOTOS.cover;

  protected readonly hostPhoto = computed(() => {
    const host = this.api.members().find(m => m.role === 'host');
    return avatarFor(host?.display_name ?? 'Mariana');
  });

  protected readonly names = computed(() =>
    this.api.connected() ? this.api.members().map(m => m.display_name) : DEMO_CAST);

  protected readonly faces = computed(() =>
    this.names().slice(0, FACES_SHOWN).map(n => ({ name: n, photo: avatarFor(n) })));

  protected readonly rest = computed(() => Math.max(0, this.names().length - FACES_SHOWN));

  protected readonly subtitle = computed(() => {
    const n = this.names().length;
    const people = `${n} ${n === 1 ? 'persona' : 'personas'}`;
    return this.api.connected()
      ? `${this.state.countdownShort()} restantes · ${people}`
      : `12 – 15 Jul 2025 · ${people}`;
  });

  protected readonly peopleLine = computed(() => `${this.names().length} en el espacio`);

  /** Countdown for the duration tile — real expiry when connected. */
  protected readonly expiresIn = computed(() => this.state.countdownShort());

  /** Is this viewer actually allowed to run the place? */
  protected readonly amHost = computed(() => !this.api.connected() || this.api.isHost());

  /* ── access switches ──────────────────────────────────────────────── */

  /** Server truth (BLOCK 003): `access_mode` y `surprise_photos` del espacio. */
  private readonly demoOpen = signal(true);
  private readonly demoSurprise = signal(false);
  protected readonly saving = signal(false);

  protected readonly linkJoin = computed(() =>
    this.api.connected() ? this.api.space()?.access_mode !== 'por_invitacion' : this.demoOpen());
  protected readonly surprise = computed(() =>
    this.api.connected() ? !!this.api.space()?.surprise_photos : this.demoSurprise());

  protected toggleLinkJoin(): void {
    const open = !this.linkJoin();
    void this.changePrivacy(
      { access_mode: open ? 'abierto' : 'por_invitacion' },
      open ? 'Ahora basta el código para entrar' : 'Ahora solo entra quien tenga invitación',
      () => this.demoOpen.set(open),
    );
  }

  protected toggleSurprise(): void {
    const on = !this.surprise();
    void this.changePrivacy(
      { surprise_photos: on },
      on ? 'Fotos sorpresa activadas' : 'Fotos sorpresa desactivadas · el álbum ya se ve',
      () => this.demoSurprise.set(on),
    );
  }

  private async changePrivacy(
    changes: SpaceUpdateDto, done: string, demo: () => void,
  ): Promise<void> {
    if (!this.api.connected()) {
      demo();
      this.ui.flash('Demostración · en un espacio real esto lo guarda el servidor', 2800);
      return;
    }
    if (!this.api.isOwner()) {
      this.ui.flash('Solo el anfitrión cambia la privacidad');
      return;
    }
    this.saving.set(true);
    try {
      await this.api.updateSpace(changes);
      this.haptics.fire('select');
      this.ui.flash(done);
    } catch (e) {
      this.ui.flash(this.errorText(e));
    } finally {
      this.saving.set(false);
    }
  }

  protected toggleFreeze(): void {
    this.guarded('Congelar el espacio llega con el bloque de cierre y recuerdos');
  }

  /* ── Datos del plan ───────────────────────────────────────────────── */

  protected readonly editorOpen = signal(false);
  protected readonly editError = signal('');
  protected draft = { title: '', description: '', starts_on: '', ends_on: '' };

  protected openEditor(): void {
    if (!this.api.connected()) {
      this.ui.flash('Demostración · los datos se editan en un espacio real', 2800);
      return;
    }
    if (!this.api.isHost()) {
      this.ui.flash('Solo el anfitrión o el coanfitrión editan el plan');
      return;
    }
    const s = this.api.space();
    this.draft = {
      title: s?.title ?? '',
      description: s?.description ?? '',
      starts_on: s?.starts_on ?? '',
      ends_on: s?.ends_on ?? '',
    };
    this.editError.set('');
    this.editorOpen.set(true);
  }

  protected closeEditor(): void { this.editorOpen.set(false); }

  protected async saveDetails(): Promise<void> {
    const d = this.draft;
    if (d.title.trim().length < 3) {
      this.editError.set('El nombre necesita al menos 3 caracteres.');
      return;
    }
    if (d.ends_on && (!d.starts_on || d.ends_on < d.starts_on)) {
      this.editError.set('La fecha de fin debe ser igual o posterior al inicio.');
      return;
    }
    this.saving.set(true);
    this.editError.set('');
    try {
      await this.api.updateSpace({
        title: d.title.trim(),
        description: d.description.trim() || null,
        starts_on: d.starts_on || null,
        ends_on: d.ends_on || null,
      });
      this.haptics.fire('success');
      this.ui.flash('Datos del plan guardados');
      this.editorOpen.set(false);
    } catch (e) {
      this.editError.set(this.errorText(e));
    } finally {
      this.saving.set(false);
    }
  }

  private errorText(e: unknown): string {
    const code = e instanceof Error ? e.message : '';
    if (code === 'forbidden_role') return 'Tu rol no permite este cambio';
    if (code === 'space_locked') return 'El espacio ya cerró';
    if (code === 'invalid_dates') return 'La fecha de fin debe ser igual o posterior al inicio';
    return 'No se pudo guardar · intenta de nuevo';
  }

  private guarded(message: string): void {
    if (!this.amHost()) {
      this.ui.flash('Solo el anfitrión gestiona el espacio');
      return;
    }
    this.ui.flash(message, 2800);
  }

  /* ── navigation ───────────────────────────────────────────────────── */

  protected back(): void { void this.router.navigate(['/sala']); }
  protected goInvite(): void { void this.router.navigate(['/invitar']); }
  protected goParticipants(): void { void this.router.navigate(['/participantes']); }
  protected goClosing(): void { void this.router.navigate(['/cierre']); }

  /* ── Nuevo anuncio (el modal del póster) ──────────────────────────── */

  protected readonly composerOpen = signal(false);
  protected readonly message = signal('');
  protected readonly sending = signal(false);

  protected announce(): void {
    if (!this.amHost()) {
      this.ui.flash('Solo el anfitrión publica anuncios');
      return;
    }
    this.composerOpen.set(true);
  }

  protected closeComposer(): void {
    this.composerOpen.set(false);
    this.message.set('');
  }

  /** Reach line: the real member count, never an aspirational one. */
  protected readonly reach = computed(() =>
    this.api.connected() ? this.api.members().length : 8);

  protected async publish(): Promise<void> {
    const text = this.message().trim();
    if (!text) { this.ui.flash('Escribe el anuncio'); return; }
    if (!this.api.connected()) {
      this.ui.flash('Demostración · los anuncios viajan en un espacio real', 2800);
      this.closeComposer();
      return;
    }
    this.sending.set(true);
    try {
      await this.api.publishBroadcast(text, 'anuncio');
      this.ui.flash('Anuncio publicado');
      this.closeComposer();
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      this.ui.flash(code === 'forbidden_role' ? 'Solo el anfitrión publica anuncios'
        : code === 'space_locked' ? 'El espacio ya cerró'
          : 'No se pudo publicar el anuncio');
    } finally {
      this.sending.set(false);
    }
  }

  protected share(): void { void this.router.navigate(['/invitar']); }
}
