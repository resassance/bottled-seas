import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, Ref } from 'react';
import {
  Anchor, ArrowRight, Compass, Crosshair, Dice5, Flame, RotateCcw, RotateCw, Shell, ShipWheel,
  Swords, Trash2, Trophy, Waves, Wrench,
} from 'lucide-react';
import {
  BOARD_SIZE, FLEET, botTarget, canPlace, createMatch, fire, isSunk, randomFleet, randomFleetFor, shipCells,
} from '../game/classic.ts';
import type { Board, Cell, Difficulty, Match, Orientation, Ship, Shot, Side } from '../game/classic.ts';
import { startMission } from '../game/campaign.ts';
import type { Mission } from '../game/campaign.ts';
import { fireChallenge, startChallengeBattle } from '../game/challenges.ts';
import type { Challenge } from '../game/challenges.ts';
import { TURN_RULE_TEXT, startCollectionEvent } from '../game/collection-events.ts';
import type { CollectionEvent } from '../game/collection-events.ts';
import { startExpeditionBattle } from '../game/expeditions.ts';
import type { ExpeditionLeg, ExpeditionTicket } from '../game/expeditions.ts';
import {
  abilityTargetCells, applyExpandedAction, canTargetAbility, canUseAbility, createExpandedMatch, expandedBotAction,
} from '../game/expanded.ts';
import type { ExpandedAction, ExpandedEvent, ExpandedMatch } from '../game/expanded.ts';
import { ABILITIES, DEFAULT_LOADOUT, EQUIPMENT_INFO, chooseOpponentLoadout, fleetLengths } from '../game/loadout.ts';
import { startRivalBattle, type Rival } from '../game/rivals.ts';
import type { RoomCommand, RoomView } from '../online/protocol.ts';
import { useProfile } from '../profile.ts';
import { androidApp } from '../platform.ts';
import type { BattleReward } from '../profile.ts';
import { SHIP_CATALOG } from '../render/catalog.ts';
import { playShot } from '../render/sound.ts';
import { BattleSea } from './BattleSea.tsx';
import type { BattleView } from './BattleSea.tsx';
import { BattleOrders, MARK_LABEL, ROWS, battleEventMessage, cellIndex, coordinate, visibleMarks } from './BattleOrders.tsx';
import type { BoardMark } from './BattleOrders.tsx';
import './battle.css';

type ShotEntry = { side: Side; shot: Shot };
type BattleEntry = ShotEntry | { side: Side; message: string };
type Session = { match: Match; log: BattleEntry[]; expanded?: ExpandedMatch };
type Preview = { cells: Cell[]; valid: boolean };
type OnlineBattle = { room: RoomView; connected: boolean; busy: boolean; send: (command: RoomCommand) => void };

const COLUMNS = Array.from({ length: BOARD_SIZE }, (_, index) => index + 1);
const SHIP_NAMES = ['Катер', 'Эсминец', 'Крейсер', 'Линкор'];
const SHOT_NAMES = { miss: 'Промах', hit: 'Попадание', sunk: 'Корабль потоплен' };
const EMPTY_BOARD: Board = { ships: [], shots: [] };

function occupiedBy(ships: Ship[], cell: Cell) {
  const index = cellIndex(cell);
  return ships.find(ship => shipCells(ship).some(deck => cellIndex(deck) === index));
}

function shoot(session: Session, side: Side, cell: Cell, challenge?: Challenge): Session {
  const next = challenge ? fireChallenge(challenge, session.match, side, cell) : fire(session.match, side, cell);
  if (next === session.match) return session;
  const shot = (side === 'player' ? next.enemy : next.player).shots.at(-1)!;
  return { match: next, log: [...session.log, { side, shot }] };
}

function perform(session: Session, side: Side, action: ExpandedAction, challenge?: Challenge): Session {
  if (!session.expanded) return action.kind === 'shot' ? shoot(session, side, action.cell, challenge) : session;
  const expanded = applyExpandedAction(session.expanded, side, action);
  if (expanded === session.expanded) return session;
  return { match: expanded.match, log: [...session.log, ...logEntries(expanded.events.slice(session.expanded.events.length))], expanded };
}

function logEntries(events: ExpandedEvent[]): BattleEntry[] {
  return events.flatMap((event) => {
    const entries: BattleEntry[] = event.kind === 'shot' ? [] : [{ side: event.side, message: battleEventMessage(event) }];
    for (const shot of event.shots) entries.push({ side: event.side, shot });
    return entries;
  });
}

function countRemaining(board: Board) {
  return board.ships.filter(ship => !isSunk(board, ship)).length;
}

