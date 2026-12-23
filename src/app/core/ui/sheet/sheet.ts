/**
 * Bottom sheet — literal port of the prototype bottom-sheet layer with its 20
 * sheet contents and its switch-on-id rendering (`state.sheet` machinery).
 */

import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  HostListener,
  computed,
  effect,
  inject,
  signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

import { UiService, SHEET_TITLES } from '../../services/ui.service';
import { PopspaceStateService } from '../../services/popspace-state.service';
import { StudioClient } from '../../api/studio-client';
import { SpaceClient } from '../../api/space-client';
import { ago, expiryLabel } from '../../api/space-client';
import { DEFAULT_EVENT_ICON, realEventText, EVENT_ICONS } from '../../api/event-text';
import { AccessMode, ContentDto, LinkKind, ReadyAnswer, SpaceUpdateDto } from '../../api/dto';
import { Haptics } from '../../design/haptics';
import { safeHttpUrl } from '../../util/safe-url';
import { PHOTO_FILLS, AV } from '../../palettes';
import { Qr } from '../qr';
import { Ring } from '../ring';
import { Doodle } from '../doodle';
import { PopIcon, type PopIconName } from '../pop-icon';
import { Ghost } from '../ghost';

interface AgendaEntry {
  time: string;
  title: string;
  note: string;
  past: boolean;
}

interface AttendeeRow {
  initial: string;
  name: string;
  role: string;
  color: string;
  canKick: boolean;
  memberId?: string;
  isMe?: boolean;
  /** Bloque B: transient presence (server truth) — shown as a live dot. */
  online?: boolean;
  roleKey?: 'host' | 'cohost' | 'guest';
}

