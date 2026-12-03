import type { Board, Cell, Match, Ship, Side } from '../game/classic.ts';
import type { ExpandedAction, ExpandedEvent } from '../game/expanded.ts';
import type { FleetLoadout } from '../game/loadout.ts';
import type { ExhibitBiome } from '../render/biomes.ts';
import type { ShipModel } from '../render/catalog.ts';

export type OnlineMode = 'classic' | 'expanded';
export type RoomPhase = 'waiting' | 'placement' | 'battle' | 'finished' | 'closed';
export type RoomErrorCode = 'bad_request' | 'not_found' | 'full' | 'unauthorized' | 'conflict'
  | 'invalid_fleet' | 'deck_mismatch' | 'peer_offline' | 'invalid_action' | 'reaction_cooldown' | 'capacity' | 'unavailable';

export type ReactionKind = 'greeting' | 'nice-shot' | 'good-game' | 'thanks';
export type RoomReaction = { id: number; kind: ReactionKind };

export function isReactionKind(value: unknown): value is ReactionKind {
  return value === 'greeting' || value === 'nice-shot' || value === 'good-game' || value === 'thanks';
}

export type RoomCommand =
  | { kind: 'ready'; round: number; ships: Ship[]; loadout?: FleetLoadout }
  | { kind: 'unready'; round: number }
  | { kind: 'action'; round: number; revision: number; action: ExpandedAction }
  | { kind: 'reaction'; round: number; reaction: ReactionKind }
  | { kind: 'rematch'; round: number }
  | { kind: 'leave' };

type RoomSeat = { ready: boolean; rematch: boolean };

export type RoomBattle = {
  player: Board;
  enemy: Board;
  turn: Side;
  winner: Match['winner'];
  events: ExpandedEvent[];
  enemyModels?: Record<number, ShipModel>;
  expanded?: { loadout: FleetLoadout; used: number[]; smoke: number[]; decoys: Cell[] };
};

export type RoomView = {
  code: string;
  mode: OnlineMode;
  phase: RoomPhase;
  round: number;
  revision: number;
  self: RoomSeat & { ships?: Ship[]; loadout?: FleetLoadout };
  peer: RoomSeat & { connected: boolean; decks?: number } | null;
  matchmaking?: { decks?: number };
  reactions?: { self?: RoomReaction; peer?: RoomReaction; canSend: boolean };
  battle?: RoomBattle;
};

export type RoomCredentials = { code: string; token: string };
export type RoomSession = RoomCredentials & { room: RoomView };

export type MatchmakingPreferences = { mode: 'classic' } | { mode: 'expanded'; decks: number };
export type MatchmakingView = { phase: 'waiting' } | { phase: 'matched'; session: RoomSession } | { phase: 'cancelled' };
export type CaptainStats = { played: number; wins: number; losses: number; points: number };

export type CrewCaptain = { code: string; name: string };
export type CrewContacts = { self: CrewCaptain; friends: CrewCaptain[]; incoming: CrewCaptain[]; outgoing: CrewCaptain[] };
export type CrewInvite = { id: string; other: CrewCaptain; mode: OnlineMode; direction: 'in' | 'out'; accepted: boolean };
export type CrewView = CrewContacts & { invites: CrewInvite[] };
export type CrewCommand = { kind: 'open' }
  | { kind: 'name'; name: string }
  | { kind: 'request' | 'accept' | 'remove'; code: string }
  | { kind: 'invite'; code: string; mode: OnlineMode }
  | { kind: 'join' | 'dismiss'; id: string };
export type CrewResponse = { crew: CrewView; session?: RoomSession };
export type CrewShowcase = { favorite: ShipModel; ships: ShipModel[]; biome: ExhibitBiome };
export type CrewProfile = { captain: CrewCaptain; showcase: CrewShowcase | null; stats?: CaptainStats };

export function validCaptainKey(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
}

export function validMatchmakingToken(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}

export function roomCode(value: string): string {
  return value.trim().toUpperCase();
}

export function validRoomCode(value: string): boolean {
  return /^[A-Z0-9]{6}$/.test(value);
}
