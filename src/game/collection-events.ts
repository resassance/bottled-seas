import type { ShipModel } from '../render/catalog.ts';
import { createFleetMatch } from './classic.ts';
import type { Difficulty, Match, Ship, Side } from './classic.ts';

export type CollectionEventId = 'lantern-festival' | 'white-sails' | 'steam-parade';

export type CollectionEvent = {
  id: CollectionEventId;
  title: string;
  location: string;
  description: string;
  opponent: string;
  size: number;
  fleet: number[];
  enemy: Ship[];
  difficulty: Difficulty;
  first: Side;
  turnRule: NonNullable<Match['turnRule']>;
  reward: ShipModel;
};

export const ALTERNATE_TURN_RULE = 'После каждого выстрела ход переходит к сопернику, в том числе при попадании.';
export const TURN_RULE_TEXT: Record<NonNullable<Match['turnRule']>, string> = {
  alternate: ALTERNATE_TURN_RULE,
  'after-sink': 'После промаха или потопления ход переходит сопернику. Обычное попадание даёт ещё один выстрел.',
};

export const COLLECTION_EVENTS: CollectionEvent[] = [
  {
    id: 'lantern-festival',
    title: 'Праздник фонарей',
    location: 'Вечерняя бухта',
    description: 'К сумеркам на причале зажигают фонари. Лея приглашает вас на дружескую дуэль за корабль из праздничной коллекции.',
    opponent: 'Капитан Лея',
    size: 6,
    fleet: [3, 2, 1],
    enemy: [
      { id: 0, length: 3, start: { row: 2, col: 1 }, orientation: 'horizontal' },
      { id: 1, length: 2, start: { row: 0, col: 0 }, orientation: 'horizontal' },
      { id: 2, length: 1, start: { row: 5, col: 5 }, orientation: 'horizontal' },
    ],
    difficulty: 'relaxed',
    first: 'player',
    turnRule: 'alternate',
    reward: 'lantern-skiff',
  },
  {
    id: 'white-sails',
    title: 'Регата белых парусов',
    location: 'Парусная бухта',
    description: 'У причала поднимают белые паруса. Капитан Ива приглашает на дуэль по правилам регаты. Победитель заберёт «Вольный бриз» в свою коллекцию.',
    opponent: 'Капитан Ива',
    size: 7,
    fleet: [3, 2, 2, 1],
    enemy: [
      { id: 0, length: 3, start: { row: 0, col: 1 }, orientation: 'horizontal' },
      { id: 1, length: 2, start: { row: 2, col: 5 }, orientation: 'vertical' },
      { id: 2, length: 2, start: { row: 4, col: 1 }, orientation: 'horizontal' },
      { id: 3, length: 1, start: { row: 6, col: 6 }, orientation: 'horizontal' },
    ],
    difficulty: 'relaxed',
    first: 'player',
    turnRule: 'after-sink',
    reward: 'free-breeze',
  },
  {
    id: 'steam-parade',
    title: 'Парад пароходов',
    location: 'Солнечный док',
    description: 'У причала ждут пароходы с цветными флагами. Перед выходом в лагуну капитан Эмиль приглашает на дружескую дуэль.',
    opponent: 'Капитан Эмиль',
    size: 8,
    fleet: [4, 3, 2, 1],
    enemy: [
      { id: 0, length: 4, start: { row: 0, col: 2 }, orientation: 'horizontal' },
      { id: 1, length: 3, start: { row: 2, col: 6 }, orientation: 'vertical' },
      { id: 2, length: 2, start: { row: 5, col: 2 }, orientation: 'horizontal' },
      { id: 3, length: 1, start: { row: 7, col: 5 }, orientation: 'horizontal' },
    ],
    difficulty: 'tactical',
    first: 'enemy',
    turnRule: 'after-sink',
    reward: 'lagoon-waltz',
  },
];

export function findCollectionEvent(id: string): CollectionEvent | undefined {
  return COLLECTION_EVENTS.find(event => event.id === id);
}

export function startCollectionEvent(event: CollectionEvent, placement: Ship[]): Match {
  return {
    ...createFleetMatch(placement, event.fleet, event.enemy, event.fleet, event.size),
    turn: event.first,
    turnRule: event.turnRule,
  };
}

export function normalizeEventProgress(value: unknown): CollectionEventId[] {
  if (!Array.isArray(value)) return [];
  return COLLECTION_EVENTS.map(event => event.id).filter(id => value.includes(id));
}
