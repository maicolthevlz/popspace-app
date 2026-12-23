import { ChangeDetectionStrategy, Component, inject, signal, OnInit } from '@angular/core';
import { qrSvg } from '../../core/util/qr-render';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import QRCode from 'qrcode/lib/core/qrcode';
import { SpaceClient } from '../../core/api/space-client';
import type { LinkKind } from '../../core/api/dto';
import { SpaceLibrary } from '../../core/services/space-library';
import { ProductMode } from '../../core/services/product-mode';
import { StudioClient } from '../../core/api/studio-client';
import { PopIcon } from '../../core/ui/pop-icon';
import { Qr } from '../../core/ui/qr';
@Component({
  selector: 'app-qr-studio',
  imports: [FormsModule, PopIcon, Qr],
  templateUrl: './qr-studio.html',
  styleUrl: './qr-studio.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class QrStudio implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly api = inject(SpaceClient);
  protected readonly library = inject(SpaceLibrary);
  protected readonly mode = inject(ProductMode);
  private readonly studio = inject(StudioClient);
  protected tab: 'espacio' | 'enlace' | 'texto' = 'enlace';
  protected text = '';
  protected label = 'Mi próximo plan';
  protected code = '';
  protected kind: LinkKind = 'entrada';
  protected readonly kinds: { id: LinkKind; label: string }[] = [
    { id: 'entrada', label: 'Entrar al espacio' },
    { id: 'fotos', label: 'Compartir fotos' },
    { id: 'voto', label: 'Votar una decisión' },
    { id: 'agenda', label: 'Ver la agenda' },
    { id: 'confirmacion', label: 'Confirmar llegada' },
  ];
  protected readonly payload = signal('');
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly copied = signal(false);
  protected readonly savedLabel = signal('');
  ngOnInit(): void {
    this.code = this.route.snapshot.queryParamMap.get('code') ?? this.api.shortCode() ?? '';
    if (this.code || this.mode.demo()) this.tab = 'espacio';
    else if (this.library.spaces().length) this.code = this.library.spaces()[0].code;
  }
  protected change(tab: 'espacio' | 'enlace' | 'texto'): void {
    this.tab = tab;
    this.payload.set('');
    this.error.set('');
  }
  protected back(): void {
    void this.router.navigate(['/']);
  }
  protected async generate(): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    this.payload.set('');
    this.copied.set(false);
    this.busy.set(true);
    try {
      let value = this.text.trim();
      if (this.tab === 'espacio') {
        if (this.mode.demo()) {
          value = location.origin + '/sala?demo=guatape';
        } else {
          if (!this.code) throw new Error('Elige un espacio o crea uno primero.');
          if (!this.api.connected() || this.api.shortCode() !== this.code) {
            if (!(await this.api.setRoom(this.code)))
              throw new Error('No pudimos abrir el espacio. Revisa tu acceso y la conexión.');
          }
          if (!this.api.isHost())
            throw new Error('Pide al anfitrión que genere el QR de acceso a este espacio.');
          await this.api.createInvite(this.kind, false);
          value = this.api.lastLink()?.url ?? '';
        }
      } else if (this.tab === 'enlace') {
        if (!value) throw new Error('Pega el enlace que quieres compartir.');
        let url: URL;
        try {
          url = new URL(value);
        } catch {
          throw new Error('Escribe un enlace completo que empiece con https:// o http://.');
        }
        if (!['https:', 'http:'].includes(url.protocol))
          throw new Error('Usa un enlace http:// o https://.');
        value = url.href;
      }
      if (!value) throw new Error('Escribe el texto que quieres convertir en QR.');
      if (new TextEncoder().encode(value).length > 800)
        throw new Error('El contenido es demasiado largo. Usa hasta 800 bytes de texto.');
      QRCode.create(value, { errorCorrectionLevel: 'H' });
      this.savedLabel.set(this.label.trim() || 'Mi QR');
      this.payload.set(value);
    } catch (e) {
      this.error.set(
        e instanceof Error ? e.message : 'No pudimos crear el QR. Inténtalo de nuevo.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  protected download(format: 'png' | 'svg'): void {
    const value = this.payload();
    if (!value) return;
    if (format === 'png') {
      this.studio.qr(value);
      return;
    }
    const svg = qrSvg(value);
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    this.studio.save(url, 'popspace-qr.svg');
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.payload());
      this.copied.set(true);
    } catch {
      this.error.set(
        'El navegador bloqueó el portapapeles. Puedes seleccionar el contenido que aparece debajo.',
      );
    }
  }
  protected async share(): Promise<void> {
    if (!navigator.share) {
      await this.copy();
      return;
    }
    try {
      await navigator.share({ title: this.savedLabel(), text: this.payload() });
    } catch {
      /* Dismissing the native share sheet is not an error. */
    }
  }
}
