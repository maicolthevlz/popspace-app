/**
 * FINALIZADO — «Este Popspace terminó» (póster nov-2026).
 *
 * El cierre honesto del producto: el espacio ya no existe, y la pantalla no
 * finge lo contrario. Enseña lo que hubo, da las gracias y ofrece empezar otro.
 */

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PHOTOS } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

interface FinalStat { icon: PopIconName; label: string; value: string }

@Component({
  selector: 'app-finished',
  imports: [PopIcon, Photo],
  templateUrl: './finished.html',
  styleUrl: './finished.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Finished {
  private readonly router = inject(Router);
  private readonly api = inject(SpaceClient);

  protected readonly hero = PHOTOS.sunset;
  protected readonly prints = PHOTOS.recap.slice(0, 3);

  /**
   * Las cifras del cierre. Con espacio conectado salen del historial real;
   * sin él son las del póster, y el pie lo declara.
   */
  protected readonly finalStats = computed<FinalStat[]>(() => {
    if (!this.api.connected()) {
      return [
        { icon: 'users', label: 'Participantes', value: '12' },
        { icon: 'image', label: 'Fotos', value: '84' },
        { icon: 'checkbox', label: 'Tareas completadas', value: '17' },
        { icon: 'poll', label: 'Encuestas', value: '4' },
      ];
    }
    const events = this.api.events();
    return [
      { icon: 'users', label: 'Participantes', value: String(this.api.members().length) },
      { icon: 'image', label: 'Fotos', value: String(events.filter(e => e.type === 'popshot.photo').length) },
      { icon: 'note', label: 'Notas', value: String(this.api.contents().filter(c => c.kind === 'nota').length) },
      {
        icon: 'poll',
        label: 'Encuestas',
        value: String(events.filter(
          e => e.type === 'ready.response' && (e.payload ?? {})['all_voted'] === true).length),
      },
    ];
  });

  protected readonly connected = computed(() => this.api.connected());

  protected restart(): void {
    void this.router.navigate(['/']);
  }
}
