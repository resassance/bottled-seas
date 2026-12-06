export type Cell = { row: number; col: number }
export type Orientation = 'horizontal' | 'vertical'
export type ShotResult = 'miss' | 'hit' | 'sunk'
export type Ship = { id: number; length: number; start: Cell; orientation: Orientation }
export type Shot = { cell: Cell; result: ShotResult; shipId?: number }
export type Side = 'player' | 'enemy'
export type Difficulty = 'relaxed' | 'tactical'
export type Board = { ships: Ship[]; shots: Shot[] }
export type Match = { player: Board; enemy: Board; turn: Side; winner: Side | null; size?: number; turnRule?: 'alternate' | 'after-sink' }
type Placement = Omit<Ship, 'id'>
type BotHints = { fleet?: readonly number[]; searchArea?: readonly Cell[] }

export const BOARD_SIZE = 10
export const FLEET: number[] = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1]

function gridCells(size: number): Cell[] {
  return Array.from({ length: size ** 2 }, (_, index) => ({
    row: Math.floor(index / size),
    col: index % size,
  }))
}

const boardCells = gridCells(BOARD_SIZE)

function validSize(size: number): boolean {
  return Number.isSafeInteger(size) && size > 0
}

export function inBounds({ row, col }: Cell, size = BOARD_SIZE): boolean {
  return Number.isInteger(row) && Number.isInteger(col)
    && row >= 0 && row < size && col >= 0 && col < size
}

export function cellIndex({ row, col }: Cell, size = BOARD_SIZE): number {
  return row * size + col
}

function touches(left: Cell, right: Cell): boolean {
  return Math.abs(left.row - right.row) <= 1 && Math.abs(left.col - right.col) <= 1
}

export function shipCells({ start, orientation, length }: Placement): Cell[] {
  return Array.from({ length }, (_, offset) => ({
    row: start.row + (orientation === 'vertical' ? offset : 0),
    col: start.col + (orientation === 'horizontal' ? offset : 0),
  }))
}

export function canPlace(ships: Ship[], ship: Placement, size = BOARD_SIZE): boolean {
  if (!validSize(size) || !Number.isInteger(ship.length) || ship.length < 1 || ship.length > size
    || (ship.orientation !== 'horizontal' && ship.orientation !== 'vertical')) return false

  const end = shipEnd(ship)
  return inBounds(ship.start, size) && inBounds(end, size) && !ships.some(other => {
    const otherEnd = shipEnd(other)
    return ship.start.row <= otherEnd.row + 1 && other.start.row <= end.row + 1
      && ship.start.col <= otherEnd.col + 1 && other.start.col <= end.col + 1
  })
}

function shipEnd({ start, orientation, length }: Placement): Cell {
  return orientation === 'horizontal'
    ? { row: start.row, col: start.col + length - 1 }
    : { row: start.row + length - 1, col: start.col }
}

function placementOptions(length: number, size: number): Placement[] {
  const orientations: Orientation[] = length === 1 ? ['horizontal'] : ['horizontal', 'vertical']
  const cells = size === BOARD_SIZE ? boardCells : gridCells(size)
  return cells.flatMap(start => orientations.map(orientation => ({
    length, start, orientation,
  }))).filter(ship => canPlace([], ship, size))
}

const placementsByLength = new Map([...new Set(FLEET)].map(length => [length, placementOptions(length, BOARD_SIZE)]))

function shuffledPlacements(length: number, rng: () => number, size: number): Placement[] {
  const cached = size === BOARD_SIZE ? placementsByLength.get(length) : undefined
  const options = cached ?? placementOptions(length, size)
  if (!cached && size === BOARD_SIZE) placementsByLength.set(length, options)
  const candidates = [...options]
  for (let index = candidates.length - 1; index > 0; index--) {
    const other = Math.floor(rng() * (index + 1))
    const candidate = candidates[index]!
    candidates[index] = candidates[other]!
    candidates[other] = candidate
  }
  return candidates
}

