import { SHIP_CATALOG, type ShipModel } from '../render/catalog.ts';

export type Ability = 'sonar' | 'barrage' | 'smoke' | 'flare' | 'decoy';
export type Equipment = 'none' | 'compass' | 'powder';
export type FleetLoadout = { ships: ShipModel[]; equipment: Equipment };

export const FLEET_COUNT = 3;
export const FLEET_MIN_DECKS = 6;
export const FLEET_MAX_DECKS = 8;
export const DEFAULT_LOADOUT: FleetLoadout = { ships: ['rowboat', 'schooner', 'galleon'], equipment: 'none' };

export const ABILITIES: Record<ShipModel, Ability> = {
  rowboat: 'sonar',
  launch: 'smoke',
  schooner: 'flare',
  brig: 'barrage',
  frigate: 'sonar',
  galleon: 'barrage',
  moonrunner: 'decoy',
  'sun-crown': 'smoke',
  'reef-skipper': 'flare',
  'aurora-cutter': 'smoke',
  'tea-junk': 'sonar',
  'lantern-skiff': 'flare',
  'free-breeze': 'smoke',
  'lagoon-waltz': 'sonar',
};

export const ABILITY_INFO: Record<Ability, { name: string; role: string; description: string }> = {
  sonar: { name: 'Сонар', role: 'Разведчик', description: 'Проверяет, есть ли целая палуба в секторе 3×3. Координаты корабля остаются скрыты.' },
  barrage: { name: 'Двойной залп', role: 'Артиллерист', description: 'Накрывает две непроверенные клетки подряд по горизонтали. Попадание сохраняет ход.' },
  smoke: { name: 'Дымовая завеса', role: 'Защитник', description: 'Прикрывает корабль до следующего попадания. Дым поглощает один выстрел.' },
  flare: { name: 'Сигнальная ракета', role: 'Поддержка', description: 'Отмечает до двух пустых клеток в секторе 3×3.' },
  decoy: { name: 'Ложная цель', role: 'Трюкач', description: 'Приманка на пустой клетке перехватывает залп соперника, если тот накрывает эту клетку.' },
};

export const EQUIPMENT_INFO: Record<Equipment, { name: string; description: string }> = {
  none: { name: 'Без снаряжения', description: 'Обычные параметры способностей.' },
  compass: { name: 'Точный компас', description: 'Сонар проверяет сектор 5×5. Ракета отмечает до трёх пустых клеток.' },
  powder: { name: 'Усиленный порох', description: 'Залп накрывает три клетки по горизонтали.' },
};

const gearOptions = ['compass', 'powder'] as const;
const lengths = new Map<ShipModel, number>(SHIP_CATALOG.map(({ id, length }) => [id, length]));

function isShip(value: unknown): value is ShipModel {
  return typeof value === 'string' && lengths.has(value as ShipModel);
}

function isEquipment(value: unknown): value is Equipment {
  return value === 'none' || value === 'compass' || value === 'powder';
}

export function fleetLengths(loadout: Pick<FleetLoadout, 'ships'>): number[] {
  return loadout.ships.map((ship) => lengths.get(ship)!);
}

export function deckCount(loadout: Pick<FleetLoadout, 'ships'>): number {
  return fleetLengths(loadout).reduce((sum, length) => sum + length, 0);
}

export function supportsEquipment(equipment: Equipment, ships: readonly ShipModel[]): boolean {
  if (equipment === 'none') return true;
  return ships.some((ship) => {
    const ability = ABILITIES[ship];
    return equipment === 'powder' ? ability === 'barrage' : ability === 'sonar' || ability === 'flare';
  });
}

export function validateLoadout(value: unknown): value is FleetLoadout {
  if (!value || typeof value !== 'object' || !('ships' in value) || !('equipment' in value)) return false;
  const { ships, equipment } = value;
  if (!Array.isArray(ships) || ships.length !== FLEET_COUNT || !Array.from(ships).every(isShip)) return false;
  if (new Set(ships).size !== FLEET_COUNT || !isEquipment(equipment) || !supportsEquipment(equipment, ships)) return false;
  const decks = deckCount({ ships });
  return decks >= FLEET_MIN_DECKS && decks <= FLEET_MAX_DECKS;
}

const candidates: FleetLoadout[] = [];
for (let first = 0; first < SHIP_CATALOG.length - 2; first++) {
  for (let second = first + 1; second < SHIP_CATALOG.length - 1; second++) {
    for (let third = second + 1; third < SHIP_CATALOG.length; third++) {
      const candidate: FleetLoadout = {
        ships: [SHIP_CATALOG[first].id, SHIP_CATALOG[second].id, SHIP_CATALOG[third].id],
        equipment: 'none',
      };
      if (validateLoadout(candidate)) candidates.push(candidate);
    }
  }
}

const opponentCandidates = candidates.filter(({ ships }) =>
  !ships.some((ship) => ship === 'reef-skipper' || ship === 'aurora-cutter'
    || ship === 'tea-junk' || ship === 'lantern-skiff' || ship === 'free-breeze' || ship === 'lagoon-waltz'));

export function normalizeLoadout(value: unknown, owned: readonly ShipModel[]): FleetLoadout {
  if (validateLoadout(value) && value.ships.every((ship) => owned.includes(ship))) {
    return { ships: [...value.ships], equipment: value.equipment };
  }
  if (DEFAULT_LOADOUT.ships.every((ship) => owned.includes(ship))) {
    return { ships: [...DEFAULT_LOADOUT.ships], equipment: 'none' };
  }
  const fallback = candidates.find((candidate) => candidate.ships.every((ship) => owned.includes(ship)));
  const ships = fallback?.ships ?? Array.from(new Set(owned.filter(isShip))).slice(0, FLEET_COUNT);
  return { ships: [...ships], equipment: 'none' };
}

function randomIndex(length: number, rng: () => number): number {
  const index = Math.floor(rng() * length);
  return Number.isFinite(index) ? Math.max(0, Math.min(length - 1, index)) : 0;
}

export function chooseOpponentLoadout(player: FleetLoadout, rng: () => number = Math.random): FleetLoadout {
  if (!validateLoadout(player)) throw new RangeError('Invalid player loadout');
  const total = deckCount(player);
  const matches = opponentCandidates.filter((candidate) => deckCount(candidate) === total &&
    !candidate.ships.every((ship) => player.ships.includes(ship)));
  const opponent = matches[randomIndex(matches.length, rng)] ?? player;
  const availableGear = gearOptions.filter((gear) => supportsEquipment(gear, opponent.ships));
  const equipment = player.equipment === 'none' || !availableGear.length ? 'none' : availableGear[randomIndex(availableGear.length, rng)];
  return { ships: [...opponent.ships], equipment };
}
