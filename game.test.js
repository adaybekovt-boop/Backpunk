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

test('full playable core loop: base setup, scavenge, dismantle, craft, pause and speed', () => {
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

  // Select nearest base site
  assert.equal(sim.selectBase(0), true)
  assert.equal(sim.state.phase, 'founding')
  assert.equal(sim.state.squad[0].animation, ANIMATIONS.RUN)

  // Verify plant-flag animation triggers during founding
  const sawPlantFlag = tickUntil(sim, () => sim.state.squad[0].animation === ANIMATIONS.PLANT_FLAG, 40)
  assert.ok(sawPlantFlag, 'leader plays plant-flag animation upon arrival')

  // Complete base setup: flag planted, campfire lit, belongings unloaded
  const founded = tickUntil(sim, () => sim.state.phase === 'active', 15)
  assert.ok(founded, 'base transitions to active')
  assert.equal(sim.state.base.flagPlanted, true)
  assert.equal(sim.state.base.campfireLit, true)
  assert.equal(sim.state.base.belongingsUnloaded, true)
  assert.ok(sim.state.stockpile.rations >= 3, 'starting rations unloaded')
  assert.ok(events.some(e => e.type === 'flag-plant'))
  assert.ok(events.some(e => e.type === 'campfire-lit'))

  // Speed-up works (4x advances faster than 1x)
  const before1x = sim.state.gameTime
  sim.setSpeed(1)
  sim.step(0.1)
  const delta1x = sim.state.gameTime - before1x
  const before4x = sim.state.gameTime
  sim.setSpeed(4)
  sim.step(0.1)
  const delta4x = sim.state.gameTime - before4x
  assert.ok(Math.abs(delta4x - delta1x * 4) < 1e-6, '4x speed advances 4x faster')

  // Send a person to scavenge a break-downable item (wood/metal furniture)
  const unit = sim.state.squad[1]
  assert.equal(sim.commandScavenge(unit.id), true)
  const sawCarry = tickUntil(sim, () => unit.animation === ANIMATIONS.CARRY && unit.carryItem !== null, 60)
  assert.ok(sawCarry, 'unit carries item back with carry animation')

  const returned = tickUntil(sim, () => sim.state.stockpile.items.length >= 1, 60)
  assert.ok(returned, 'item delivered to base stash')

  // Break down the item at base
  const stashed = sim.state.stockpile.items[0]
  assert.equal(sim.commandDismantle(stashed.id, sim.state.squad[2].id), true)
  const dismantled = tickUntil(sim, () => sim.state.stats.itemsDismantled >= 1, 20)
  assert.ok(dismantled, 'item broken down into materials')

  // If the first item was plastic-only (e.g., block), grab one wood/metal furniture item too
  if (!sim.canAfford({ wood: 2, metal: 1 })) {
    const furn = sim.state.items.find(it => it.status === 'world' && (it.yields.wood ?? 0) >= 2 && (it.yields.metal ?? 0) >= 1)
    assert.ok(furn)
    assert.equal(sim.commandScavenge(unit.id, furn.index), true)
    assert.ok(tickUntil(sim, () => sim.state.stockpile.items.length >= 1, 120))
    assert.equal(sim.commandDismantle(sim.state.stockpile.items[0].id, sim.state.squad[2].id), true)
    assert.ok(tickUntil(sim, () => sim.canAfford({ wood: 2, metal: 1 }), 20))
  }

  // Craft first structure (Barricade Wall)
  assert.equal(sim.commandCraft('wall', null, sim.state.squad[3].id), true)
  assert.equal(sim.state.structures.length, 1)
  const built = tickUntil(sim, () => sim.state.structures[0].built === true, 20)
  assert.ok(built, 'first structure built')
  assert.equal(sim.state.stats.structuresBuilt, 1)
})

test('food run, survivor rescue, and creature wave defense work end to end', () => {
  const world = generate('kelowna')
  const sim = createSimulation(world)
  sim.setSpeed(4)
  sim.selectBase(0)
  assert.ok(tickUntil(sim, () => sim.state.phase === 'active', 40))

  // Food run increases rations
  const rationsBefore = sim.state.stockpile.rations
  assert.equal(sim.commandFoodRun(sim.state.squad[0].id), true)
  const gotFood = tickUntil(sim, () => sim.state.stockpile.rations > rationsBefore, 120)
  assert.ok(gotFood, 'food run brings back rations')

  // Survivor rescue expands squad
  const squadBefore = sim.state.squad.length
  assert.equal(sim.commandRescue(sim.state.squad[1].id), true)
  const rescued = tickUntil(sim, () => sim.state.squad.length === squadBefore + 1, 160)
  assert.ok(rescued, 'rescued survivor joins squad')

  // Creature wave spawns and idle guards repel it
  sim.spawnCreatureWave()
  assert.equal(sim.state.creatures.length, 1)
  const repelled = tickUntil(sim, () => sim.state.stats.creaturesRepelled >= 1, 80)
  assert.ok(repelled, 'creature reaches base and is repelled by squad')
})

test('a saved game restores into a fresh simulation and plays on identically', () => {
  const world = generate('threshold')
  const a = createSimulation(world)
  a.selectBase(0)
  tickUntil(a, () => a.state.phase === 'active', 120)
  a.commandScavenge(a.state.squad[1].id)
  a.commandFoodRun(a.state.squad[2].id)
  a.commandRest(a.state.squad[3].id)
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
