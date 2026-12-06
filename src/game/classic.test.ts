import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  FLEET,
  botTarget,
  canPlace,
  createMatch,
  fire,
  isSunk,
  randomFleet,
  shipCells,
  type Board,
  type Ship,
} from './classic.ts'

const fleet: Ship[] = [
  { id: 0, length: 4, start: { row: 0, col: 0 }, orientation: 'horizontal' },
  { id: 1, length: 3, start: { row: 0, col: 5 }, orientation: 'horizontal' },
  { id: 2, length: 3, start: { row: 2, col: 0 }, orientation: 'horizontal' },
  { id: 3, length: 2, start: { row: 2, col: 4 }, orientation: 'horizontal' },
  { id: 4, length: 2, start: { row: 2, col: 7 }, orientation: 'horizontal' },
  { id: 5, length: 2, start: { row: 4, col: 0 }, orientation: 'horizontal' },
  { id: 6, length: 1, start: { row: 4, col: 3 }, orientation: 'horizontal' },
  { id: 7, length: 1, start: { row: 4, col: 5 }, orientation: 'horizontal' },
  { id: 8, length: 1, start: { row: 4, col: 7 }, orientation: 'horizontal' },
  { id: 9, length: 1, start: { row: 4, col: 9 }, orientation: 'horizontal' },
]

function ship(row: number, col: number, length = 1): Ship {
  return { id: 0, length, start: { row, col }, orientation: 'vertical' }
}

function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

test('a vertical ship keeps its column and can fit at the last row', () => {
  const edge = ship(8, 9, 2)
  assert.deepEqual(shipCells(edge), [{ row: 8, col: 9 }, { row: 9, col: 9 }])
  assert.equal(canPlace([], edge), true)
  assert.equal(canPlace([], ship(9, 9, 2)), false)
  assert.equal(canPlace([], ship(-1, 9)), false)
  assert.equal(canPlace([], ship(0, 1.5)), false)
})

test('placement rejects overlap, side contact and diagonal contact', () => {
  assert.equal(canPlace([fleet[0]!], ship(0, 3)), false)
  assert.equal(canPlace([fleet[0]!], ship(0, 4)), false)
  assert.equal(canPlace([fleet[0]!], ship(1, 4)), false)
  assert.equal(canPlace([fleet[0]!], ship(1, 5)), true)
})

test('automatic placement produces the complete classic fleet without touching', () => {
  for (const rng of [() => 0, () => 0.999999, ...Array.from({ length: 30 }, (_, index) => random(index))]) {
    const ships = randomFleet(rng)
    assert.deepEqual(ships.map(({ id, length }) => [id, length]), [
      [0, 4], [1, 3], [2, 3], [3, 2], [4, 2], [5, 2], [6, 1], [7, 1], [8, 1], [9, 1],
    ])
    for (const current of ships) {
      for (const cell of shipCells(current)) {
        assert.ok(cell.row >= 0 && cell.row < 10 && cell.col >= 0 && cell.col < 10)
        for (const other of ships.filter(({ id }) => id !== current.id)) {
          for (const neighbor of shipCells(other)) {
            assert.ok(Math.abs(cell.row - neighbor.row) > 1 || Math.abs(cell.col - neighbor.col) > 1)
          }
        }
      }
    }
  }
  assert.deepEqual(randomFleet(random(100)), randomFleet(random(100)))
})

test('match creation rejects incomplete fleets, overlapping ships and duplicate ship IDs', () => {
  assert.throws(() => createMatch(fleet.slice(1), fleet), RangeError)
  const overlapping = [...fleet.slice(0, 9), { ...fleet[9]!, start: { row: 1, col: 1 } }]
  assert.throws(() => createMatch(fleet, overlapping), RangeError)
  const duplicate = [...fleet.slice(0, 9), { ...fleet[9]!, id: 8 }]
  assert.throws(() => createMatch(duplicate, fleet), RangeError)
  const wrongLength = [...fleet.slice(0, 9), { ...fleet[9]!, length: 2 }]
  assert.throws(() => createMatch(fleet, wrongLength), RangeError)
})

test('shots preserve the turn after a hit or sink and hand over after a miss', () => {
  const match = createMatch(fleet, fleet)
  const hit = fire(match, 'player', { row: 0, col: 0 })
  assert.deepEqual(hit.enemy.shots, [{ cell: { row: 0, col: 0 }, result: 'hit', shipId: 0 }])
  assert.equal(hit.turn, 'player')
  assert.equal(isSunk(hit.enemy, fleet[0]!), false)
  assert.deepEqual(match.enemy.shots, [])
  const sunk = fire(hit, 'player', { row: 4, col: 3 })
  assert.deepEqual(sunk.enemy.shots.at(-1), { cell: { row: 4, col: 3 }, result: 'sunk', shipId: 6 })
  assert.equal(sunk.turn, 'player')
  assert.equal(isSunk(sunk.enemy, fleet[6]!), true)
  const miss = fire(sunk, 'player', { row: 9, col: 9 })
  assert.deepEqual(miss.enemy.shots.at(-1), { cell: { row: 9, col: 9 }, result: 'miss' })
  assert.equal(miss.turn, 'enemy')
  assert.equal(fire(miss, 'enemy', { row: 9, col: 9 }).turn, 'player')
})

