// Headless check that the player's orders hold and Auto-work only fills in for free people.
//   node scripts/order-check.js [--seed=threshold]
// Four people get four kinds of direction and the camp runs for two in-game days, with a creature
// attack and mealtimes in between. Every simulation step is checked:
//   hauler  ordered to bring a far item home (70-140 m), starting hungry and tired: keeps that same order
//           until the item is delivered
//   parked  sent to a spot (go and stay): never more than 0.3 m from it
//   cook    ordered to a kitchen: never leaves it, even with the stock full and hungry
//   manual  Auto-work switched off, no order: never takes camp work (eating and sleeping only)
// then one order is cancelled and that person, Auto-work on, goes back to camp work.
import { generate } from '../src/generate.js'
import { createSimulation } from '../src/game/sim.js'

export function runOrderCheck(seed = 'threshold') {
  const sim = createSimulation(generate(seed))
  const s = sim.state
  sim.selectBase(0)
  while (s.phase !== 'active') sim.step(0.1)
  for (let i = 0; i < 300; i++) sim.step(0.1)
  // Know the whole map so the far item can be anywhere; make building affordable.
  for (const r of s.world.rooms) s.exploredRooms.add(r.id)
  Object.assign(s.stockpile.materials, { wood: 60, metal: 60, plastic: 60, parts: 30 })

  const [hauler, parked, cook, manual, other] = s.squad
  // A far item, but one a person can walk to and back in a day.
  const far = s.items.filter(it => it.status === 'world' && !it.food && sim.baseDistance(it.room) > 70 && sim.baseDistance(it.room) < 140)
    .sort((a, b) => sim.baseDistance(b.room) - sim.baseDistance(a.room))[0]
  hauler.hunger = 60; hauler.tiredness = 70
  s.stockpile.rations = sim.foodCap()
  sim.commandScavenge(hauler.id, far.index)
  const haulTask = hauler.task

  const spot = { x: s.base.fireX + 3.2, z: s.base.fireZ - 1.4 }
  sim.commandMove(parked.id, spot.x, spot.z)

  let kitchen = null
  for (let i = 0; i < 200 && !kitchen; i++) {
    const a = i * 0.61, r = 2.6 + (i % 7) * 0.8
    const res = sim.placeBuilding('kitchen', s.base.fireX + Math.cos(a) * r, s.base.fireZ + Math.sin(a) * r, i % 2)
    if (res.ok) kitchen = s.structures.find(st => st.id === res.id)
  }
  kitchen.built = true; kitchen.progress = 1; kitchen.hp = kitchen.maxHp
  sim.commandCook(cook.id, kitchen.id)
  cook.hunger = 40

  sim.setAuto(manual.id, false)

  const rows = {
    hauler: { who: hauler.name, order: `bring a ${far.kind} home from ${Math.round(sim.baseDistance(far.room))} m`, broke: 0, steps: 0, note: '' },
    parked: { who: parked.name, order: 'go to a spot and stay', broke: 0, steps: 0, note: '' },
    cook: { who: cook.name, order: 'cook in the kitchen', broke: 0, steps: 0, note: '' },
    manual: { who: manual.name, order: 'none, Auto-work off', broke: 0, steps: 0, note: '' }
  }
  let delivered = false, maxDrift = 0, attackAt = null, fullSteps = 0, manualAte = 0
  const start = s.gameTime
  while (s.gameTime < start + 2 * 1440 && s.phase === 'active') {
    // A creature attack half a day in.
    if (attackAt == null && s.gameTime > start + 720) { sim.spawnCreature(); attackAt = s.gameTime }
    sim.step(0.1)
    if (!delivered) {
      rows.hauler.steps++
      if (hauler.task !== haulTask) {
        if (far.status === 'dismantled' || far.status === 'stashed') delivered = true
        else rows.hauler.broke++
      } else if (hauler.mode !== 'order') rows.hauler.broke++
    }
    rows.parked.steps++
    if (parked.task?.type !== 'hold' || parked.mode !== 'order') rows.parked.broke++
    if (parked.task?.phase === 'stay') maxDrift = Math.max(maxDrift, Math.hypot(parked.x - spot.x, parked.z - spot.z))
    rows.cook.steps++
    if (cook.task?.type !== 'cook' || cook.task.kitchenId !== kitchen.id || cook.mode !== 'order') rows.cook.broke++
    if (s.stockpile.rations >= sim.foodCap()) fullSteps++
    rows.manual.steps++
    if (manual.task?.why === 'work') rows.manual.broke++
    if (manual.task?.type === 'eat') manualAte++
  }
  rows.hauler.note = delivered ? 'delivered' : 'NOT delivered'
  rows.parked.note = `max drift ${maxDrift.toFixed(2)} m`
  rows.cook.note = `stock full for ${Math.round(fullSteps / 10)} s of it, hunger now ${Math.round(cook.hunger)}`
  rows.manual.note = manualAte ? 'ate, otherwise waited' : 'waited'

  // Cancel the parked order: Auto-work is on, so camp work takes over.
  sim.commandCancel(parked.id)
  let freed = 0
  while (freed < 600 && !(parked.task && parked.task.why === 'work')) { sim.step(0.1); freed++ }
  return { phase: s.phase, morale: Math.round(s.morale), rows, attackAt, delivered, maxDrift, cancelPicked: parked.task?.why === 'work' ? `${parked.name} picked camp work ${(freed / 10).toFixed(1)} s after the cancel (${parked.task.workType})` : 'no work picked after cancel', ok: Object.values(rows).every(r => r.broke === 0) && delivered && maxDrift < 0.3 && parked.task?.why === 'work' }
}

if (process.argv[1]?.endsWith('order-check.js')) {
  const opt = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')))
  const r = runOrderCheck(opt.seed || 'threshold')
  console.log('| Person | Direction | Steps checked | Steps off their order | Result |')
  console.log('|---|---|---|---|---|')
  for (const row of Object.values(r.rows)) console.log(`| ${row.who} | ${row.order} | ${row.steps} | ${row.broke} | ${row.note} |`)
  console.log(`Creature attack at ${Math.floor((r.attackAt % 1440) / 60)}:${String(Math.floor(r.attackAt % 60)).padStart(2, '0')} on day ${Math.floor(r.attackAt / 1440) + 1}; two mealtimes a day.`)
  console.log(r.cancelPicked, r.phase, 'morale', r.morale)
  console.log(r.ok ? 'PASS' : 'FAIL')
  process.exitCode = r.ok ? 0 : 1
}
