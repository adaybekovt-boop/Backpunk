// A hands-off camp, run headless: found the camp, place kitchens as soon as they are affordable, touch
// nothing else, and report day by day.
//   node scripts/handsoff.js [--seed=echo-91] [--days=14] [--kitchens=1]
// --kitchens=0 is the control run with no kitchen at all.
import { generate } from '../src/generate.js'
import { createSimulation } from '../src/game/sim.js'
import { buildingDef } from '../src/game/config.js'

const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, v = '1'] = a.slice(2).split('='); return [k, v] }))
const seed = opt.seed || 'echo-91'
const days = Number(opt.days || 14)
const kitchens = Number(opt.kitchens ?? 1)

const sim = createSimulation(generate(seed))
const s = sim.state
sim.selectBase(0)

function placeKitchen() {
  if (!sim.canAfford(buildingDef('kitchen').cost)) return false
  for (let i = 0; i < 160; i++) {
    const a = i * 0.61, r = 2.4 + (i % 8) * 0.9
    const x = s.base.fireX + Math.cos(a) * r, z = s.base.fireZ + Math.sin(a) * r
    for (const turn of [0, 1]) if (sim.placeBuilding('kitchen', x, z, turn).ok) return true
  }
  return false
}

const rows = []
let day = 0, placedAt = []
while (s.gameTime < days * 1440 && s.phase !== 'gameover') {
  if (s.phase === 'active' && s.structures.filter(st => st.kind === 'kitchen').length < kitchens && placeKitchen()) placedAt.push(+(s.gameTime / 1440).toFixed(2))
  sim.step(0.25)
  if (Math.floor(s.gameTime / 1440) > day) {
    day = Math.floor(s.gameTime / 1440)
    const ks = s.structures.filter(st => st.kind === 'kitchen')
    rows.push({ day, people: s.squad.length, rations: s.stockpile.rations, cap: sim.foodCap(), morale: Math.round(s.morale),
      cooked: s.stats.cooked ?? 0, attacks: s.stats.attacks, kitchens: ks.map(k => sim.kitchenStatus(k)).join(',') || '-',
      hungry: s.squad.filter(u => u.hunger >= 85).length })
  }
}

console.log(`seed ${seed}, ${kitchens} kitchen(s) wanted, placed on day ${placedAt.join(', ') || '-'}`)
console.log('| Day | People | Rations | Morale | Cooked so far | Attacks | Starving | Kitchens |')
console.log('|---|---|---|---|---|---|---|---|')
for (const r of rows) console.log(`| ${r.day} | ${r.people} | ${r.rations}/${r.cap} | ${r.morale} | ${r.cooked} | ${r.attacks} | ${r.hungry} | ${r.kitchens} |`)
console.log(s.phase === 'gameover' ? `GAME OVER on day ${(s.gameTime / 1440).toFixed(1)}: morale hit 0 (${s.squad.filter(u => u.hunger >= 85).length} of ${s.squad.length} starving)` : `SURVIVED ${days} days`)
process.exitCode = s.phase === 'gameover' ? 1 : 0
