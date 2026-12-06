import assert from 'node:assert/strict'
import { test } from 'node:test'
import { randomFleetFor, type Cell, type Ship, type Side } from './classic.ts'
import {
  abilityTargetCells, applyExpandedAction, canTargetAbility, canUseAbility,
  createExpandedMatch, expandedBotAction, type ExpandedMatch,
} from './expanded.ts'
import type { FleetLoadout } from './loadout.ts'

const SCOUT: FleetLoadout = { ships: ['rowboat', 'schooner', 'galleon'], equipment: 'none' }
const GUARD: FleetLoadout = { ships: ['launch', 'frigate', 'moonrunner'], equipment: 'none' }
const scoutFleet: Ship[] = [
  { id: 0, length: 1, start: { row: 1, col: 1 }, orientation: 'horizontal' },
  { id: 1, length: 2, start: { row: 4, col: 2 }, orientation: 'horizontal' },
  { id: 2, length: 4, start: { row: 7, col: 4 }, orientation: 'horizontal' },
]
const guardFleet: Ship[] = [
  { id: 0, length: 1, start: { row: 1, col: 1 }, orientation: 'horizontal' },
  { id: 1, length: 3, start: { row: 4, col: 2 }, orientation: 'horizontal' },
  { id: 2, length: 3, start: { row: 7, col: 4 }, orientation: 'horizontal' },
]

function create(equipment: FleetLoadout['equipment'] = 'none', defending = guardFleet) {
  return createExpandedMatch(scoutFleet, { ...SCOUT, equipment }, GUARD, defending)
}

function shot(state: ExpandedMatch, side: Side, cell: Cell) {
  return applyExpandedAction(state, side, { kind: 'shot', cell })
}

function ability(state: ExpandedMatch, side: Side, shipId: number, cell?: Cell) {
  return applyExpandedAction(state, side, { kind: 'ability', shipId, cell })
}

function passToPlayer(state: ExpandedMatch) {
  return shot(state, 'enemy', { row: 9, col: 9 })
}

function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

test('custom fleet generation assigns lengths to stable loadout positions', () => {
  const generated = randomFleetFor([3, 1, 4], random(10))
  assert.deepEqual(generated.map(({ id, length }) => [id, length]), [[0, 3], [1, 1], [2, 4]])
  assert.deepEqual(generated, randomFleetFor([3, 1, 4], random(10)))
  assert.throws(() => randomFleetFor([11]), RangeError)
})

test('expanded match rejects unequal fleets, invalid equipment and illegal placement', () => {
  const unequal: FleetLoadout = { ships: ['rowboat', 'brig', 'moonrunner'], equipment: 'none' }
  assert.throws(() => createExpandedMatch(scoutFleet, SCOUT, unequal), RangeError)
  assert.throws(() => createExpandedMatch(scoutFleet, SCOUT, { ...GUARD, equipment: 'powder' }), RangeError)
  const touching = [...scoutFleet.slice(0, 2), { ...scoutFleet[2]!, start: { row: 5, col: 3 } }]
  assert.throws(() => createExpandedMatch(touching, SCOUT, GUARD, guardFleet), RangeError)
  const wrongId = [...guardFleet.slice(0, 2), { ...guardFleet[2]!, id: 7 }]
  assert.throws(() => createExpandedMatch(scoutFleet, SCOUT, GUARD, wrongId), RangeError)
})

test('sonar reports only a boolean and a clipped zone with one charge and no turn cost', () => {
  const original = create()
  const center = { row: 0, col: 0 }
  const used = ability(original, 'player', 0, center)
  assert.deepEqual(used.events, [{ side: 'player', kind: 'sonar', shipId: 0, shots: [], cell: center,
    cells: [{ row: 0, col: 0 }, { row: 0, col: 1 }, { row: 1, col: 0 }, { row: 1, col: 1 }], detected: true }])
  assert.equal(used.match.turn, 'player')
  assert.deepEqual(used.match.enemy.shots, [])
  assert.equal(ability(used, 'player', 0, center), used)
  assert.deepEqual(original.used.player, [])
})