test('shots outside the board, out of turn or at used cells leave the match unchanged', () => {
  const match = createMatch(fleet, fleet)
  assert.equal(fire(match, 'enemy', { row: 0, col: 0 }), match)
  assert.equal(fire(match, 'player', { row: 10, col: 0 }), match)
  assert.equal(fire(match, 'player', { row: 0, col: -1 }), match)
  assert.equal(fire(match, 'player', { row: 0, col: 0.5 }), match)
  const hit = fire(match, 'player', { row: 0, col: 0 })
  assert.equal(fire(hit, 'player', { row: 0, col: 0 }), hit)
})

test('the last deck ends the match and blocks further shots', () => {
  let match = createMatch(fleet, fleet)
  for (const current of fleet) {
    for (let offset = 0; offset < current.length; offset++) {
      assert.equal(match.winner, null)
      match = fire(match, 'player', { row: current.start.row, col: current.start.col + offset })
    }
  }
  assert.equal(match.winner, 'player')
  assert.equal(match.enemy.shots.length, 20)
  assert.equal(fire(match, 'player', { row: 9, col: 9 }), match)
})

test('the enemy wins when it sinks the last ship on the player board', () => {
  let match = fire(createMatch(fleet, fleet), 'player', { row: 9, col: 9 })
  for (const { start, length } of fleet) {
    for (let offset = 0; offset < length; offset++) {
      match = fire(match, 'enemy', { row: start.row, col: start.col + offset })
    }
  }
  assert.equal(match.winner, 'enemy')
  assert.equal(match.player.shots.length, 20)
  assert.equal(match.enemy.shots.length, 1)
})

test('relaxed bot samples untried cells and returns null on an exhausted board', () => {
  const board: Board = { ships: [], shots: [{ cell: { row: 0, col: 0 }, result: 'miss' }] }
  assert.deepEqual(botTarget(board, 'relaxed', () => 0), { row: 0, col: 1 })
  assert.deepEqual(botTarget(board, 'relaxed', () => 0.999), { row: 9, col: 9 })
  const spent: Board = { ships: [], shots: Array.from({ length: 100 }, (_, index) => ({
    cell: { row: Math.floor(index / 10), col: index % 10 }, result: 'miss',
  })) }
  assert.equal(botTarget(spent, 'relaxed', () => 0), null)
})

test('tactical bot extends a confirmed line and ignores hidden fleets', () => {
  const shots: Board['shots'] = [
    { cell: { row: 4, col: 4 }, result: 'hit', shipId: 0 },
    { cell: { row: 4, col: 5 }, result: 'hit', shipId: 0 },
    { cell: { row: 4, col: 3 }, result: 'miss' },
  ]
  assert.deepEqual(botTarget({ ships: [], shots }, 'tactical', () => 0), { row: 4, col: 6 })
  assert.deepEqual(botTarget({ ships: fleet, shots }, 'tactical', () => 0), { row: 4, col: 6 })
})

test('tactical bot avoids the perimeter of a confirmed sunk ship', () => {
  const board: Board = { ships: [], shots: [
    { cell: { row: 0, col: 0 }, result: 'hit', shipId: 5 },
    { cell: { row: 0, col: 1 }, result: 'sunk', shipId: 5 },
  ] }
  assert.deepEqual(botTarget(board, 'tactical', () => 0), { row: 0, col: 3 })
})

test('tactical bot skips isolated water only when a known ship cannot fit there', () => {
  const board: Board = { ships: [], shots: [
    { cell: { row: 4, col: 4 }, result: 'sunk' },
    { cell: { row: 0, col: 1 }, result: 'miss' },
    { cell: { row: 1, col: 0 }, result: 'miss' },
  ] }
  const partlyUnknownFleet = { fleet: [2, 1, 1] }
  const oneShipLeft = { fleet: [2, 1] }
  assert.deepEqual(botTarget(board, 'tactical', () => 0, 5, partlyUnknownFleet), { row: 0, col: 0 })
  assert.deepEqual(botTarget(board, 'relaxed', () => 0, 5, oneShipLeft), { row: 0, col: 0 })
  assert.deepEqual(botTarget(board, 'tactical', () => 0, 5, oneShipLeft), { row: 0, col: 2 })
})

test('matches between the two bot modes produce a winner without rejected shots', () => {
  for (let seed = 0; seed < 12; seed++) {
    const rng = random(seed)
    let match = createMatch(randomFleet(rng), undefined, rng)

    for (let actions = 0; actions < 200 && !match.winner; actions++) {
      const opponent = match.turn === 'player' ? 'enemy' : 'player'
      const difficulty = opponent === 'enemy' ? 'relaxed' : 'tactical'
      const target = botTarget(match[opponent], difficulty, rng, undefined, { fleet: FLEET })
      assert.ok(target)
      const updated = fire(match, match.turn, target)
      assert.notEqual(updated, match)
      match = updated
    }

    assert.ok(match.winner)
    const defeated = match.winner === 'player' ? match.enemy : match.player
    assert.equal(defeated.shots.filter(shot => shot.result === 'sunk').length, 10)
  }
})
