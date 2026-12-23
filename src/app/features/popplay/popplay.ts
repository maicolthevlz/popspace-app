/** POPPLAY — Trivia, bingo, retos de foto y marcador guardados por participante. */

import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, effect,
} from '@angular/core';
import { ExperienceClient } from '../../core/api/experience-client';
import { ExperienceTools } from '../../core/ui/experience-tools';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

type TabKey = 'juegos' | 'marcador' | 'retos' | 'insignias';

const TABS = [
  { key: 'juegos', label: 'Juegos', icon: 'game' },
  { key: 'marcador', label: 'Marcador', icon: 'trophy' },
  { key: 'retos', label: 'Retos', icon: 'flag' },
  { key: 'insignias', label: 'Insignias', icon: 'star' },
] as const satisfies readonly { key: TabKey; label: string; icon: PopIconName }[];

const GAMES: { key: string; icon: PopIconName; title: string; sub: string }[] = [
  { key: 'trivia', icon: 'target', title: 'Trivia', sub: 'Cinco preguntas sobre Guatapé y Antioquia.' },
  { key: 'foto', icon: 'camera', title: 'Reto foto', sub: 'Una foto del grupo con POPSHOT suma puntos.' },
  { key: 'bingo', icon: 'grid', title: 'Bingo', sub: 'Marca lo que vas viviendo con el grupo.' },
  { key: 'encuesta', icon: 'poll', title: 'Encuesta rápida', sub: 'Vota en vivo con el grupo.' },
];

/** Trivia real: se juega aquí, en este dispositivo. */
interface Question { q: string; options: string[]; answer: number }
const QUESTIONS: Question[] = [
  { q: '¿En qué municipio se encuentra la Piedra del Peñol?', options: ['Guatapé', 'Medellín', 'Rionegro', 'El Retiro'], answer: 0 },
  { q: '¿Cuántos escalones tiene la Piedra del Peñol?', options: ['456', '740', '512', '1.002'], answer: 1 },
  { q: '¿Qué adorna las fachadas del pueblo de Guatapé?', options: ['Murales', 'Zócalos', 'Mosaicos', 'Vitrales'], answer: 1 },
  { q: '¿Qué embalse rodea a Guatapé?', options: ['El Peñol-Guatapé', 'La Fe', 'Riogrande', 'Porce'], answer: 0 },
  { q: '¿En qué departamento está Guatapé?', options: ['Caldas', 'Santander', 'Antioquia', 'Risaralda'], answer: 2 },
];

const BINGO = [
  'Paseo en lancha', 'Foto desde lo alto', 'Comida típica',
  'Atardecer', 'Nuevo amigo', 'Aventura extrema',
  'Grupo completo', 'Video del parche', 'Brindis del viaje',
];

const BADGES: { icon: PopIconName; label: string }[] = [
  { icon: 'camera', label: 'Fotógrafo del parche' },
  { icon: 'mountain', label: 'Explorador del plan' },
  { icon: 'users', label: 'Alma del grupo' },
];

const BOARD = [
  { name: 'Mariana', pts: 1240 },
  { name: 'Santiago', pts: 1080 },
  { name: 'Valentina', pts: 960 },
  { name: 'Andrés', pts: 820 },
  { name: 'Sofía', pts: 790 },
];

