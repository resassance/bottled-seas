import { randomUUID } from 'node:crypto';
import type { OnlineMode, RoomCredentials, RoomSession } from './protocol.ts';
import { RoomError, type createRooms } from './rooms.ts';

const INVITE_LIFETIME = 10 * 60_000;
const MAX_INVITES = 256;
const MAX_SENT_INVITES = 16;

type Invite = {
  id: string;
  captains: [string, string];
  mode: OnlineMode;
  expiresAt: number;
  hidden: Set<string>;
  seats?: [RoomCredentials, RoomCredentials];
};

export type CrewInviteView = {
  id: string;
  otherId: string;
  mode: OnlineMode;
  direction: 'in' | 'out';
  accepted: boolean;
};

type Rooms = Pick<ReturnType<typeof createRooms>, 'createInvited' | 'isOpen' | 'read'>;

function participant(invite: Invite, captain: string): 0 | 1 | undefined {
  if (invite.captains[0] === captain) return 0;
  if (invite.captains[1] === captain) return 1;
  return undefined;
}

function credentials({ code, token }: RoomSession): RoomCredentials {
  return { code, token };
}

export function createCrewInvites(
  rooms: Rooms, areFriends: (a: string, b: string) => boolean, { now = Date.now }: { now?: () => number } = {},
) {
  const invitations = new Map<string, Invite>();

  function prune(time: number) {
    for (const [id, invite] of invitations) {
      if (invite.expiresAt <= time || (invite.seats && !rooms.isOpen(invite.seats[0].code))) invitations.delete(id);
    }
  }

  function get(captain: string, id: string, time: number) {
    prune(time);
    const invite = invitations.get(id);
    const side = invite && participant(invite, captain);
    if (!invite || side === undefined || invite.hidden.has(captain)) throw new RoomError('not_found');
    return { invite, side };
  }

  return {
    send(authorId: string, friendId: string, mode: OnlineMode): void {
      if (!authorId || !friendId || authorId === friendId || (mode !== 'classic' && mode !== 'expanded')) {
        throw new RoomError('bad_request');
      }
      if (!areFriends(authorId, friendId)) throw new RoomError('not_found');
      const time = now();
      prune(time);
      let sent = 0;
      for (const { captains, hidden } of invitations.values()) {
        if (captains.includes(authorId) && captains.includes(friendId)) {
          hidden.delete(authorId);
          return;
        }
        if (captains[0] === authorId) sent += 1;
      }
      if (invitations.size >= MAX_INVITES || sent >= MAX_SENT_INVITES) throw new RoomError('capacity');
      const id = randomUUID();
      invitations.set(id, { id, captains: [authorId, friendId], mode, expiresAt: time + INVITE_LIFETIME, hidden: new Set() });
    },
    list(captainId: string): readonly CrewInviteView[] {
      prune(now());
      const visible: CrewInviteView[] = [];
      for (const invite of invitations.values()) {
        const side = participant(invite, captainId);
        if (side === undefined) continue;
        const otherId = invite.captains[side === 0 ? 1 : 0];
        if (!areFriends(captainId, otherId)) {
          invitations.delete(invite.id);
          continue;
        }
        if (invite.hidden.has(captainId)) continue;
        visible.push({ id: invite.id, otherId, mode: invite.mode, direction: side === 0 ? 'out' : 'in', accepted: Boolean(invite.seats) });
      }
      return visible;
    },
    join(captainId: string, id: string): RoomSession {
      const time = now();
      const { invite, side } = get(captainId, id, time);
      if (!areFriends(...invite.captains)) {
        invitations.delete(id);
        throw new RoomError('not_found');
      }
      if (invite.seats) {
        const { code, token } = invite.seats[side];
        return { code, token, room: rooms.read(code, token) };
      }
      if (side === 0) throw new RoomError('conflict');
      const [host, guest] = rooms.createInvited(invite.mode);
      invite.seats = [credentials(host), credentials(guest)];
      invite.expiresAt = time + INVITE_LIFETIME;
      return guest;
    },
    dismiss(captainId: string, id: string): void {
      const { invite } = get(captainId, id, now());
      if (!invite.seats) invitations.delete(id);
      else {
        invite.hidden.add(captainId);
        if (invite.hidden.size === invite.captains.length) invitations.delete(id);
      }
    },
  };
}
