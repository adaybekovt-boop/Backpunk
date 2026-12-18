import { chromium } from 'playwright'
import { existsSync, mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const outDir = process.env.OUT_DIR || 'docs/round2'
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
    args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
  })
  const errors = []
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.on('pageerror', err => errors.push(err.message))
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })

  // 0. Main menu: Continue is disabled without a save; Settings opens; New game starts
  await page.goto(url + '/?seed=threshold')
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 30000 })
  await page.waitForTimeout(1500)
  if (!await page.evaluate(() => document.querySelector('[data-menu="continue"]').classList.contains('off'))) throw new Error('Continue should be disabled without a save')
  await page.screenshot({ path: `${outDir}/00-main-menu.png` })
  await page.click('[data-menu="settings"]')
  await page.waitForTimeout(300)
  await page.screenshot({ path: `${outDir}/00b-settings.png` })
  await page.click('[data-menu="back"]')
  await page.click('[data-menu="new"]')
  await page.waitForFunction(() => window.backpunk.isPlaying(), null, { timeout: 5000 })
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
    null, { timeout: 20000 }
  )
  await page.evaluate(() => {
    const b = window.backpunk.sim.state.base
    window.backpunk.cam.focus(b.x, b.z, 18, false)
  })
  await page.waitForTimeout(100)
  await page.screenshot({ path: `${outDir}/02-plant-flag.png` })

  // 3. Wait for flag planted + campfire lit + belongings unloaded
  await page.waitForFunction(() => window.backpunk.sim.state.phase === 'active', null, { timeout: 15000 })
  await page.evaluate(() => {
    const b = window.backpunk.sim.state.base
    window.backpunk.cam.focus(b.x, b.z, 22, false)
    window.backpunk.sim.setSpeed(1)
  })
  await page.waitForTimeout(200)
  await page.screenshot({ path: `${outDir}/03-camp-lit.png` })

  // 4. Send a squad member for resources (click Go for Resources button)
  await page.click('[data-unit-id="tomas"]')
  await page.click('[data-cmd="scavenge"]')
  await page.evaluate(() => window.backpunk.sim.setSpeed(4))

  // Wait until Tomas is carrying the item back to camp
  await page.waitForFunction(() => {
    const u = window.backpunk.sim.state.squad.find(x => x.id === 'tomas')
    return u && u.animation === 'carry' && u.carryItem !== null
  }, null, { timeout: 25000 })
  await page.evaluate(() => {
    const u = window.backpunk.sim.state.squad.find(x => x.id === 'tomas')
    window.backpunk.cam.focus(u.x, u.z, 16, false)
  })
  await page.waitForTimeout(120)
  await page.screenshot({ path: `${outDir}/04-carry-item.png` })

  // 5. Wait until item is stashed at base, then center on camp
  await page.waitForFunction(() => window.backpunk.sim.state.stockpile.items.length >= 1, null, { timeout: 25000 })
  await page.evaluate(() => {
    const b = window.backpunk.sim.state.base
    window.backpunk.cam.focus(b.x, b.z, 22, false)
  })
  await page.waitForTimeout(150)
  await page.screenshot({ path: `${outDir}/05-item-stashed.png` })

  // 6. Click "Break Down" in the Base Stash UI
  await page.click('[data-dismantle]')
  await page.waitForFunction(() => window.backpunk.sim.state.stats.itemsDismantled >= 1, null, { timeout: 15000 })

  // Ensure enough wood/metal if first nearby item wasn't furniture (rare)
  const canCraftWall = await page.evaluate(() => window.backpunk.sim.canAfford({ wood: 2, metal: 1 }))
  if (!canCraftWall) {
    await page.evaluate(() => {
      const furn = window.backpunk.sim.state.items.find(it => it.status === 'world' && (it.yields.wood ?? 0) >= 2 && (it.yields.metal ?? 0) >= 1)
      window.backpunk.sim.commandScavenge('tomas', furn.index)
    })
    await page.waitForFunction(() => window.backpunk.sim.state.stockpile.items.length >= 1, null, { timeout: 30000 })
    await page.click('[data-dismantle]')
    await page.waitForFunction(() => window.backpunk.sim.canAfford({ wood: 2, metal: 1 }), null, { timeout: 15000 })
  }

  // 7. Click "Build" on Barricade Wall, wait for it to finish, then pause clock via Space
  await page.click('[data-craft="wall"]')
  await page.waitForFunction(() => window.backpunk.sim.state.stats.structuresBuilt >= 1, null, { timeout: 15000 })
  await page.keyboard.press('Space')
  const pausedAfterSpace = await page.evaluate(() => window.backpunk.sim.state.paused)
  if (!pausedAfterSpace) throw new Error('Space key failed to pause simulation')
  await page.waitForTimeout(150)
  await page.screenshot({ path: `${outDir}/06-crafted-paused.png` })

  // 8. Tooltip on a command button, then the pause menu
  await page.keyboard.press('Space')
  await page.hover('[data-cmd="rescue"]')
  await page.waitForTimeout(250)
  await page.screenshot({ path: `${outDir}/07-tooltip.png` })
  await page.keyboard.press('Escape')
  await page.waitForTimeout(400)
  await page.screenshot({ path: `${outDir}/08-pause-menu.png` })

  // 9. Reload: Continue restores the same expedition
  const before = await page.evaluate(() => window.backpunk.sim.getSnapshot())
  await page.goto(url + '/')
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 30000 })
  await page.click('[data-menu="continue"]')
  await page.waitForFunction(() => window.backpunk.isPlaying(), null, { timeout: 5000 })
  const after = await page.evaluate(() => window.backpunk.sim.getSnapshot())
  if (after.structures !== before.structures || after.phase !== 'active' || after.stats.itemsCollected !== before.stats.itemsCollected) throw new Error('Continue did not restore the saved expedition')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: `${outDir}/09-continued.png` })

  const summary = after
  if (errors.length) throw new Error('Browser errors:\n' + errors.join('\n'))
  console.log('Playthrough passed with zero errors:', JSON.stringify(summary))
} finally {
  await browser?.close()
  server.close()
}
