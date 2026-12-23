import { StudioClient } from '../../core/api/studio-client';
import { FormsModule } from '@angular/forms';
/**
 * PEOPLE & PRESENCE — reconstruction of the nov-2026 reference poster.
 *
 * The poster's claim is "sabe quién está contigo en cada momento": one list,
 * split by the three truths of presence — already there, on the way, not out
 * yet — each with its own dot colour, count badge and status line.
 *
 * With a real space connected the only states the server actually knows are
 * membership, WS presence and check-in, so rows map to those and travel states
 * are not invented. Without a space the poster's cast is shown and labelled as
 * demo.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { SpaceClient, ago } from '../../core/api/space-client';
import { DEFAULT_EVENT_ICON, EVENT_ICONS, realEventText } from '../../core/api/event-text';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Cover } from '../../core/ui/cover';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';
import { type ChatRow, type OutboxMessage, threadChat } from '../../core/util/chat-thread';
import { newClientId } from '../../core/util/client-id';

export type PresenceKey = 'aqui' | 'camino' | 'por_unirse';

interface PersonRow {
  name: string;
  photo: string;
  role: 'Anfitrión' | 'Coanfitrión' | 'Invitado';
  status: string;
  icon: PopIconName | '';
  presence: PresenceKey;
  memberId?: string;
  isMe?: boolean;
}

interface PresenceGroup {
  key: PresenceKey;
  label: string;
  dot: string;
  rows: PersonRow[];
}

const TABS = [
  { key: 'resumen', label: 'Resumen', icon: 'list' },
  { key: 'personas', label: 'Personas', icon: 'users' },
  { key: 'chat', label: 'Chat', icon: 'chat' },
  { key: 'actividad', label: 'Actividad', icon: 'bell' },
] as const satisfies readonly { key: string; label: string; icon: PopIconName }[];

/** The reference cast, used only when no real space is connected. */
const DEMO_ROWS: PersonRow[] = [
  {
    name: 'Mariana',
    photo: avatarFor('Mariana'),
    role: 'Anfitrión',
    status: 'En Guatapé ahora',
    icon: '',
    presence: 'aqui',
  },
  {
    name: 'Santi',
    photo: avatarFor('Santi'),
    role: 'Invitado',
    status: 'En Guatapé ahora',
    icon: '',
    presence: 'aqui',
  },
  {
    name: 'Vale',
    photo: avatarFor('Vale'),
    role: 'Invitado',
    status: 'En Guatapé ahora',
    icon: '',
    presence: 'aqui',
  },
  {
    name: 'Camila',
    photo: avatarFor('Camila'),
    role: 'Invitado',
    status: 'En Guatapé ahora',
    icon: '',
    presence: 'aqui',
  },
  {
    name: 'Juan',
    photo: avatarFor('Juan'),
    role: 'Invitado',
    status: 'En ruta · Llega 2:15 PM',
    icon: 'car',
    presence: 'camino',
  },
  {
    name: 'Laura',
    photo: avatarFor('Laura'),
    role: 'Invitado',
    status: 'Vuelo en camino · Llega 3:40 PM',
    icon: 'plane',
    presence: 'camino',
  },
  {
    name: 'Andrés',
    photo: avatarFor('Andrés'),
    role: 'Invitado',
    status: 'Aún no ha salido',
    icon: '',
    presence: 'por_unirse',
  },
  {
    name: 'Sofía',
    photo: avatarFor('Sofía'),
    role: 'Invitado',
    status: 'Se une el 13 Jul',
    icon: '',
    presence: 'por_unirse',
  },
];

const GROUP_META: { key: PresenceKey; label: string; dot: string }[] = [
  { key: 'aqui', label: 'En el evento', dot: 'var(--yes)' },
  { key: 'camino', label: 'En camino', dot: 'var(--warn)' },
  { key: 'por_unirse', label: 'Por unirse', dot: 'rgb(var(--ink-rgb) / .3)' },
];

