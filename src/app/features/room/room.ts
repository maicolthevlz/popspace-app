import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { SpaceClient, ago } from '../../core/api/space-client';
import { StudioClient } from '../../core/api/studio-client';
import { realEventText } from '../../core/api/event-text';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';
import { Live } from './live';
import { ExperienceShelf } from './experience-shelf';
import { EcosystemStore } from '../../core/api/ecosystem-store';
@Component({
  selector: 'app-room',
  imports: [ExperienceShelf, Live, Photo, PopIcon],
  templateUrl: './room.html',
  styleUrl: './room.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Room implements OnInit {
  protected readonly router$ = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);
  protected readonly studio = inject(StudioClient);
  private readonly eco = inject(EcosystemStore);
  protected readonly kitOpen = signal(false);
  /** POLISH 007: al cerrarse el espacio, la sala da paso a la despedida. */
  private readonly farewell = effect(() => {
    if (this.api.expired())
      void this.router$.navigate(['/congelado'], {
        queryParams: { code: this.api.shortCode() },
        replaceUrl: true,
      });
  });
  protected readonly title = computed(() => this.api.space()?.title ?? this.state.name());
  protected readonly cover = computed(() => {
    const p = this.studio.data().invitation_cover;
    return p && this.studio.urls()[p]
      ? this.studio.urls()[p]
      : this.state.type() === 'partido'
        ? PHOTOS.football
        : ['cumple', 'evento', 'reunion'].includes(this.state.type())
          ? PHOTOS.dinner
          : PHOTOS.cover;
  });
  protected readonly dateLine = computed(
    () =>
      this.studio.data().invitation?.dates ??
      (this.api.connected() ? 'El plan lo escriben ustedes' : '12 – 15 Jul 2025'),
  );
  protected readonly members = computed(() =>
    this.api.connected()
      ? this.api.members().map((m) => ({ name: m.display_name, online: !!m.online }))
      : ['Mariana', 'Santi', 'Vale', 'Camila', 'Juan', 'Laura', 'Andrés', 'Sofía'].map((name) => ({
          name,
          online: true,
        })),
  );
  protected readonly peopleLabel = computed(
    () => this.members().length + ' ' + (this.members().length === 1 ? 'persona' : 'personas'),
  );
  protected readonly online = computed(() => this.members().filter((m) => m.online).length);
  protected avatar(name: string): string {
    return avatarFor(name);
  }
  protected readonly photos = computed(() =>
    this.api.connected()
      ? this.studio
          .data()
          .gallery.map((p) => this.studio.urls()[p.raw_path])
          .filter(Boolean)
          .slice(0, 3)
      : [PHOTOS.groupSelfie, PHOTOS.sunset, PHOTOS.boatFriends],
  );
  protected readonly photoCount = computed(() =>
    this.api.connected() ? this.studio.data().gallery.length : 124,
  );
  protected readonly pendingChecks = computed(() =>
    this.api.connected() ? this.studio.data().checklist.filter((c) => !c.done).length : 3,
  );
  protected readonly checkTotal = computed(() =>
    this.api.connected() ? this.studio.data().checklist.length : 12,
  );
  protected readonly poll = computed(() => this.studio.live.data().poll);
  protected readonly activity = computed(() => {
    if (!this.api.connected())
      return {
        title: 'Subida a la Piedra',
        place: 'Entrada principal · El Peñol',
        time: '10:00 AM',
        active: true,
      };
    const now = this.studio.live.serverTime();
    const a =
      this.studio.currentActivity() ??
      this.studio.data().agenda.find((a) => Date.parse(a.starts_at) > now);
    return a
      ? {
          title: a.title,
          place: a.place || 'Plan del grupo',
          time: new Date(a.starts_at).toLocaleTimeString('es-CO', {
            hour: 'numeric',
            minute: '2-digit',
          }),
          active: Date.parse(a.starts_at) <= now,
        }
      : null;
  });
  protected readonly realActivity = computed(() =>
    this.api
      .events()
      .slice(0, 3)
      .map((e) => {
        const p = e.payload as Record<string, unknown>;
        return {
          text: realEventText(e.type, p as Record<string, string>),
          name: String(
            p?.['from_name'] ??
              p?.['author_name'] ??
              p?.['member_name'] ??
              p?.['display_name'] ??
              'Grupo',
          ),
          when: ago(e.created_at),
        };
      }),
  );
  protected readonly broadcastLive = computed(() =>
    this.api.connected() ? !!this.api.broadcast() : this.state.announce().live,
  );
  protected readonly announceCard = computed(() => {
    if (!this.api.connected()) return this.state.announce();
    const b = this.api.broadcast();
    return {
      title: b?.kind === 'cambio' ? 'Cambio de planes' : 'Un mensaje para el grupo',
      body: b?.message ?? '',
      by: b?.author_name ?? '',
      reads: b?.ack_count ?? 0,
      expires: b ? ago(b.created_at) : '',
      live: !!b,
    };
  });
  protected readonly readLabel = computed(() =>
    (this.api.connected() ? this.api.broadcast()?.my_ack : this.state.readAnnounce())
      ? 'Visto'
      : 'Marcar visto',
  );
  protected readonly announceReads = computed(() =>
    this.api.connected()
      ? `${this.api.broadcast()?.ack_count ?? 0} de ${this.api.broadcast()?.members_count ?? 0} lo vieron`
      : `${this.state.announce().reads + (this.state.readAnnounce() ? 1 : 0)} de 8 lo vieron`,
  );
  protected readonly shortcuts: { name: string; path: string; icon: PopIconName; sub: string }[] = [
    { name: 'Plan Vivo', path: '/plan', icon: 'calendar', sub: 'La agenda de todos' },
    { name: 'Galería', path: '/galeria', icon: 'image', sub: 'Cada mirada cuenta' },
    { name: 'Decisiones', path: '/decisiones', icon: 'vote', sub: 'Elijan juntos' },
    { name: 'Personas', path: '/personas', icon: 'users', sub: 'Tu gente, aquí' },
  ];
  /** Expansion BLOCK F: what the host chose to hide from the room (Popshot keeps its own hero). */
  protected readonly hidden = computed(() => this.eco.view()?.hidden ?? []);
  ngOnInit(): void {
    const code = this.route.snapshot.queryParamMap.get('code');
    if (code && (!this.api.connected() || code !== this.api.shortCode())) {
      void this.api.setRoom(code).then((ok) => {
        if (!ok) void this.router$.navigate(['/entrar'], { queryParams: { code } });
        else this.honourLanding();
      });
    } else if (this.api.connected()) this.honourLanding();
  }
  private honourLanding(): void {
    const purpose = this.api.pendingPurpose();
    if (!this.api.consumeLanding()) return;
    const paths: Record<string, string> = {
      fotos: '/galeria',
      voto: '/decisiones',
      agenda: '/plan',
      confirmacion: '/personas',
    };
    if (purpose && paths[purpose]) this.goModule(paths[purpose]);
  }
  protected goModule(path: string): void {
    void this.router$.navigate([path], {
      queryParams: this.api.connected() ? { code: this.api.shortCode() } : { demo: 'guatape' },
    });
  }
  protected async markRead(): Promise<void> {
    if (!this.api.connected()) {
      this.state.markRead();
      return;
    }
    try {
      await this.api.ackBroadcast();
    } catch {
      this.ui.flash('No pudimos registrar la lectura. Inténtalo de nuevo.');
    }
  }
  protected async dismissAnnounce(): Promise<void> {
    if (!this.api.connected()) {
      this.state.dismissAnnounce();
      return;
    }
    try {
      await this.api.closeBroadcast();
    } catch {
      this.ui.flash('Solo el anfitrión puede cerrar este anuncio.');
    }
  }
  protected retryConn(): void {
    void this.api.retryConnection();
  }
  protected home(): void {
    void this.router$.navigate(['/']);
  }
  protected openTimer(): void {
    this.ui.openSheet('timer');
  }
}
