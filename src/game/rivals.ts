import { BOARD_SIZE } from './classic.ts';
import type { Difficulty, Ship, Side } from './classic.ts';
import { createExpandedMatch } from './expanded.ts';
import type { ExpandedMatch } from './expanded.ts';
import { DEFAULT_LOADOUT } from './loadout.ts';
import type { FleetLoadout } from './loadout.ts';

export type RivalId = 'blue-fog' | 'triple-salvo';
export type Rival = {
  id: RivalId;
  title: string;
  location: string;
  description: string;
  opponent: string;
  tactics: string;
  difficulty: Difficulty;
  first: Side;
  size: number;
  bonus: number;
  loadout: FleetLoadout;
  enemy: Ship[];
};

export const RIVALS: Rival[] = [
  {
    id: 'blue-fog',
    title: 'Синий туман',
    location: 'Мыс Туманов',
    description: 'Астра вызывает вас на дуэль у мыса, пока над водой ещё держится утренняя дымка.',
    opponent: 'Капитан Астра',
    tactics: 'Каждый корабль Астры ставит дымовую завесу, которая поглощает одно попадание.',
    difficulty: 'relaxed',
    first: 'enemy',
    size: BOARD_SIZE,
    bonus: 100,
    loadout: { ships: ['launch', 'free-breeze', 'aurora-cutter'], equipment: 'none' },
    enemy: [
      { id: 0, length: 1, start: { row: 8, col: 1 }, orientation: 'horizontal' },
      { id: 1, length: 2, start: { row: 2, col: 2 }, orientation: 'horizontal' },
      { id: 2, length: 4, start: { row: 4, col: 7 }, orientation: 'vertical' },
    ],
  },
  {
    id: 'triple-salvo',
    title: 'Тройной залп',
    location: 'Каменная гавань',
    description: 'У старого мола Реми строит в линию два артиллерийских корабля и катер прикрытия.',
    opponent: 'Капитан Реми',
    tactics: 'Усиленный порох позволяет двум кораблям Реми накрывать по три клетки подряд.',
    difficulty: 'tactical',
    first: 'player',
    size: BOARD_SIZE,
    bonus: 100,
    loadout: { ships: ['brig', 'galleon', 'launch'], equipment: 'powder' },
    enemy: [
      { id: 0, length: 2, start: { row: 6, col: 1 }, orientation: 'vertical' },
      { id: 1, length: 4, start: { row: 1, col: 4 }, orientation: 'horizontal' },
      { id: 2, length: 1, start: { row: 8, col: 8 }, orientation: 'horizontal' },
    ],
  },
];

export function findRival(id: string): Rival | undefined {
  return RIVALS.find(rival => rival.id === id);
}

export function startRivalBattle(rival: Rival, placement: Ship[]): ExpandedMatch {
  const battle = createExpandedMatch(placement, DEFAULT_LOADOUT, rival.loadout, rival.enemy);
  return { ...battle, match: { ...battle.match, turn: rival.first } };
}

export function normalizeRivalProgress(value: unknown): RivalId[] {
  return Array.isArray(value) ? RIVALS.map(({ id }) => id).filter(id => value.includes(id)) : [];
}
