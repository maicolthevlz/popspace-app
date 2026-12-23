/**
 * DECISION ROOM — the one screen of the ten with no reference image.
 *
 * Built in the Editorial Scrapbook language the other nine codified (cover,
 * orange accent, handwritten headings, card rhythm) rather than invented from
 * scratch — and on top of machinery that is ALREADY REAL: the Ready Check of
 * FASE A (§13.2/A2). The question, the votes, the tally, the auto-close when
 * everyone has answered and the decision history all come from the server.
 *
 * Polls with several options are FASE C and say so instead of pretending.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { StudioClient } from '../../core/api/studio-client';
import { ExperienceTools } from '../../core/ui/experience-tools';
import { SpaceClient } from '../../core/api/space-client';
import { ReadyAnswer } from '../../core/api/dto';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { Haptics } from '../../core/design/haptics';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Cover } from '../../core/ui/cover';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

interface Option {
  key: ReadyAnswer;
  icon: PopIconName;
  label: string;
  tint: string;
}

const OPTIONS: Option[] = [
  { key: 'listo', icon: 'check', label: 'Estoy listo', tint: 'var(--yes)' },
  { key: 'falta', icon: 'bell', label: 'Me falta algo', tint: 'var(--flag)' },
  { key: 'aun_no', icon: 'hourglass', label: 'Aún no', tint: 'rgb(var(--ink-rgb) / .3)' },
];

/** Shown only with no space connected, and labelled as such. */
const DEMO_HISTORY = [
  { question: '¿Salimos ya para el Peñol?', when: 'Hoy 9:40', yes: 8, total: 8 },
  { question: '¿Almorzamos en el Malecón?', when: 'Ayer 12:05', yes: 6, total: 8 },
  { question: '¿Alguien más para el kayak?', when: 'Ayer 10:20', yes: 5, total: 8 },
];

