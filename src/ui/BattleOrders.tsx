import { Anchor, Crosshair, RadioTower, Shield, Sparkles, Target } from 'lucide-react';
import { BOARD_SIZE, isSunk, shipCells } from '../game/classic.ts';
import type { Cell, Side } from '../game/classic.ts';
import type { Board } from '../game/classic.ts';
import type { ExpandedEvent, ExpandedMatch } from '../game/expanded.ts';
import { ABILITIES, ABILITY_INFO } from '../game/loadout.ts';
import type { Ability, Equipment, FleetLoadout } from '../game/loadout.ts';
import { SHIP_CATALOG } from '../render/catalog.ts';

export const ROWS = Array.from('АБВГДЕЖЗИК');

export function coordinate({ row, col }: Cell) {
  return `${ROWS[row]}${col + 1}`;
}

export function cellIndex({ row, col }: Cell) {
  return row * BOARD_SIZE + col;
}

export type BoardMark = 'signal' | 'clear' | 'water' | 'decoy' | 'guard';

export const MARK_LABEL: Record<BoardMark, string> = {
  signal: 'В секторе есть сигнал',
  clear: 'В секторе нет целых палуб',
  water: 'Разведано: пустая вода',
  decoy: 'Ваша ложная цель',
  guard: 'Корабль под дымовой завесой',
};

export function visibleMarks(state: Pick<ExpandedMatch, 'match' | 'events' | 'smoke' | 'decoys'>, board: Side) {
  const marks = new Map<number, BoardMark>();
  if (board === 'player') {
    for (const ship of state.match.player.ships) {
      if (state.smoke.player.includes(ship.id)) {
        for (const cell of shipCells(ship)) marks.set(cellIndex(cell), 'guard');
      }
    }
    for (const cell of state.decoys.player) marks.set(cellIndex(cell), 'decoy');
    return marks;
  }
  let scan: ExpandedEvent | undefined;
  for (const event of state.events) {
    if (event.side !== 'player') continue;
    if (event.kind === 'sonar') scan = event;
    if (event.kind === 'flare') {
      for (const cell of event.cells ?? []) marks.set(cellIndex(cell), 'water');
    }
  }
  if (scan) {
    for (const cell of scan.cells ?? []) {
      const index = cellIndex(cell);
      if (!marks.has(index)) marks.set(index, scan.detected ? 'signal' : 'clear');
    }
  }
  return marks;
}

export function abilityName(ability: Ability, equipment: Equipment): string {
  return ability === 'barrage' && equipment === 'powder' ? 'Тройной залп' : ABILITY_INFO[ability].name;
}

export function abilityPrompt(ability: Ability, equipment: Equipment): string {
  switch (ability) {
    case 'sonar': return `Выберите центр сектора ${equipment === 'compass' ? '5×5' : '3×3'} во вражеских водах.`;
    case 'flare': return 'Выберите центр сектора 3×3, чтобы отметить пустые клетки.';
    case 'barrage': return `Выберите левую клетку залпа из ${equipment === 'powder' ? 'трёх' : 'двух'} новых клеток.`;
    case 'decoy': return 'Выберите пустую клетку на своём поле.';
    case 'smoke': return 'Корабль ждёт прикрытия.';
  }
}

export function battleEventMessage(event: ExpandedEvent): string {
  const own = event.side === 'player';
  switch (event.kind) {
    case 'sonar': return own ? (event.detected ? 'Сонар: в секторе есть сигнал' : 'Сонар: целых палуб нет') : 'Соперник просканировал сектор';
    case 'flare': return own ? ((event.cells?.length ?? 0) > 0 ? 'Ракета отметила пустые клетки' : 'Ракета: новых пустых клеток нет') : 'Соперник запустил сигнальную ракету';
    case 'smoke': return own ? 'Корабль поставил дымовую завесу' : 'Соперник поставил дымовую завесу';
    case 'decoy': return own ? 'Ложная цель установлена' : 'Соперник подготовил манёвр';
    case 'blocked': return own ? 'Дым соперника поглотил выстрел' : 'Ваш дым поглотил выстрел';
    case 'barrage': return event.decoyTriggered
      ? (own ? 'Ложная цель перехватила ваш залп' : 'Ваша ложная цель перехватила залп')
      : (own ? 'Ваш залп' : 'Залп соперника');
    case 'shot': return own ? 'Выстрел' : 'Выстрел соперника';
  }
}

const ICONS = {
  sonar: RadioTower,
  barrage: Crosshair,
  smoke: Shield,
  flare: Sparkles,
  decoy: Target,
};

export function BattleOrders({ loadout, board, used, available, active, onChoose }: {
  loadout: FleetLoadout;
  board: Board;
  used: number[];
  available: boolean[];
  active: number | null;
  onChoose: (id: number) => void;
}) {
  const { ships, equipment } = loadout;
  const current = active !== null ? ABILITIES[ships[active]] : null;
  return <section className="battle-orders" aria-labelledby="battle-orders-title">
    <h2 id="battle-orders-title"><Anchor size={16} aria-hidden="true" /> Способности флота</h2>
    <div className="battle-order-grid">
      {ships.map((model, id) => {
        const ability = ABILITIES[model];
        const Icon = ICONS[ability];
        const name = abilityName(ability, equipment);
        const ship = board.ships.find((entry) => entry.id === id);
        const sunk = ship ? isSunk(board, ship) : true;
        const spent = used.includes(id);
        const title = SHIP_CATALOG.find((entry) => entry.id === model)?.name;
        return <button type="button" key={model} className="battle-order" aria-pressed={active === id}
          aria-label={`${name} · ${title}${sunk ? ' · потоплен' : spent ? ' · использована' : ''}`}
          disabled={!available[id]} onClick={() => onChoose(id)}>
          <Icon size={18} aria-hidden="true" />
          <strong>{name}</strong>
          <small>{sunk ? 'Потоплен' : spent ? 'Использована' : title}</small>
        </button>;
      })}
    </div>
    {current && <p className="battle-order-hint" role="status">{abilityPrompt(current, equipment)} Повторное нажатие отменяет выбор.</p>}
  </section>;
}
