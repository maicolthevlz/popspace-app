/**
 * CREADO / QR — port of the prototype CREADO section: ticket with QR sweep,
 * perforation, short code, copy/share, dark invitation card.
 * FASE A: when a real space was just created (`?code=`), every painted value
 * is server truth — code, expiry stamp, join URL and a REAL scannable QR.
 */

import { ChangeDetectionStrategy, Component, computed, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { Haptics } from '../../core/design/haptics';
import { StudioClient } from '../../core/api/studio-client';
import { Qr } from '../../core/ui/qr';
import { PopIcon } from '../../core/ui/pop-icon';
import { Photo } from '../../core/ui/photo';
import { PHOTOS, avatarFor } from '../../core/photos';

@Component({
  selector: 'app-created',
  imports: [Qr, PopIcon, Photo],
  templateUrl: './created.html',
  styleUrl: './created.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Created implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  private readonly haptics = inject(Haptics);
  protected readonly api = inject(SpaceClient);
  protected readonly studio = inject(StudioClient);

  protected readonly isReal = computed(() => this.api.connected());

  protected readonly title = computed(() => this.api.space()?.title ?? this.state.name());
  protected readonly cover = computed(() => {
    const custom = this.studio.data().invitation_cover;
    return custom && this.studio.urls()[custom]
      ? this.studio.urls()[custom]
      : this.state.type() === 'partido'
        ? PHOTOS.football
        : ['cumple', 'evento', 'reunion'].includes(this.state.type())
          ? PHOTOS.dinner
          : PHOTOS.cover;
  });
  protected readonly attendees = computed(() =>
    this.isReal()
      ? this.api
          .members()
          .slice(0, 4)
          .map((m) => m.display_name)
      : this.faces,
  );
  protected qrStudio(): void {
    void this.router.navigate(['/qr'], {
      queryParams: this.isReal() ? { code: this.api.shortCode() } : { demo: 'guatape' },
    });
  }
  protected customize(): void {
    void this.router.navigate(['/invitar'], {
      queryParams: this.isReal() ? { code: this.api.shortCode() } : {},
    });
  }
  protected readonly faces = ['Mariana', 'Santi', 'Vale', 'Camila'];
  protected avatar(name: string): string {
    return avatarFor(name);
  }

  /** El anfitrión real del espacio, o el alias que escribió al crearlo. */
  protected readonly hostName = computed(() => {
    if (this.isReal()) {
      const host = this.api.members().find((m) => m.role === 'host');
      if (host) return host.display_name;
    }
    // Sin espacio real el reparto entero es de demostración y así se declara
    // en el resto de la app: aquí también lo encabeza Mariana.
    return this.state.guest().trim() || 'Mariana';
  });

  protected readonly hostPhoto = computed(() => avatarFor(this.hostName()));

  /** La cinta naranja del póster: fechas reales cuando el espacio existe. */
  protected readonly dateRibbon = computed(
    () =>
      this.studio.data().invitation?.dates ??
      (this.isReal() ? 'Fechas por confirmar' : '12 – 15 JUL 2025'),
  );

  protected readonly peopleLine = computed(() => {
    const n = this.isReal() ? this.api.members().length : 8;
    return `${n} ${n === 1 ? 'persona' : 'personas'}`;
  });

  protected readonly rest = computed(() => {
    const n = this.isReal() ? this.api.members().length : 8;
    return Math.max(0, n - this.faces.length);
  });

  protected saveQr(): void {
    this.studio.qr(this.joinUrl());
  }

  ngOnInit(): void {
    const code = this.route.snapshot.queryParamMap.get('code');
    if (code && (!this.api.connected() || code !== this.api.shortCode())) {
      void this.api.setRoom(code); // restores identity on reload (token in localStorage)
    }
  }

  protected goRoom(): void {
    this.state.live.set(false);
    if (this.api.connected()) {
      void this.router.navigate(['/sala'], { queryParams: { code: this.api.shortCode() } });
    } else {
      void this.router.navigate(['/sala']);
    }
  }

  protected goJoinFlow(): void {
    void this.router.navigate(['/entrar'], {
      queryParams: this.api.connected() ? { code: this.api.shortCode() } : {},
    });
  }

  protected async copyLink(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.joinUrl());
      this.state.markCopied();
      this.haptics.fire('success');
    } catch {
      // clipboard may be blocked in some webviews — the URL stays on screen
      this.ui.flash('El portapapeles está bloqueado · el enlace está en pantalla');
    }
  }

  protected async shareLink(): Promise<void> {
    const url = this.joinUrl();
    const nav = navigator as Navigator & { share?: (data: { url: string }) => Promise<void> };
    if (!nav.share) {
      await this.copyLink();
      return;
    }
    try {
      await nav.share({ url });
    } catch {
      /* cancelled share is fine */
    }
  }

  protected readonly joinUrl = computed(() =>
    this.api.connected()
      ? this.api.joinUrl()
      : new URL('/sala?demo=guatape', window.location.origin).href,
  );

  /** Cuerpo honesto de la invitación (real: alias del anfitrión; demo: elenco). */
  protected readonly invBody = computed(() => {
    const who = this.state.guest().trim();
    const role = who || this.hostName();
    return `${role} te invitó a su Popspace.`;
  });

  /** WHATSAPP real: wa.me funciona sin backend ni teléfono conocido. */
  protected shareWhatsApp(): void {
    const text = 'Estamos en un Popspace · entra aquí: ' + this.joinUrl();
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }
}