@Component({
  selector: 'app-decisions',
  imports: [ExperienceTools, Photo, FormsModule, PopIcon],
  templateUrl: './decisions.html',
  styleUrl: './decisions.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Decisions {
  protected readonly studio = inject(StudioClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  private readonly haptics = inject(Haptics);
  protected readonly api = inject(SpaceClient);

  protected readonly options = OPTIONS;
  protected readonly cover = PHOTOS.cover;
  protected readonly demoHistory = DEMO_HISTORY;

  protected readonly draft = signal('');
  protected readonly busy = signal(false);

  protected readonly subtitle = computed(() => {
    const n = this.api.connected() ? this.api.members().length : 8;
    return this.api.connected()
      ? `${n} personas · ${this.state.countdownShort()} restantes`
      : '12 – 15 Jul 2025 · 8 personas';
  });

  /* ── the live decision ────────────────────────────────────────────── */

  protected readonly live = computed(() => {
    const r = this.api.ready();
    if (!r) return null;
    const voted = r.votes.length;
    const total = r.members_count || 1;
    return {
      id: r.id,
      question: r.question,
      voted,
      total,
      pct: Math.round((voted / total) * 100),
      done: voted >= total,
      allYes: voted >= total && (r.tally['listo'] ?? 0) === voted,
      tally: r.tally,
      votes: r.votes,
      mine: r.my_vote,
    };
  });

  protected count(key: ReadyAnswer): number {
    return this.api.ready()?.tally[key] ?? 0;
  }

  protected pct(key: ReadyAnswer): string {
    const r = this.api.ready();
    if (!r || r.votes.length === 0) return '0%';
    return `${Math.round(((r.tally[key] ?? 0) / r.votes.length) * 100)}%`;
  }

  /** Who answered what — the server sends the names, so no guessing. */
  protected voters(key: ReadyAnswer): string[] {
    return (this.api.ready()?.votes ?? [])
      .filter((v) => v.answer === key)
      .map((v) => v.member_name);
  }

  /** Closed decisions, read from the persisted event log. */
  protected readonly history = computed(() => {
    if (!this.api.connected()) return [];
    return this.api
      .events()
      .filter((e) => e.type === 'ready.response' && (e.payload ?? {})['all_voted'] === true)
      .map((e) => {
        const p = (e.payload ?? {}) as {
          tally?: Record<string, number>;
          votes?: number;
          question?: string;
        };
        const total = p.votes ?? 0;
        const yes = p.tally?.['listo'] ?? 0;
        return {
          question: p.question ?? 'Decisión del grupo',
          when: new Date(e.created_at).toLocaleString('es', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          }),
          yes,
          total,
        };
      });
  });

  protected readonly canAsk = computed(() => this.api.isHost() && !this.api.ready());

  protected avatar(name: string): string {
    return avatarFor(name);
  }

  /* ── actions ──────────────────────────────────────────────────────── */

  protected back(): void {
    void this.router.navigate(['/sala']);
  }

  protected async ask(): Promise<void> {
    const q = this.draft().trim();
    if (!q) {
      this.ui.flash('Escribe la pregunta del grupo');
      return;
    }
    if (!this.api.connected()) {
      this.ui.flash('Demostración · las decisiones viajan en un espacio real', 2800);
      return;
    }
    this.busy.set(true);
    try {
      await this.api.startReady(q);
      this.draft.set('');
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      this.ui.flash(
        code === 'ready_open'
          ? 'Ya hay una decisión abierta'
          : code === 'forbidden_role'
            ? 'SOLO EL ANFITRIÓN ABRE DECISIONES'
            : 'NO SE PUDO ABRIR LA DECISIÓN',
      );
    } finally {
      this.busy.set(false);
    }
  }

  protected async vote(key: ReadyAnswer): Promise<void> {
    if (!this.api.connected()) {
      this.ui.flash('Demostración · entra con un código para votar de verdad', 2800);
      return;
    }
    if (this.live()?.mine) {
      this.ui.flash('Ya respondiste');
      return;
    }
    try {
      await this.api.voteReady(key);
      this.haptics.fire('success');
    } catch {
      this.haptics.fire('error');
      this.ui.flash('No se pudo registrar tu voto');
    }
  }

  protected readonly photos = PHOTOS;
  protected readonly quickQuestions: { title: string; icon: PopIconName; sub: string }[] = [
    { title: '¿Dónde almorzamos?', icon: 'meal', sub: 'Decide con tu grupo' },
    { title: '¿Cómo nos movemos?', icon: 'car', sub: 'Todos al mismo plan' },
    { title: '¿A qué hora salimos?', icon: 'sun', sub: 'Que no falte nadie' },
  ];
  protected winnerLabel(options: string[], counts: number[]): string {
    return options[Math.max(0, counts.indexOf(Math.max(...counts)))];
  }
  protected decisionCount(tab: string): number {
    return this.api.connected()
      ? this.studio.data().polls.filter((p) => (tab === 'Resueltas' ? p.closed : !p.closed)).length
      : tab === 'Pendientes'
        ? 2
        : 3;
  }
  protected readonly view = signal<'overview' | 'poll' | 'ready'>('overview');
  protected readonly filter = signal('Todas');
  protected readonly demoChoice = signal<number | null>(null);
  protected readonly poll = computed(() =>
    this.api.connected()
      ? this.studio.data().poll
      : {
          id: 'demo',
          question: '¿Qué plan hacemos el domingo?',
          options: ['Kayak en la represa', 'Paseo por el pueblo', 'Mirador al atardecer'],
          counts: [5, 2, 1],
          total: 8,
          mine: this.demoChoice(),
          closed: false,
        },
  );
  protected readonly winning = computed(() => {
    const p = this.poll();
    return p ? Math.max(0, p.counts.indexOf(Math.max(...p.counts))) : 0;
  });
  protected readonly readyPeople = computed(() =>
    this.api.connected()
      ? this.api
          .members()
          .map((m) => ({
            name: m.display_name,
            answer: this.api.ready()?.votes.find((v) => v.member_id === m.id)?.answer ?? null,
          }))
      : ['Mariana', 'Santi', 'Camila', 'Andrés', 'Valentina', 'Diego', 'Laura', 'Julián'].map(
          (name, i) => ({ name, answer: i === 5 ? 'falta' : i === 6 ? null : 'listo' }),
        ),
  );
  protected percent(count: number, total: number): number {
    return total ? Math.round((count / total) * 100) : 0;
  }
  protected async pollVote(i: number): Promise<void> {
    const p = this.poll();
    if (!p) return;
    if (!this.api.connected()) {
      this.demoChoice.set(i);
      return;
    }
    await this.studio.live.act('/vote', { poll_id: p.id, option: i });
  }
  protected openPolls(): void {
    this.view.set('poll');
  }
  protected overview(): void {
    if (this.view() !== 'overview') this.view.set('overview');
    else this.back();
  }
  protected quick(question: string): void {
    this.draft.set(question);
    void this.ask();
  }
}
