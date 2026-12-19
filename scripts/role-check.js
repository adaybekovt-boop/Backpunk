// Headless check that every persistent role keeps doing its own work and obeys a direct order.
//   node scripts/role-check.js [--seed=threshold]
import { generate } from '../src/generate.js'
import { createSimulation } from '../src/game/sim.js'
import { RADIO } from '../src/game/config.js'

function placeNearFire(sim, kind) {
  const s = sim.state
  for (let i = 0; i < 200; i++) {
    const a = i * 0.61, r = 2.6 + (i % 8) * 0.9
    for (const turn of [0, 1]) {
      const res = sim.placeBuilding(kind, s.base.fireX + Math.cos(a) * r, s.base.fireZ + Math.sin(a) * r, turn)
      if (res.ok) return s.structures.find(st => st.id === res.id)
    }
  }
  return null
}

export function runRoleCheck(seed = 'threshold') {
  const radioEvents = []
  const sim = createSimulation(generate(seed), {
    onEvent: (type, payload) => {
      if (type === 'radio') radioEvents.push(payload)
    }
  })
  const s = sim.state
  sim.selectBase(0)
  while (s.phase !== 'active') sim.step(0.1)
  Object.assign(s.stockpile.materials, { wood: 30, metal: 30, plastic: 20, parts: 10 })
  s.stockpile.rations = 4

  // Pre-build one kitchen and one cot so Food and Rest roles can immediately use them.
  const kitchen = placeNearFire(sim, 'kitchen')
  kitchen.built = true; kitchen.progress = 1; kitchen.hp = kitchen.maxHp
  const cot = placeNearFire(sim, 'cot')
  cot.built = true; cot.progress = 1; cot.hp = cot.maxHp
  // Place an unbuilt wall plan for Builder.
  const wallPlan = placeNearFire(sim, 'wall')

  const [resUnit, foodUnit, buildUnit, scoutUnit, guardUnit] = s.squad
  sim.setRole(resUnit.id, 'resources')
  sim.setRole(foodUnit.id, 'food')
  sim.setRole(buildUnit.id, 'builder')
  sim.setRole(scoutUnit.id, 'scout')
  sim.setRole(guardUnit.id, 'guard')

  // Track actions each role takes over ~1.5 in-game days.
  const stats = {
    resources: { hauls: 0, dismantles: 0, wrong: 0 },
    food: { cooks: 0, foodHauls: 0, wrong: 0 },
    builder: { builds: 0, demolishes: 0, wrong: 0 },
    scout: { explores: 0, rescues: 0, maxDist: 0, wrong: 0 },
    guard: { guards: 0, defends: 0, wrong: 0 }
  }
  let creatureSpawned = false
  let wallMarked = false
  let survivorKnown = false

  const start = s.gameTime
  const startDismantled = s.stats.itemsDismantled
  const startCooked = s.stats.cooked ?? 0
  const startBuilt = s.stats.structuresBuilt
  const startExplored = s.exploredRooms.size

  while (s.gameTime < start + 1.5 * 1440 && s.phase === 'active') {
    if (!wallMarked && wallPlan.built) {
      sim.removeBuilding(wallPlan.id)
      wallMarked = true
    }
    if (!survivorKnown && s.gameTime > start + 180) {
      const nearestSv = s.survivors
        .filter(sv => sv.status === 'waiting')
        .sort((a, b) => sim.baseDistance(a.room) - sim.baseDistance(b.room))[0]
      if (nearestSv) { s.knownSurvivors.push(nearestSv.index); survivorKnown = true }
    }
    if (!creatureSpawned && s.gameTime > start + 420) {
      sim.spawnCreature()
      creatureSpawned = true
    }
    sim.step(0.1)

    if (resUnit.task?.why === 'role') {
      if (resUnit.task.type === 'haul' && !s.items[resUnit.task.itemIndex]?.food) stats.resources.hauls++
      else if (resUnit.task.type === 'dismantle') stats.resources.dismantles++
      else if (resUnit.task.type !== 'idle' && resUnit.task.type !== 'explore') stats.resources.wrong++
    }
    if (foodUnit.task?.why === 'role') {
      if (foodUnit.task.type === 'cook') stats.food.cooks++
      else if (foodUnit.task.type === 'haul') stats.food.foodHauls++
      else if (foodUnit.task.type !== 'idle' && foodUnit.task.type !== 'explore') stats.food.wrong++
    }
    if (buildUnit.task?.why === 'role') {
      if (buildUnit.task.type === 'build') stats.builder.builds++
      else if (buildUnit.task.type === 'demolish') stats.builder.demolishes++
      else if (buildUnit.task.type !== 'idle') stats.builder.wrong++
    }
    if (scoutUnit.task?.why === 'role') {
      if (scoutUnit.task.type === 'explore') stats.scout.explores++
      else if (scoutUnit.task.type === 'rescue') stats.scout.rescues++
      else if (scoutUnit.task.type !== 'idle') stats.scout.wrong++
    }
    stats.scout.maxDist = Math.max(stats.scout.maxDist, sim.baseDistance(scoutUnit.room))
    if (guardUnit.task?.why === 'role') {
      if (guardUnit.task.type === 'guard') stats.guard.guards++
      else if (guardUnit.task.type === 'defend') stats.guard.defends++
      else if (guardUnit.task.type !== 'idle') stats.guard.wrong++
    }
  }

  // Test Rest role on a tired person.
  const restUnit = guardUnit
  restUnit.tiredness = 65
  sim.setRole(restUnit.id, 'rest')
  let restSteps = 0, stayedResting = 0
  for (let i = 0; i < 400; i++) {
    sim.step(0.1)
    if (restUnit.task?.type === 'rest' && restUnit.task.why === 'role') restSteps++
    if (restUnit.tiredness <= 8 && restUnit.task?.type === 'rest') stayedResting++
  }

  // Test direct order override on the Resources person, then cancel -> resumes Resources role.
  const spot = { x: s.base.fireX + 2.8, z: s.base.fireZ + 1.4 }
  sim.commandMove(resUnit.id, spot.x, spot.z)
  let heldSteps = 0, brokeOrder = 0
  for (let i = 0; i < 300; i++) {
    sim.step(0.1)
    if (resUnit.mode === 'order' && resUnit.task?.type === 'hold') heldSteps++
    else brokeOrder++
  }
  const rolePreserved = resUnit.role === 'resources'
  sim.commandCancel(resUnit.id)
  let resumedAt = -1
  for (let i = 0; i < 200; i++) {
    sim.step(0.1)
    if (resUnit.task?.why === 'role' && resUnit.task?.role === 'resources') {
      resumedAt = +(i / 10).toFixed(1)
      break
    }
  }

  const results = {
    resources: { ok: stats.resources.hauls > 0 && (s.stats.itemsDismantled > startDismantled || stats.resources.dismantles > 0) && stats.resources.wrong === 0, ...stats.resources, itemsDismantled: s.stats.itemsDismantled - startDismantled },
    food: { ok: (stats.food.cooks > 0 || stats.food.foodHauls > 0) && ((s.stats.cooked ?? 0) > startCooked || stats.food.foodHauls > 0) && stats.food.wrong === 0, ...stats.food, cooked: (s.stats.cooked ?? 0) - startCooked },
    builder: { ok: stats.builder.builds > 0 && s.stats.structuresBuilt > startBuilt && stats.builder.demolishes > 0 && stats.builder.wrong === 0, ...stats.builder, built: s.stats.structuresBuilt - startBuilt },
    scout: { ok: stats.scout.explores > 0 && s.exploredRooms.size > startExplored && stats.scout.rescues > 0 && stats.scout.maxDist > RADIO.RANGE && stats.scout.wrong === 0, ...stats.scout, roomsExplored: s.exploredRooms.size - startExplored, maxDist: Math.round(stats.scout.maxDist), radioCalls: radioEvents.length },
    guard: { ok: stats.guard.guards > 0 && stats.guard.wrong === 0 && creatureSpawned, ...stats.guard },
    rest: { ok: restSteps > 200 && stayedResting > 0, restSteps, stayedResting, tiredness: Math.round(restUnit.tiredness) },
    override: { ok: heldSteps === 300 && brokeOrder === 0 && rolePreserved && resumedAt >= 0, heldSteps, brokeOrder, rolePreserved, resumedAt }
  }
  return { ok: Object.values(results).every(r => r.ok), results }
}

if (process.argv[1]?.endsWith('role-check.js')) {
  const opt = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')))
  const r = runRoleCheck(opt.seed || 'threshold')
  console.log('| Check | OK | Details |')
  console.log('|---|---|---|')
  for (const [k, v] of Object.entries(r.results)) console.log(`| ${k} | ${v.ok ? 'PASS' : 'FAIL'} | ${JSON.stringify(v)} |`)
  console.log(r.ok ? 'PASS' : 'FAIL')
  process.exitCode = r.ok ? 0 : 1
}