test('compass extends sonar by one cell and sonar ignores decks already hit', () => {
  const center = { row: 1, col: 3 }
  assert.equal(ability(create(), 'player', 0, center).events.at(-1)?.detected, false)
  assert.equal(ability(create('compass'), 'player', 0, center).events.at(-1)?.detected, true)
  const inspected = shot(create(), 'player', { row: 1, col: 1 })
  assert.equal(ability(inspected, 'player', 0, { row: 0, col: 0 }).events.at(-1)?.detected, false)
})

test('flare reveals only a limited number of untried empty cells and leaves the turn alone', () => {
  const center = { row: 1, col: 1 }
  for (const equipment of ['none', 'compass'] as const) {
    const original = passToPlayer(shot(create(equipment), 'player', { row: 0, col: 0 }))
    const used = ability(original, 'player', 1, center)
    const expected = [{ row: 0, col: 1 }, { row: 0, col: 2 }]
    if (equipment === 'compass') expected.push({ row: 1, col: 0 })
    assert.deepEqual(used.events.at(-1), { side: 'player', kind: 'flare', shipId: 1, cell: center, cells: expected, shots: [] })
    assert.deepEqual(used.match.enemy.shots, original.match.enemy.shots)
    assert.equal(used.match.turn, 'player')
    assert.equal(canUseAbility(used, 'player', 1), false)
  }
})

test('barrage rejects tried cells and edge crossing, any hit retains the turn', () => {
  const from = { row: 1, col: 0 }
  const original = create()
  const seen = passToPlayer(shot(original, 'player', from))
  assert.equal(canTargetAbility(seen, 'player', 2, from), false)
  assert.equal(ability(seen, 'player', 2, from), seen)
  assert.equal(ability(original, 'player', 2, { row: 1, col: 9 }), original)
  assert.equal(ability(original, 'player', 2), original)
  const used = ability(original, 'player', 2, from)
  assert.deepEqual(used.match.enemy.shots, [
    { cell: from, result: 'miss' },
    { cell: { row: 1, col: 1 }, result: 'sunk', shipId: 0 },
  ])
  assert.equal(used.match.turn, 'player')
  assert.equal(used.events.at(-1)?.kind, 'barrage')
  assert.equal(ability(used, 'player', 2, { row: 7, col: 1 }), used)
})

test('powder expands barrage to a third horizontal cell and all misses hand over', () => {
  const center = { row: 0, col: 7 }
  const original = create('powder')
  assert.deepEqual(abilityTargetCells(original, 'player', 2, center), [
    { row: 0, col: 7 }, { row: 0, col: 8 }, { row: 0, col: 9 },
  ])
  assert.equal(ability(original, 'player', 2, { row: 0, col: 8 }), original)
  const used = ability(original, 'player', 2, center)
  assert.deepEqual(used.match.enemy.shots.map(entry => entry.result), ['miss', 'miss', 'miss'])
  assert.equal(used.match.turn, 'enemy')
})

test('smoke guards one deck attempt without recording a fake shot, then allows retry', () => {
  const center = { row: 1, col: 1 }
  const enemyTurn = shot(create(), 'player', { row: 9, col: 0 })
  assert.equal(ability(enemyTurn, 'enemy', 0, center), enemyTurn)
  const guarded = ability(enemyTurn, 'enemy', 0)
  assert.equal(guarded.match.turn, 'enemy')
  assert.deepEqual(guarded.smoke.enemy, [0])
  const playerTurn = passToPlayer(guarded)
  const blocked = shot(playerTurn, 'player', center)
  assert.deepEqual(blocked.events.at(-1), { side: 'player', kind: 'blocked', cell: center, shots: [] })
  assert.equal(blocked.match.turn, 'enemy')
  assert.equal(blocked.match.enemy.shots.length, 1)
  assert.deepEqual(blocked.smoke.enemy, [])
  assert.deepEqual(guarded.smoke.enemy, [0])
  const retry = shot(shot(blocked, 'enemy', { row: 9, col: 8 }), 'player', center)
  assert.equal(retry.match.enemy.shots.at(-1)?.result, 'sunk')
})