export function randomFleet(rng: () => number = Math.random): Ship[] {
  return randomFleetFor(FLEET, rng)
}

export function randomFleetFor(lengths: number[], rng: () => number = Math.random, size = BOARD_SIZE): Ship[] {
  if (!validSize(size)) throw new RangeError('Invalid board size')
  if (lengths.some(length => !Number.isInteger(length) || length < 1 || length > size)) {
    throw new RangeError('Invalid fleet length')
  }
  const candidates = lengths.map(length => shuffledPlacements(length, rng, size))
  const ships: Ship[] = []

  function placeNext(id: number): boolean {
    const choices = candidates[id]
    if (!choices) return true
    for (const ship of choices) {
      if (!canPlace(ships, ship, size)) continue
      ships.push({ ...ship, id, start: { ...ship.start } })
      if (placeNext(id + 1)) return true
      ships.pop()
    }
    return false
  }

  if (!placeNext(0)) throw new RangeError('The fleet does not fit on its board')
  return ships
}

function createBoard(ships: Ship[], lengths: number[], size: number): Board {
  if (ships.length !== lengths.length
    || new Set(ships.map(ship => ship.id)).size !== lengths.length
    || ships.some((ship, index) => !Number.isInteger(ship.id) || lengths[ship.id] !== ship.length
      || !canPlace(ships.slice(0, index), ship, size))) {
    throw new RangeError(lengths === FLEET ? 'Invalid classic fleet' : 'Invalid fleet')
  }

  return { ships: ships.map(ship => ({ ...ship, start: { ...ship.start } })), shots: [] }
}

export function createMatch(player: Ship[], enemy?: Ship[], rng?: () => number): Match {
  return createFleetMatch(player, FLEET, enemy ?? randomFleet(rng), FLEET)
}

export function createFleetMatch(player: Ship[], playerLengths: number[], enemy: Ship[], enemyLengths: number[], size = BOARD_SIZE): Match {
  if (!validSize(size)) throw new RangeError('Invalid board size')
  return {
    player: createBoard(player, playerLengths, size),
    enemy: createBoard(enemy, enemyLengths, size),
    turn: 'player',
    winner: null,
    ...(size === BOARD_SIZE ? {} : { size }),
  }
}

export function isSunk(board: Board, ship: Ship): boolean {
  return board.shots.some(shot => shot.shipId === ship.id && shot.result === 'sunk')
}

export function shipAt(board: Board, cell: Cell): Ship | undefined {
  return board.ships.find(ship => shipCells(ship).some(deck => deck.row === cell.row && deck.col === cell.col))
}

export function fire(match: Match, side: Side, cell: Cell): Match {
  const size = match.size ?? BOARD_SIZE
  if (match.winner || match.turn !== side || !inBounds(cell, size)) return match

  const opponent = side === 'player' ? 'enemy' : 'player'
  const board = match[opponent]
  const targetIndex = cellIndex(cell, size)
  const tried = new Set(board.shots.map(shot => cellIndex(shot.cell, size)))
  if (tried.has(targetIndex)) return match

  const ship = shipAt(board, cell)
  const shot: Shot = { cell: { ...cell }, result: 'miss' }
  if (ship) {
    tried.add(targetIndex)
    shot.result = shipCells(ship).every(deck => tried.has(cellIndex(deck, size))) ? 'sunk' : 'hit'
    shot.shipId = ship.id
  }

  const updated = { ...board, shots: [...board.shots, shot] }
  const win = shot.result === 'sunk' && updated.ships.every(current => isSunk(updated, current))
  const passesTurn = !win && (shot.result === 'miss' || match.turnRule === 'alternate'
    || (shot.result === 'sunk' && match.turnRule === 'after-sink'))
  return {
    ...match,
    [opponent]: updated,
    turn: passesTurn ? opponent : side,
    winner: win ? side : null,
  }
}

