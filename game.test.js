import test from 'node:test'
import assert from 'node:assert/strict'
import { generate } from './src/generate.js'
import { createNavigator } from './src/game/pathfinding.js'
import { createSimulation } from './src/game/sim.js'
import { ANIMATIONS } from './src/game/config.js'

function tickUntil(sim, predicate, maxSeconds = 120, dt = 0.1) {
  const steps = Math.ceil(maxSeconds / dt)
  for (let i = 0; i < steps; i++) {
    if (predicate()) return true
    sim.step(dt)
  }
  return predicate()
}

test('pathfinder connects start to all bases and survivors across seeds', () => {
  for (const seed of ['threshold', 'kelowna', 'echo-91']) {
    const world = generate(seed)
    const nav = createNavigator(world)
    for (const b of world.bases) {
      const path = nav.findPath(world.start.x, world.start.z, b.x, b.z)
      assert.ok(path && path.length > 0, `path to base in room ${b.room} on ${seed}`)
      const last = path.at(-1)
      assert.ok(Math.hypot(last.x - b.x, last.z - b.z) < 0.75)
    }
    for (const s of world.survivors) {
      const path = nav.findPath(world.start.x, world.start.z, s.x, s.z)
      assert.ok(path && path.length > 0, `path to survivor in room ${s.room} on ${seed}`)
      const last = path.at(-1)
      assert.ok(Math.hypot(last.x - s.x, last.z - s.z) < 0.75)
    }
  }
})

test('the squad runs the camp by itself: hauls, dismantles and builds what the player places', () => {
  const world = generate('threshold')
  const events = []
  const sim = createSimulation(world, { onEvent: (type, payload) => events.push({ type, payload }) })

  assert.equal(sim.state.phase, 'choose-base')
  assert.equal(sim.state.squad.length, 5)

  // Pause stops clock progression
  const t0 = sim.state.gameTime
  sim.togglePause()
  assert.equal(sim.state.paused, true)
  sim.step(1.0)
  assert.equal(sim.state.gameTime, t0)
  sim.togglePause()
  assert.equal(sim.state.paused, false)

  assert.equal(sim.selectBase(0), true)
  assert.equal(sim.state.phase, 'founding')
  assert.equal(sim.state.squad[0].animation, ANIMATIONS.RUN)
  assert.ok(tickUntil(sim, () => sim.state.squad[0].animation === ANIMATIONS.PLANT_FLAG, 40), 'leader plants the flag')
  assert.ok(tickUntil(sim, () => sim.state.phase === 'active', 15), 'base transitions to active')
  assert.equal(sim.state.base.campfireLit, true)
  assert.ok(sim.state.stockpile.rations >= 3, 'starting rations unloaded')
  assert.ok(events.some(e => e.type === 'flag-plant'))

  // Speed-up works (4x advances faster than 1x)
  const b1 = sim.state.gameTime; sim.setSpeed(1); sim.step(0.1); const d1 = sim.state.gameTime - b1
  const b4 = sim.state.gameTime; sim.setSpeed(4); sim.step(0.1); const d4 = sim.state.gameTime - b4
  assert.ok(Math.abs(d4 - d1 * 4) < 1e-6, '4x speed advances 4x faster')

  // No orders: people fetch furniture and break it down on their own.
  assert.ok(tickUntil(sim, () => sim.state.stats.itemsDismantled >= 2, 300), 'materials come in without orders')
  assert.ok(sim.state.squad.every(u => u.mode === 'auto'))

  // The player places a wall; someone builds it.
  assert.ok(tickUntil(sim, () => sim.canAfford(sim.buildings.find(b => b.kind === 'wall').cost), 300))
  let placed = null
  for (let a = 0; a < 40 && !placed; a++) {
    const x = sim.state.base.fireX + Math.cos(a * .7) * (2.5 + a % 5), z = sim.state.base.fireZ + Math.sin(a * .7) * (2.5 + a % 5)
    const r = sim.placeBuilding('wall', x, z, a % 2)
    if (r.ok) placed = r
  }
  assert.ok(placed, 'a wall fits near the fire')
  assert.equal(sim.state.structures.length, 1)
  assert.ok(tickUntil(sim, () => sim.state.structures[0].built === true, 120), 'the wall gets built')
  assert.equal(sim.state.stats.structuresBuilt, 1)
  assert.equal(sim.canPlace('radio', sim.state.base.fireX, sim.state.base.fireZ).ok, false, 'nothing goes on the fire')
})

test('orders: a food trip, a rescue and defending against a creature', () => {
  const world = generate('kelowna')
  const sim = createSimulation(world)
  sim.setSpeed(4)
  sim.selectBase(0)
  assert.ok(tickUntil(sim, () => sim.state.phase === 'active', 40))

  const rationsBefore = sim.state.stockpile.rations
  const cook = sim.state.squad[0]
  assert.equal(sim.commandFoodTrip(cook.id), true)
  assert.equal(cook.mode, 'order')
  assert.ok(tickUntil(sim, () => sim.state.stockpile.rations > rationsBefore || sim.state.stats.itemsCollected > 0, 240), 'the trip brings something back')

  // Make every survivor known, then send someone for the nearest.
  sim.state.knownSurvivors = sim.state.survivors.map(s => s.index)
  const squadBefore = sim.state.squad.length
  assert.equal(sim.commandRescue(sim.state.squad[1].id), true)
  assert.ok(tickUntil(sim, () => sim.state.squad.length === squadBefore + 1, 240), 'rescued survivor joins the squad')

  sim.spawnCreature()
  assert.equal(sim.state.creatures.length, 1)
  assert.ok(tickUntil(sim, () => sim.state.creatures.length === 0, 240), 'the creature is driven off or leaves')
})

test('left alone for ten days the camp feeds itself and sees only a few attacks', () => {
  const sim = createSimulation(generate('threshold'))
  sim.selectBase(0)
  const s = sim.state
  const end = 10 * 1440
  while (s.gameTime < end && s.phase !== 'gameover') sim.step(0.25)
  assert.equal(s.phase, 'active')
  assert.equal(s.squad.length >= 5, true)
  assert.ok(s.stats.attacks >= 1 && s.stats.attacks <= 4, `attacks: ${s.stats.attacks}`)
  assert.ok(s.squad.some(u => u.level > 0), 'people learn from work')
})

test('a saved game restores into a fresh simulation and plays on identically', () => {
  const world = generate('threshold')
  const a = createSimulation(world)
  a.selectBase(0)
  tickUntil(a, () => a.state.phase === 'active', 120)
  a.commandScavenge(a.state.squad[1].id)
  a.commandFoodTrip(a.state.squad[2].id)
  a.commandRest(a.state.squad[3].id)
  a.setPreset('food')
  for (let i = 0; i < 80; i++) a.step(0.1)
  const saved = JSON.parse(JSON.stringify(a.serialize()))

  const b = createSimulation(generate('threshold'))
  assert.equal(b.restore(saved), true)
  assert.deepEqual(b.serialize(), saved)
  for (let i = 0; i < 600; i++) { a.step(0.1); b.step(0.1) }
  a.commandScavenge(a.state.squad[0].id); b.commandScavenge(b.state.squad[0].id)
  for (let i = 0; i < 600; i++) { a.step(0.1); b.step(0.1) }
  assert.deepEqual(b.serialize(), a.serialize())
  assert.equal(createSimulation(generate('kelowna')).restore(saved), false)
})