@Component({
  selector: 'app-people',
  imports: [FormsModule, Cover, Photo, PopIcon],
  templateUrl: './people.html',
  styleUrl: './people.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class People {
  protected readonly studio = inject(StudioClient);
  protected message = '';
  /** BLOCK 006: mensajes propios que aún no confirma el servidor. */
  private readonly outbox = signal<OutboxMessage[]>([]);
  protected readonly chatRows = computed(() =>
    threadChat(
      this.studio.data().chat,
      this.outbox(),
      this.api.me()?.id,
      this.api.me()?.display_name,
    ),
  );
  protected travelNote = '';
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly tabs = TABS;
  protected readonly tab = signal<string>('personas');
  protected readonly cover = PHOTOS.cover;

  protected readonly subtitle = computed(() => {
    const n = this.rows().length;
    const people = `${n} ${n === 1 ? 'persona' : 'personas'}`;
    return this.api.connected()
      ? `${this.state.countdownShort()} restantes · ${people}`
      : `12 - 15 Jul 2025 · ${people}`;
  });

  /* ── rows: server truth, or the poster's cast ─────────────────────── */

  private readonly rows = computed<PersonRow[]>(() => {
    if (!this.api.connected()) return DEMO_ROWS;
    const me = this.api.me();
    return this.api.members().map((m) => {
      // Three honest states from what the server really knows: arrived
      // (check-in), connected right now (WS presence), or neither.
      const declared = this.studio.data().presence.find((p) => p.author_id === m.id);
      const presence: PresenceKey = declared?.status ?? (m.checkin_at ? 'aqui' : 'por_unirse');
      const status =
        declared?.note ||
        (presence === 'aqui'
          ? 'En el evento ahora'
          : presence === 'camino'
            ? 'En ruta hacia el plan'
            : 'Aún no ha salido');
      return {
        name: m.display_name,
        photo: avatarFor(m.display_name),
        role: m.role === 'host' ? 'Anfitrión' : m.role === 'cohost' ? 'Coanfitrión' : 'Invitado',
        status,
        icon: '',
        presence,
        memberId: m.id,
        isMe: m.id === me?.id,
      } as PersonRow;
    });
  });

  protected readonly groups = computed<PresenceGroup[]>(() =>
    GROUP_META.map((g) => ({ ...g, rows: this.rows().filter((r) => r.presence === g.key) })).filter(
      (g) => g.rows.length > 0,
    ),
  );

  protected readonly total = computed(() => this.rows().length);

  protected readonly firstFive = computed(() => this.rows().slice(0, 5));
  protected readonly rest = computed(() => Math.max(0, this.rows().length - 5));

  /**
   * The attendance ring, drawn as a conic gradient from the real group counts —
   * no chart library for three numbers.
   */
  protected readonly donut = computed(() => {
    const rows = this.rows();
    const n = rows.length || 1;
    let at = 0;
    const slices = GROUP_META.map((g) => {
      const share = rows.filter((r) => r.presence === g.key).length / n;
      const from = at * 360;
      at += share;
      return `${g.dot} ${from}deg ${at * 360}deg`;
    });
    return `conic-gradient(${slices.join(', ')})`;
  });

  protected readonly attendanceNote = computed(() => {
    const here = this.rows().filter((r) => r.presence === 'aqui').length;
    const n = this.rows().length;
    if (n === 0) return '';
    if (here === n) return '¡Equipo completo! 🎉';
    if (here >= n - 2) return 'Team completo casi listo 🎉';
    return 'El grupo se va juntando';
  });

  /* ── actions ──────────────────────────────────────────────────────── */

  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected pickTab(key: string): void {
    this.tab.set(key);
  }

  /* ── Resumen ──────────────────────────────────────────────────────── */

  /** What the space actually knows about itself right now. */
  protected readonly summary = computed(() => {
    const rows = this.rows();
    const here = rows.filter((r) => r.presence === 'aqui').length;
    return [
      { icon: 'users', label: 'En el espacio', value: `${rows.length}`, tint: 'var(--glow)' },
      { icon: 'pin', label: 'Ya llegaron', value: `${here}`, tint: 'var(--yes-soft)' },
      {
        icon: 'crown',
        label: 'Anfitriones',
        value: `${rows.filter((r) => r.role !== 'Invitado').length}`,
        tint: 'var(--where-soft)',
      },
      {
        icon: 'clock',
        label: 'Tiempo restante',
        value: this.state.countdownShort(),
        tint: 'var(--flag-soft)',
      },
    ] as { icon: PopIconName; label: string; value: string; tint: string }[];
  });

  /* ── Actividad: el log de eventos REAL del espacio ────────────────── */

  protected readonly activity = computed(() =>
    this.api.events().map((e) => {
      const p = (e.payload ?? {}) as Record<string, string>;
      return {
        icon: EVENT_ICONS[e.type] ?? DEFAULT_EVENT_ICON,
        text: realEventText(e.type, p),
        when: ago(e.created_at),
      };
    }),
  );

  protected rowMenu(): void {
    if (!this.api.connected()) {
      this.ui.flash('Demostración · la gestión vive en un espacio real');
      return;
    }
    this.ui.openSheet('people');
  }

  protected invite(): void {
    void this.router.navigate(['/invitar']);
  }

  /** Mensaje con su acción de quitar abierta (uno a la vez). */
  protected readonly chatFocus = signal('');
  protected canRemove(row: ChatRow): boolean {
    return row.state === 'sent' && (row.mine || this.api.isHost());
  }
  protected toggleChat(row: ChatRow): void {
    if (!this.canRemove(row)) return;
    this.chatFocus.update((key) => (key === row.key ? '' : row.key));
  }
  protected async removeChat(row: ChatRow): Promise<void> {
    if (await this.studio.live.removeChat(row.key)) {
      this.chatFocus.set('');
      this.ui.flash(row.mine ? 'Quitaste tu mensaje' : 'Mensaje quitado del chat');
    }
  }

  protected send(): void {
    const text = this.message.trim();
    if (!text) return;
    if (!this.api.connected()) {
      this.ui.flash('Entra a un espacio para participar');
      return;
    }
    const entry: OutboxMessage = {
      clientId: newClientId(),
      text,
      createdAt: new Date().toISOString(),
      state: 'sending',
    };
    this.outbox.update((list) => [...list, entry]);
    this.message = '';
    void this.deliver(entry.clientId);
  }

  /** Reintenta con el mismo identificador: el servidor no lo guarda dos veces. */
  protected retry(row: ChatRow): void {
    void this.deliver(row.clientId);
  }

  protected discard(row: ChatRow): void {
    this.outbox.update((list) => list.filter((m) => m.clientId !== row.clientId));
  }

  private async deliver(clientId: string): Promise<void> {
    const entry = this.outbox().find((m) => m.clientId === clientId);
    if (!entry) return;
    this.setState(clientId, 'sending');
    const ok = await this.studio.live.sendChat(entry.text, clientId);
    if (ok) this.discard({ clientId } as ChatRow);
    else this.setState(clientId, 'failed');
  }

  private setState(clientId: string, state: OutboxMessage['state']): void {
    this.outbox.update((list) => list.map((m) => (m.clientId === clientId ? { ...m, state } : m)));
  }
  protected travel(status: 'aqui' | 'camino' | 'por_unirse'): void {
    void this.studio.live.act('/studio/presence', { status, note: this.travelNote });
  }
  protected goDecisions(): void {
    void this.router.navigate(['/decisiones']);
  }
}