test('a shield interrupts a barrage even after a previous part hits', () => {
  const enemyFleet: Ship[] = [
    { ...guardFleet[0]!, start: { row: 1, col: 2 } },
    { ...guardFleet[1]!, start: { row: 0, col: 0 }, orientation: 'vertical' },
    guardFleet[2]!,
  ]
  const enemyTurn = shot(create('powder', enemyFleet), 'player', { row: 9, col: 0 })
  const original = passToPlayer(ability(enemyTurn, 'enemy', 0))
  const blocked = ability(original, 'player', 2, { row: 1, col: 0 })
  const barrage = blocked.events.at(-2)
  assert.equal(barrage?.kind, 'barrage')
  assert.equal(barrage?.blocked, true)
  assert.deepEqual(barrage?.shots.map(entry => entry.result), ['hit', 'miss'])
  assert.deepEqual(blocked.events.at(-1)?.cell, { row: 1, col: 2 })
  assert.equal(blocked.match.turn, 'enemy')
  assert.equal(blocked.match.enemy.shots.some(entry => entry.cell.row === 1 && entry.cell.col === 2), false)
})

test('decoy is placed only in fresh friendly water and replaces a barrage with a miss', () => {
  const trap = { row: 1, col: 0 }
  const enemyTurn = shot(create(), 'player', { row: 9, col: 0 })
  assert.equal(canTargetAbility(enemyTurn, 'enemy', 2, { row: 1, col: 1 }), false)
  assert.equal(canTargetAbility(enemyTurn, 'enemy', 2, { row: 9, col: 0 }), false)
  const trapped = ability(enemyTurn, 'enemy', 2, trap)
  assert.deepEqual(trapped.decoys.enemy, [trap])
  assert.equal(trapped.match.turn, 'enemy')
  const diverted = ability(passToPlayer(trapped), 'player', 2, trap)
  assert.equal(diverted.events.at(-1)?.decoyTriggered, true)
  assert.deepEqual(diverted.events.at(-1)?.shots, [{ cell: trap, result: 'miss' }])
  assert.deepEqual(diverted.decoys.enemy, [])
  assert.equal(diverted.match.turn, 'enemy')
  assert.deepEqual(trapped.decoys.enemy, [trap])
  const directlyHit = shot(passToPlayer(trapped), 'player', trap)
  assert.deepEqual(directlyHit.events.at(-1), { side: 'player', kind: 'shot', cell: trap, shots: [{ cell: trap, result: 'miss' }] })
  assert.deepEqual(directlyHit.decoys.enemy, [])
})

test('invalid turn, coordinates and sunk ability sources are rejected by identity', () => {
  const original = create()
  assert.equal(ability(original, 'enemy', 0), original)
  assert.equal(ability(original, 'player', 0, { row: -1, col: 0 }), original)
  assert.equal(shot(original, 'player', { row: 4.5, col: 1 }), original)
  const playerMissed = shot(original, 'player', { row: 0, col: 1 })
  const sourceSunk = shot(playerMissed, 'enemy', { row: 1, col: 1 })
  const activePlayer = passToPlayer(sourceSunk)
  assert.equal(canUseAbility(activePlayer, 'player', 0), false)
  assert.equal(ability(activePlayer, 'player', 0, { row: 1, col: 1 }), activePlayer)
})