function BattleBoard({ id, title, size, shots, visibleShips, count, fleetCount, gridRef, interactive, setup = false,
  focusMemory, selectedId, preview, marks, canSelect, onPreview, onCell }: {
    id: Side;
    title: string;
    size: number;
    shots: Shot[];
    visibleShips: Ship[];
    count: number;
    fleetCount: number;
    gridRef: Ref<HTMLDivElement>;
    interactive: boolean;
    setup?: boolean;
    focusMemory: Record<Side, number>;
    selectedId?: number;
    preview?: Preview | null;
    marks?: Map<number, BoardMark>;
    canSelect?: (cell: Cell) => boolean;
    onPreview?: (cell: Cell | null) => void;
    onCell: (cell: Cell) => void;
  }) {
  const [focus, setFocus] = useState(() => focusMemory[id]);
  const cellRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const columns = COLUMNS.slice(0, size);
  const rows = ROWS.slice(0, size);
  const cellsByShip = useMemo(() => new Map(visibleShips.flatMap(ship =>
    shipCells(ship).map(cell => [cellIndex(cell), ship] as const),
  )), [visibleShips]);
  const shotsByCell = useMemo(() => new Map(shots.map(shot => [cellIndex(shot.cell), shot])), [shots]);
  const sunkIds = useMemo(() => new Set(shots.filter(shot => shot.result === 'sunk').map(shot => shot.shipId)), [shots]);
  const previewCells = new Set(preview?.cells.filter(cell =>
    cell.row >= 0 && cell.row < size && cell.col >= 0 && cell.col < size,
  ).map(cellIndex));
  const Icon = id === 'player' ? Anchor : Crosshair;

  function moveFocus(event: KeyboardEvent<HTMLButtonElement>, { row, col }: Cell) {
    let next: Cell;
    switch (event.key) {
      case 'ArrowUp': next = { row: Math.max(0, row - 1), col }; break;
      case 'ArrowDown': next = { row: Math.min(size - 1, row + 1), col }; break;
      case 'ArrowLeft': next = { row, col: Math.max(0, col - 1) }; break;
      case 'ArrowRight': next = { row, col: Math.min(size - 1, col + 1) }; break;
      case 'Home': next = { row, col: 0 }; break;
      case 'End': next = { row, col: size - 1 }; break;
      default: return;
    }
    event.preventDefault();
    cellRefs.current[cellIndex(next)]?.focus();
  }

  return (
    <figure className="battle-board" data-board={id} aria-label={title} style={{ '--board-size': size } as CSSProperties}>
      {setup && <figcaption className="battle-board-title">
        <span><Icon size={17} aria-hidden="true" /> {title}</span>
        <span className="battle-fleet-count" aria-label={`${count} из ${fleetCount} кораблей`}>{count} / {fleetCount}</span>
      </figcaption>}
      <div className="battle-board-coordinates">
        <div className="battle-board-columns" aria-hidden="true">{columns.map(col => <span key={col}>{col}</span>)}</div>
        <div className="battle-board-rows" aria-hidden="true">{rows.map(row => <span key={row}>{row}</span>)}</div>
        <div className="battle-grid" ref={gridRef} role="group" aria-label={title} onPointerLeave={() => onPreview?.(null)}>
          {rows.flatMap((_, row) => columns.map((_, col) => {
            const cell = { row, col };
            const index = cellIndex(cell);
            const ship = cellsByShip.get(index);
            const shot = shotsByCell.get(index);
            const sunk = ship ? sunkIds.has(ship.id) : false;
            const result = sunk ? 'sunk' : shot?.result;
            const description = result ? SHOT_NAMES[result] : ship ? SHIP_NAMES[ship.length - 1] : setup ? 'Свободно' : 'Без выстрела';
            const mark = result ? undefined : marks?.get(index);
            const available = interactive && (canSelect ? canSelect(cell) : !shot);
            return (
              <button
                type="button"
                key={index}
                className="battle-cell"
                data-cell={`${cell.row},${cell.col}`}
                data-last-column={col === size - 1 || undefined}
                data-last-row={row === size - 1 || undefined}
                data-middle-column={size % 2 === 0 && col === size / 2 - 1 || undefined}
                data-middle-row={size % 2 === 0 && row === size / 2 - 1 || undefined}
                data-ship={Boolean(ship)}
                data-selected={setup && selectedId !== undefined && ship?.id === selectedId}
                data-result={result}
                data-mark={mark}
                data-preview={previewCells.has(index) ? (preview?.valid ? 'valid' : 'invalid') : undefined}
                aria-label={`${coordinate(cell)} · ${description}${mark ? ` · ${MARK_LABEL[mark]}` : ''}`}
                aria-disabled={!available}
                tabIndex={(setup || interactive || id === 'enemy') && focus === index ? 0 : -1}
                ref={element => { cellRefs.current[index] = element; }}
                onClick={() => { if (available) onCell(cell); }}
                onPointerEnter={event => { if (event.pointerType === 'mouse') onPreview?.(cell); }}
                onFocus={event => {
                  focusMemory[id] = index;
                  setFocus(index);
                  if (event.currentTarget.matches(':focus-visible')) onPreview?.(cell);
                }}
                onBlur={() => onPreview?.(null)}
                onKeyDown={event => moveFocus(event, cell)}
              >
                {result && <span className={`battle-marker battle-marker-${result}`} aria-hidden="true" />}
              </button>
            );
          }))}
        </div>
      </div>
    </figure>
  );
}

