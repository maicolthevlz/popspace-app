import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SpaceClient } from '../../core/api/space-client';
import { ProductMode } from '../../core/services/product-mode';
import { SpaceLibrary } from '../../core/services/space-library';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { PopIcon } from '../../core/ui/pop-icon';
@Component({
  selector: 'app-join',
  imports: [FormsModule, PopIcon, RouterLink],
  templateUrl: './join.html',
  styleUrl: './join.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Join implements OnInit {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(SpaceClient);
  protected readonly mode = inject(ProductMode);
  protected readonly state = inject(PopspaceStateService);
  private readonly library = inject(SpaceLibrary);
  protected codeInput = '';
  protected alias = this.library.alias();
  protected readonly error = signal('');
  protected readonly busy = signal(false);
  protected readonly title = signal('');
  private inviteToken = '';
  async ngOnInit(): Promise<void> {
    this.codeInput = this.route.snapshot.queryParamMap.get('code') ?? '';
    this.inviteToken = this.route.snapshot.queryParamMap.get('inv') ?? '';
    if (this.mode.demo()) {
      this.alias = 'Mariana';
      this.title.set('Viaje a Guatapé');
      return;
    }
    if (this.inviteToken) {
      try {
        const r = await this.api.resolveLink(this.inviteToken);
        this.title.set(r.title);
        if (!r.usable)
          this.error.set(
            'Esta invitación ya no está disponible. Pide un nuevo enlace al anfitrión.',
          );
      } catch {
        this.error.set('No pudimos comprobar la invitación. Puedes intentarlo de nuevo.');
      }
    }
  }
  protected home(): void {
    void this.router.navigate(['/']);
  }
  protected async join(): Promise<void> {
    if (this.busy()) return;
    this.error.set('');
    if (this.mode.demo()) {
      this.state.guest.set(this.alias.trim() || 'Mariana');
      await this.router.navigate(['/sala'], { queryParams: { demo: 'guatape' } });
      return;
    }
    if (!this.codeInput.trim()) {
      this.error.set('Pega una invitación o escribe el código del espacio.');
      return;
    }
    if (!this.alias.trim()) {
      this.error.set('Escribe cómo quieres aparecer en el grupo.');
      return;
    }
    this.busy.set(true);
    try {
      let code = this.codeInput.trim().toUpperCase(),
        invite = this.inviteToken;
      if (/^https?:\/\//i.test(this.codeInput.trim())) {
        const url = new URL(this.codeInput.trim());
        if (url.origin !== location.origin) throw new Error('wrong_origin');
        const token = url.searchParams.get('t');
        if (token) {
          const r = await this.api.resolveLink(token);
          if (!r.usable || !r.joinable) throw new Error('invitation');
          code = r.short_code;
          invite = token;
        } else {
          code = (url.searchParams.get('code') ?? '').toUpperCase();
          invite = url.searchParams.get('inv') ?? '';
        }
      }
      if (!/^[A-Z0-9-]{3,20}$/.test(code)) throw new Error('invalid_code');
      const saved = localStorage.getItem('popspace.tok.' + code);
      if (!saved || !(await this.api.setRoom(code)))
        await this.api.join(code, this.alias.trim(), invite);
      this.library.setAlias(this.api.me()?.display_name ?? this.alias.trim());
      localStorage.removeItem('popspace.pendingCode');
      localStorage.removeItem('popspace.pendingInvite');
      await this.router.navigate(['/sala'], { queryParams: { code } });
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      this.error.set(
        msg.includes('space_locked')
          ? 'Este espacio ya terminó. Pide al anfitrión los recuerdos.'
          : msg === 'invitation_missing'
            ? 'Este espacio es solo con invitación. Pide el enlace al anfitrión.'
            : msg === 'invitation_expired'
              ? 'Esta invitación caducó. Pide un enlace nuevo al anfitrión.'
              : msg.includes('invitation')
                ? 'Esta invitación ya no es válida. Pide un nuevo enlace al anfitrión.'
                : msg === 'wrong_origin'
                  ? 'Este enlace pertenece a otra instalación de Popspace. Ábrelo directamente en su dirección original.'
                  : msg === 'invalid_code'
                    ? 'Revisa el código o pega el enlace completo de invitación.'
                    : 'No pudimos entrar. Revisa el código y la conexión.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
