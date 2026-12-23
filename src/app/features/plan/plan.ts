/**
 * PLAN VIVO — reconstruction of the nov-2026 reference poster.
 *
 * "Tu viaje, en tiempo real": day tabs, the vertical timeline with the AHORA
 * card highlighted, the map view with the day's route, the trip checklist and
 * the instant "add a plan" row.
 *
 * The itinerary itself is FASE B in the backend (§13.3/B1), so the activities
 * here are the poster's and the screen says so. What is already real travels
 * through: the space's own people and clock, and every control states what it
 * will do rather than pretending it did.
 */

import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  effect,
  DestroyRef,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { StudioClient } from '../../core/api/studio-client';
import { StudioTools } from '../../core/ui/studio-tools';
import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

type View = 'agenda' | 'mapa' | 'checklist';
type Status = 'hecho' | 'ahora' | 'proximo';

interface Activity {
  id?: string;
  time: string;
  title: string;
  place: string;
  note: string;
  people: number;
  photo: string;
  status: Status;
  badge?: string;
  icon: PopIconName;
}

interface Day {
  key: string;
  dow: string;
  date: string;
  long: string;
}

const DAYS: Day[] = [
  { key: 'sab', dow: 'Sáb', date: '12 Jul', long: 'Sábado 12 de Julio' },
  { key: 'dom', dow: 'Dom', date: '13 Jul', long: 'Domingo 13 de Julio' },
  { key: 'lun', dow: 'Lun', date: '14 Jul', long: 'Lunes 14 de Julio' },
  { key: 'mar', dow: 'Mar', date: '15 Jul', long: 'Martes 15 de Julio' },
];

const AGENDA: Record<string, Activity[]> = {
  sab: [
    {
      time: '8:00 AM',
      title: 'Desayuno en Zócalos',
      place: 'Zócalos Café · Guatapé',
      note: '',
      people: 8,
      photo: PHOTOS.recap[3],
      status: 'hecho',
      icon: 'meal',
    },
    {
      time: '10:00 AM',
      title: 'Subida a la Piedra',
      place: 'Punto de encuentro',
      note: 'Entrada principal',
      people: 8,
      photo: PHOTOS.cover,
      status: 'ahora',
      badge: '8 de 8 aquí',
      icon: 'mountain',
    },
    {
      time: '12:30 PM',
      title: 'Almuerzo en el Malecón',
      place: 'Restaurante El Muelle',
      note: 'Reservación confirmada',
      people: 8,
      photo: PHOTOS.recap[3],
      status: 'proximo',
      icon: 'meal',
    },
    {
      time: '3:00 PM',
      title: 'Paseo en lancha',
      place: 'Host: Lago Tours',
      note: 'Punto de encuentro: Muelle',
      people: 8,
      photo: PHOTOS.recap[1],
      status: 'proximo',
      icon: 'boat',
    },
    {
      time: '5:30 PM',
      title: 'Atardecer Mirador',
      place: 'Mirador Alto del Chocho',
      note: 'Actividad sugerida',
      people: 6,
      photo: PHOTOS.sunset,
      status: 'proximo',
      badge: 'Nuevo',
      icon: 'sun',
    },
    {
      time: '8:00 PM',
      title: 'Cena y buena charla',
      place: 'Terraza Guatapé',
      note: 'Sin reserva · Plan flexible',
      people: 8,
      photo: PHOTOS.dinner,
      status: 'proximo',
      icon: 'meal',
    },
  ],
  dom: [
    {
      time: '9:00 AM',
      title: 'Kayak en la represa',
      place: 'Muelle principal',
      note: 'Llevar cambio de ropa',
      people: 6,
      photo: PHOTOS.recap[1],
      status: 'proximo',
      icon: 'boat',
    },
    {
      time: '1:00 PM',
      title: 'Almuerzo en el pueblo',
      place: 'Calle de los Zócalos',
      note: 'Sin reserva',
      people: 8,
      photo: PHOTOS.recap[3],
      status: 'proximo',
      icon: 'meal',
    },
  ],
  lun: [
    {
      time: '10:00 AM',
      title: 'Mañana libre',
      place: 'Cada quien a su ritmo',
      note: 'Sin plan fijo',
      people: 8,
      photo: PHOTOS.groupBacks,
      status: 'proximo',
      icon: 'cup',
    },
  ],
  mar: [
    {
      time: '11:00 AM',
      title: 'Último día',
      place: 'Vuelta a casa',
      note: 'Nos llevamos mucho más que fotos',
      people: 8,
      photo: PHOTOS.groupSelfie,
      status: 'proximo',
      icon: 'bag',
    },
  ],
};

