/**
 * Real event language — single source of the human text for server SpaceEvents.
 * Used by the room's EN VIVO feed, the ACTIVIDAD sheet and the REAL Moments
 * story. Nothing invents copy here: unknown types fall back to their machine
 * name so silence never turns into fiction.
 */

import type { PopIconName } from '../ui/pop-icon';

export type EventPayload = Record<string, string>;

/**
 * Cada tipo de evento del servidor con su pictograma de la casa. Son trazos de
 * la familia PopIcon, no emojis: el historial es cromática de interfaz
 * (Master Visual §19). `DEFAULT_EVENT_ICON` cubre los tipos que un bloque
 * futuro añada sin que el log se quede mudo.
 */
export const EVENT_ICONS: Record<string, PopIconName> = {
  'member.joined': 'users',
  'broadcast.created': 'megaphone',
  'broadcast.acked': 'eye',
  'ready.created': 'hand',
  'ready.response': 'hand',
  'ready.closed': 'check',
  'checkin.done': 'pin',
  'host.transferred': 'crown',
  'host.transferred-back': 'crown',
  'promoted.cohost': 'star',
  'role.back_to_guest': 'star',
  'checkin.done-again': 'pin',
  'invitation.created': 'link',
  'invitation.revoked': 'lock',
  'member.removed': 'exit',
  'space.updated': 'sliders',
  'content.created': 'note',
  'content.visibility': 'eye',
  'content.removed': 'trash',
  'popshot.opened': 'camera',
  'popshot.photo': 'camera',
  'popshot.closed': 'camera',
  // Expansión: el historial dice que algo pasó, nunca cuánto, dónde ni qué decía.
  'radar.meet_point': 'compass',
  'radar.arrived': 'locate',
  'split.expense': 'receipt',
  'split.payment': 'money',
  'memories.card': 'memories',
  'memories.album': 'memories',
  'cinema.project': 'film',
  'ecosystem.prefs': 'eye',
};

export const DEFAULT_EVENT_ICON: PopIconName = 'bolt';

