import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SpaceClient } from '../../core/api/space-client';
import { SpaceLibrary, type SavedSpace } from '../../core/services/space-library';
import { DemoSession } from '../../core/services/demo-session';
import { spaceArtwork } from '../../core/services/product-mode';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';
import { PHOTOS } from '../../core/photos';
import { ThemeService, type ThemePref } from '../../core/design/theme';
import { Haptics } from '../../core/design/haptics';
@Component({
  selector: 'app-home',
  imports: [FormsModule, Photo, PopIcon],
  templateUrl: './home.html',
  styleUrl: './home.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Home implements OnInit {
  private readonly router = inject(Router);
  protected readonly library = inject(SpaceLibrary);
  private readonly demo = inject(DemoSession);
  private readonly api = inject(SpaceClient);
  protected readonly theme = inject(ThemeService);
  private readonly haptics = inject(Haptics);
  protected readonly themeOptions: { value: ThemePref; label: string; icon: PopIconName }[] = [
    { value: 'light', label: 'Claro', icon: 'sun' },
    { value: 'dark', label: 'Oscuro', icon: 'moon' },
    { value: 'system', label: 'Sistema', icon: 'device' },
  ];
  protected readonly filter = signal<'activos' | 'recuerdos'>('activos');
  protected readonly opening = signal('');
  protected readonly message = signal('');
  protected readonly profileOpen = signal(false);
  protected alias = this.library.alias();
  protected readonly demoPhoto = PHOTOS.cover;
  protected readonly removing = signal('');
  protected readonly cards = computed(() =>
    this.library.spaces().filter((s) => this.isPast(s) === (this.filter() === 'recuerdos')),
  );
  protected readonly greeting = computed(() =>
    this.library.alias() ? 'Hola, ' + this.library.alias().split(' ')[0] : 'Hola, qué bueno verte',
  );
  ngOnInit(): void {
    void this.library.refresh();
  }
  protected isPast(s: SavedSpace): boolean {
    return (
      s.status !== 'activa' || Date.parse(s.expiresAt) <= Date.now() || s.access === 'unavailable'
    );
  }
  protected cover(s: SavedSpace): string {
    return spaceArtwork(s.title);
  }
  protected expiry(s: SavedSpace): string {
    if (s.access === 'unavailable') return 'Acceso no disponible';
    if (s.access === 'offline') return 'Sin conexión · vuelve a intentarlo';
    if (this.isPast(s)) return s.status === 'congelada' ? 'Solo lectura' : 'El plan terminó';
    const h = Math.max(0, Math.ceil((Date.parse(s.expiresAt) - Date.now()) / 3600000));
    return h >= 24 ? 'Quedan ' + Math.floor(h / 24) + ' días' : 'Quedan ' + h + ' horas';
  }
  protected async open(s: SavedSpace): Promise<void> {
    this.opening.set(s.code);
    this.message.set('');
    this.demo.exit();
    const ok = await this.api.setRoom(s.code);
    this.opening.set('');
    if (!ok) {
      this.message.set(
        'No pudimos abrir este espacio. Revisa la conexión o pide una nueva invitación.',
      );
      void this.library.refresh();
      return;
    }
    this.library.touch(s.code);
    const space = this.api.space();
    const closed =
      space?.status === 'congelada' || (!!space && Date.parse(space.expires_at) <= Date.now());
    await this.router.navigate([closed ? '/congelado' : '/sala'], {
      queryParams: { code: s.code },
    });
  }
  protected create(): void {
    void this.router.navigate(['/crear']);
  }
  protected scan(): void {
    void this.router.navigate(['/escanear']);
  }
  protected join(): void {
    void this.router.navigate(['/entrar']);
  }
  protected explore(): void {
    void this.router.navigate(['/sala'], { queryParams: { demo: 'guatape' } });
  }
  protected qr(): void {
    void this.router.navigate(['/qr']);
  }
  protected invite(token: string): void {
    void this.router.navigate(['/enlace'], { queryParams: { t: token } });
  }
  protected forget(code: string): void {
    if (this.api.shortCode() === code) this.api.leave();
    this.library.forget(code);
    this.removing.set('');
  }
  protected pickTheme(pref: ThemePref): void {
    if (this.theme.pref() === pref) return;
    this.theme.set(pref);
    this.haptics.fire('select');
  }
  protected saveProfile(): void {
    this.library.setAlias(this.alias.slice(0, 40));
    this.profileOpen.set(false);
  }
}
