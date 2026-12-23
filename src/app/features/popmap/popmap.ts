/** POPMAP — Lugares, coordenadas, comentarios, favoritos y fotos compartidas. */

import { ChangeDetectionStrategy, Component, computed, inject, signal, effect } from '@angular/core';
import { ExperienceClient } from '../../core/api/experience-client';
import { ExperienceTools } from '../../core/ui/experience-tools';
import { DomSanitizer } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { SpaceClient } from '../../core/api/space-client';
import { PopspaceStateService } from '../../core/services/popspace-state.service';
import { UiService } from '../../core/services/ui.service';
import { PHOTOS, avatarFor } from '../../core/photos';
import { Photo } from '../../core/ui/photo';
import { PopIcon, type PopIconName } from '../../core/ui/pop-icon';

type PlaceKind = 'plan' | 'encuentro' | 'comida' | 'mirador' | 'foto';

interface Legend { key: PlaceKind; icon: PopIconName; label: string; sub: string; color: string }

/** Los cinco tipos de lugar del póster, cada uno con su color propio. */
const LEGEND: Legend[] = [
  { key: 'plan', icon: 'flag', label: 'Plan', sub: 'actividad, tour, evento', color: '#FF4A17' },
  { key: 'encuentro', icon: 'users', label: 'Punto de encuentro', sub: 'donde nos reunimos', color: '#F59431' },
  { key: 'comida', icon: 'meal', label: 'Comida', sub: 'restaurantes, cafés y más', color: '#2F9B55' },
  { key: 'mirador', icon: 'eye', label: 'Mirador', sub: 'vistas y paisajes increíbles', color: '#3478C8' },
  { key: 'foto', icon: 'camera', label: 'Foto', sub: 'momentos compartidos', color: '#8B5CD6' },
];

interface Pin {
  name: string; kind: PlaceKind; time: string;
  top: number; left: number; photo: string;
}

/** El croquis del póster: cinco pines sobre el lago. */
const PINS: Pin[] = [
  { name: 'Mirador del Peñol', kind: 'mirador', time: '08:00', top: 26, left: 72, photo: PHOTOS.cover },
  { name: 'Punto de encuentro', kind: 'encuentro', time: '09:30', top: 40, left: 47, photo: PHOTOS.groupSelfie },
  { name: 'Pueblo de Guatapé', kind: 'foto', time: '11:00', top: 56, left: 70, photo: PHOTOS.recap[0] },
  { name: 'Almuerzo en el Malecón', kind: 'comida', time: '13:00', top: 62, left: 26, photo: PHOTOS.food },
  { name: 'Atardecer en la represa', kind: 'plan', time: '17:30', top: 78, left: 52, photo: PHOTOS.sunset },
];

/** Las fichas de la derecha del póster, con sus frases reales de grupo. */
const CARDS = [
  { name: 'Pueblo de Guatapé', photo: PHOTOS.recap[0], quote: '«Calles llenas de color e historias.»', people: 4 },
  { name: 'Malecón de Guatapé', photo: PHOTOS.food, quote: '«¡Comida deliciosa y la mejor compañía!»', people: 7 },
  { name: 'Atardecer en la represa', photo: PHOTOS.sunset, quote: '«Un cierre perfecto para el día.»', people: 5 },
];

const COMMENTS = [
  { who: 'Mariana Torres', when: 'Hace 2 h', text: 'La mejor vista del viaje' },
  { who: 'Santiago Ruiz', when: 'Hace 3 h', text: 'Suban temprano, la luz es espectacular' },
];

type View = 'mapa' | 'lugares' | 'recuerdos';