const STOPS = [
  { name: 'Piedra del Peñol', time: '10:00 AM', top: 16, left: 52, kind: 'pin' },
  { name: 'El Muelle', time: '12:30 PM', top: 70, left: 24, kind: 'food' },
  { name: 'Paseo en lancha', time: '3:00 PM', top: 48, left: 66, kind: 'boat' },
];

const CHECKLIST = [
  { label: 'Llevar bloqueador ☀️', done: true },
  { label: 'Gorra y agua 🧢', done: true },
  { label: 'Batería extra 🔋', done: false },
  { label: 'Dinero en efectivo 💵', done: false },
  { label: 'Pasaporte / ID 🪪', done: false },
];

const QUICK_ADD = [
  { label: 'Restaurante', icon: 'meal', tint: 'var(--glow)' },
  { label: 'Actividad', icon: 'mountain', tint: 'var(--yes-soft)' },
  { label: 'Transporte', icon: 'car', tint: 'var(--where-soft)' },
  { label: 'Nota', icon: 'note', tint: 'var(--flag-soft)' },
] as { label: string; icon: PopIconName; tint: string }[];

@Component({
  selector: 'app-plan',
  imports: [StudioTools, Photo, PopIcon],
  templateUrl: './plan.html',
  styleUrl: './plan.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Plan {
  protected readonly studio = inject(StudioClient);
  private readonly now = signal(Date.now());
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly days = computed(() => {
    if (!this.api.connected()) return DAYS;
    const values = this.studio.data().agenda.map((a) => a.starts_at.slice(0, 10));
    const first =
      this.api.space()?.created_at.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
    if (!values.length) values.push(first);
    return [...new Set(values)].sort().map((key) => {
      const d = new Date(key + 'T12:00:00');
      return {
        key,
        dow: d.toLocaleDateString('es-CO', { weekday: 'short' }),
        date: d.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }),
        long: d.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' }),
      };
    });
  });
  protected readonly stops = STOPS;
  protected readonly quickAdd = QUICK_ADD;

  protected readonly day = signal('sab');
  protected readonly view = signal<View>('agenda');
  protected readonly addOpen = signal(false);
  protected readonly checks = signal(CHECKLIST.map((c) => c.done));

  constructor() {
    effect(() => {
      const days = this.days();
      if (!days.some((d) => d.key === this.day())) this.day.set(days[0]?.key ?? 'sab');
    });
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    if (this.route.snapshot.queryParamMap.get('vista') === 'mapa') this.view.set('mapa');
  }

  protected readonly checklist = computed(() =>
    this.api.connected()
      ? this.studio.data().checklist
      : CHECKLIST.map((c, i) => ({ ...c, done: this.checks()[i] })),
  );

  protected readonly checkedCount = computed(() => this.checklist().filter((c) => c.done).length);

  protected readonly change = computed(() => {
    const event = this.api.events().find((e) => e.type === 'plan.changed');
    if (!event) return null;
    const p = event.payload as Record<string, string>;
    return {
      title: p['title'] ?? 'El plan',
      author: p['author_name'] ?? 'El grupo',
      time: p['starts_at']
        ? new Date(p['starts_at']).toLocaleTimeString('es-CO', {
            hour: '2-digit',
            minute: '2-digit',
          })
        : '',
    };
  });
  protected readonly activities = computed<Activity[]>(() => {
    if (!this.api.connected()) return AGENDA[this.day()] ?? [];
    return this.studio
      .data()
      .agenda.filter((a) => a.starts_at.slice(0, 10) === this.day())
      .map((a) => ({
        id: a.id,
        time: new Date(a.starts_at).toLocaleTimeString('en', {
          hour: 'numeric',
          minute: '2-digit',
        }),
        title: a.title,
        place: a.place,
        note: a.note,
        people: this.api.members().length,
        photo:
          a.kind === 'meal'
            ? PHOTOS.food
            : a.kind === 'boat'
              ? PHOTOS.kayak
              : a.kind === 'sun'
                ? PHOTOS.sunset
                : PHOTOS.cover,
        status:
          this.now() > Date.parse(a.ends_at)
            ? 'hecho'
            : this.now() >= Date.parse(a.starts_at)
              ? 'ahora'
              : 'proximo',
        icon: a.kind,
      }));
  });

  protected readonly hasPlannedPlaces = computed(() => this.activities().some((activity) => activity.place?.trim()));

  protected readonly longDate = computed(
    () => this.days().find((d) => d.key === this.day())?.long ?? '',
  );

  protected readonly isToday = computed(() =>
    this.api.connected()
      ? this.day() === new Date().toISOString().slice(0, 10)
      : this.day() === 'sab',
  );

  protected readonly faces = computed(() =>
    (this.api.connected()
      ? this.api.members().map((m) => m.display_name)
      : ['Mariana', 'Santi', 'Vale']
    ).slice(0, 3),
  );

  protected readonly rest = computed(() =>
    Math.max(0, (this.api.connected() ? this.api.members().length : 8) - 3),
  );

  protected readonly headerSub = computed(() =>
    this.api.connected()
      ? `${this.state.name()} · ${this.state.countdownShort()} restantes`
      : 'Guatapé · 12 – 15 Jul 2025',
  );

  protected avatar(name: string): string {
    return avatarFor(name);
  }

  protected peopleFaces(n: number): string[] {
    // RC 1.0: a real space shows its own members, never the poster's cast.
    const cast = this.api.connected()
      ? this.api.members().map((m) => m.display_name)
      : ['Mariana', 'Santi', 'Vale', 'Camila'];
    return cast.slice(0, Math.min(n, 4));
  }

  /* ── actions ──────────────────────────────────────────────────────── */

  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected pickDay(key: string): void {
    this.day.set(key);
  }

  protected setView(v: View): void {
    if (v === 'mapa') {
      void this.router.navigate(['/popmap']);
      return;
    }
    this.view.set(v);
    this.addOpen.set(false);
  }

  protected toggleAdd(): void {
    this.addOpen.update((v) => !v);
  }

  protected addKind(label: string): void {
    this.addOpen.set(false);
    this.studio.agendaKind.set(
      label === 'Restaurante'
        ? 'meal'
        : label === 'Transporte'
          ? 'car'
          : label === 'Nota'
            ? 'note'
            : 'mountain',
    );
    this.studio.open('agenda');
  }

  protected toggleCheck(i: number): void {
    if (this.api.connected()) {
      const c = this.studio.data().checklist[i];
      if (c) void this.studio.live.act('/studio/checklist/' + c.id, { done: !c.done });
    } else this.checks.update((list) => list.map((v, idx) => (idx === i ? !v : v)));
  }

  protected openActivity(a: Activity): void {
    if (a.id)
      this.studio.open('agenda', this.studio.data().agenda.find((p) => p.id === a.id) ?? null);
    else this.studio.open('agenda');
  }
  protected route1(): void {
    void this.router.navigate(['/popmap']);
  }
}
