import test from 'node:test'
import assert from 'node:assert/strict'
import { generate } from './src/generate.js'
import { createNavigator } from './src/game/pathfinding.js'
import { createSimulation } from './src/game/sim.js'
import { ANIMATIONS } from './src/game/config.js'
import { readFileSync } from 'node:fs'
import { threeFiles } from './scripts/vendor.js'
import { runOrderCheck } from './scripts/order-check.js'
import { runRoleCheck } from './scripts/role-check.js'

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

function placeNearFire(sim, kind) {
  const s = sim.state
  for (let i = 0; i < 160; i++) {
    const a = i * 0.61, r = 2.4 + (i % 8) * 0.9
    for (const turn of [0, 1]) {
      const res = sim.placeBuilding(kind, s.base.fireX + Math.cos(a) * r, s.base.fireZ + Math.sin(a) * r, turn)
      if (res.ok) return s.structures.find(st => st.id === res.id)
    }
  }
  return null
}

test('a kitchen gets a cook on its own, can be staffed by hand, and a better cook makes more', () => {
  const sim = createSimulation(generate('echo-91'))
  const s = sim.state
  sim.selectBase(0)
  assert.ok(tickUntil(sim, () => s.phase === 'active', 120))
  s.stockpile.rations = 0
  assert.ok(tickUntil(sim, () => sim.canAfford(sim.buildings.find(b => b.kind === 'kitchen').cost), 300), 'materials for a kitchen come in')
  const k = placeNearFire(sim, 'kitchen')
  assert.ok(k, 'a kitchen fits near the fire')
  assert.equal(sim.kitchenStatus(k), 'building')
  assert.ok(tickUntil(sim, () => k.built, 200), 'the squad builds it')
  assert.ok(tickUntil(sim, () => sim.kitchenStatus(k) === 'cooking', 120), 'someone starts cooking without an order')
  assert.ok(tickUntil(sim, () => (s.stats.cooked ?? 0) >= 1, 200), 'it makes rations')

  // A second kitchen is allowed; send a chosen person to it by hand.
  s.stockpile.materials.wood += 10; s.stockpile.materials.metal += 10; s.stockpile.materials.parts += 5
  const k2 = placeNearFire(sim, 'kitchen')
  assert.ok(k2, 'a second kitchen can be placed')
  assert.ok(tickUntil(sim, () => k2.built, 300))
  const chosen = s.squad.find(u => u.id !== k.cookId && u.id !== k2.cookId)
  assert.equal(sim.commandCook(chosen.id, k2.id), true)
  assert.equal(chosen.mode, 'order')
  assert.equal(k2.cookId, chosen.id)
  assert.ok(tickUntil(sim, () => chosen.task?.type === 'cook' && chosen.task.phase === 'cooking', 60), 'the chosen cook gets to work')

  // Hands skill makes a better cook.
  const base = sim.kitchenRate(k, { workMult: 1, skills: { work: 0 } })
  assert.ok(sim.kitchenRate(k, { workMult: 1, skills: { work: 2 } }) > base * 1.25)

  // A full stock leaves the kitchen idle.
  s.stockpile.rations = sim.foodCap()
  assert.equal(sim.kitchenStatus(k), 'full')
})

