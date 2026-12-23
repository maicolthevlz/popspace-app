/** POPLIVE — Encuestas, reacciones, fotos y marcador del espacio. */

import { ChangeDetectionStrategy, Component, computed, inject, signal, DestroyRef } from '@angular/core';
import { ExperienceClient } from '../../core/api/experience-client';
import { ExperienceTools } from '../../core/ui/experience-tools';
import { Router } from '@angular/router';

import { SpaceClient, ago } from '../../core/api/space-client';
import { Haptics } from '../../core/design/haptics';
import { DEFAULT_EVENT_ICON, EVENT_ICONS, realEventText } from '../../core/api/event-text';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';
import { Qr } from '../../core/ui/qr';

interface PollOption { icon: PopIconName; label: string; pct: number }

/** La encuesta del póster. Declarada como muestra — no hay contrato aún. */
const DEMO_POLL: PollOption[] = [
  { icon: 'boat', label: 'Kayak en la represa', pct: 42 },
  { icon: 'camera', label: 'Subir al Peñol', pct: 31 },
  { icon: 'meal', label: 'Comer en el pueblo', pct: 20 },
  { icon: 'eye', label: 'Recorrer en lancha', pct: 7 },
];

const DEMO_BOARD = [
  { name: 'Valentina', pts: 320 },
  { name: 'Santiago', pts: 290 },
  { name: 'Mariana', pts: 260 },
];

const TABS = [
  { key: 'live', label: 'Poplive', icon: 'live' },
  { key: 'momentos', label: 'Momentos', icon: 'image' },
  { key: 'gente', label: 'Participantes', icon: 'users' },
  { key: 'ajustes', label: 'Ajustes', icon: 'sliders' },
] as const satisfies readonly { key: string; label: string; icon: PopIconName }[];

@Component({
  selector: 'app-poplive',
  imports: [ExperienceTools, Photo, PopIcon, Qr],
  templateUrl: './poplive.html',
  styleUrl: './poplive.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopLive {
  protected readonly live = inject(ExperienceClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);
  private readonly haptics = inject(Haptics);

  protected readonly hero = PHOTOS.groupBacks;
  protected readonly tabs = TABS;
  protected readonly tab = signal<string>('live');
  protected readonly poll = computed(() => {
    const poll = this.live.data().poll;
    if (!this.api.connected()) return DEMO_POLL;
    return poll ? poll.options.map((label, i) => ({label, icon: DEMO_POLL[i % 4].icon, pct: poll.total ? Math.round(poll.counts[i] / poll.total * 100) : 0})) : [];
  });
  protected readonly board = computed(() => this.api.connected() ? this.live.board().slice(0, 3) : DEMO_BOARD);

  /** Conectados AHORA: presencia real del WebSocket, no un número bonito. */
  protected readonly connected = computed(() =>
    this.api.connected() ? this.api.members().filter(m => m.online).length : 38);

  protected readonly total = computed(() =>
    this.api.connected() ? this.api.members().length : 38);

  protected readonly joinUrl = computed(() =>
    this.api.connected() ? this.api.joinUrl() : null);

  protected readonly shortCode = computed(() =>
    this.api.connected() ? this.api.shortCode() : 'GTP-4K9');

  /** El muro del público: fotos reales del espacio cuando las haya. */
  constructor() {
    void this.live.loadWall();
    const timer = setInterval(() => void this.live.loadWall(), 5000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  protected readonly displayMode = signal(false);
  protected readonly wall = computed(() => this.api.connected() ? this.live.wall() : PHOTOS.recap.concat(PHOTOS.recap).slice(0, 6));
  protected async vote(i: number): Promise<void> {
    const poll = this.live.data().poll;
    if (poll) await this.live.act('/vote', {poll_id: poll.id, option: i});
  }
  protected reaction(emoji: string): void {
    this.haptics.fire('tap');
    void this.live.act('/reaction', {emoji});
  }
  protected screen(): void { this.displayMode.update(v => !v); }

  protected readonly wallEmpty = computed(() => this.api.connected() && this.wall().length === 0);

  /** Los hechos del espacio, con lenguaje humano. */
  protected readonly feed = computed(() =>
    this.api.events().slice(0, 8).map(e => {
      const p = (e.payload ?? {}) as Record<string, string>;
      return {
        icon: EVENT_ICONS[e.type] ?? DEFAULT_EVENT_ICON,
        text: realEventText(e.type, p),
        when: ago(e.created_at),
      };
    }));

  protected readonly faces = computed(() => {
    const names = this.api.connected()
      ? this.api.members().map(m => m.display_name)
      : ['Mariana', 'Santi', 'Vale', 'Camila', 'Juan'];
    return names.slice(0, 5).map(n => ({ name: n, photo: avatarFor(n) }));
  });

  protected readonly subtitle = computed(() =>
    this.api.connected()
      ? `${this.connected()} conectados de ${this.total()}`
      : '38 conectados');

  protected avatar(name: string): string { return avatarFor(name); }

  /* ── acciones ─────────────────────────────────────────────────────── */

  protected pickTab(key: string): void {
    this.tab.set(key);
    if (key === 'momentos') void this.router.navigate(['/memories']);
    if (key === 'gente') void this.router.navigate(['/personas']);
    if (key === 'ajustes') void this.router.navigate(['/anfitrion']);
  }

  /** La encuesta de tres o más opciones todavía no tiene contrato. */
  protected openPoll(): void {
    if (this.live.data().poll && !this.live.data().poll?.closed) document.getElementById('live-poll')?.scrollIntoView({behavior: 'smooth'});
    else if (this.api.isHost() || !this.api.connected()) this.live.open('poll');
    else this.ui.flash('Le toca al anfitrión abrir la próxima encuesta');
  }
  protected sendPhoto(): void { void this.router.navigate(['/popshot']); }
  protected joinQuiz(): void { void this.router.navigate(['/popplay']); }
  protected react(): void { document.getElementById('live-reactions')?.scrollIntoView({behavior: 'smooth'}); }

  protected share(): void { void this.router.navigate(['/invitar']); }
  protected back(): void { void this.router.navigate(['/sala']); }
}
