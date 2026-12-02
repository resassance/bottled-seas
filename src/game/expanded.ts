import {
  BOARD_SIZE, botTarget, cellIndex, createFleetMatch, fire, inBounds, isSunk, randomFleetFor, shipAt,
  type Board, type Cell, type Difficulty, type Match, type Ship, type Shot, type Side,
} from './classic.ts'
import { ABILITIES, fleetLengths, validateLoadout, type Ability, type FleetLoadout } from './loadout.ts'

export type ExpandedAction = { kind: 'shot'; cell: Cell } | { kind: 'ability'; shipId: number; cell?: Cell }
export type ExpandedEvent = {
  side: Side
  kind: Ability | 'shot' | 'blocked'
  shipId?: number
  shots: Shot[]
  cell?: Cell
  cells?: Cell[]
  detected?: boolean
  decoyTriggered?: boolean
  blocked?: boolean
}
export type ExpandedMatch = {
  match: Match
  loadouts: Record<Side, FleetLoadout>
  used: Record<Side, number[]>
  smoke: Record<Side, number[]>
  decoys: Record<Side, Cell[]>
  events: ExpandedEvent[]
}

type AbilityState = Pick<ExpandedMatch, 'match' | 'used' | 'decoys'> & {
  loadouts: Partial<Record<Side, FleetLoadout>>
}

type Attack = {
  kind: 'shot' | 'barrage'
  cell: Cell
  cells: Cell[]
  shipId?: number
}

const coordinates = Array.from({ length: BOARD_SIZE ** 2 }, (_, index) => ({
  row: Math.floor(index / BOARD_SIZE), col: index % BOARD_SIZE,
}))

function opponent(side: Side): Side {
  return side === 'player' ? 'enemy' : 'player'
}

function sameCell(left: Cell, right: Cell): boolean {
  return left.row === right.row && left.col === right.col
}

function fresh(board: Board, cell: Cell): boolean {
  return !board.shots.some(shot => sameCell(shot.cell, cell))
}

function record(state: ExpandedMatch, ...events: ExpandedEvent[]): ExpandedMatch {
  return { ...state, events: [...state.events, ...events] }
}

export function createExpandedMatch(playerShips: Ship[], playerLoadout: FleetLoadout, enemyLoadout: FleetLoadout,
  enemyShips?: Ship[], rng?: () => number): ExpandedMatch {
  if (!validateLoadout(playerLoadout) || !validateLoadout(enemyLoadout)) throw new RangeError('Invalid expanded loadout')
  const playerLengths = fleetLengths(playerLoadout)
  const enemyLengths = fleetLengths(enemyLoadout)
  if (playerLengths.reduce((sum, length) => sum + length, 0) !== enemyLengths.reduce((sum, length) => sum + length, 0)) {
    throw new RangeError('Expanded fleets have different deck totals')
  }
  return {
    match: createFleetMatch(playerShips, playerLengths, enemyShips ?? randomFleetFor(enemyLengths, rng), enemyLengths),
    loadouts: {
      player: { ...playerLoadout, ships: [...playerLoadout.ships] },
      enemy: { ...enemyLoadout, ships: [...enemyLoadout.ships] },
    },
    used: { player: [], enemy: [] },
    smoke: { player: [], enemy: [] },
    decoys: { player: [], enemy: [] },
    events: [],
  }
}

function abilityOf(state: AbilityState, side: Side, shipId: number): Ability | undefined {
  if (!Number.isInteger(shipId)) return undefined
  const model = state.loadouts[side]?.ships[shipId]
  return model && ABILITIES[model]
}

export function canUseAbility(state: AbilityState, side: Side, shipId: number): boolean {
  if (state.match.winner || state.match.turn !== side || !abilityOf(state, side, shipId) || state.used[side].includes(shipId)) return false
  const board = state.match[side]
  const ship = board.ships.find(current => current.id === shipId)
  return Boolean(ship && !isSunk(board, ship))
}

function square(center: Cell, radius: number): Cell[] {
  const cells: Cell[] = []
  for (let row = Math.max(0, center.row - radius); row <= Math.min(BOARD_SIZE - 1, center.row + radius); row++) {
    for (let col = Math.max(0, center.col - radius); col <= Math.min(BOARD_SIZE - 1, center.col + radius); col++) {
      cells.push({ row, col })
    }
  }
  return cells
}

