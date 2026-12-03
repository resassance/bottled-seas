import { validMatchmakingToken, type MatchmakingPreferences, type MatchmakingView, type RoomCredentials } from './protocol.ts';
import { readMatchmakingPreferences, RoomError, type createRooms } from './rooms.ts';

const WAITING_MS = 10_000;
const RETENTION_MS = 60_000;
const MAX_TICKETS = 1_024;

type Ticket = { expiresAt: number } & (
  | { phase: 'waiting'; group: string; captain?: string }
  | { phase: 'matched'; credentials: RoomCredentials; captain?: string }
  | { phase: 'cancelled' }
);

export function createMatchmaking(rooms: ReturnType<typeof createRooms>, { now = Date.now }: { now?: () => number } = {}) {
  const tickets = new Map<string, Ticket>();

  function currentTicket(token: string, time: number): Ticket | undefined {
    if (typeof token !== 'string' || !validMatchmakingToken(token)) throw new RoomError('bad_request');
    for (const [key, ticket] of tickets) {
      if (time >= ticket.expiresAt) tickets.delete(key);
    }
    const ticket = tickets.get(token);
    if (!ticket && tickets.size >= MAX_TICKETS) throw new RoomError('capacity');
    return ticket;
  }

  return {
    search(token: string, input: MatchmakingPreferences, captain?: string): MatchmakingView {
      const preferences = readMatchmakingPreferences(input);
      const time = now();
      const current = currentTicket(token, time);
      if (current?.phase === 'cancelled') return { phase: 'cancelled' };
      if (current && current.captain !== captain) throw new RoomError('unauthorized');
      if (current?.phase === 'matched') {
        const { code, token: credential } = current.credentials;
        return { phase: 'matched', session: { code, token: credential, room: rooms.read(code, credential) } };
      }

      const group = preferences.mode === 'classic' ? 'classic' : `expanded:${preferences.decks}`;
      if (current && current.group !== group) throw new RoomError('conflict');
      if (!current && captain) {
        for (const ticket of tickets.values()) {
          if (ticket.phase === 'waiting' && ticket.captain === captain) throw new RoomError('conflict');
        }
      }
      tickets.set(token, { phase: 'waiting', group, captain, expiresAt: time + WAITING_MS });

      const pair: { token: string; captain?: string }[] = [];
      for (const [key, ticket] of tickets) {
        if (ticket.phase === 'waiting' && ticket.group === group) {
          pair.push({ token: key, captain: ticket.captain });
          if (pair.length === 2) break;
        }
      }
      const [first, second] = pair;
      if (!first || !second) return { phase: 'waiting' };

      const sessions = rooms.createMatched(preferences, [first.captain, second.captain]);
      pair.forEach(({ token: key, captain: account }, index) => {
        const { code, token: credential } = sessions[index]!;
        tickets.set(key, { phase: 'matched', credentials: { code, token: credential }, captain: account, expiresAt: time + RETENTION_MS });
      });
      if (token === first.token) return { phase: 'matched', session: sessions[0] };
      if (token === second.token) return { phase: 'matched', session: sessions[1] };
      return { phase: 'waiting' };
    },
    cancel(token: string): void {
      const time = now();
      const current = currentTicket(token, time);
      if (current?.phase === 'cancelled') return;
      if (current?.phase === 'matched') {
        const { code, token: credential } = current.credentials;
        rooms.command(code, credential, { kind: 'leave' });
      }
      tickets.set(token, { phase: 'cancelled', expiresAt: time + RETENTION_MS });
    },
  };
}