@Component({
  selector: 'app-popmap',
  imports: [FormsModule, ExperienceTools, Photo, PopIcon],
  templateUrl: './popmap.html',
  styleUrl: './popmap.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PopMap {
  constructor() { effect(() => { this.live.data().places; void this.live.loadMapPhotos(); }); }
  protected async uploadPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0]; input.value = '';
    if (!file || !this.current().id) return;
    const form = new FormData(); form.append('file', file);
    await this.live.act(`/places/${this.current().id}/photos`, {}, form);
    void this.live.loadMapPhotos();
  }
  protected readonly live = inject(ExperienceClient);
  private readonly router = inject(Router);
  protected readonly state = inject(PopspaceStateService);
  protected readonly ui = inject(UiService);
  protected readonly api = inject(SpaceClient);

  protected readonly legend = LEGEND;
  private readonly sanitizer = inject(DomSanitizer);
  protected readonly mapZoom = signal(1);
  protected commentText = '';
  protected readonly pins = computed(() => this.api.connected() ? this.live.data().places.map(p => ({...p, top: 50, left: 50, photo: this.live.mapPhotos()[p.photos[0]] || PHOTOS.cover})) : PINS.map((p,i) => ({...p, id: '', lat: [6.223,6.23,6.234,6.237,6.24][i], lng: [-75.179,-75.17,-75.159,-75.16,-75.15][i], note: '', comments: COMMENTS, likes: 0, liked: false, photos: []})));
  private readonly mapBounds = computed(() => {
    const p = this.current(); const d = .035 / this.mapZoom();
    return `https://www.openstreetmap.org/export/embed.html?bbox=${p.lng-d},${p.lat-d},${p.lng+d},${p.lat+d}&layer=mapnik&marker=${p.lat},${p.lng}`;
  });
  protected readonly mapUrl = computed(() => this.sanitizer.bypassSecurityTrustResourceUrl(this.mapBounds()));
  protected zoom(): void { this.mapZoom.update(v => v >= 4 ? 1 : v * 2); }
  protected async addComment(): Promise<void> {
    const p = this.current();
    if (p.id && this.commentText.trim() && await this.live.act(`/places/${p.id}/comments`, {text: this.commentText.trim()})) this.commentText = '';
  }
  protected like(): void { const p = this.current(); if (p.id) void this.live.act(`/places/${p.id}/like`, {}); }

  /** RC 1.0: a place's «recuerdo» shows the people who wrote there, never the
   * first members of the space as if they had been at the place. */
  protected readonly cards = computed(() => this.api.connected()
    ? this.pins().filter(p => p.note || p.comments.length).map(p => {
        const who = [...new Set(p.comments.map(c => c.who))];
        return {key: this.key(p), name: p.name, photo: p.photo, quote: p.note || p.comments[0]?.text,
          faces: who.slice(0, 3).map(n => ({name: n, photo: avatarFor(n)})), people: Math.max(0, who.length - 3)};
      })
    : CARDS.map(c => ({...c, key: c.name, faces: this.faces()})));
  /** Places are told apart by id in a real space (two can share a name). */
  protected key(p: {id?: string; name: string}): string { return p.id || p.name; }
  protected readonly comments = computed(() => this.api.connected() ? this.current().comments : COMMENTS);

  protected readonly view = signal<View>('mapa');
  protected readonly selected = signal<string>(PINS[0].name);

  protected pick(view: View): void { this.view.set(view); }

  protected readonly current = computed(() =>
    this.pins().find(p => this.key(p) === this.selected()) ?? this.pins()[0] ?? {...PINS[0], id: '', lat: 6.233, lng: -75.159, note: '', comments: [], likes: 0, liked: false, photos: []});

  protected color(kind: PlaceKind): string {
    return LEGEND.find(l => l.key === kind)?.color ?? 'var(--danger)';
  }

  protected icon(kind: PlaceKind): PopIconName {
    return LEGEND.find(l => l.key === kind)?.icon ?? 'pin';
  }

  protected label(kind: PlaceKind): string {
    return LEGEND.find(l => l.key === kind)?.label ?? 'Lugar';
  }

  /** La ruta del día: los pines en orden de hora. */
  protected readonly route = computed(() =>
    [...this.pins()].sort((a, b) => a.time.localeCompare(b.time)));

  /** El trazo que une los pines, en coordenadas del propio croquis. */
  protected readonly path = computed(() =>
    this.route().map((p, i) => `${i === 0 ? 'M' : 'L'}${p.left} ${p.top}`).join(' '));

  protected readonly stops = computed(() => this.route().length);

  protected avatar(name: string): string { return avatarFor(name); }

  protected readonly faces = computed(() => {
    const names = this.api.connected()
      ? this.api.members().map(m => m.display_name)
      : ['Mariana', 'Santi', 'Vale', 'Camila'];
    return names.slice(0, 3).map(n => ({ name: n, photo: avatarFor(n) }));
  });

  protected select(key: string): void {
    this.selected.set(key);
    this.view.set('mapa');
  }

  protected addPlace(): void { this.live.open('place'); }
  protected route1(): void {
    const p = this.current();
    window.open(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`, '_blank', 'noopener,noreferrer');
  }

  protected back(): void { void this.router.navigate(['/sala']); }
  protected share(): void { void this.router.navigate(['/invitar']); }
}