function barrageLength(state: AbilityState, side: Side): number {
  return state.loadouts[side]?.equipment === 'powder' ? 3 : 2
}

export function abilityTargetCells(state: AbilityState, side: Side, shipId: number, cell: Cell): Cell[] {
  if (!inBounds(cell)) return []
  const kind = abilityOf(state, side, shipId)
  switch (kind) {
    case 'sonar': return square(cell, state.loadouts[side]?.equipment === 'compass' ? 2 : 1)
    case 'flare': return square(cell, 1)
    case 'decoy': return [{ ...cell }]
    case 'barrage': {
      const length = barrageLength(state, side)
      return cell.col + length <= BOARD_SIZE
        ? Array.from({ length }, (_, offset) => ({ row: cell.row, col: cell.col + offset }))
        : []
    }
    default: return []
  }
}

export function canTargetAbility(state: AbilityState, side: Side, shipId: number, cell: Cell): boolean {
  if (!canUseAbility(state, side, shipId)) return false
  const cells = abilityTargetCells(state, side, shipId, cell)
  if (!cells.length) return false
  switch (abilityOf(state, side, shipId)) {
    case 'barrage': return cells.every(target => fresh(state.match[opponent(side)], target))
    case 'decoy': return fresh(state.match[side], cell) && !shipAt(state.match[side], cell)
      && !state.decoys[side].some(decoy => sameCell(decoy, cell))
    default: return true
  }
}

function attack(state: ExpandedMatch, side: Side, action: Attack): ExpandedMatch {
  const enemy = opponent(side)
  const decoy = action.kind === 'barrage'
    ? action.cells.find(cell => state.decoys[enemy].some(trap => sameCell(trap, cell)))
    : undefined
  const targets = decoy ? [decoy] : action.cells
  const shots: Shot[] = []
  let { match, decoys, smoke } = state
  let blocked: Cell | undefined

  for (const cell of targets) {
    const ship = shipAt(match[enemy], cell)
    if (ship && smoke[enemy].includes(ship.id)) {
      smoke = { ...smoke, [enemy]: smoke[enemy].filter(id => id !== ship.id) }
      blocked = { ...cell }
      break
    }
    match = fire(match.turn === side ? match : { ...match, turn: side }, side, cell)
    shots.push(match[enemy].shots.at(-1)!)
    if (decoys[enemy].some(trap => sameCell(trap, cell))) {
      decoys = { ...decoys, [enemy]: decoys[enemy].filter(trap => !sameCell(trap, cell)) }
    }
    if (match.winner) break
  }

  const retainsTurn = !blocked && shots.some(shot => shot.result !== 'miss')
  const next = { ...state, match: { ...match, turn: retainsTurn ? side : enemy }, decoys, smoke }
  const event: ExpandedEvent = { side, kind: action.kind, cell: { ...action.cell }, shots }
  if (action.kind === 'barrage') {
    event.shipId = action.shipId
    event.cells = action.cells
    if (decoy) event.decoyTriggered = true
    if (blocked) event.blocked = true
  }
  if (!blocked) return record(next, event)
  const interrupted: ExpandedEvent = { side, kind: 'blocked', cell: blocked, shots: [] }
  return action.kind === 'barrage' ? record(next, event, interrupted) : record(next, interrupted)
}

function useAbility(state: ExpandedMatch, side: Side, shipId: number, cell?: Cell): ExpandedMatch {
  if (!canUseAbility(state, side, shipId)) return state
  const kind = abilityOf(state, side, shipId)!
  const used = { ...state.used, [side]: [...state.used[side], shipId] }
  const event: ExpandedEvent = { side, kind, shipId, shots: [] }
  if (kind === 'smoke') {
    if (cell) return state
    const smoke = { ...state.smoke, [side]: [...state.smoke[side], shipId] }
    return record({ ...state, used, smoke }, event)
  }

  if (!cell || !canTargetAbility(state, side, shipId, cell)) return state
  event.cell = { ...cell }
  const cells = abilityTargetCells(state, side, shipId, cell)
  const board = state.match[opponent(side)]
  switch (kind) {
    case 'sonar':
      event.cells = cells
      event.detected = cells.some(target => fresh(board, target) && Boolean(shipAt(board, target)))
      return record({ ...state, used }, event)
    case 'flare': {
      const limit = state.loadouts[side].equipment === 'compass' ? 3 : 2
      event.cells = cells.filter(target => fresh(board, target) && !shipAt(board, target)).slice(0, limit)
      return record({ ...state, used }, event)
    }
    case 'barrage': return attack({ ...state, used }, side, { kind, cell, cells, shipId })
    case 'decoy': {
      const decoys = { ...state.decoys, [side]: [...state.decoys[side], { ...cell }] }
      return record({ ...state, used, decoys }, event)
    }
  }
}