function adjacent({ row, col }: Cell): Cell[] {
  return [
    { row: row - 1, col }, { row: row + 1, col },
    { row, col: col - 1 }, { row, col: col + 1 },
  ]
}

function hitGroups(shots: Shot[], size: number): Shot[][] {
  const remaining = new Map(shots.filter(shot => shot.result !== 'miss').map(shot => [cellIndex(shot.cell, size), shot]))
  const groups: Shot[][] = []

  for (const seed of remaining.values()) {
    remaining.delete(cellIndex(seed.cell, size))
    const group = [seed]
    for (const shot of group) {
      for (const neighbor of adjacent(shot.cell)) {
        if (!inBounds(neighbor, size)) continue
        const index = cellIndex(neighbor, size)
        const hit = remaining.get(index)
        if (!hit) continue
        remaining.delete(index)
        group.push(hit)
      }
    }
    groups.push(group)
  }

  return groups
}

function fittingCells(open: Cell[], length: number, size: number): Cell[] {
  const available = new Set(open.map(cell => cellIndex(cell, size)))
  const fitting = new Set<number>()
  const cached = size === BOARD_SIZE ? placementsByLength.get(length) : undefined
  for (const placement of cached ?? placementOptions(length, size)) {
    const cells = shipCells(placement).map(cell => cellIndex(cell, size))
    if (cells.every(index => available.has(index))) {
      for (const index of cells) fitting.add(index)
    }
  }
  return open.filter(cell => fitting.has(cellIndex(cell, size)))
}

function tacticalCells(open: Cell[], shots: Shot[], size: number, { fleet, searchArea }: BotHints): Cell[] {
  const sunkCells: Cell[] = []
  const targets = new Set<number>()
  const remaining = [...(fleet ?? [])]
  for (const group of hitGroups(shots, size)) {
    const cells = group.map(shot => shot.cell)
    if (group.some(shot => shot.result === 'sunk')) {
      sunkCells.push(...cells)
      const index = remaining.indexOf(cells.length)
      if (index >= 0) remaining.splice(index, 1)
      else remaining.length = 0
      continue
    }

    const first = cells[0]!
    const horizontal = cells.length > 1 && cells.every(cell => cell.row === first.row)
    const vertical = cells.length > 1 && cells.every(cell => cell.col === first.col)
    for (const cell of cells) {
      for (const neighbor of adjacent(cell)) {
        if (inBounds(neighbor, size) && (!horizontal || neighbor.row === first.row) && (!vertical || neighbor.col === first.col)) {
          targets.add(cellIndex(neighbor, size))
        }
      }
    }
  }

  const possible = open.filter(cell => !sunkCells.some(sunk => touches(cell, sunk)))
  const following = possible.filter(cell => targets.has(cellIndex(cell, size)))
  if (following.length) return following
  const minimumLength = remaining.length ? Math.min(...remaining) : 1
  const fitting = minimumLength > 1 && minimumLength <= size ? fittingCells(possible, minimumLength, size) : possible
  const hunt = fitting.length ? fitting : possible
  if (searchArea?.length) {
    const area = new Set(searchArea.map(cell => cellIndex(cell, size)))
    const nearby = hunt.filter(cell => area.has(cellIndex(cell, size)))
    if (nearby.length) return nearby
  }
  return hunt
}

export function botTarget(board: Board, difficulty: Difficulty, rng: () => number = Math.random, size = BOARD_SIZE,
  hints: BotHints = {}): Cell | null {
  if (!validSize(size)) return null
  const tried = new Set(board.shots.map(shot => cellIndex(shot.cell, size)))
  const cells = size === BOARD_SIZE ? boardCells : gridCells(size)
  const open = cells.filter(cell => !tried.has(cellIndex(cell, size)))
  const candidates = difficulty === 'tactical' ? tacticalCells(open, board.shots, size, hints) : open
  const choice = candidates[Math.floor(rng() * candidates.length)]
  return choice ? { ...choice } : null
}
