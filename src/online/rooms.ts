import { randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { FLEET, canPlace, createFleetMatch, fire, isSunk, type Cell, type Match, type Ship, type Shot, type Side } from '../game/classic.ts';
import { applyExpandedAction, createExpandedMatch, type ExpandedAction, type ExpandedEvent, type ExpandedMatch } from '../game/expanded.ts';
import { FLEET_MAX_DECKS, FLEET_MIN_DECKS, fleetLengths, validateLoadout, type FleetLoadout } from '../game/loadout.ts';
import type { ShipModel } from '../render/catalog.ts';
import { isReactionKind, roomCode, validRoomCode, type MatchmakingPreferences, type OnlineMode, type RoomBattle, type RoomErrorCode, type RoomPhase, type RoomReaction, type RoomSession, type RoomView } from './protocol.ts';

const INVITE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PRESENCE_MS = 8_000;
const REACTION_COOLDOWN_MS = 3_000;
const REACTION_VISIBLE_MS = 6_000;
const ROOM_TTL_MS = 2 * 60 * 60 * 1_000;
const MAX_ROOMS = 256;

type Ready = { ships: Ship[]; loadout?: FleetLoadout; decks: number };
type Seat = { token: string; seenAt: number; ready?: Ready; rematch: boolean; captain?: string; reaction?: RoomReaction & { sentAt: number } };
type Game = { match: Match; events: ExpandedEvent[] } | ExpandedMatch;
type RecordResult = (id: string, winner: string, loser: string) => void;
type Captains = readonly [string | undefined, string | undefined];
type Room = {
  id: string;
  code: string;
  mode: OnlineMode;
  round: number;
  revision: number;
  reactionId: number;
  seats: { player: Seat; enemy?: Seat };
  touchedAt: number;
  game?: Game;
  matchmaking?: RoomView['matchmaking'];
  closed: boolean;
};

export class RoomError extends Error {
  readonly code: RoomErrorCode;

  constructor(code: RoomErrorCode) {
    super(code);
    this.name = 'RoomError';
    this.code = code;
  }
}

function opposite(side: Side): Side {
  return side === 'player' ? 'enemy' : 'player';
}

function relative(side: Side, viewer: Side): Side {
  return side === viewer ? 'player' : 'enemy';
}

function record(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function integer(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value);
}

export function readMatchmakingPreferences(value: unknown): MatchmakingPreferences {
  const preferences = record(value);
  if (preferences?.mode === 'classic') return { mode: 'classic' };
  if (preferences?.mode === 'expanded' && integer(preferences.decks)
    && preferences.decks >= FLEET_MIN_DECKS && preferences.decks <= FLEET_MAX_DECKS) {
    return { mode: 'expanded', decks: preferences.decks };
  }
  throw new RoomError('bad_request');
}

function readCell(value: unknown): Cell | undefined {
  const cell = record(value);
  return cell && integer(cell.row) && integer(cell.col) ? { row: cell.row, col: cell.col } : undefined;
}

function readAction(value: unknown): ExpandedAction {
  const action = record(value);
  if (action?.kind === 'shot') {
    const cell = readCell(action.cell);
    if (cell) return { kind: 'shot', cell };
  }
  if (action?.kind === 'ability' && integer(action.shipId)) {
    if (action.cell === undefined) return { kind: 'ability', shipId: action.shipId };
    const cell = readCell(action.cell);
    if (cell) return { kind: 'ability', shipId: action.shipId, cell };
  }
  throw new RoomError('invalid_action');
}

function readReady(mode: OnlineMode, data: Record<string, unknown>): Ready {
  let loadout: FleetLoadout | undefined;
  if (mode === 'expanded') {
    if (!validateLoadout(data.loadout)) throw new RoomError('invalid_fleet');
    loadout = { ships: [...data.loadout.ships], equipment: data.loadout.equipment };
  }
  const lengths = loadout ? fleetLengths(loadout) : FLEET;
  if (!Array.isArray(data.ships) || data.ships.length !== lengths.length) throw new RoomError('invalid_fleet');
  const ships: Ship[] = [];
  for (const value of data.ships) {
    const ship = record(value);
    const start = readCell(ship?.start);
    if (!ship || !start || !integer(ship.id) || !integer(ship.length) || lengths[ship.id] !== ship.length
      || (ship.orientation !== 'horizontal' && ship.orientation !== 'vertical')) throw new RoomError('invalid_fleet');
    const placed = { id: ship.id, length: ship.length, orientation: ship.orientation, start } satisfies Ship;
    if (ships.some(existing => existing.id === placed.id) || !canPlace(ships, placed)) throw new RoomError('invalid_fleet');
    ships.push(placed);
  }
  ships.sort((left, right) => left.id - right.id);
  return { ships, ...(loadout ? { loadout } : {}), decks: lengths.reduce((sum, length) => sum + length, 0) };
}

function newSeat(now: number, captain?: string): Seat {
  return { token: randomBytes(32).toString('base64url'), seenAt: now, rematch: false, captain };
}

function connected(seat: Seat, now: number): boolean {
  return now - seat.seenAt < PRESENCE_MS;
}

function reactionCoolingDown(seat: Seat, now: number): boolean {
  return Boolean(seat.reaction && now - seat.reaction.sentAt < REACTION_COOLDOWN_MS);
}

function visibleReaction(seat: Seat, now: number): RoomReaction | undefined {
  const reaction = seat.reaction;
  if (reaction && now - reaction.sentAt < REACTION_VISIBLE_MS) return { id: reaction.id, kind: reaction.kind };
}

function phase(room: Room): RoomPhase {
  if (room.closed) return 'closed';
  if (!room.seats.enemy) return 'waiting';
  if (!room.game) return 'placement';
  return room.game.match.winner ? 'finished' : 'battle';
}

function turnForRound(round: number): Side {
  return round % 2 === 1 ? 'player' : 'enemy';
}

function startGame(room: Room, side: Side, readiness: Ready, peer: Ready): Game {
  const player = side === 'player' ? readiness : peer;
  const enemy = side === 'enemy' ? readiness : peer;
  const turn = turnForRound(room.round);
  if (room.mode === 'expanded') {
    if (player.decks !== enemy.decks) throw new RoomError('deck_mismatch');
    const expanded = createExpandedMatch(player.ships, player.loadout!, enemy.loadout!, enemy.ships);
    return { ...expanded, match: { ...expanded.match, turn } };
  }
  const match = createFleetMatch(player.ships, FLEET, enemy.ships, FLEET);
  return { match: { ...match, turn }, events: [] };
}

function play(game: Game, side: Side, action: ExpandedAction): Game {
  if ('loadouts' in game) {
    const next = applyExpandedAction(game, side, action);
    if (next !== game) return next;
  } else if (action.kind === 'shot') {
    const match = fire(game.match, side, action.cell);
    if (match !== game.match) {
      const shot = match[opposite(side)].shots.at(-1)!;
      const event: ExpandedEvent = { side, kind: 'shot', cell: shot.cell, shots: [shot] };
      return { match, events: [...game.events, event] };
    }
  }
  throw new RoomError('invalid_action');
}

function publicShot(shot: Shot): Shot {
  return shot.result === 'sunk' ? shot : { cell: shot.cell, result: shot.result };
}

function visibleEvents(events: ExpandedEvent[], viewer: Side): ExpandedEvent[] {
  const visible: ExpandedEvent[] = [];
  for (const event of events) {
    const shots = event.shots.map(publicShot);
    if (event.side === viewer) {
      visible.push({ ...event, side: 'player', shots });
    } else if (event.kind === 'shot' || event.kind === 'blocked') {
      visible.push({ side: 'enemy', kind: event.kind, cell: event.cell, shots });
    } else if (event.kind === 'barrage') {
      visible.push({
        side: 'enemy', kind: 'barrage', shots,
        ...(event.blocked ? { blocked: true } : {}),
        ...(event.decoyTriggered ? { decoyTriggered: true } : {}),
      });
    }
  }
  return visible;
}

function battleView(game: Game, viewer: Side): RoomBattle {
  const { match, events } = game;
  const opponent = match[opposite(viewer)];
  const own = match[viewer];
  const visible = opponent.ships.filter(ship => isSunk(opponent, ship));
  const view: RoomBattle = {
    player: { ships: own.ships, shots: own.shots.map(publicShot) },
    enemy: { ships: visible, shots: opponent.shots.map(publicShot) },
    turn: relative(match.turn, viewer),
    winner: match.winner ? relative(match.winner, viewer) : null,
    events: visibleEvents(events, viewer),
  };
  if ('loadouts' in game) {
    const enemyModels: Record<number, ShipModel> = {};
    const opposingLoadout = game.loadouts[opposite(viewer)];
    for (const ship of visible) enemyModels[ship.id] = opposingLoadout.ships[ship.id]!;
    view.enemyModels = enemyModels;
    view.expanded = {
      loadout: game.loadouts[viewer], used: game.used[viewer], smoke: game.smoke[viewer], decoys: game.decoys[viewer],
    };
  }
  return view;
}

function snapshot(room: Room, viewer: Side, now: number): RoomView {
  const own = room.seats[viewer]!;
  const peer = room.seats[opposite(viewer)];
  const peerConnected = Boolean(peer && connected(peer, now));
  const ownReaction = visibleReaction(own, now);
  const peerReaction = peer && visibleReaction(peer, now);
  const { code, mode, revision, round } = room;
  return structuredClone({
    code, mode, revision, round, phase: phase(room),
    ...(room.matchmaking ? { matchmaking: room.matchmaking } : {}),
    self: {
      ready: Boolean(own.ready), rematch: own.rematch,
      ...(own.ready ? { ships: own.ready.ships } : {}),
      ...(own.ready?.loadout ? { loadout: own.ready.loadout } : {}),
    },
    peer: peer ? {
      ready: Boolean(peer.ready), rematch: peer.rematch, connected: peerConnected,
      ...(mode === 'expanded' && peer.ready ? { decks: peer.ready.decks } : {}),
    } : null,
    ...(peer && !room.closed ? {
      reactions: {
        canSend: peerConnected && !reactionCoolingDown(own, now),
        ...(ownReaction ? { self: ownReaction } : {}),
        ...(peerReaction ? { peer: peerReaction } : {}),
      },
    } : {}),
    ...(room.game ? { battle: battleView(room.game, viewer) } : {}),
  });
}

function session(room: Room, side: Side, now: number): RoomSession {
  return { code: room.code, token: room.seats[side]!.token, room: snapshot(room, side, now) };
}

function authenticate(room: Room, token: string): Side {
  if (typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) throw new RoomError('unauthorized');
  const supplied = Buffer.from(token);
  const matches = (seat: Seat) => timingSafeEqual(Buffer.from(seat.token), supplied);
  if (matches(room.seats.player)) return 'player';
  if (room.seats.enemy && matches(room.seats.enemy)) return 'enemy';
  throw new RoomError('unauthorized');
}

function accept(room: Room, side: Side, data: unknown, now: number, onResult?: RecordResult) {
  const input = record(data);
  if (!input) throw new RoomError('bad_request');
  if (input.kind === 'leave') {
    if (!room.closed) {
      room.closed = true;
      room.revision++;
    }
    return;
  }
  if (input.kind !== 'ready' && input.kind !== 'unready' && input.kind !== 'action' && input.kind !== 'rematch' && input.kind !== 'reaction') {
    throw new RoomError('bad_request');
  }
  if (!integer(input.round) || input.round < 1) throw new RoomError('bad_request');
  if (room.closed || input.round !== room.round) throw new RoomError('conflict');
  const seat = room.seats[side]!;
  const peer = room.seats[opposite(side)];
  switch (input.kind) {
    case 'reaction': {
      if (!isReactionKind(input.reaction)) throw new RoomError('bad_request');
      if (!peer || !connected(peer, now)) throw new RoomError('peer_offline');
      if (reactionCoolingDown(seat, now)) throw new RoomError('reaction_cooldown');
      room.reactionId++;
      seat.reaction = { id: room.reactionId, kind: input.reaction, sentAt: now };
      return;
    }
    case 'ready': {
      if (room.game) throw new RoomError('conflict');
      const ready = readReady(room.mode, input);
      if (room.matchmaking?.decks !== undefined && ready.decks !== room.matchmaking.decks) {
        throw new RoomError('deck_mismatch');
      }
      if (peer?.ready) room.game = startGame(room, side, ready, peer.ready);
      seat.ready = ready;
      break;
    }
    case 'unready':
      if (room.game) throw new RoomError('conflict');
      if (!seat.ready) return;
      delete seat.ready;
      break;
    case 'action': {
      if (!integer(input.revision) || input.revision < 0) throw new RoomError('bad_request');
      if (input.revision !== room.revision) throw new RoomError('conflict');
      if (!room.game || room.game.match.winner) throw new RoomError('invalid_action');
      if (!peer || !connected(peer, now)) throw new RoomError('peer_offline');
      const next = play(room.game, side, readAction(input.action));
      const winner = next.match.winner;
      if (winner && onResult && room.matchmaking) {
        const winningCaptain = room.seats[winner]?.captain;
        const losingCaptain = room.seats[opposite(winner)]?.captain;
        if (winningCaptain && losingCaptain && winningCaptain !== losingCaptain) {
          onResult(`${room.id}:${room.round}`, winningCaptain, losingCaptain);
        }
      }
      room.game = next;
      break;
    }
    case 'rematch':
      if (!room.game?.match.winner || !peer) throw new RoomError('conflict');
      if (seat.rematch) return;
      seat.rematch = true;
      if (peer.rematch) {
        room.round++;
        delete room.game;
        for (const captain of [seat, peer]) {
          delete captain.ready;
          delete captain.reaction;
          captain.rematch = false;
        }
      }
      break;
  }
  room.revision++;
}

export function createRooms({ now = Date.now, onResult }: { now?: () => number; onResult?: RecordResult } = {}) {
  const rooms = new Map<string, Room>();

  function prune(time: number) {
    for (const [code, room] of rooms) {
      if (time - room.touchedAt >= ROOM_TTL_MS) rooms.delete(code);
    }
  }

  function lookup(value: string, time: number): Room {
    if (typeof value !== 'string') throw new RoomError('bad_request');
    const code = roomCode(value);
    if (!validRoomCode(code)) throw new RoomError('bad_request');
    prune(time);
    const room = rooms.get(code);
    if (!room) throw new RoomError('not_found');
    return room;
  }

  function touch(room: Room, side: Side, time: number) {
    room.seats[side]!.seenAt = time;
    room.touchedAt = time;
  }

  function createRoom(mode: OnlineMode, time: number, { matchmaking, captains, reserveGuest = false }: {
    matchmaking?: RoomView['matchmaking']; captains?: Captains; reserveGuest?: boolean;
  } = {}): Room {
    if (mode !== 'classic' && mode !== 'expanded') throw new RoomError('bad_request');
    prune(time);
    if (rooms.size >= MAX_ROOMS) throw new RoomError('capacity');
    let code: string;
    do {
      code = Array.from({ length: 6 }, () => INVITE_ALPHABET[randomInt(INVITE_ALPHABET.length)]).join('');
    } while (rooms.has(code));
    const seats: Room['seats'] = { player: newSeat(time, captains?.[0]) };
    if (reserveGuest) {
      do {
        seats.enemy = newSeat(time, captains?.[1]);
      } while (seats.enemy.token === seats.player.token);
    }
    const room = { id: randomUUID(), code, mode, round: 1, revision: 0, reactionId: 0, seats, touchedAt: time, matchmaking, closed: false };
    rooms.set(code, room);
    return room;
  }

  return {
    create(mode: OnlineMode): RoomSession {
      const time = now();
      return session(createRoom(mode, time), 'player', time);
    },
    createInvited(mode: OnlineMode): [RoomSession, RoomSession] {
      const time = now();
      const room = createRoom(mode, time, { reserveGuest: true });
      return [session(room, 'player', time), session(room, 'enemy', time)];
    },
    isOpen(code: string): boolean {
      const room = rooms.get(code);
      return Boolean(room && !room.closed && now() - room.touchedAt < ROOM_TTL_MS);
    },
    createMatched(input: MatchmakingPreferences, captains?: Captains): [RoomSession, RoomSession] {
      const preferences = readMatchmakingPreferences(input);
      const time = now();
      const matchmaking = preferences.mode === 'expanded' ? { decks: preferences.decks } : {};
      const room = createRoom(preferences.mode, time, { matchmaking, captains, reserveGuest: true });
      return [session(room, 'player', time), session(room, 'enemy', time)];
    },
    join(code: string): RoomSession {
      const time = now();
      const room = lookup(code, time);
      if (room.closed) throw new RoomError('not_found');
      if (room.seats.enemy) throw new RoomError('full');
      room.seats.enemy = newSeat(time);
      room.touchedAt = time;
      room.revision++;
      return session(room, 'enemy', time);
    },
    read(code: string, token: string): RoomView {
      const time = now();
      const room = lookup(code, time);
      const side = authenticate(room, token);
      touch(room, side, time);
      return snapshot(room, side, time);
    },
    command(code: string, token: string, data: unknown): RoomView {
      const time = now();
      const room = lookup(code, time);
      const side = authenticate(room, token);
      touch(room, side, time);
      accept(room, side, data, time, onResult);
      return snapshot(room, side, time);
    },
  };
}
