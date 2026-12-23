/** BLOCK 006: une los mensajes guardados con los que aún se están enviando,
 * quita duplicados y agrupa mensajes seguidos de la misma persona. */
export interface ServerChatMessage {
  id: string;
  name: string;
  text: string;
  created_at: string;
  author_id: string;
  client_id?: string;
}

export interface OutboxMessage {
  clientId: string;
  text: string;
  createdAt: string;
  state: 'sending' | 'failed';
}

export interface ChatRow {
  key: string;
  name: string;
  text: string;
  mine: boolean;
  state: 'sent' | 'sending' | 'failed';
  clientId: string;
  /** Primera burbuja de un grupo: muestra el nombre. */
  first: boolean;
  /** Última burbuja de un grupo: muestra la hora. */
  last: boolean;
  time: string;
}

/** Mensajes seguidos de la misma persona dentro de este margen forman un grupo. */
export const CHAT_GROUP_MS = 5 * 60 * 1000;

function clock(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function threadChat(
  server: readonly ServerChatMessage[],
  outbox: readonly OutboxMessage[],
  meId: string | undefined,
  myName = 'Tú',
): ChatRow[] {
  const stored = new Set(server.map((m) => m.client_id).filter(Boolean));
  const seen = new Set<string>();
  const items: { row: Omit<ChatRow, 'first' | 'last'>; author: string; at: number }[] = [];
  for (const m of server) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    items.push({
      row: {
        key: m.id,
        name: m.name,
        text: m.text,
        mine: !!meId && m.author_id === meId,
        state: 'sent',
        clientId: m.client_id ?? '',
        time: clock(m.created_at),
      },
      author: m.author_id,
      at: Date.parse(m.created_at),
    });
  }
  for (const o of outbox) {
    if (stored.has(o.clientId)) continue; // ya llegó por el servidor o el WebSocket
    items.push({
      row: {
        key: `local-${o.clientId}`,
        name: myName,
        text: o.text,
        mine: true,
        state: o.state,
        clientId: o.clientId,
        time: clock(o.createdAt),
      },
      author: meId ?? 'me',
      at: Date.parse(o.createdAt),
    });
  }
  return items.map((item, i) => {
    const prev = items[i - 1];
    const next = items[i + 1];
    const joins = (a?: typeof item, b?: typeof item) =>
      !!a && !!b && a.author === b.author && Math.abs(b.at - a.at) <= CHAT_GROUP_MS;
    return { ...item.row, first: !joins(prev, item), last: !joins(item, next) };
  });
}