export function realEventText(type: string, rawPayload: EventPayload): string {
  const p = (rawPayload ?? {}) as EventPayload;
  const who = p['member_name'] ?? p['from_name'] ?? 'Alguien';
  switch (type) {
    case 'member.joined': return `${p['display_name'] ?? who} entró a la sala`;
    case 'broadcast.created': return `${p['author_name'] ?? 'El anfitrión'} publicó un anuncio`;
    case 'broadcast.acked': return `${who} confirmó el anuncio`;
    case 'ready.created': return `${p['author_name'] ?? 'El anfitrión'} preguntó ¿estamos listos?`;
    case 'ready.response': return `${who} respondió al Ready Check`;
    case 'ready.closed': return 'Ready Check cerrado · todos respondieron';
    case 'checkin.done': return `${who} llegó · check-in ✓`;
    case 'host.transferred': return `${p['from_name'] ?? 'El anfitrión'} entregó a ${p['to_name'] ?? '…'} el anfitrión`;
    case 'promoted.cohost': return `${who} es coanfitrión`;
    case 'role.back_to_guest': return `${who} volvió a invitado`;
    case 'content.created':
      return `${p['author_name'] ?? 'Alguien'} añadió ${p['kind'] === 'enlace' ? 'un enlace' : p['kind'] === 'nota' ? 'una nota' : 'contenido'}`;
    case 'content.visibility': return `${p['author_name'] ?? 'Alguien'} ajustó una visibilidad`;
    case 'content.removed': return `${p['author_name'] ?? 'Alguien'} retiró un contenido`;
    case 'invitation.created': return `${p['by'] ?? 'El anfitrión'} creó un enlace de acceso`;
    case 'invitation.revoked': return `${p['by'] ?? 'El anfitrión'} revocó un enlace de acceso`;
    case 'space.updated': return `${p['by'] ?? 'El anfitrión'} actualizó los datos del espacio`;
    case 'member.removed': return `${p['by'] ?? 'El anfitrión'} retiró el acceso a ${p['display_name'] ?? 'un invitado'}`;
    case 'live.poll': return `${p['author_name']} actualizó la encuesta`;
    case 'live.vote': return `${p['author_name']} votó en la encuesta`;
    case 'live.reaction': return `${p['author_name']} celebró el momento`;
    case 'play.progress': return `${p['author_name']} avanzó en Popplay`;
    case 'map.place': return `${p['author_name']} añadió un lugar al mapa`;
    case 'map.comment': return `${p['author_name']} dejó una historia en el mapa`;
    case 'map.like': return `${p['author_name']} actualizó sus lugares favoritos`;
    case 'map.photo': return `${p['author_name']} sumó una foto al mapa`;
    case 'capsule.sealed': return 'La Popcápsula tiene fecha de apertura';
    case 'capsule.contribution': return `${p['author_name']} guardó un recuerdo bajo llave`;
    case 'plan.created': return `${p['author_name']} propuso ${p['title'] ?? 'un plan'}`;
    case 'plan.changed': return `${p['author_name']} actualizó ${p['title'] ?? 'el plan'}`;
    case 'plan.checklist': return `${p['author_name']} actualizó la checklist`;
    case 'chat.message': return `${p['author_name']} escribió al grupo`;
    case 'chat.removed': return p['by_moderator'] ? 'El anfitrión quitó un mensaje del chat' : `${p['author_name']} quitó un mensaje del chat`;
    case 'member.travel': return `${p['author_name']} actualizó su estado de llegada`;
    case 'gallery.photo': return `${p['author_name']} compartió una foto`;
    case 'gallery.like': return `${p['author_name']} guardó un momento favorito`;
    case 'memory.updated': return `${p['author_name']} personalizó el recuerdo del viaje`;
    case 'invitation.design': return `${p['author_name']} preparó una invitación`;
    case 'space.extended': return 'El anfitrión añadió siete días al espacio';
    case 'radar.meet_point':
      return p['action'] === 'cancelled'
        ? `${p['author_name'] ?? 'Alguien'} canceló el punto de encuentro ${p['title'] ?? ''}`.trim()
        : `${p['author_name'] ?? 'Alguien'} propuso encontrarse en ${p['title'] ?? 'un punto'}`;
    case 'radar.arrived': return `${p['author_name'] ?? 'Alguien'} llegó a ${p['title'] ?? 'el punto de encuentro'}`;
    case 'split.expense': return `${p['author_name'] ?? 'Alguien'} actualizó las cuentas del grupo`;
    case 'split.payment': return `${p['author_name'] ?? 'Alguien'} movió un pago en las cuentas`;
    case 'memories.card': return memoriesText(p);
    case 'memories.album': return `${p['author_name'] ?? 'Alguien'} ordenó un álbum de recuerdos`;
    case 'cinema.project':
      return p['action'] === 'finale'
        ? 'La película final del espacio está lista'
        : p['action'] === 'deleted'
          ? `${p['author_name'] ?? 'Alguien'} retiró una película`
          : `${p['author_name'] ?? 'Alguien'} trabaja en una película`;
    case 'ecosystem.prefs': return `${p['author_name'] ?? 'El anfitrión'} eligió las experiencias de la sala`;
    default: return type;
  }
}

function memoriesText(p: EventPayload): string {
  const who = p['author_name'] ?? 'Alguien';
  switch (p['action']) {
    case 'created': return `${who} guardó un recuerdo`;
    case 'reacted': return `${who} reaccionó a un recuerdo`;
    case 'commented': return `${who} comentó un recuerdo`;
    case 'highlighted': return `${who} destacó un recuerdo`;
    case 'video': return `${who} sumó un vídeo a un recuerdo`;
    case 'deleted': return `${who} quitó un recuerdo`;
    default: return `${who} actualizó un recuerdo`;
  }
}