function ShotLog({ log }: { log: BattleEntry[] }) {
  return (
    <section className="battle-panel battle-log" aria-label="Журнал боя">
      <h2>Журнал боя</h2>
      {log.length === 0 && <p>Здесь появятся выстрелы обеих сторон.</p>}
      <ol>
        {log.slice(-6).reverse().map((entry, index) => {
          if ('message' in entry) return <li key={log.length - index}>
            <Anchor size={16} aria-hidden="true" />
            <span><strong>{entry.message}</strong><small>{entry.side === 'player' ? 'Ваш флот' : 'Соперник'}</small></span>
          </li>;
          const { side, shot } = entry;
          const Icon = shot.result === 'miss' ? Waves : shot.result === 'sunk' ? Flame : Crosshair;
          return (
            <li key={log.length - index} className={`battle-log-${shot.result}`}>
              <Icon size={16} aria-hidden="true" />
              <span><strong>{SHOT_NAMES[shot.result]}</strong><small>{side === 'player' ? 'Ваш выстрел' : 'Выстрел соперника'}</small></span>
              <b>{coordinate(shot.cell)}</b>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

export function Battle({ expanded, mission, expedition, collectionEvent, challenge, rival, online, onEditFleet, onCollection }: {
  expanded: boolean; mission?: Mission; expedition?: { leg: ExpeditionLeg; ticket: ExpeditionTicket };
  collectionEvent?: CollectionEvent; challenge?: Challenge; rival?: Rival;
  online?: OnlineBattle; onEditFleet?: () => void; onCollection?: () => void;
}) {
  const recordMatch = useProfile(state => state.recordMatch);
  const recordRivalMatch = useProfile(state => state.recordRivalMatch);
  const recordCampaignMatch = useProfile(state => state.recordCampaignMatch);
  const recordCollectionEvent = useProfile(state => state.recordCollectionEvent);
  const recordChallenge = useProfile(state => state.recordChallenge);
  const recordExpeditionMatch = useProfile(state => state.recordExpeditionMatch);
  const claimed = useProfile(state => mission ? state.profile.campaign.claimed.includes(mission.id) : false);
  const motion = useProfile(state => state.profile.settings.motion);
  const sound = useProfile(state => state.profile.settings.sound);
  const localLoadout = useProfile(state => state.profile.loadout);
  const remote = online?.room.battle;
  const loadout = remote?.expanded?.loadout ?? online?.room.self.loadout ?? (rival ? DEFAULT_LOADOUT : localLoadout);
  const classicScenario = mission ?? expedition?.leg ?? collectionEvent ?? challenge;
  const scenario = classicScenario ?? rival;
  const turnRule = collectionEvent?.turnRule ?? expedition?.leg.turnRule;
  const ticket = expedition?.ticket;
  const fleet = useMemo(() => classicScenario?.fleet ?? (expanded ? fleetLengths(loadout) : FLEET), [classicScenario, expanded, loadout]);
  const size = scenario?.size ?? BOARD_SIZE;
  const [placement, setPlacement] = useState<Ship[]>([]);
  const [selectedId, setSelectedId] = useState(0);
  const [orientation, setOrientation] = useState<Orientation>('horizontal');
  const [hovered, setHovered] = useState<Cell | null>(null);
  const [hint, setHint] = useState('Выберите корабль и клетку для его первой палубы.');
  const [difficulty, setDifficulty] = useState<Difficulty>(scenario?.difficulty ?? 'relaxed');
  const [visibleSide, setVisibleSide] = useState<Side>('enemy');
  const [activeAbility, setActiveAbility] = useState<number | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [reward, setReward] = useState<BattleReward | null>(null);
  const [ownRect, setOwnRect] = useState<HTMLDivElement | null>(null);
  const [enemyRect, setEnemyRect] = useState<HTMLDivElement | null>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const focusMemory = useRef<Record<Side, number>>({ player: 0, enemy: 0 });
  const focusAfterStart = useRef(false);
  const completed = useRef(false);
  const heardEvents = useRef(remote?.events.length ?? 0);
  const resultRef = useRef<HTMLElement | null>(null);
  const match = remote ?? session?.match ?? null;
  const special = useMemo(() => {
    if (!remote?.expanded) return session?.expanded;
    const { loadout, used, smoke, decoys } = remote.expanded;
    return {
      match: remote, loadouts: { player: loadout },
      used: { player: used, enemy: [] }, smoke: { player: smoke, enemy: [] },
      decoys: { player: decoys, enemy: [] }, events: remote.events,
    };
  }, [remote, session?.expanded]);
  const winner = match?.winner;
  const playerVisible = !match || visibleSide === 'player';
  const isOnline = Boolean(online);
  const isReady = online?.room.self.ready ?? false;
  const canSend = !online || (online.connected && !online.busy);
  const paused = isOnline && (!online?.connected || !online.room.peer?.connected);
  const canAct = match?.turn === 'player' && !winner && canSend && !paused;
  const canPlaceShips = !match && !isReady && !online?.busy;
  const selectedShip = placement.find(ship => ship.id === selectedId);
  const selectedLength = fleet[selectedId]!;
  const ownBoard = match?.player ?? EMPTY_BOARD;
  const enemyBoard = match?.enemy ?? EMPTY_BOARD;
  const spentShots = enemyBoard.shots.length;
  const outOfShots = challenge && spentShots >= challenge.shotLimit;
  const ownShips = match?.player.ships ?? online?.room.self.ships ?? placement;
  const selectedAbility = activeAbility === null ? null : ABILITIES[loadout.ships[activeAbility]];
  const abilitySide: Side = selectedAbility === 'decoy' ? 'player' : 'enemy';
  const aimingGrid = abilitySide === 'player' ? ownRect : enemyRect;
  useLayoutEffect(() => {
    if (!focusAfterStart.current || !enemyRect?.isConnected) return;
    focusAfterStart.current = false;
    enemyRect.querySelector<HTMLButtonElement>('.battle-cell[tabindex="0"]')?.focus();
  }, [enemyRect]);
  useLayoutEffect(() => {
    if (activeAbility === null || !aimingGrid?.isConnected) return;
    const { top, bottom } = aimingGrid.getBoundingClientRect();
    const bottomInset = Number.parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0;
    if (top < 0 || bottom > window.innerHeight - bottomInset) {
      workspaceRef.current?.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }, [activeAbility, aimingGrid]);
  const visibleEnemy = useMemo(() => enemyBoard.ships.filter(ship => isSunk(enemyBoard, ship)), [enemyBoard]);
  const enemyShots = useMemo(() => enemyBoard.shots.map((shot) =>
    shot.result === 'hit' ? { cell: shot.cell, result: shot.result } : shot), [enemyBoard.shots]);
  const views = useMemo<BattleView[]>(() => {
    const player: BattleView = {
      id: 'player', size, ships: ownShips, shots: ownBoard.shots, rect: playerVisible ? ownRect : null,
      models: expanded ? Object.fromEntries((special?.loadouts.player.ships ?? loadout.ships).entries()) : undefined,
    };
    const enemy: BattleView = {
      id: 'enemy', size, ships: visibleEnemy, shots: enemyShots, rect: playerVisible ? null : enemyRect,
      models: remote?.enemyModels ?? (session?.expanded
        ? Object.fromEntries(visibleEnemy.map(({ id }) => [id, session.expanded!.loadouts.enemy.ships[id]])) : undefined),
    };
    return match ? [player, enemy] : [player];
  }, [size, ownShips, ownBoard.shots, ownRect, match, visibleEnemy, enemyShots, enemyRect, playerVisible,
    expanded, loadout.ships, special, remote?.enemyModels, session?.expanded]);
  const marks = useMemo(() => special ? visibleMarks(special, playerVisible ? 'player' : 'enemy') : undefined,
    [special, playerVisible]);
  const log = useMemo(() => remote ? logEntries(remote.events) : session?.log ?? [], [remote, session?.log]);

  const takeAction = useCallback((previous: Session, side: Side, action: ExpandedAction) => {
    const next = perform(previous, side, action, challenge);
    if (next === previous) return false;
    setSession(current => current === previous ? next : current);
    if (sound) {
      for (const entry of next.log.slice(previous.log.length).reverse()) {
        if ('shot' in entry) {
          playShot(entry.shot.result);
          break;
        }
      }
    }
    return true;
  }, [challenge, sound]);

  const rotate = useCallback(() => {
    if (selectedLength === 1) return;
    const next = orientation === 'horizontal' ? 'vertical' : 'horizontal';
    setOrientation(next);
    if (!selectedShip) {
      setHint(next === 'vertical' ? 'Корабль будет стоять вертикально.' : 'Корабль будет стоять горизонтально.');
      return;
    }
    const candidate: Ship = { ...selectedShip, orientation: next };
    if (canPlace(placement.filter(ship => ship.id !== selectedId), candidate, size)) {
      setPlacement(placement.map(ship => ship.id === selectedId ? candidate : ship));
      setHint('Корабль повёрнут.');
    } else {
      setHint('Здесь нет места для поворота. Выберите новую клетку.');
    }
  }, [orientation, placement, selectedId, selectedLength, selectedShip, size]);

  useEffect(() => {
    if (!canPlaceShips) return;
    function onKey(event: globalThis.KeyboardEvent) {
      if (event.code !== 'KeyR' || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      rotate();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [canPlaceShips, rotate]);

  useEffect(() => {
    if (!session || session.match.winner || session.match.turn !== 'enemy') return;
    const timer = window.setTimeout(() => {
      if (session.expanded) {
        const action = expandedBotAction(session.expanded, difficulty);
        if (action) takeAction(session, 'enemy', action);
      } else {
        const cell = botTarget(session.match.player, difficulty, undefined, size, { fleet });
        if (cell) takeAction(session, 'enemy', { kind: 'shot', cell });
      }
    }, motion ? 740 : 230);
    return () => window.clearTimeout(timer);
  }, [difficulty, fleet, motion, session, size, takeAction]);

  useEffect(() => {
    if (!winner || completed.current) return;
    completed.current = true;
    let current = true;
    if (!isOnline) {
      const won = winner === 'player';
      const result = ticket ? recordExpeditionMatch(ticket, won)
        : mission ? recordCampaignMatch(mission.id, won)
        : collectionEvent ? recordCollectionEvent(collectionEvent.id, won)
        : challenge ? won ? recordChallenge(challenge.id, spentShots) : undefined
        : rival ? recordRivalMatch(rival.id, won) : recordMatch(won);
      void result?.then((earned) => { if (current) setReward(earned); });
    }
    resultRef.current?.focus({ preventScroll: true });
    resultRef.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
    return () => { current = false; };
  }, [winner, mission, ticket, collectionEvent, challenge, rival, spentShots, isOnline,
    recordCampaignMatch, recordExpeditionMatch, recordCollectionEvent, recordChallenge, recordRivalMatch, recordMatch]);

  useEffect(() => {
    if (!remote) return;
    const previous = heardEvents.current;
    heardEvents.current = remote.events.length;
    if (!sound) return;
    const shot = remote.events.slice(previous).flatMap(event => event.shots).at(-1);
    if (shot) playShot(shot.result);
  }, [remote, sound]);

  const hoveredShip = hovered ? occupiedBy(placement, hovered) : undefined;
  const proposal: Ship | null = hovered && (!hoveredShip || hoveredShip.id === selectedId)
    ? { id: selectedId, length: selectedLength, start: hovered, orientation }
    : null;
  const preview = proposal && canPlaceShips ? {
    cells: shipCells(proposal),
    valid: canPlace(placement.filter(ship => ship.id !== selectedId), proposal, size),
  } : null;
  const targeting = special && activeAbility !== null && canAct && abilitySide === visibleSide;
  const abilityPreview = targeting && hovered ? {
    cells: abilityTargetCells(special, 'player', activeAbility, hovered),
    valid: canTargetAbility(special, 'player', activeAbility, hovered),
  } : null;
  const lastEntry = log.at(-1);
  const status = winner ? (winner === 'player' ? 'Победа!' : 'Победил соперник')
    : paused ? 'Бой на паузе' : match?.turn === 'enemy' ? 'Ход соперника' : 'Ваш ход';
  const unlock = SHIP_CATALOG.find(ship => ship.id === reward?.ship);
  const pendingReward = mission && winner === 'player' && !claimed;
  const totalDecks = fleet.reduce((sum, length) => sum + length, 0);
  const matchmaking = online?.room.matchmaking;
  const requiredDecks = matchmaking?.decks ?? online?.room.peer?.decks;
  const deckMismatch = expanded && requiredDecks !== undefined && requiredDecks !== totalDecks;
  const onlineOpponent = matchmaking ? 'Соперник' : 'Друг';
  const enemyTotal = online ? fleet.length : enemyBoard.ships.length;
  const enemyRemaining = online ? enemyTotal - enemyBoard.ships.length : countRemaining(enemyBoard);

  function act(action: ExpandedAction) {
    if (!canAct) return false;
    if (online) {
      const { round, revision } = online.room;
      online.send({ kind: 'action', round, revision, action });
      return true;
    }
    return session !== null && takeAction(session, 'player', action);
  }

  function chooseAbility(id: number) {
    if (!canAct || !special || !canUseAbility(special, 'player', id)) return;
    setHovered(null);
    if (activeAbility === id) {
      setActiveAbility(null);
      return;
    }
    const ability = ABILITIES[loadout.ships[id]];
    if (ability === 'smoke') {
      setActiveAbility(null);
      setVisibleSide('player');
      act({ kind: 'ability', shipId: id });
      return;
    }
    setVisibleSide(ability === 'decoy' ? 'player' : 'enemy');
    setActiveAbility(id);
  }

  function openBoard(side: Side) {
    if (side !== abilitySide) setActiveAbility(null);
    setHovered(null);
    setVisibleSide(side);
  }

  function useCell(side: Side, cell: Cell) {
    if (!canAct) return;
    if (targeting && activeAbility !== null) {
      if (act({ kind: 'ability', shipId: activeAbility, cell })) {
        setActiveAbility(null);
        setHovered(null);
      }
    } else if (side === 'enemy') {
      act({ kind: 'shot', cell });
    }
  }

  function canAim(cell: Cell) {
    return special !== undefined && activeAbility !== null && canTargetAbility(special, 'player', activeAbility, cell);
  }

  function selectShip(id: number) {
    setSelectedId(id);
    setOrientation(placement.find(ship => ship.id === id)?.orientation ?? 'horizontal');
    setHint(placement.some(ship => ship.id === id)
      ? 'Выберите новую клетку, чтобы переместить корабль.'
      : 'Выберите клетку для первой палубы.');
  }

  function placeOrSelect(cell: Cell) {
    const occupant = occupiedBy(placement, cell);
    if (occupant && occupant.id !== selectedId) {
      selectShip(occupant.id);
      return;
    }
    const next = { id: selectedId, length: selectedLength, start: cell, orientation };
    const others = placement.filter(ship => ship.id !== selectedId);
    if (!canPlace(others, next, size)) {
      setHint('Корабль выходит за поле или касается соседнего корабля.');
      return;
    }
    const updated = [...others, next].sort((left, right) => left.id - right.id);
    setPlacement(updated);
    const remainingId = fleet.findIndex((_, id) => !updated.some(ship => ship.id === id));
    if (remainingId >= 0 && !selectedShip) setSelectedId(remainingId);
    setHint(updated.length === fleet.length ? 'Флот готов. Можно начинать бой.' : 'Корабль на месте.');
  }

  function autoPlace() {
    const ships = scenario || expanded ? randomFleetFor(fleet, undefined, size) : randomFleet();
    setPlacement(ships);
    setSelectedId(0);
    setOrientation(ships[0]!.orientation);
    setHint('Флот готов. Можно начинать бой.');
  }

  function resetPlacement() {
    setPlacement([]);
    setSelectedId(0);
    setOrientation('horizontal');
    setHint('Выберите корабль и клетку для его первой палубы.');
  }

  function removeShip() {
    setPlacement(placement.filter(ship => ship.id !== selectedId));
    setHint('Корабль снят с поля. Выберите для него новую клетку.');
  }

  function startMatch(fromKeyboard: boolean) {
    if (!canPlaceShips || !canSend || deckMismatch || placement.length !== fleet.length) return;
    setHovered(null);
    setReward(null);
    setActiveAbility(null);
    setVisibleSide('enemy');
    completed.current = false;
    if (online) {
      online.send({ kind: 'ready', round: online.room.round, ships: placement, loadout: expanded ? loadout : undefined });
      return;
    } else if (expedition) {
      setSession({ match: startExpeditionBattle(expedition.leg, placement), log: [] });
    } else if (collectionEvent) {
      setSession({ match: startCollectionEvent(collectionEvent, placement), log: [] });
    } else if (challenge) {
      setSession({ match: startChallengeBattle(challenge, placement), log: [] });
    } else if (mission) {
      setSession({ match: startMission(mission, placement), log: [] });
    } else if (expanded) {
      const battle = rival ? startRivalBattle(rival, placement) : createExpandedMatch(placement, loadout, chooseOpponentLoadout(loadout));
      setSession({ match: battle.match, log: [], expanded: battle });
    } else {
      setSession({ match: createMatch(placement), log: [] });
    }
    focusMemory.current.enemy = 0;
    focusAfterStart.current = fromKeyboard;
    window.scrollTo(0, 0);
  }

  function replay() {
    setSession(null);
    setActiveAbility(null);
    setReward(null);
    setHint('Можно переставить флот или начать новый бой.');
    window.scrollTo(0, 0);
  }

  return (
    <section className="battle-page" aria-labelledby="battle-title">
      {(!online || !match) && <header className="page-heading battle-heading">
        <div>
          <h1 id="battle-title">{online ? 'Расстановка' : scenario?.title ?? (expanded ? 'Расширенный бой' : 'Морской бой')}</h1>
          {scenario ? <p>{scenario.location} · {size}×{size} · {scenario.opponent}</p>
            : !match && <p>{online ? (isReady ? `Флот готов. Ждём ${matchmaking ? 'соперника' : 'друга'}.` : 'Расставьте флот и подтвердите готовность.')
              : expanded ? 'Расставьте три корабля и используйте их способности.' : 'Расставьте 10 кораблей для дуэли с ботом.'}</p>}
        </div>
        <span className="battle-heading-rose" aria-hidden="true"><Compass size={23} strokeWidth={1.2} /></span>
      </header>}
      {expedition && !match && <p className="battle-placement-hint">{expedition.leg.description}</p>}
      {rival && !match && <p className="battle-placement-hint">
        {rival.first === 'enemy' ? 'Соперник ходит первым.' : 'Вы ходите первым.'} {rival.tactics}
      </p>}
      {turnRule && !match && <p className="battle-placement-hint">
        {collectionEvent?.first === 'enemy' && 'Соперник ходит первым. '}{TURN_RULE_TEXT[turnRule]}
      </p>}
      {challenge && <div className="battle-challenge-info">
        <p role="status"><strong>Осталось выстрелов</strong> {challenge.shotLimit - spentShots} из {challenge.shotLimit}</p>
        <p>{challenge.hint}</p>
      </div>}

      {!online && !scenario && !match && <nav className="battle-modes" data-local={androidApp || undefined} aria-label="Режим морского боя">
        <a href="#battle" aria-current={expanded ? undefined : 'page'}>Классика</a>
        <a href="#expanded" aria-current={expanded ? 'page' : undefined}>Расширенный</a>
        {!androidApp && <a href="#online">Сетевой бой</a>}
      </nav>}
      {expanded && !match && <div className="battle-refit">
        <span><strong>{totalDecks} палуб</strong><small>{rival ? 'Флот для дуэли' : EQUIPMENT_INFO[loadout.equipment].name}</small></span>
        {online ? !isReady && <button type="button" className="button ghost" disabled={online.busy} onClick={onEditFleet}>
          <Wrench size={16} aria-hidden="true" /> Верфь
        </button> : rival ? null : <a href="#shipyard" className="button ghost"><Wrench size={16} aria-hidden="true" /> Верфь</a>}
      </div>}
      {!match && deckMismatch && <p className="online-deck-note" role="status">
        {matchmaking ? `Для этого матча нужно ${requiredDecks} палуб.` : `У друга ${requiredDecks} палуб.`}{' '}
        Подберите на верфи флот с таким же числом палуб.
      </p>}

      {match && <div className="battle-status" role="status" data-turn={winner ? 'finished' : match.turn}>
        <Crosshair size={19} aria-hidden="true" />
        <strong id={online ? 'battle-title' : undefined}>{status}</strong>
        <span>{paused && !winner ? 'Матч продолжится после подключения обоих игроков.'
          : lastEntry ? ('shot' in lastEntry
          ? `${lastEntry.side === 'player' ? 'Вы' : online ? onlineOpponent : collectionEvent?.opponent ?? challenge?.opponent ?? rival?.opponent ?? 'Бот'} · ${coordinate(lastEntry.shot.cell)} · ${SHOT_NAMES[lastEntry.shot.result]}`
          : lastEntry.message)
          : playerVisible ? 'Для выстрела откройте вражеские воды.' : mission?.tutorialHint ?? 'Выберите клетку.'}</span>
      </div>}

      <div className="battle-workspace" ref={workspaceRef}>
        {match && <div className="battle-switch" role="group" aria-label="Показать поле">
          <button type="button" aria-pressed={!playerVisible} aria-controls="battle-current-board" onClick={() => openBoard('enemy')}>
            <Crosshair size={16} aria-hidden="true" />
            <span>Вражеские воды</span>
            <small>{enemyRemaining}/{enemyTotal}</small>
          </button>
          <button type="button" aria-pressed={playerVisible} aria-controls="battle-current-board" onClick={() => openBoard('player')}>
            <Anchor size={16} aria-hidden="true" />
            <span>Ваш флот</span>
            <small>{countRemaining(ownBoard)}/{ownBoard.ships.length}</small>
          </button>
        </div>}
        <div className="battle-waters" id="battle-current-board">
          <BattleSea views={views} />
          {playerVisible ? <BattleBoard key="player" id="player" title="Ваш флот" size={size} shots={ownBoard.shots} visibleShips={ownShips}
            count={match ? countRemaining(ownBoard) : ownShips.length} fleetCount={fleet.length} gridRef={setOwnRect} focusMemory={focusMemory.current}
            interactive={canPlaceShips || Boolean(targeting)} setup={!match} selectedId={canPlaceShips ? selectedId : undefined} marks={marks}
            preview={match ? abilityPreview : preview} canSelect={targeting ? canAim : undefined}
            onPreview={canPlaceShips || targeting ? setHovered : undefined} onCell={match ? (cell) => useCell('player', cell) : placeOrSelect} /> :
            <BattleBoard key="enemy" id="enemy" title="Вражеские воды" size={size} shots={enemyShots}
              visibleShips={visibleEnemy} count={enemyRemaining} fleetCount={enemyTotal} gridRef={setEnemyRect} focusMemory={focusMemory.current}
              interactive={canAct} marks={marks} preview={abilityPreview}
              canSelect={targeting ? canAim : undefined} onPreview={targeting ? setHovered : undefined}
              onCell={(cell) => useCell('enemy', cell)} />}
        </div>
        {special && !winner && <BattleOrders loadout={special.loadouts.player} board={ownBoard}
          used={special.used.player} available={fleet.map((_, id) => canAct && canUseAbility(special, 'player', id))}
          active={activeAbility} onChoose={chooseAbility} />}
        {online && !match && isReady && <button type="button" className="button ghost" disabled={!canSend} onClick={() => {
          setPlacement(ownShips);
          setSelectedId(0);
          setOrientation(ownShips[0]?.orientation ?? 'horizontal');
          online.send({ kind: 'unready', round: online.room.round });
        }}><RotateCcw size={17} aria-hidden="true" /> Изменить расстановку</button>}
        {!match && !isReady && <>
          <div className="battle-quick-actions">
            <button type="button" className="button ghost" onClick={autoPlace} disabled={!canPlaceShips}>
              <Dice5 size={18} aria-hidden="true" /> Авторасстановка
            </button>
            <button type="button" className="button primary"
              disabled={!canPlaceShips || !canSend || deckMismatch || placement.length !== fleet.length} onClick={event => startMatch(event.detail === 0)}>
              <Swords size={19} aria-hidden="true" /> {online ? 'Флот готов' : 'Начать бой'}
            </button>
          </div>
          <div className="battle-placement-actions" role="group" aria-label="Изменить расстановку">
            <button type="button" className="button ghost" onClick={rotate} disabled={!canPlaceShips || selectedLength === 1}
              aria-keyshortcuts="R" aria-pressed={orientation === 'vertical'}>
              <RotateCw size={17} aria-hidden="true" /> Повернуть
            </button>
            <button type="button" className="button ghost" onClick={removeShip} disabled={!canPlaceShips || !selectedShip}>
              <Trash2 size={17} aria-hidden="true" /> Снять
            </button>
            <button type="button" className="button ghost" onClick={resetPlacement} disabled={!canPlaceShips || !placement.length}>
              <RotateCcw size={17} aria-hidden="true" /> Сбросить
            </button>
          </div>
          <p className="battle-placement-hint" role="status">{hint}</p>
        </>}

        {match ? <aside className="battle-side">
          {winner && <section className="battle-panel battle-result" ref={resultRef} tabIndex={-1} aria-labelledby="battle-result">
            <Trophy size={27} aria-hidden="true" />
            <h2 id="battle-result">{reward?.expedition === 'completed' ? 'Экспедиция завершена'
              : winner === 'player' ? challenge ? 'Испытание пройдено' : 'Море за вами!' : outOfShots ? 'Снаряды закончились' : 'Флот потоплен'}</h2>
            <p>{winner === 'player' ? challenge ? `Потрачено ${spentShots} из ${challenge.shotLimit} выстрелов.` : 'Вы потопили весь флот соперника.'
              : outOfShots ? 'Часть кораблей соперника осталась на плаву.' : 'Соперник потопил все ваши корабли.'}</p>
            {unlock && <p className="battle-unlock">Новый экспонат · {unlock.name}</p>}
            {reward && reward.pearls > 0 && <a className="battle-pearl-reward" href="#bottles" aria-label={`Получено жемчужин: ${reward.pearls}. К бутылкам`}>
              <Shell size={17} aria-hidden="true" /><strong>+{reward.pearls}</strong> Жемчужины <ArrowRight size={14} aria-hidden="true" />
            </a>}
            {mission && reward && <a className="button primary" href={pendingReward ? `#campaign/reward/${mission.id}` : '#campaign'}>
              {pendingReward ? 'Открыть находку' : 'К карте'} <ArrowRight size={17} aria-hidden="true" />
            </a>}
            {reward?.expedition === 'advanced' && <p>Следующая остановка открыта.</p>}
            {reward?.expedition === 'retry' && <p>Путь до этой остановки сохранён. Здесь можно попробовать снова.</p>}
            {reward?.expedition === 'stale' && <p>Маршрут уже обновился. Откройте карту экспедиции.</p>}
            {expedition ? reward && <a className="button primary" href={`#expeditions/${expedition.ticket.id}`}>К маршруту <ArrowRight size={17} aria-hidden="true" /></a>
              : online ? <button type="button" className="button primary"
              disabled={!canSend || online.room.self.rematch}
              onClick={() => online.send({ kind: 'rematch', round: online.room.round })}>
              <RotateCcw size={17} aria-hidden="true" /> {online.room.self.rematch ? `Ждём согласия ${matchmaking ? 'соперника' : 'друга'}` : 'Предложить реванш'}
            </button> : <button type="button" className={mission ? 'button ghost' : 'button primary'} onClick={replay}>
              <RotateCcw size={17} aria-hidden="true" /> {challenge ? 'Повторить испытание' : rival ? 'Повторить дуэль'
                : mission || collectionEvent ? 'Повторить бой' : 'Новая дуэль'}
            </button>}
            {challenge && <a className="button ghost" href="#challenges">К испытаниям <ArrowRight size={17} aria-hidden="true" /></a>}
            {rival && <a className="button ghost" href={`#rivals/featured/${rival.id}`}>К капитанам <ArrowRight size={17} aria-hidden="true" /></a>}
            {collectionEvent && <a className="button ghost" href={`#events/featured/${collectionEvent.id}`}>
              К событию <ArrowRight size={17} aria-hidden="true" />
            </a>}
            {matchmaking && <a className="button ghost" href="#captain">Журнал капитана <ArrowRight size={17} aria-hidden="true" /></a>}
            {online?.room.peer?.rematch && !online.room.self.rematch && <p role="status">{onlineOpponent} предлагает реванш.</p>}
            {unlock && <button type="button" className="button ghost" onClick={onCollection}>В коллекцию <ArrowRight size={17} aria-hidden="true" /></button>}
          </section>}
          <ShotLog log={log} />
        </aside> : !isReady && <aside className="battle-side">
          {!scenario && !online && <fieldset className="battle-difficulty">
            <legend>Сложность</legend>
            <div>
              <button type="button" aria-pressed={difficulty === 'relaxed'} onClick={() => setDifficulty('relaxed')}>
                <Waves size={16} aria-hidden="true" /> Спокойная
              </button>
              <button type="button" aria-pressed={difficulty === 'tactical'} onClick={() => setDifficulty('tactical')}>
                <Compass size={16} aria-hidden="true" /> Тактическая
              </button>
            </div>
          </fieldset>}
          <section className="battle-panel battle-placement" aria-label="Ручная расстановка">
            <h2><ShipWheel size={21} aria-hidden="true" /> Состав флота</h2>
            <p>Корабли не должны соприкасаться даже по диагонали.</p>
            <div className="battle-inventory">
              {[4, 3, 2, 1].filter((length) => fleet.includes(length)).map(length => <div className="battle-inventory-row" key={length}>
                <span>{expanded ? `${length} ${length === 1 ? 'палуба' : 'палубы'}` : SHIP_NAMES[length - 1]}</span>
                <div>{fleet.map((shipLength, id) => {
                  if (shipLength !== length) return null;
                  const placed = placement.some(ship => ship.id === id);
                  const ordinal = fleet.slice(0, id + 1).filter(value => value === length).length;
                  const model = expanded ? SHIP_CATALOG.find((ship) => ship.id === loadout.ships[id]) : undefined;
                  return <button
                    key={id}
                    type="button"
                    className="battle-inventory-ship"
                    disabled={!canPlaceShips}
                    data-ship-id={id}
                    data-placed={placed}
                    aria-pressed={selectedId === id}
                    aria-label={`${model?.name ?? `${SHIP_NAMES[length - 1]} ${ordinal}`} · ${placed ? 'размещён' : 'свободен'}`}
                    title={model?.name}
                    onClick={() => selectShip(id)}
                  >{Array.from({ length }, (_, deck) => <i key={deck} />)}</button>;
                })}</div>
              </div>)}
            </div>
          </section>
        </aside>}
      </div>
    </section>
  );
}
