/**
 * PARTICIPANTS — right phone of the Host Center reference poster.
 *
 * Filter chips, a search field and one row per person with their role control.
 * Role changes are REAL: promote/transfer go to the server, which is the only
 * thing that decides whether they are allowed (§13.5). The dropdown only shows
 * what this viewer may actually do.
 */

import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { ago } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon } from '../../core/ui/pop-icon';

type Filter = 'todos' | 'pendientes' | 'invitados';

interface Row {
  id: string;
  name: string;
  photo: string;
  roleLabel: string;
  roleKey: 'host' | 'cohost' | 'guest';
  since: string;
  online: boolean;
  isMe: boolean;
}

const DEMO: Row[] = [
  { id: 'd0', name: 'Tú', photo: avatarFor('Mariana'), roleLabel: 'Anfitrión', roleKey: 'host', since: 'Puede gestionar el espacio', online: true, isMe: true },
  { id: 'd1', name: 'Mariana', photo: avatarFor('Mariana'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 2 h', online: true, isMe: false },
  { id: 'd2', name: 'Santi', photo: avatarFor('Santi'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 4 h', online: false, isMe: false },
  { id: 'd3', name: 'Valentina', photo: avatarFor('Valentina'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 5 h', online: false, isMe: false },
  { id: 'd4', name: 'Diego', photo: avatarFor('Diego'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 1 día', online: false, isMe: false },
  { id: 'd5', name: 'Camila', photo: avatarFor('Camila'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 1 día', online: false, isMe: false },
  { id: 'd6', name: 'Nico', photo: avatarFor('Nico'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 2 días', online: true, isMe: false },
  { id: 'd7', name: 'Laura', photo: avatarFor('Laura'), roleLabel: 'Participante', roleKey: 'guest', since: 'Publicado hace 3 días', online: false, isMe: false },
];

@Component({
  selector: 'app-participants',
  imports: [FormsModule, Photo, PopIcon],
  templateUrl: './participants.html',
  styleUrl: './participants.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Participants {
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly filter = signal<Filter>('todos');
  protected readonly query = signal('');
  /** Which row has its role menu open (one at a time). */
  protected readonly openMenu = signal<string | null>(null);

  private readonly all = computed<Row[]>(() => {
    if (!this.api.connected()) return DEMO;
    const me = this.api.me();
    return this.api.members().map(m => ({
      id: m.id,
      name: m.display_name,
      photo: avatarFor(m.display_name),
      roleLabel: m.role === 'host' ? 'Anfitrión' : m.role === 'cohost' ? 'Coanfitrión' : 'Participante',
      roleKey: m.role,
      since: m.checkin_at
        ? `Llegó hace ${ago(m.checkin_at)}`
        : `Entró hace ${ago(m.joined_at)}`,
      online: m.online ?? false,
      isMe: m.id === me?.id,
    }));
  });

  protected readonly rows = computed(() => {
    const q = this.query().trim().toLowerCase();
    const f = this.filter();
    return this.all().filter(r => {
      if (q && !r.name.toLowerCase().includes(q)) return false;
      // "Pendientes" = nobody has connected yet; "Invitados" = plain guests.
      if (f === 'pendientes') return !r.online && r.roleKey === 'guest';
      if (f === 'invitados') return r.roleKey === 'guest';
      return true;
    });
  });

  protected readonly counts = computed(() => {
    const all = this.all();
    return {
      todos: all.length,
      pendientes: all.filter(r => !r.online && r.roleKey === 'guest').length,
      invitados: all.filter(r => r.roleKey === 'guest').length,
    };
  });

  protected readonly amHost = computed(() => !this.api.connected() || this.api.isHost());

  /* ── actions ──────────────────────────────────────────────────────── */

  protected back(): void { void this.router.navigate(['/anfitrion']); }
  protected invite(): void { void this.router.navigate(['/invitar']); }

  protected toggleMenu(row: Row): void {
    if (!this.api.connected()) {
      this.ui.flash('Demostración · los roles se cambian en un espacio real');
      return;
    }
    if (!this.amHost() || row.isMe) return;
    this.openMenu.update(id => (id === row.id ? null : row.id));
  }

  protected async promote(row: Row): Promise<void> {
    this.openMenu.set(null);
    try {
      await this.api.promote(row.id);
      this.ui.flash(`${row.name} es coanfitrión`);
    } catch {
      this.ui.flash('Solo el anfitrión cambia roles');
    }
  }

  protected async makeHost(row: Row): Promise<void> {
    this.openMenu.set(null);
    try {
      await this.api.transferHost(row.id);
    } catch {
      this.ui.flash('No se pudo transferir el anfitrión');
    }
  }

  protected async remove(row: Row): Promise<void> {
    this.openMenu.set(null);
    try {
      await this.api.revokeMember(row.id);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      this.ui.flash(code === 'member_protected'
        ? 'Anfitrión y coanfitrión no se retiran así'
        : 'No se pudo retirar el acceso');
    }
  }
}