test('a barrage stops at victory and finished matches reject further actions', () => {
  let state = create()
  for (const cell of [{ row: 1, col: 1 }, { row: 4, col: 2 }, { row: 4, col: 3 }, { row: 4, col: 4 }, { row: 7, col: 4 }, { row: 7, col: 5 }]) {
    state = shot(state, 'player', cell)
  }
  const won = ability(state, 'player', 2, { row: 7, col: 6 })
  assert.equal(won.match.winner, 'player')
  assert.deepEqual(won.events.at(-1)?.shots, [{ cell: { row: 7, col: 6 }, result: 'sunk', shipId: 2 }])
  assert.equal(expandedBotAction(won, 'tactical'), null)
  assert.equal(shot(won, 'player', { row: 7, col: 7 }), won)
  assert.equal(ability(won, 'player', 0, { row: 1, col: 1 }), won)
})

test('bot ignores hidden opposing formations and traps and excludes its own sonar results', () => {
  const different = guardFleet.map(ship => ({ ...ship, start: { row: ship.start.row, col: 0 } }))
  for (const seed of [0, 10, 50]) {
    assert.deepEqual(expandedBotAction(create(), 'tactical', random(seed)), expandedBotAction(create('none', different), 'tactical', random(seed)))
  }
  const emptyTest = ability(create(), 'player', 0, { row: 0, col: 8 })
  const afterFlare = ability(emptyTest, 'player', 1, { row: 0, col: 0 })
  const canFire = ability(afterFlare, 'player', 2, { row: 1, col: 0 })
  const action = expandedBotAction(canFire, 'relaxed', () => 0)
  assert.deepEqual(action, { kind: 'shot', cell: { row: 0, col: 2 } })
})

function positiveSonarTurn() {
  const scanned = ability(create(), 'player', 0, { row: 7, col: 5 })
  assert.equal(scanned.events.at(-1)?.detected, true)
  const signaled = ability(scanned, 'player', 1, { row: 0, col: 8 })
  const barraged = ability(signaled, 'player', 2, { row: 2, col: 0 })
  return passToPlayer(barraged)
}

test('tactical bot finishes a confirmed line before searching a positive sonar sector', () => {
  const firstHit = shot(positiveSonarTurn(), 'player', { row: 4, col: 2 })
  const secondHit = shot(firstHit, 'player', { row: 4, col: 3 })
  const miss = shot(secondHit, 'player', { row: 4, col: 1 })
  const turn = shot(miss, 'enemy', { row: 9, col: 8 })

  const action = expandedBotAction(turn, 'tactical', () => 0)
  assert.ok(action)
  assert.deepEqual(action, { kind: 'shot', cell: { row: 4, col: 4 } })
  const next = applyExpandedAction(turn, 'player', action)
  assert.equal(next.events.at(-1)?.shots[0]?.result, 'sunk')
})

test('tactical bot searches a positive sonar sector without a damaged ship to finish', () => {
  const action = expandedBotAction(positiveSonarTurn(), 'tactical', () => 0)
  assert.ok(action?.kind === 'shot')
  assert.ok(action.cell.row >= 6 && action.cell.row <= 8)
  assert.ok(action.cell.col >= 4 && action.cell.col <= 6)
})

test('both bot difficulties complete matches without an invalid action', () => {
  const winners = new Set<Side>()
  for (let seed = 0; seed < 10; seed++) {
    const rng = random(seed)
    const relaxedSide = seed % 2 === 0 ? 'player' : 'enemy'
    let state = createExpandedMatch(randomFleetFor([1, 2, 4], rng), { ...SCOUT, equipment: 'powder' }, GUARD, undefined, rng)
    for (let steps = 0; steps < 220 && !state.match.winner; steps++) {
      const side = state.match.turn
      const action = expandedBotAction(state, side === relaxedSide ? 'relaxed' : 'tactical', rng)
      assert.ok(action)
      const next = applyExpandedAction(state, side, action)
      assert.notEqual(next, state)
      state = next
    }
    assert.ok(state.match.winner, `seed ${seed} ended`)
    winners.add(state.match.winner)
  }
  assert.deepEqual(winners, new Set(['player', 'enemy']))
})
