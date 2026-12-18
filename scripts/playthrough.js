import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const outDir = process.env.OUT_DIR || 'docs/round3'
// Timeouts are real seconds; on a software-rendered browser (a few frames a second) raise them with SLOW=10.
const SLOW = Number(process.env.SLOW || 1)
mkdirSync(outDir, { recursive: true })

const server = start(0)
await once(server, 'listening')
const url = 'http://127.0.0.1:' + server.address().port
const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const executablePath = process.env.BROWSER_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(brave) ? brave : undefined)

let browser
try {
  browser = await chromium.launch({
    executablePath,
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
  })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })

  // 0. Main menu: Continue is disabled without a save; Settings opens; New game starts
  await page.goto(url + '/?seed=threshold')
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 120000 * SLOW })
  await page.waitForTimeout(1500)
  if (!await page.evaluate(() => document.querySelector('[data-menu="continue"]').classList.contains('off'))) throw new Error('Continue should be disabled without a save')
  await page.screenshot({ path: `${outDir}/00-main-menu.png` })
  await page.click('[data-menu="settings"]')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/00b-settings.png` })
  await page.click('[data-menu="back"]')
  await page.click('[data-menu="new"]')
  await page.waitForFunction(() => window.backpunk.isPlaying(), null, { timeout: 5000 * SLOW })
  await page.waitForTimeout(1200)

  // 1. Hover over Base Site #1 so the cursor highlights the selection
  const baseScreen = await page.evaluate(() => {
    const b = window.backpunk.sim.state.world.bases[0]
    return window.backpunk.cam.worldToScreen(b.x, b.z)
  })
  await page.mouse.move(baseScreen.x, baseScreen.y)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outDir}/01-pick-base.png` })

  // 2. Click the base site to send the squad running there
  await page.mouse.click(baseScreen.x, baseScreen.y)
  await page.evaluate(() => window.backpunk.sim.setSpeed(4))

  // Wait until leader starts planting the flag
  await page.waitForFunction(() =>
    window.backpunk.sim.state.base?.flagProgress > 0.25 &&
    window.backpunk.sim.state.phase === 'founding',
    null, { timeout: 20000 * SLOW }
  )
  await page.evaluate(() => {
    const b = window.backpunk.sim.state.base
    window.backpunk.cam.focus(b.x, b.z, 18, false)
  })
  await page.waitForTimeout(100)
  await page.screenshot({ path: `${outDir}/02-plant-flag.png` })

  // 3. Wait for flag planted + campfire lit + belongings unloaded
  await page.waitForFunction(() => window.backpunk.sim.state.phase === 'active', null, { timeout: 15000 * SLOW })
  await page.evaluate(() => {
    const b = window.backpunk.sim.state.base
    window.backpunk.cam.focus(b.x, b.z, 22, false)
    window.backpunk.sim.setSpeed(1)
  })
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${outDir}/03-camp-lit.png` })

  // 4. Nobody gets orders: the squad hauls and breaks down furniture on its own
  await page.evaluate(() => window.backpunk.sim.setSpeed(4))
  await page.waitForFunction(() => window.backpunk.sim.state.stats.itemsDismantled >= 2, null, { timeout: 90000 * SLOW })
  await page.evaluate(() => { const b = window.backpunk.sim.state.base; window.backpunk.cam.focus(b.x, b.z, 22, false) })
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/04-camp-working.png` })

  // 5. Build menu (B), food tab, grow bed
  await page.waitForFunction(() => window.backpunk.sim.canAfford({ wood: 3, plastic: 2 }), null, { timeout: 120000 * SLOW })
  await page.evaluate(() => window.backpunk.sim.setSpeed(1))
  await page.keyboard.press('KeyB')
  await page.click('[data-cat="food"]')
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outDir}/05-build-menu.png` })
  await page.click('[data-place="growbed"]')
  const spot = await page.evaluate(() => {
    const { sim, cam } = window.backpunk, b = sim.state.base
    for (let a = 0; a < 80; a++) {
      const r = 2.6 + (a % 6) * 0.8, x = Math.round((b.fireX + Math.cos(a * 0.6) * r) * 4) / 4, z = Math.round((b.fireZ + Math.sin(a * 0.6) * r) * 4) / 4
      if (sim.canPlace('growbed', x, z, 0).ok) return cam.worldToScreen(x, z, 0)
    }
    return null
  })
  if (!spot) throw new Error('No room for a grow bed near the fire')
  await page.mouse.move(spot.x, spot.y)
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outDir}/06-placing.png` })
  await page.mouse.click(spot.x, spot.y)
  if (await page.evaluate(() => window.backpunk.sim.state.structures.length) !== 1) throw new Error('The grow bed was not placed')
  await page.evaluate(() => window.backpunk.sim.setSpeed(4))
  await page.waitForFunction(() => window.backpunk.sim.state.stats.structuresBuilt >= 1, null, { timeout: 60000 * SLOW })

  // 6. Send Tomas far out: he reports over the radio
  await page.click('[data-unit-id="tomas"]')
  await page.click('[data-order="search"]')
  await page.waitForSelector('.toast.radio, #subtitle[style*="block"]', { timeout: 90000 * SLOW })
  await page.evaluate(() => window.backpunk.sim.setSpeed(0))
  await page.waitForTimeout(700)
  await page.screenshot({ path: `${outDir}/07-radio.png` })

  // 7. Spend a skill point if anyone has one
  await page.evaluate(() => window.backpunk.sim.setSpeed(1))
  const skilled = await page.evaluate(() => window.backpunk.sim.state.squad.find(u => u.points > 0)?.id ?? null)
  if (skilled) {
    await page.click(`[data-unit-id="${skilled}"]`)
    await page.click('.skill .add')
    await page.waitForTimeout(200)
    await page.screenshot({ path: `${outDir}/08-skill.png` })
  }

  // 8. Pause with Space, a tooltip, then the pause menu and Russian settings
  await page.keyboard.press('Space')
  if (!await page.evaluate(() => window.backpunk.sim.state.paused)) throw new Error('Space key failed to pause simulation')
  await page.hover('[data-order="rescue"]')
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outDir}/09-tooltip.png` })
  await page.keyboard.press('Space')
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.click('[data-menu="settings"]')
  await page.click('[data-lang="ru"]')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/10-settings-ru.png` })
  if (!await page.evaluate(() => localStorage.getItem('backpunk.lang') === 'ru')) throw new Error('Language was not remembered')
  await page.click('[data-menu="back"]')
  await page.click('[data-menu="resume"]')
  await page.waitForTimeout(500)
  await page.screenshot({ path: `${outDir}/11-play-ru.png` })
  await page.evaluate(() => localStorage.setItem('backpunk.lang', 'en'))

  // 9. Reload: Continue restores the same expedition
  const snap = () => { const s = window.backpunk.sim.state; return { phase: s.phase, structures: s.structures.length, items: s.stats.itemsCollected, people: s.squad.length } }
  await page.evaluate(() => window.backpunk.saveGame())
  const before = await page.evaluate(snap)
  await page.goto(url + '/')
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 120000 * SLOW })
  await page.click('[data-menu="continue"]')
  await page.waitForFunction(() => window.backpunk.isPlaying(), null, { timeout: 5000 * SLOW })
  const after = await page.evaluate(snap)
  if (JSON.stringify(after) !== JSON.stringify(before)) throw new Error('Continue did not restore the saved expedition: ' + JSON.stringify({ before, after }))
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${outDir}/12-continued.png` })

  const summary = after
  if (errors.length) throw new Error('Browser errors:\n' + errors.join('\n'))
  console.log('Playthrough passed with zero errors:', JSON.stringify(summary))
} finally {
  await browser?.close()
  server.close()
}