export function applyExpandedAction(state: ExpandedMatch, side: Side, action: ExpandedAction): ExpandedMatch {
  if (state.match.winner || state.match.turn !== side) return state
  if (action.kind === 'ability') return useAbility(state, side, action.shipId, action.cell)
  const { cell } = action
  if (!inBounds(cell) || !fresh(state.match[opponent(side)], cell)) return state
  return attack(state, side, { kind: 'shot', cell, cells: [cell] })
}

function botKnowledge(state: ExpandedMatch, side: Side): Board {
  const shots = [...state.match[opponent(side)].shots]
  const tried = new Set(shots.map(shot => cellIndex(shot.cell)))
  for (const event of state.events) {
    if (event.side !== side || (event.kind !== 'flare' && (event.kind !== 'sonar' || event.detected))) continue
    for (const cell of event.cells ?? []) {
      const index = cellIndex(cell)
      if (tried.has(index)) continue
      shots.push({ cell, result: 'miss' })
      tried.add(index)
    }
  }
  return { ships: [], shots }
}

function botAttackTarget(state: ExpandedMatch, side: Side, knowledge: Board, difficulty: Difficulty, rng: () => number): Cell | null {
  if (difficulty === 'tactical') {
    let scanIndex = -1
    for (let index = state.events.length - 1; index >= 0; index--) {
      const event = state.events[index]
      if (event.side !== side) continue
      if (event.kind === 'blocked' && event.cell && fresh(knowledge, event.cell)) return { ...event.cell }
      if (scanIndex < 0 && event.kind === 'sonar' && event.detected) scanIndex = index
    }
    const area = state.events[scanIndex]?.cells
    if (area?.length) {
      const found = state.events.slice(scanIndex + 1).some(event => event.side === side && event.shots.some(shot =>
        shot.result !== 'miss' && area.some(cell => sameCell(cell, shot.cell)),
      ))
      if (!found) {
        const outside: Shot[] = coordinates.filter(cell => !area.some(target => sameCell(target, cell)))
          .map(cell => ({ cell, result: 'miss' }))
        const target = botTarget({ ships: [], shots: [...knowledge.shots, ...outside] }, difficulty, rng)
        if (target) return target
      }
    }
  }
  return botTarget(knowledge, difficulty, rng)
}

export function expandedBotAction(state: ExpandedMatch, difficulty: Difficulty, rng: () => number = Math.random): ExpandedAction | null {
  if (state.match.winner) return null
  const side = state.match.turn
  const knowledge = botKnowledge(state, side)
  const target = botAttackTarget(state, side, knowledge, difficulty, rng)
  if (!target) return null

  for (const ship of state.match[side].ships) {
    const shipId = ship.id
    if (!canUseAbility(state, side, shipId)) continue
    switch (abilityOf(state, side, shipId)) {
      case 'sonar':
      case 'flare': return { kind: 'ability', shipId, cell: target }
      case 'smoke': return { kind: 'ability', shipId }
      case 'decoy': {
        const cells = coordinates.filter(cell => canTargetAbility(state, side, shipId, cell))
        const cell = cells[Math.floor(rng() * cells.length)]
        if (cell) return { kind: 'ability', shipId, cell: { ...cell } }
        break
      }
      case 'barrage': {
        for (let offset = 0; offset < barrageLength(state, side); offset++) {
          const cell = { row: target.row, col: target.col - offset }
          const cells = abilityTargetCells(state, side, shipId, cell)
          if (cells.length > 0 && cells.every(current => fresh(knowledge, current))) return { kind: 'ability', shipId, cell }
        }
        break
      }
    }
  }
  return { kind: 'shot', cell: target }
}
