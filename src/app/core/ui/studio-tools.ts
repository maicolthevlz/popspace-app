import {
  Component,
  ElementRef,
  HostListener,
  ViewChild,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { StudioClient } from '../api/studio-client';
import { newClientId } from '../util/client-id';

@Component({
  selector: 'app-studio-tools',
  imports: [FormsModule],
  template: ` @if (studio.dialog(); as mode) {
    <div class="experience-overlay" (click)="close()">
      <section
        #panel
        class="experience-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="studio-dialog-title"
        tabindex="-1"
        (click)="$event.stopPropagation()"
      >
        <button class="experience-x" aria-label="Cerrar" (click)="close()">×</button>
        <span class="experience-eyebrow">PLANES REALES, ENTRE TODOS</span>
        <h2 id="studio-dialog-title">
          {{
            mode === 'agenda'
              ? studio.editing()
                ? 'Ajusta el plan'
                : 'Un nuevo plan'
              : mode === 'checklist'
                ? 'Que no se nos olvide'
                : mode === 'quote'
                  ? 'Nuestro viaje en una frase'
                  : 'Un mensaje para el grupo'
          }}
        </h2>
        <form (ngSubmit)="save(mode)">
          @if (mode === 'agenda') {
            <label
              >Título del plan<input name="title" [(ngModel)]="title" required maxlength="100"
            /></label>
            <label>Lugar<input name="place" [(ngModel)]="place" maxlength="120" /></label>
            <div class="experience-columns">
              <label
                >Empieza<input
                  name="start"
                  type="datetime-local"
                  [(ngModel)]="start"
                  required /></label
              ><label
                >Termina<input name="end" type="datetime-local" [(ngModel)]="end" required
              /></label>
            </div>
            <label
              >Tipo<select name="kind" [(ngModel)]="kind">
                <option value="meal">Restaurante</option>
                <option value="mountain">Actividad</option>
                <option value="car">Transporte</option>
                <option value="note">Nota</option>
                <option value="boat">En lancha</option>
                <option value="sun">Atardecer</option>
              </select></label
            >
            <label
              >Detalles<textarea name="note" [(ngModel)]="note" maxlength="800" rows="3"></textarea>
            </label>
          } @else {
            <label
              >{{
                mode === 'checklist'
                  ? 'Qué llevamos'
                  : mode === 'quote'
                    ? 'La frase que nos llevamos'
                    : 'Mensaje'
              }}<textarea
                name="text"
                [(ngModel)]="text"
                required
                [maxlength]="mode === 'quote' ? 200 : 1000"
                rows="4"
              ></textarea>
            </label>
          }
          @if (error || studio.live.error()) {
            <p class="experience-error" role="alert">{{ error || studio.live.error() }}</p>
          }
          <button class="experience-submit" type="submit" [disabled]="studio.live.busy()">
            {{ studio.live.busy() ? 'Guardando…' : 'Guardar con mi grupo' }} <span>→</span>
          </button>
        </form>
      </section>
    </div>
  }`,
})
export class StudioTools {
  readonly studio = inject(StudioClient);
  @ViewChild('panel') panel?: ElementRef<HTMLElement>;
  title = '';
  place = '';
  note = '';
  start = '';
  end = '';
  kind = 'mountain';
  text = '';
  error = '';
  private focus: HTMLElement | null = null;
  constructor() {
    effect(() => {
      const mode = this.studio.dialog();
      if (!mode) return;
      const entry = this.studio.editing();
      this.title = entry?.title ?? '';
      this.place = entry?.place ?? '';
      this.note = entry?.note ?? '';
      this.kind = entry?.kind ?? this.studio.agendaKind();
      const local = (value: string | number) => {
        const d = new Date(value);
        d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
        return d.toISOString().slice(0, 16);
      };
      this.start = local(entry?.starts_at ?? Date.now());
      this.end = local(entry?.ends_at ?? Date.now() + 3600000);
      this.text = mode === 'quote' ? untracked(() => this.studio.data().memory?.quote ?? '') : '';
      this.error = '';
      this.focus = document.activeElement as HTMLElement;
      setTimeout(() => this.panel?.nativeElement.focus());
    });
  }
  close(): void {
    if (!this.studio.live.busy()) {
      this.studio.dialog.set(null);
      this.focus?.focus();
    }
  }
  @HostListener('document:keydown', ['$event']) key(e: KeyboardEvent): void {
    if (!this.studio.dialog()) return;
    if (e.key === 'Escape') this.close();
    if (e.key !== 'Tab') return;
    const nodes = this.panel?.nativeElement.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input, select, textarea',
    );
    if (!nodes?.length) return;
    const first = nodes[0],
      last = nodes[nodes.length - 1];
    if (
      e.shiftKey &&
      (document.activeElement === first || document.activeElement === this.panel?.nativeElement)
    ) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
  /** BLOCK 006: un mismo borrador conserva su id aunque se reintente. */
  private chatDraftId = '';
  async save(mode: string): Promise<void> {
    let path = '/studio/' + mode,
      body: unknown = { text: this.text.trim() };
    this.error = '';
    if (mode === 'agenda') {
      if (
        !this.title.trim() ||
        !this.start ||
        !this.end ||
        Date.parse(this.end) <= Date.parse(this.start)
      ) {
        this.error = 'Escribe un título y un horario de inicio y fin válido.';
        return;
      }
      path = '/studio/agenda' + (this.studio.editing() ? '/' + this.studio.editing()!.id : '');
      body = {
        title: this.title.trim(),
        place: this.place,
        note: this.note,
        kind: this.kind,
        starts_at: new Date(this.start).toISOString(),
        ends_at: new Date(this.end).toISOString(),
      };
    }
    if (mode === 'quote') {
      path = '/studio/memory';
      body = { quote: this.text.trim() };
    }
    if (mode === 'message') {
      path = '/studio/chat';
      this.chatDraftId ||= newClientId();
      body = { text: this.text.trim(), client_id: this.chatDraftId };
    }
    if (await this.studio.live.act(path, body)) {
      this.chatDraftId = '';
      this.close();
    }
  }
}