@Component({
  selector: 'app-popplay',
  imports: [ExperienceTools, Photo, PopIcon],
  templateUrl: './popplay.html',
  styleUrl: './popplay.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopPlay {
  protected readonly live = inject(ExperienceClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly hero = PHOTOS.groupBacks;
  protected readonly tabs = TABS;
  protected readonly games = GAMES;
  protected readonly badges = BADGES;
  protected earned(index: number): boolean {
    if (index === 0) return this.live.data().photo_challenge_done;
    if (index === 1) return this.bingoDone() >= 3;
    return this.score() >= 3;
  }
  protected readonly board = computed(() => this.api.connected() ? this.live.board() : BOARD);

  protected readonly tab = signal<TabKey>('juegos');
  private readonly now = signal(Date.now());

  constructor() {
    effect(() => {
      if (this.api.connected()) {
        const p = this.live.data().progress;
        this.marks.set(BINGO.map((_, i) => p.marks.includes(i)));
        this.score.set(Object.entries(p.answers).filter(([q, a]) => QUESTIONS[Number(q)]?.answer === a).length);
      }
    });
    const id = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(id));
  }

  protected pickTab(k: TabKey): void { this.tab.set(k); }

  protected readonly players = computed(() =>
    this.api.connected() ? this.api.members().length : 8);

  protected readonly faces = computed(() => {
    const names = this.api.connected()
      ? this.api.members().map(m => m.display_name)
      : ['Mariana', 'Santi', 'Vale', 'Camila', 'Juan', 'Laura'];
    return names.slice(0, 6).map(n => ({ name: n, photo: avatarFor(n) }));
  });

  protected avatar(name: string): string { return avatarFor(name); }

  /* ── TRIVIA: se juega de verdad en este dispositivo ─────────────── */

  protected readonly questions = QUESTIONS;
  protected readonly qIndex = signal(0);
  protected readonly picked = signal<number | null>(null);
  protected readonly score = signal(0);
  protected readonly triviaOpen = signal(false);

  protected readonly question = computed(() => QUESTIONS[this.qIndex()]);
  protected readonly isLast = computed(() => this.qIndex() === QUESTIONS.length - 1);
  protected readonly finished = signal(false);

  protected openTrivia(): void {
    this.triviaOpen.set(true);
    this.qIndex.set(0);
    this.picked.set(this.api.connected() ? this.live.data().progress.answers['0'] ?? null : null);
    if (!this.api.connected()) this.score.set(0);
    this.finished.set(false);
  }

  protected async answer(i: number): Promise<void> {
    if (this.picked() !== null || this.live.busy()) return;
    if (this.api.connected()) {
      if (await this.live.act('/play', {question: this.qIndex(), answer: i})) this.picked.set(i);
    } else {
      this.picked.set(i);
      if (i === this.question().answer) this.score.update(s => s + 1);
    }
  }

  protected next(): void {
    if (this.isLast()) { this.finished.set(true); return; }
    this.qIndex.update(i => i + 1);
    this.picked.set(this.api.connected() ? this.live.data().progress.answers[String(this.qIndex())] ?? null : null);
  }

  protected closeTrivia(): void { this.triviaOpen.set(false); }

  protected readonly correct = computed(() =>
    this.picked() !== null && this.picked() === this.question().answer);

  /* ── BINGO: el cartón es de este dispositivo ───────────────────── */

  protected readonly bingo = BINGO;
  protected readonly marks = signal<boolean[]>(Array(9).fill(false));

  protected toggleMark(i: number): void {
    if (this.api.connected()) void this.live.act('/play', {mark: i});
    else this.marks.update(m => m.map((v, j) => (j === i ? !v : v)));
  }

  protected readonly bingoDone = computed(() => this.marks().filter(Boolean).length);

  /* ── RETO DEL DÍA: el reloj corre de verdad ────────────────────── */

  /**
   * Con conexión el reto vive lo que vive el espacio: el reloj del servidor.
   * En la demo cierra a medianoche, que es lo que muestra el póster.
   */
  private readonly challengeEnd = computed(() => {
    const exp = this.api.connected() ? this.api.space()?.expires_at : null;
    if (exp) return new Date(exp).getTime();
    const d = new Date();
    d.setHours(23, 59, 59, 999);
    return d.getTime();
  });

  protected readonly challengeText = computed(() =>
    this.api.connected()
      ? 'Tómense una foto con todo el grupo en POPSHOT.'
      : 'Tómense una foto creativa en La Piedra con todo el parche.',
  );

  /** Server score when connected (same formula the board uses); local in the demo. */
  protected readonly myPoints = computed(() => {
    if (this.api.connected()) {
      const me = this.api.me()?.id;
      return this.live.board().find((b) => b.id === me)?.pts ?? 0;
    }
    return this.score() * 100 + this.bingoDone() * 20;
  });

  protected readonly challengeLeft = computed(() => {
    const ms = Math.max(0, this.challengeEnd() - this.now());
    const d = Math.floor(ms / 86400000);
    if (d >= 1) return `${d} d ${Math.floor((ms % 86400000) / 3600000)} h`;
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return [h, m, s].map(n => String(n).padStart(2, '0')).join(':');
  });

  /* ── acciones ─────────────────────────────────────────────────── */

  protected play(key: string): void {
    if (key === 'trivia') { this.openTrivia(); return; }
    if (key === 'bingo') { this.tab.set('retos'); return; }
    if (key === 'encuesta') { this.openFeature('/poplive'); return; }
    if (key === 'foto') { this.openFeature('/popshot'); return; }
  }

  protected joinChallenge(): void { this.openFeature('/popshot'); }

  /** Keep the room (or the demo) when moving between POP screens. */
  private openFeature(path: string): void {
    void this.router.navigate([path], {
      queryParams: this.api.connected() ? { code: this.api.shortCode() } : { demo: 'guatape' },
    });
  }

  protected back(): void { void this.router.navigate(['/sala']); }
  protected share(): void { void this.router.navigate(['/invitar']); }
}
