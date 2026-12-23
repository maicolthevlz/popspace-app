/**
 * DTO mirror of the FastAPI contracts (backend/app/schemas/*).
 *
 * Field names intentionally match the wire format 1:1 (snake_case) so the
 * mapping layer lives only HERE, and every screen keeps consuming the same
 * shapes as the demo store.
 */

export type MemberRole = 'host' | 'cohost' | 'guest';
export type ReadyAnswer = 'listo' | 'falta' | 'aun_no';

/** POPLINK (§15.4) — the purpose a link carries. Mirror of `models.invitations.KINDS`. */
export type LinkKind = 'entrada' | 'fotos' | 'voto' | 'agenda' | 'confirmacion' | 'pantalla';

export interface SpaceDto {
  id: string;
  short_code: string;
  title: string;
  emoji: string;
  type: string;
  status: 'activa' | 'congelada' | 'finalizada';
  created_at: string;
  expires_at: string;
  /** POLISH 007: el servidor borra todo (filas y archivos) en este momento. */
  purge_at?: string;
  /* POLISH BLOCK 003 — elegido al crear/editar, guardado en el servidor. */
  description: string | null;
  /** Fechas del plan (YYYY-MM-DD), opcionales. */
  starts_on: string | null;
  ends_on: string | null;
  access_mode: AccessMode;
  /** Mientras el espacio está activo, cada quien ve solo sus fotos de galería. */
  surprise_photos: boolean;
}

/** abierto: basta el código · por_invitacion: hace falta un enlace de invitación. */
export type AccessMode = 'abierto' | 'por_invitacion';

export interface SpaceCreateDto {
  title: string;
  emoji: string;
  type: string;
  lifespan_secs: number;
  host_name: string;
  description?: string | null;
  starts_on?: string | null;
  ends_on?: string | null;
  access_mode?: AccessMode;
  surprise_photos?: boolean;
}

/** PATCH /spaces/{code}: solo lo que cambia. `null` borra descripción o fechas. */
export type SpaceUpdateDto = Partial<
  Pick<
    SpaceDto,
    'title' | 'emoji' | 'description' | 'starts_on' | 'ends_on' | 'access_mode' | 'surprise_photos'
  >
>;

export interface MemberDto {
  id: string;
  display_name: string;
  avatar: number;
  role: MemberRole;
  joined_at: string;
  checkin_at: string | null;
  /** Bloque B: transient WS presence + revocation state (server truth). */
  online?: boolean;
  revoked_at?: string | null;
}

export interface InvitationDto {
  id: string;
  kind: string;
  label: string | null;
  uses: number;
  max_uses: number | null;
  created_at: string;
  created_by_name?: string | null;
  revoked_at: string | null;
  /** POLISH 004: own expiry (never after the space's) and regeneration chain. */
  expires_at?: string | null;
  replaces_id?: string | null;
  /** Server truth: why this link no longer opens the door, or null. */
  unusable?: InviteUnusable | null;
}

export type InviteUnusable =
  'invitation_revoked' | 'invitation_used' | 'invitation_expired' | 'space_locked';

export interface InvitationCreatedDto {
  id: string;
  code: string;
  kind: string;
  label: string | null;
  max_uses: number | null;
  created_at: string;
  expires_at?: string | null;
  replaces_id?: string | null;
}

/**
 * POPLINK resolution — what a link holder may know BEFORE joining.
 * Carries no token and no member list; `reason`/`message` say the truth when
 * the link is spent, revoked or the space already closed.
 */
export interface LinkResolvedDto {
  kind: LinkKind;
  label: string | null;
  usable: boolean;
  reason: InviteUnusable | null;
  message: string | null;
  short_code: string;
  title: string;
  emoji: string;
  type: string;
  status: 'activa' | 'congelada' | 'finalizada';
  expires_at: string;
  /** POLISH 004: the link's own expiry, when it has one. */
  link_expires_at?: string | null;
  /** false for `pantalla`: a display link never mints a member. */
  joinable: boolean;
}

export interface BroadcastDto {
  id: string;
  message: string;
  kind: 'anuncio' | 'cambio';
  requires_ack: boolean;
  created_at: string;
  author_id: string;
  author_name: string;
  ack_count: number;
  members_count: number;
  my_ack: boolean;
}

export interface ReadyVoteDto {
  member_id: string;
  member_name: string;
  answer: ReadyAnswer;
}

export interface ReadyDto {
  id: string;
  question: string;
  created_at: string;
  closed: boolean;
  votes: ReadyVoteDto[];
  tally: Record<ReadyAnswer, number>;
  members_count: number;
  my_vote: ReadyAnswer | null;
}

export interface SpaceEventDto {
  id?: string;
  type: string;
  payload: Record<string, unknown>;
  created_at: string;
}

/** POPSHOT (§15.4) — one tile of the mosaic. No URL: bytes come from `/raw`. */
export interface PopShotPhotoDto {
  id: string;
  member_id: string;
  member_name: string;
  avatar: number;
  created_at: string;
}

export type PopShotPhase = 'cuenta_atras' | 'abierto' | 'cerrado';

export interface PopShotDto {
  id: string;
  prompt: string | null;
  countdown_secs: number;
  /** The shared instant, offset-tagged. Every phone counts against THIS. */
  fires_at: string;
  closes_at: string;
  closed_at: string | null;
  phase: PopShotPhase;
  /** The server's present, used to correct this device's clock drift. */
  server_now: string;
  author_name: string;
  photos: PopShotPhotoDto[];
  members_count: number;
  my_photo_id: string | null;
}

export interface SummaryDto {
  space: SpaceDto;
  me: MemberDto | null;
  members: MemberDto[];
  events: SpaceEventDto[];
  broadcast: BroadcastDto | null;
  ready: ReadyDto | null;
  popshot: PopShotDto | null;
}

export interface CreateRes {
  space: SpaceDto;
  member: MemberDto;
  token: string;
}

/** Join adds the POPLINK purpose the SERVER resolved — never inferred here. */
export interface JoinRes extends CreateRes {
  purpose: LinkKind | null;
}

export interface ContentDto {
  id: string;
  kind: 'nota' | 'enlace' | 'foto';
  title: string | null;
  payload: Record<string, unknown>;
  visibility: 'espacio' | 'autorizados';
  created_at: string;
  author_id: string;
  author_name: string;
}