@Component({
  selector: 'popspace-sheet',
  imports: [Qr, Ring, FormsModule, Doodle, PopIcon, Ghost],
  templateUrl: './sheet.html',
  styleUrls: ['./sheet.scss', './sheet-panels.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SheetShell {
  protected readonly ui = inject(UiService);
  protected readonly state = inject(PopspaceStateService);
  protected readonly api = inject(SpaceClient);
  protected readonly studio = inject(StudioClient);
  private readonly router = inject(Router);
  private readonly haptics = inject(Haptics);
  private readonly el = inject(ElementRef);

  private readonly realFeatureSheets = effect(() => {
    if (!this.api.connected()) return;
    const id = this.ui.sheetId();
    const routes: Record<string, string> = {
      photos: '/galeria',
      checklist: '/plan',
      agenda: '/plan',
      poll: '/decisiones',
      places: '/popmap',
    };
    if (id && routes[id]) this.openFeature(routes[id]);
  });

  /* ── F-002b · a11y del panel: foco inicial, trampa de Tab y ESC ──────── */
  private lastFocus: HTMLElement | null = null;

  /** POPLINK: the clear link really does vanish with the sheet (§15.4 honesty). */
  private readonly forgetLink = effect(() => {
    if (this.ui.sheetId() === null) this.api.lastLink.set(null);
  });

  private readonly sheetFocus = effect(() => {
    const id = this.ui.sheetId();
    if (id) {
      this.lastFocus = document.activeElement as HTMLElement | null;
      setTimeout(() => {
        const panel = this.el.nativeElement.querySelector('.panel') as HTMLElement | null;
        const close = (panel?.querySelector('.close') ?? null) as HTMLElement | null;
        (close ?? panel)?.focus();
      }, 40);
    } else if (this.lastFocus && document.contains(this.lastFocus)) {
      this.lastFocus.focus();
      this.lastFocus = null;
    }
  });

  @HostListener('document:keydown', ['$event'])
  onKey(e: KeyboardEvent): void {
    if (!this.ui.sheetId()) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      this.ui.closeSheet();
      return;
    }
    if (e.key !== 'Tab') return;
    const panel = this.el.nativeElement.querySelector('.panel');
    if (!panel) return;
    const items = Array.from(
      panel.querySelectorAll(
        'button:not([disabled]):not([hidden]), a[href], input:not([disabled]):not([type=hidden]), textarea:not([disabled]), [tabindex="0"]',
      ),
    ) as HTMLElement[];
    if (items.length === 0) {
      e.preventDefault();
      (panel as HTMLElement).focus();
      return;
    }
    const first = items[0];
    const last = items[items.length - 1];
    const active = document.activeElement as HTMLElement | null;
    const i = active ? items.indexOf(active) : -1;
    if (e.shiftKey && i <= 0) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && i === items.length - 1) {
      e.preventDefault();
      first.focus();
    }
  }

  /** Decorative photo gradients (prototype PHOTO_FILLS). */
  protected readonly fills = PHOTO_FILLS;

  /** People sheet rows — real members when connected, demo cast otherwise. */
  protected readonly people = computed<AttendeeRow[]>(() => {
    if (!this.api.connected()) {
      return [
        { initial: 'S', name: 'Sara', role: 'ANFITRIONA', color: AV[0], canKick: true },
        {
          initial: 'M',
          name: (this.state.guest() || 'Michael') + ' (tú)',
          role: 'INVITADO',
          color: AV[5],
          canKick: false,
        },
        { initial: 'J', name: 'Juan', role: 'INVITADO', color: AV[1], canKick: true },
        { initial: 'L', name: 'Lucía', role: 'INVITADO', color: AV[2], canKick: true },
        { initial: 'T', name: 'Tomás', role: 'INVITADO', color: AV[3], canKick: true },
        {
          initial: 'A',
          name: 'Ana',
          role: 'INVITADA · ENTRÓ HACE 2 MIN',
          color: AV[4],
          canKick: true,
        },
      ];
    }
    const meId = this.api.me()?.id;
    return this.api.members().map((m) => {
      const role =
        m.role === 'host' ? 'ANFITRIÓN' : m.role === 'cohost' ? 'COANFITRIÓN' : 'INVITADO';
      const extra = m.checkin_at ? ' · LLEGÓ ✓' : '';
      return {
        initial: m.display_name.trim().charAt(0).toUpperCase(),
        name: m.id === meId ? m.display_name + ' (tú)' : m.display_name,
        role: role + extra,
        color: AV[m.avatar % AV.length],
        canKick: false, // A no-kick: actions are transfer/promote below (server-checked)
        memberId: m.id,
        isMe: m.id === meId,
        online: m.online === true,
        roleKey: m.role,
      } satisfies AttendeeRow & { memberId: string; isMe: boolean };
    });
  });

  protected readonly title = computed(() => {
    const id = this.ui.sheetId();
    return id ? SHEET_TITLES[id] : '';
  });

  protected goRecap(): void {
    this.ui.closeSheet();
    void this.router.navigate(['/recap']);
  }

  /* ── Bloque F-002 · hojas honestas en espacio real ───────────────────── */

  /** Feed completo real (hoja ACTIVIDAD): la misma voz que el EN VIVO de la sala. */
  protected readonly realFeed = computed(() =>
    this.api.events().map((e, i) => {
      const p = (e.payload ?? {}) as Record<string, string>;
      return {
        id: i,
        initial: String(
          p['from_name'] ?? p['author_name'] ?? p['member_name'] ?? p['display_name'] ?? '·',
        )
          .charAt(0)
          .toUpperCase(),
        text: realEventText(e.type, p),
        when: ago(e.created_at),
        color: AV[i % AV.length],
      };
    }),
  );

  /** MOMENTS reales: la historia automática construida SOLO con eventos del servidor. */
  protected readonly realMoments = computed(() => {
    const evs = this.api.events();
    const rows = evs.map((e, i) => {
      // El cierre del Ready Check llega como respuesta con all_voted (ver roadmap 14.6).
      const p = (e.payload ?? {}) as Record<string, unknown>;
      const votes = typeof p['votes'] === 'number' ? (p['votes'] as number) : 0;
      const tally = (p['tally'] ?? {}) as Record<string, number>;
      const closing = e.type === 'ready.response' && p['all_voted'] === true;
      return {
        id: i,
        type: e.type,
        time: new Date(e.created_at).toLocaleTimeString('es-CO', {
          hour: '2-digit',
          minute: '2-digit',
        }),
        icon: EVENT_ICONS[e.type] ?? DEFAULT_EVENT_ICON,
        text: realEventText(e.type, (e.payload ?? {}) as Record<string, string>),
        closing,
        allReady: closing && votes > 0 && (tally['listo'] ?? 0) === votes,
      };
    });
    // Hitos: la PRIMERA ocurrencia de cada tipo importante + cada cierre del check.
    const milestones = new Set(['member.joined', 'broadcast.created', 'checkin.done']);
    const firstAt = new Map<string, number>();
    for (const r of [...rows].reverse()) {
      if (milestones.has(r.type) && !firstAt.has(r.type)) firstAt.set(r.type, r.id);
    }
    return rows.map((r) => ({
      ...r,
      badge: r.closing
        ? r.allReady
          ? 'HITO · FUE UN SÍ DEL GRUPO'
          : 'HITO · DECISIÓN TOMADA'
        : firstAt.get(r.type) === r.id
          ? r.type === 'broadcast.created'
            ? 'HITO · PRIMER ANUNCIO'
            : r.type === 'checkin.done'
              ? 'HITO · PRIMERA LLEGADA'
              : 'HITO · NACIÓ'
          : null,
    }));
  });

  /** Presencia real de la hoja Personas: tres verdades DISTINTAS del servidor
   *(connection viva ≠ llegada registrada ≠ fuera) — spec §12 privacidad. */
  protected readonly whereReal = computed(() => {
    const ms = this.api.members();
    const online = ms.filter((m) => m.online).length;
    const arrived = ms.filter((m) => m.checkin_at).length;
    return [
      { dot: '#0E7C66', count: String(online), label: 'en línea ahora' },
      { dot: '#FF4A17', count: String(arrived), label: 'llegó ✓ (check-in)' },
      { dot: 'rgb(var(--ink-rgb) / .3)', count: String(ms.length - online), label: 'fuera por ahora' },
    ];
  });

  protected realNotesCount(): number {
    return this.api.notes().length;
  }
  protected realLinksCount(): number {
    return this.api.links().length;
  }

  protected goClosing(): void {
    this.openFeature('/cierre');
  }
  protected goFinished(): void {
    if (this.api.connected()) { this.ui.closeSheet(); void this.router.navigate(['/']); }
    else this.openFeature('/finalizado');
  }

  /** Prototype static agenda for the sheet. */
  protected readonly agenda: AgendaEntry[] = [
    { time: '10:00', title: 'Salida', note: 'PUNTO DE ENCUENTRO: EL POBLADO', past: true },
    { time: '12:00', title: 'Llegada', note: 'CHECK-IN EN LA CASA', past: true },
    { time: '13:00', title: 'Almuerzo', note: 'SIGUIENTE · EN 40 MIN', past: false },
    { time: '16:00', title: 'Actividad', note: 'LANCHA + PIEDRA', past: false },
    { time: '20:00', title: 'Cena', note: 'TURNO DE JUAN', past: false },
  ];

  /** Prototype whereGroups (people sheet, “¿dónde está todo el mundo?”). */
  protected readonly whereGroups = [
    { dot: '#0E7C66', count: '4', label: 'en el evento' },
    { dot: '#E8A33D', count: '2', label: 'en camino' },
    { dot: 'rgb(var(--ink-rgb) / .3)', count: '1', label: 'en punto de encuentro' },
  ];

  protected readonly allAddOptions: {
    icon: PopIconName;
    label: string;
    sub: string;
    act: () => void;
  }[] = [
    {
      icon: 'camera',
      label: 'Foto',
      sub: 'CÁMARA',
      act: () => {
        if (this.api.connected()) {
          this.openFeature('/galeria');
        } else {
          this.demoCamera();
        }
      },
    },
    { icon: 'albums', label: 'Archivo', sub: 'SUBIR', act: () => this.ui.openSheet('files') },
    { icon: 'note', label: 'Nota', sub: 'RÁPIDA', act: () => this.ui.openSheet('notes') },
    { icon: 'link', label: 'Enlace', sub: 'PEGAR', act: () => this.ui.openSheet('links') },
    {
      icon: 'vote',
      label: 'Decidir algo',
      sub: 'ENCUESTA',
      act: () =>
        this.api.connected() ? this.openFeature('/decisiones') : this.ui.openSheet('poll'),
    },
    { icon: 'hand', label: '¿Listos?', sub: 'READY CHECK', act: () => this.openReady() },
    {
      icon: 'checkbox',
      label: 'Tarea',
      sub: 'PREPARATIVOS',
      act: () =>
        this.api.connected() ? this.openFeature('/plan') : this.ui.openSheet('checklist'),
    },
    {
      icon: 'pin',
      label: 'Lugar',
      sub: 'UBICACIÓN',
      act: () => (this.api.connected() ? this.openFeature('/popmap') : this.ui.openSheet('places')),
    },
    { icon: 'money', label: 'Gasto', sub: 'QUIÉN PAGÓ', act: () => this.ui.openSheet('expenses') },
    { icon: 'megaphone', label: 'Anuncio', sub: 'SOLO ANFITRIÓN', act: () => this.openBroadcast() },
    {
      icon: 'bolt',
      label: 'Importante',
      sub: 'AVISO URGENTE',
      act: () => {
        if (this.api.connected()) {
          // Lo urgente real ES el anuncio del servidor (kind=cambio) — no una alerta local.
          this.ui.flash('Lo urgente real = anuncio · cambio de planes');
          this.openBroadcast();
        } else {
          this.state.raiseAlert();
        }
      },
    },
  ];

  protected readonly addOptions = computed(() =>
    this.allAddOptions.filter(
      (o) => !this.api.connected() || !['Archivo', 'Gasto'].includes(o.label),
    ),
  );
  protected openFeature(path: string): void {
    this.ui.closeSheet();
    void this.router.navigate([path], {
      queryParams: this.api.connected() ? { code: this.api.shortCode() } : { demo: 'guatape' },
    });
  }
  protected openQr(): void {
    this.openFeature('/qr');
  }
  protected readonly takeout = computed<
    { icon: PopIconName; label: string; sub: string; act: () => void }[]
  >(() => {
    const demo = !this.api.connected();
    if (!demo)
      return [
        {
          icon: 'camera',
          label: 'Guardar fotos',
          sub: 'TUS FOTOS EN UN ZIP',
          act: () => {
            void this.studio.download(true);
          },
        },
        {
          icon: 'download',
          label: 'Descargar todo',
          sub: 'FOTOS, NOTAS Y RECUERDOS EN UN ZIP',
          act: () => {
            void this.studio.download();
          },
        },
      ];
    const exportFlash = () => this.ui.flash('La descarga se activa en tus propios espacios.');
    return [
      {
        icon: 'camera',
        label: 'Guardar fotos',
        sub: demo
          ? this.photosLen().toString() + ' IMÁGENES'
          : `${this.api.contents().filter((c) => c.kind === 'foto').length} IMÁGENES · LLEGAN EN C`,
        act: exportFlash,
      },
      { icon: 'albums', label: 'Descargar archivos', sub: 'AÚN SIN ALMACENAJE', act: exportFlash },
      {
        icon: 'note',
        label: 'Exportar notas',
        sub: `${demo ? 3 : this.realNotesCount()} NOTAS · TXT`,
        act: exportFlash,
      },
      {
        icon: 'calendar',
        label: 'Exportar agenda',
        sub: demo ? '5 MOMENTOS · ICS' : 'SIN AGENDA DEL SERVIDOR AÚN',
        act: exportFlash,
      },
      {
        icon: 'vote',
        label: 'Guardar resultados',
        sub: demo ? '1 DECISIÓN' : 'SIN ENCUESTAS DEL SERVIDOR AÚN',
        act: exportFlash,
      },
      { icon: 'download', label: 'Descargar todo', sub: 'UN SOLO ZIP', act: exportFlash },
    ];
  });

  protected readonly allExtendOptions = [
    { label: '+1 hora', sub: 'SOLO UN RATO MÁS', secs: 3600 },
    { label: '+24 horas', sub: 'UN DÍA ENTERO', secs: 86400 },
    { label: '+7 días', sub: 'UNA SEMANA', secs: 7 * 86400 },
  ];

  protected readonly extendOptions = computed(() =>
    this.allExtendOptions.filter((o) => !this.api.connected() || o.secs === 7 * 86400),
  );

  protected readonly qrKinds: { icon: PopIconName; label: string; sub: string }[] = [
    { icon: 'exit', label: 'Entrar al espacio', sub: 'QR PRINCIPAL' },
    { icon: 'camera', label: 'Subir fotos', sub: 'DROP BOX · SIN ENTRAR' },
    { icon: 'vote', label: 'Votar la encuesta', sub: 'ABRE LA DECISIÓN' },
    { icon: 'calendar', label: 'Ver la agenda', sub: 'SOLO LECTURA' },
  ];

  protected readonly demoUrl = `${location.origin}/sala?demo=guatape`;

  protected readonly accessModes: { label: string; key: AccessMode }[] = [
    { label: 'Cualquiera con el código o el QR', key: 'abierto' },
    { label: 'Solo personas invitadas', key: 'por_invitacion' },
  ];
  /** Demo keeps its own local value; connected mode always reads the server. */
  private readonly demoAccess = signal<AccessMode>('abierto');
  protected readonly accessMode = computed<AccessMode>(() =>
    this.api.connected() ? (this.api.space()?.access_mode ?? 'abierto') : this.demoAccess(),
  );
  protected readonly surpriseOn = computed(() =>
    this.api.connected() ? !!this.api.space()?.surprise_photos : this.state.surprise(),
  );
  protected setAccess(key: AccessMode): void {
    if (!this.api.connected()) {
      this.demoAccess.set(key);
      return;
    }
    if (key === this.accessMode()) return;
    void this.saveAccess({ access_mode: key });
  }
  protected toggleSurprise(): void {
    if (!this.api.connected()) {
      this.state.toggleSurprise();
      return;
    }
    void this.saveAccess({ surprise_photos: !this.surpriseOn() });
  }
  private async saveAccess(changes: SpaceUpdateDto): Promise<void> {
    if (!this.api.isOwner()) return;
    try {
      await this.api.updateSpace(changes);
      this.haptics.fire('select');
      this.ui.flash('Guardado');
    } catch {
      this.haptics.fire('error');
      this.ui.flash('No se pudo guardar. Intenta de nuevo');
    }
  }

  /** Closes the sheet and opens a real screen of this space. */
  protected goTo(path: string): void {
    this.openFeature(path);
  }

  /** Only http(s) links are ever opened; anything else (javascript:, data:…) is ignored. */
  protected safeUrl(raw: unknown): string | null {
    return safeHttpUrl(raw);
  }
  protected openLink(e: Event, raw: unknown): void {
    if (!this.safeUrl(raw)) {
      e.preventDefault();
      this.ui.flash('Este enlace no es válido');
    }
  }

  private photosLen() {
    return this.state.photos().length;
  }

  /** Prototype “ABRIENDO CÁMARA…” choreography for the Add sheet photo tile. */
  protected demoCamera(): void {
    this.ui.closeSheet();
    this.ui.flash('Abriendo cámara…');
    setTimeout(() => {
      this.state.addPhoto();
      this.ui.openSheet('photos');
    }, 800);
  }

  /** Real-camera variant (A: the drop lands as a decorative placeholder row). */
  protected demoCameraReal(): void {
    this.ui.closeSheet();
    this.ui.flash('Fotografías colectivas · fase B (storage)');
  }

  /* ── FASE A real actions — role/expiry rules live on the server; the UI
     only reflects what the API answers (honest flashes, no fake success). ── */

  /** Ready Check: opens the live one, or starts a new one (host only). */
  protected openReady(): void {
    if (!this.api.connected()) {
      this.ui.flash('Solo prototipo · sin backend');
      return;
    }
    if (this.api.ready()) {
      this.ui.openSheet('ready');
      return;
    }
    if (!this.api.isHost()) {
      this.ui.flash('Ningún Ready Check abierto · sabrás cuando el anfitrión lance uno');
      return;
    }
    void this.launchReady();
  }

  /** Creates the check server-side (A2), then opens its sheet. */
  protected async launchReady(): Promise<void> {
    if (this.readySending()) return;
    this.readySending.set(true);
    try {
      await this.api.startReady('¿Estamos listos?');
      this.ui.openSheet('ready');
      this.ui.flash('Ready Check enviado · todos votan en vivo');
    } catch {
      this.ui.flash('Solo el anfitrión puede lanzar el Ready Check');
    } finally {
      this.readySending.set(false);
    }
  }

  /** Broadcast compose opens for hosts; guests get the honest flash. */
  protected openBroadcast(): void {
    this.ui.openSheet('broadcast');
  }

  protected readonly bcText = signal('');
  protected readonly bcKind = signal<'anuncio' | 'cambio'>('anuncio');
  protected readonly bcSending = signal(false);

  protected setKind(k: 'anuncio' | 'cambio'): void {
    this.bcKind.set(k);
  }

  protected async publishBroadcast(): Promise<void> {
    if (this.bcSending()) return;
    if (!this.bcText().trim()) {
      this.ui.flash('Escribe el anuncio primero');
      return;
    }
    this.bcSending.set(true);
    try {
      await this.api.publishBroadcast(this.bcText().trim(), this.bcKind());
      this.bcText.set('');
      this.ui.closeSheet();
      this.ui.flash('Publicado · sincronizado en vivo');
    } catch {
      this.ui.flash('Solo el anfitrión puede publicar');
    } finally {
      this.bcSending.set(false);
    }
  }

  protected readonly readySending = signal(false);

  protected async voteReady(answer: ReadyAnswer): Promise<void> {
    if (this.readySending()) return;
    this.readySending.set(true);
    try {
      await this.api.voteReady(answer);
      this.ui.flash('Respuesta registrada');
    } catch {
      this.ui.flash('Ya votaste · el servidor lo recuerda');
    } finally {
      this.readySending.set(false);
    }
  }

  protected async checkinFromSheet(): Promise<void> {
    try {
      await this.api.checkin();
    } catch {
      this.ui.flash('Ya registraste tu llegada');
    }
  }

  protected async transferHost(row: AttendeeRow): Promise<void> {
    if (!row.memberId) return;
    try {
      await this.api.transferHost(row.memberId);
      this.ui.closeSheet();
    } catch {
      this.ui.flash('Solo el anfitrión puede transferir');
    }
  }

  protected async promoteMember(row: AttendeeRow): Promise<void> {
    if (!row.memberId) return;
    try {
      await this.api.promote(row.memberId);
      this.ui.flash(`${row.name} cambió de rol`);
    } catch {
      this.ui.flash('Solo el anfitrión puede gestionar roles');
    }
  }

  /* ── Bloque B · acceso ───────────────────────────────────────────────── */

  protected readonly invitesLoading = signal(false);

  /** Session revocation: cut a guest's access — server checks role + target. */
  protected async revokeMember(row: AttendeeRow): Promise<void> {
    if (!row.memberId || row.isMe) return;
    try {
      await this.api.revokeMember(row.memberId);
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      if (code === 'member_protected') {
        this.ui.flash('Anfitrión y coanfitrión no se retiran así');
      } else {
        this.ui.flash('No se pudo retirar el acceso');
      }
    }
  }

  /**
   * POPLINK (§15.4) — the purposes a host can hand out. `entrada` keeps the
   * Bloque B behaviour; `pantalla` is the POPLIVE display link, which is why it
   * reads differently: it is not a door.
   */
  protected readonly purposes: { kind: LinkKind; tag: string; hint: string }[] = [
    { kind: 'entrada', tag: 'ENTRADA', hint: 'Entrar al espacio' },
    { kind: 'fotos', tag: 'FOTOS', hint: 'Soltar fotos' },
    { kind: 'voto', tag: 'VOTO', hint: 'Responder la decisión' },
    { kind: 'agenda', tag: 'AGENDA', hint: 'Ver el plan' },
    { kind: 'confirmacion', tag: 'CONFIRMAR', hint: 'Confirmar llegada' },
    // RC 1.0: `pantalla` stays a valid server kind, but no route redeems it
    // yet (there is no read-only display session), so the sheet no longer
    // hands one out. The host shows POPLIVE on a TV from their own phone with
    // «Abrir pantalla del evento». See ROADMAP §23.
  ];

  /** POLISH 004: own expiry for a new link (the space's end still caps it). */
  protected readonly expiryOptions: { label: string; hours: number | null }[] = [
    { label: 'Hasta que cierre', hours: null },
    { label: '24 horas', hours: 24 },
    { label: '7 días', hours: 168 },
  ];
  protected readonly inviteExpiry = signal<number | null>(null);

  protected expiryText(iso: string): string {
    return expiryLabel(iso).toLowerCase();
  }

  protected async regenerateInvite(id: string): Promise<void> {
    this.invitesLoading.set(true);
    try {
      await this.api.regenerateInvite(id);
      this.haptics.fire('success');
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      this.haptics.fire('error');
      this.ui.flash(
        code === 'space_locked' ? 'El espacio ya cerró · no se crean enlaces' : 'No se pudo regenerar',
      );
    } finally {
      this.invitesLoading.set(false);
    }
  }

  protected async newInvite(kind: LinkKind = 'entrada'): Promise<void> {
    this.invitesLoading.set(true);
    try {
      await this.api.createInvite(kind, true, this.inviteExpiry());
    } catch (e) {
      const code = e instanceof Error ? e.message : '';
      this.ui.flash(
        code === 'space_locked'
          ? 'El espacio ya cerró · no se crean enlaces'
          : 'Solo el anfitrión crea accesos',
      );
    } finally {
      this.invitesLoading.set(false);
    }
  }

  /** Purpose tag for the audit rows (an old `entrada` row keeps reading right). */
  protected kindTag(kind: string): string {
    return this.purposes.find((p) => p.kind === kind)?.tag ?? kind.toUpperCase();
  }

  protected async revokeInvite(id: string): Promise<void> {
    try {
      await this.api.revokeInvite(id);
    } catch {
      this.ui.flash('No se pudo revocar');
    }
  }

  protected inviteCount(): number {
    const list = this.api.invites();
    return list.filter((i) => i.revoked_at === null).length;
  }

  protected revokedLabel(i: { revoked_at: string | null; unusable?: string | null }): string {
    switch (i.unusable) {
      case 'invitation_revoked':
        return 'REVOCADO';
      case 'invitation_expired':
        return 'CADUCADO';
      case 'invitation_used':
        return 'AGOTADO';
      case 'space_locked':
        return 'CERRADO';
    }
    return i.revoked_at ? 'REVOCADO' : 'ACTIVO';
  }

  protected usesLabel(i: { uses: number; max_uses: number | null }): string {
    return `${i.uses} USOS${i.max_uses != null ? ` / ${i.max_uses}` : ''}`;
  }

  protected addNote(): void {
    if (!this.noteText().trim()) return;
    this.api
      .createNote(this.noteText().trim())
      .then(() => this.noteText.set(''))
      .catch(() => this.ui.flash('No se pudo guardar · intenta de nuevo'));
  }

  protected readonly linkText = signal('');

  /** Quick Drop A: real link rows when connected, prototype list otherwise. */
  protected addLink(): void {
    if (!this.linkText().trim()) return;
    this.api
      .createLink(this.linkText())
      .then(() => this.linkText.set(''))
      .catch(() => this.ui.flash('No se pudo guardar el enlace'));
  }

  protected readonly noteText = signal('');

  /** Ready sheet meta line (poll sheet parity). */
  /** Escena de decisión en vivo: progresión real del Ready Check (Bloque 005). */
  protected readonly readyLive = computed(() => {
    const r = this.api.ready();
    if (!r) return null;
    const total = r.members_count || this.api.members().length;
    const allVoted = total > 0 && r.votes.length >= total;
    return {
      voted: r.votes.length,
      total,
      yes: r.tally['listo'] ?? 0,
      done: r.closed || allVoted,
      allYes: (r.closed || allVoted) && total > 0 && (r.tally['listo'] ?? 0) === total,
    };
  });

  protected readonly personasN = computed(() => this.api.members().length);

  /** HOST CENTER: presencia viva real (conexiones del WS). */
  protected readonly onlineN = computed(() => this.api.members().filter((m) => m.online).length);

  protected readonly readyMeta = computed(() => {
    const r = this.api.ready();
    if (!r) return 'READY CHECK';
    if (r.closed) return 'CERRADO · RESULTADO ' + (r.tally['listo'] ?? 0) + ' LISTO';
    return `${r.votes.length} DE ${r.members_count} RESPONDIERON`;
  });

  protected readonly readyHint = computed(() => {
    const r = this.api.ready();
    if (!r) return '';
    if (r.closed) return 'CERRADO AUTOMÁTICAMENTE · TODOS VOTARON';
    if (r.my_vote) return 'TU RESPUESTA: ' + r.my_vote.toUpperCase() + ' · ESPERANDO AL RESTO';
    return 'TOCA TU RESPUESTA · SE CIERRA CUANDO TODOS VOTEN';
  });

  protected readonly readyOptions: { k: ReadyAnswer; emoji: string; label: string }[] = [
    { k: 'listo', emoji: '✅', label: 'Listo' },
    { k: 'falta', emoji: '⚠️', label: 'Me falta algo' },
    { k: 'aun_no', emoji: '⏳', label: 'Todavía no' },
  ];

  protected myReady(): ReadyAnswer | null {
    return this.api.ready()?.my_vote ?? null;
  }

  protected readyCount(k: ReadyAnswer): number {
    return this.api.ready()?.tally[k] ?? 0;
  }

  protected readyPct(k: ReadyAnswer): string {
    const r = this.api.ready();
    if (!r) return '0%';
    const total = r.votes.length;
    if (total === 0) return '0%';
    return Math.round(((r.tally[k] ?? 0) / total) * 100) + '%';
  }

  protected agoNote(iso: string): string {
    return 'HACE ' + ago(iso).toUpperCase();
  }

  protected async toggleNoteVisibility(n: ContentDto): Promise<void> {
    const next = n.visibility === 'espacio' ? 'autorizados' : 'espacio';
    try {
      await this.api.setContentVisibility(n.id, next);
      this.ui.flash(
        n.author_id === this.api.me()?.id
          ? 'Visibilidad actualizada'
          : 'Cambio del anfitrión aplicado',
      );
    } catch {
      this.ui.flash('Solo el autor o el anfitrión cambian la visibilidad');
    }
  }

  protected async extendTime(secs: number, label: string): Promise<void> {
    if (this.api.connected()) {
      if (await this.studio.live.act('/studio/extend', {})) {
        await this.api.retryConnection();
        this.ui.closeSheet();
        this.ui.flash('Siete días más para vivir juntos');
      }
      return;
    }
    this.state.extend(secs, label);
    this.ui.closeSheet();
  }
}