test('on the food-poor map a hands-off camp with a kitchen lasts two weeks', () => {
  const sim = createSimulation(generate('echo-91'))
  const s = sim.state
  sim.selectBase(0)
  while (s.gameTime < 14 * 1440 && s.phase !== 'gameover') {
    if (s.phase === 'active' && !s.structures.length && sim.canAfford(sim.buildings.find(b => b.kind === 'kitchen').cost)) placeNearFire(sim, 'kitchen')
    sim.step(0.25)
  }
  assert.equal(s.phase, 'active', 'the camp is still alive on day 14')
  assert.ok(s.stats.cooked > 20, `cooked: ${s.stats.cooked}`)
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

test('vendor/three holds exactly the three.js files the game imports, unchanged', () => {
  for (const rel of threeFiles()) {
    assert.ok(readFileSync(`vendor/three/${rel}`).equals(readFileSync(`node_modules/three/${rel}`)), `vendor/three/${rel} is stale: run npm run vendor`)
  }
  assert.ok(!readFileSync('index.html', 'utf8').includes('node_modules'), 'index.html loads three.js from vendor/')
})

test('orders hold: a hauler, a parked person and a cook never leave their order; Auto-work off means no camp work', () => {
  const r = runOrderCheck('threshold')
  for (const row of Object.values(r.rows)) assert.equal(row.broke, 0, `${row.who} (${row.order}) left the order on ${row.broke} steps`)
  assert.ok(r.delivered, 'the far item is delivered')
  assert.ok(r.maxDrift < 0.3, `parked drift ${r.maxDrift}`)
  assert.ok(r.ok, r.cancelPicked)
})

test('building: several house types, plans cancel with a full refund, built things come down for every material, and move', () => {
  const sim = createSimulation(generate('threshold'))
  const s = sim.state
  sim.selectBase(0)
  assert.ok(tickUntil(sim, () => s.phase === 'active', 120))
  const rest = sim.buildings.filter(b => b.cat === 'rest')
  assert.ok(rest.length >= 5, 'at least five places to sleep to pick from')
  assert.equal(new Set(rest.map(b => b.beds)).size >= 4, true, 'they differ in size')
  Object.assign(s.stockpile.materials, { wood: 40, metal: 20, plastic: 20, parts: 10 })

  // A plan goes at once with everything back.
  const before = { ...s.stockpile.materials }
  const plan = placeNearFire(sim, 'dorm')
  assert.ok(plan, 'a dormitory fits')
  assert.equal(sim.removeBuilding(plan.id), 'removed')
  assert.deepEqual(s.stockpile.materials, before)

  // A built wall: mark it, the squad takes it down and every material comes back.
  const wall = placeNearFire(sim, 'wall')
  assert.ok(tickUntil(sim, () => wall.built, 200), 'the wall goes up')
  const afterBuild = { ...s.stockpile.materials }
  assert.equal(sim.removeBuilding(wall.id), 'marked')
  assert.ok(tickUntil(sim, () => !s.structures.includes(wall), 200), 'someone takes it down')
  assert.ok(s.stockpile.materials.wood >= afterBuild.wood + 2, 'its wood comes back')

  // Ordered take-down: a chosen person does it.
  const den = placeNearFire(sim, 'den')
  assert.ok(tickUntil(sim, () => den.built, 200))
  sim.removeBuilding(den.id)
  const who = s.squad.find(u => !u.panic)
  assert.ok(sim.commandBuild(who.id, den.id))
  assert.equal(who.task.type, 'demolish')
  assert.ok(tickUntil(sim, () => !s.structures.includes(den), 200))

  // Move a built shelter: it comes down here and goes up at the new spot for free.
  const lounge = placeNearFire(sim, 'lounge')
  assert.ok(tickUntil(sim, () => lounge.built, 200))
  const mats = { ...s.stockpile.materials }
  let moved = null
  for (let i = 0; i < 80 && !moved?.ok; i++) moved = sim.moveBuilding(lounge.id, s.base.fireX + Math.cos(i * 0.7) * (3 + i % 5), s.base.fireZ + Math.sin(i * 0.7) * (3 + i % 5), i & 1)
  assert.ok(moved.ok, 'a free spot is found')
  assert.equal(lounge.built, false)
  assert.deepEqual(s.stockpile.materials, mats, 'moving costs nothing')
  assert.ok(tickUntil(sim, () => lounge.built, 200), 'it goes up again')
})

test('roles: all six roles keep doing their work, trigger radio calls far out, and obey direct orders', () => {
  const r = runRoleCheck('threshold')
  for (const [k, v] of Object.entries(r.results)) assert.ok(v.ok, `${k}: ${JSON.stringify(v)}`)
  assert.ok(r.ok)
})

test('big map is noticeably larger than small map, keeps v2 format, and is seed-reproducible', () => {
  const small = generate('threshold', { size: 'small' })
  const bigA = generate('threshold')
  const bigB = generate('threshold')
  assert.deepEqual(bigA, bigB)
  assert.equal(bigA.version, 2)
  assert.equal(small.version, 2)
  assert.ok(bigA.rooms.length > small.rooms.length * 2, `rooms ${bigA.rooms.length} vs ${small.rooms.length}`)
  const area = w => w.rooms.reduce((a, r) => a + r.w * r.d, 0)
  assert.ok(area(bigA) > area(small) * 2, `floorArea ${area(bigA)} vs ${area(small)}`)
  const maxD = w => Math.max(...w.rooms.map(r => r.distance))
  assert.ok(maxD(bigA) > maxD(small) * 1.25, `maxDist ${maxD(bigA)} vs ${maxD(small)}`)
})

test('i18n: EN and RU define identical key sets for Round 5 additions', () => {
  const src = readFileSync('src/game/i18n.js', 'utf8')
  const enBlock = src.match(/const EN = \{([\s\S]*?)\n\}\n\nconst RU/)?.[1] ?? ''
  const ruBlock = src.match(/const RU = \{([\s\S]*?)\n\}\n\nconst DICT/)?.[1] ?? ''
  const keys = block => new Set([...block.matchAll(/'([^']+)':/g)].map(m => m[1]))
  const en = keys(enBlock), ru = keys(ruBlock)
  const missingRu = [...en].filter(k => !ru.has(k))
  const missingEn = [...ru].filter(k => !en.has(k) && !k.startsWith('name.'))
  assert.deepEqual(missingRu, [], `missing in RU: ${missingRu.join(', ')}`)
  assert.deepEqual(missingEn, [], `missing in EN: ${missingEn.join(', ')}`)
})
