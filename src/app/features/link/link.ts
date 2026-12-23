/**
 * POPLINK — landing for a purpose-carrying link (§15.4).
 *
 * One public route resolves every purpose: the SERVER says which space the
 * link belongs to, what it is for, and whether it still works. Nothing is
 * guessed here — when a link is revoked, spent or the space already closed,
 * this screen repeats the server's own sentence instead of inventing one.
 *
 * Visual family: the dark `/entrar` screen (same tokens, same type scale) —
 * a link lands you in the same world you are about to enter.
 */

import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SpaceLibrary } from '../../core/services/space-library';
import { PURPOSE_COPY, SpaceClient, expiryLabel } from '../../core/api/space-client';
import { LinkResolvedDto } from '../../core/api/dto';
import { PALETTES } from '../../core/palettes';
import { PopIcon } from '../../core/ui/pop-icon';

@Component({
  selector: 'app-link',
  imports: [PopIcon],
  templateUrl: './link.html',
  styleUrl: './link.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Link implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(SpaceClient);
  private readonly library = inject(SpaceLibrary);

  protected readonly loading = signal(true);
  protected readonly link = signal<LinkResolvedDto | null>(null);
  /** Set only when the token itself is unknown/malformed — nothing to show. */
  protected readonly dead = signal('');

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('t') ?? '';
    if (!token) {
      this.dead.set('ESTE ENLACE ESTÁ INCOMPLETO');
      this.loading.set(false);
      return;
    }
    try {
      const link=await this.api.resolveLink(token);this.link.set(link);
      if(link.usable&&link.joinable)this.library.receive({token,code:link.short_code,title:link.title,kind:link.kind,at:Date.now()});
      else this.library.dismissInvite(token);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      this.dead.set(code === 'link_not_found'
        ? 'ESTE ENLACE NO EXISTE'
        : code === 'slow_down'
          ? 'DEMASIADOS INTENTOS · ESPERA UNOS SEGUNDOS'
          : 'NO SE PUDO ABRIR EL ENLACE');
    } finally {
      this.loading.set(false);
    }
  }

  /* ── projections ──────────────────────────────────────────────────────── */

  protected accent(): string {
    const type = this.link()?.type as keyof typeof PALETTES | undefined;
    return type && PALETTES[type] ? PALETTES[type].a : '#FF4A17';
  }

  protected purposeTag(): string {
    const l = this.link();
    return l ? PURPOSE_COPY[l.kind].tag : '';
  }

  protected purposeLine(): string {
    const l = this.link();
    if (!l) return '';
    // A host-written label beats the generic sentence: it is what they meant.
    return l.label?.trim() || PURPOSE_COPY[l.kind].line;
  }

  protected expiry(): string {
    const l = this.link();
    return l ? expiryLabel(l.expires_at) : '';
  }

  /** The link's own expiry, only when it ends before the space does. */
  protected linkExpiry(): string {
    const l = this.link();
    if (!l?.link_expires_at) return '';
    if (new Date(l.link_expires_at).getTime() >= new Date(l.expires_at).getTime() - 60_000)
      return '';
    return expiryLabel(l.link_expires_at);
  }

  protected ctaLabel(): string {
    const l = this.link();
    if (!l) return '';
    return 'Entrar sin cuenta';
  }

  /* ── actions ──────────────────────────────────────────────────────────── */

  /**
   * Hand the token to the flow that owns it. `/entrar` already knows how to
   * redeem an invitation and ask for an alias; a display link goes to POPLIVE,
   * which authenticates without ever becoming a member.
   */
  protected go(): void {
    const l = this.link();
    const token = this.route.snapshot.queryParamMap.get('t') ?? '';
    // A display link has no redeeming route yet: the template explains it.
    if (!l?.usable || !token || !l.joinable) return;
    localStorage.setItem('popspace.pendingCode', l.short_code);
    localStorage.setItem('popspace.pendingInvite', token);
    void this.router.navigate(['/entrar'], { queryParams: { code: l.short_code, inv: token } });
  }

  protected home(): void {
    void this.router.navigate(['/']);
  }
}
