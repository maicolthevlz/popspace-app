import { describe, expect, it } from 'vitest';
import { threadChat, type ServerChatMessage } from './chat-thread';

const msg = (id: string, author: string, at: string, client_id?: string): ServerChatMessage => ({
  id,
  name: author === 'me' ? 'Ana' : 'Luis',
  text: `texto ${id}`,
  created_at: at,
  author_id: author,
  client_id,
});

describe('threadChat', () => {
  it('agrupa mensajes seguidos de la misma persona', () => {
    const rows = threadChat(
      [
        msg('1', 'other', '2026-12-16T10:00:00Z'),
        msg('2', 'other', '2026-12-16T10:01:00Z'),
        msg('3', 'me', '2026-12-16T10:02:00Z'),
      ],
      [],
      'me',
    );
    expect(rows.map((r) => [r.first, r.last])).toEqual([
      [true, false],
      [false, true],
      [true, true],
    ]);
    expect(rows[2].mine).toBe(true);
  });

  it('corta el grupo tras una pausa larga', () => {
    const rows = threadChat(
      [msg('1', 'other', '2026-12-16T10:00:00Z'), msg('2', 'other', '2026-12-16T10:20:00Z')],
      [],
      'me',
    );
    expect(rows.every((r) => r.first && r.last)).toBe(true);
  });

  it('no repite un mensaje que ya guardó el servidor', () => {
    const rows = threadChat(
      [msg('1', 'me', '2026-12-16T10:00:00Z', 'c-1')],
      [{ clientId: 'c-1', text: 'texto 1', createdAt: '2026-12-16T10:00:00Z', state: 'sending' }],
      'me',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].state).toBe('sent');
  });

  it('muestra los pendientes y fallidos como propios al final', () => {
    const rows = threadChat(
      [msg('1', 'other', '2026-12-16T10:00:00Z')],
      [{ clientId: 'c-2', text: 'hola', createdAt: '2026-12-16T10:01:00Z', state: 'failed' }],
      'me',
    );
    expect(rows[1]).toMatchObject({ mine: true, state: 'failed', clientId: 'c-2', first: true });
  });

  it('ignora ids repetidos del servidor', () => {
    const one = msg('1', 'other', '2026-12-16T10:00:00Z');
    expect(threadChat([one, one], [], 'me')).toHaveLength(1);
  });
});
