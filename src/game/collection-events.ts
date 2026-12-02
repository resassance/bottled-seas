import type { ShipModel } from '../render/catalog.ts';
import { createFleetMatch } from './classic.ts';
import type { Difficulty, Match, Ship } from './classic.ts';

export type CollectionEventId = 'lantern-festival';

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
  reward: ShipModel;
};

export const ALTERNATE_TURN_RULE = 'После каждого выстрела ход переходит к сопернику, в том числе при попадании.';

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
    reward: 'lantern-skiff',
  },
];

export function findCollectionEvent(id: string): CollectionEvent | undefined {
  return COLLECTION_EVENTS.find(event => event.id === id);
}

export function startCollectionEvent(event: CollectionEvent, placement: Ship[]): Match {
  return { ...createFleetMatch(placement, event.fleet, event.enemy, event.fleet, event.size), turnRule: 'alternate' };
}

export function normalizeEventProgress(value: unknown): CollectionEventId[] {
  if (!Array.isArray(value)) return [];
  return COLLECTION_EVENTS.map(event => event.id).filter(id => value.includes(id));
}
