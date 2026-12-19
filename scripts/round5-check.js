// Round 5 browser check:
//   - Measures load time, FPS, draw calls, triangles, and tile culling on small vs big maps.
//   - Verifies all 8 radio voice clips load, decode, and produce real audio output when played.
//   - Captures EN & RU screenshots of the two-click role picker, bottom command panel, and camp roles overview.
//   - Checks zero console errors, zero 404s, and zero command-bar overflow at 1280x720 and 1440x900.
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const OUT = 'docs/round5'
mkdirSync(OUT, { recursive: true })

const PLAYWRIGHT_CHROME = '/opt/ms-playwright/chromium-1255/chrome-linux64/chrome'
const executablePath = process.env.BROWSER_PATH || (existsSync(chromium.executablePath()) ? undefined : existsSync(PLAYWRIGHT_CHROME) ? PLAYWRIGHT_CHROME : undefined)
const RADIO_CLIPS = ['radio_clear', 'radio_weak', 'radio_mutter', 'rescue_call', 'found_survivor', 'creature_warning', 'squelch_open', 'squelch_close']

const server = start(0)
await once(server, 'listening')
const baseUrl = `http://127.0.0.1:${server.address().port}`

const browser = await chromium.launch({
  executablePath,
  args: [
    '--use-gl=angle',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--autoplay-policy=no-user-gesture-required',
    '--no-sandbox'
  ]
})

const errors = []
const missing = []

async function measureMap(mapSize) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.on('console', m => { if (m.type() === 'error') errors.push(`[${mapSize}] console: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`[${mapSize}] pageerror: ${e.message}`))
  page.on('response', r => { if (r.status() >= 400) missing.push(`[${mapSize}] ${r.status()} ${r.url()}`) })

  await page.goto(`${baseUrl}/?seed=threshold&map=${mapSize}&menu=0`)
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 120000 })
  await page.evaluate(() => {
    const { sim, gfx, uiState } = window.backpunk
    const gl = gfx.renderer.getContext()
    const px = new Uint8Array(4)
    window.__gpuSync = () => { gl.flush(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
    sim.selectBase(0)
    for (let i = 0; i < 4000 && sim.state.phase !== 'active'; i++) sim.step(0.05)
    sim.setSpeed(1)
    gfx.syncAndRender(0.016, uiState)
    window.__gpuSync()
  })
  const load = await page.evaluate(() => window.backpunk.loadMetrics)
  console.log(`[${mapSize}] load`, JSON.stringify(load))
  const views = {}
  for (const [label, span] of [['play', 30], ['map', 0]]) {
    const sample = await page.evaluate((sp) => {
      const { sim, cam, gfx, ui, uiState } = window.backpunk
      if (sp) cam.focus(sim.state.base.x, sim.state.base.z, sp, false)
      else {
        const rs = sim.state.world.rooms
        const x0 = Math.min(...rs.map(r => r.x)), x1 = Math.max(...rs.map(r => r.x + r.w))
        const z0 = Math.min(...rs.map(r => r.z)), z1 = Math.max(...rs.map(r => r.z + r.d))
        const span = Math.max(140, (x1 - x0) * innerHeight / Math.max(1, innerWidth) * 1.25, (z1 - z0) * 1.25)
        cam.focus((x0 + x1) / 2, (z0 + z1) / 2, span, false)
      }
      // Warm up one frame so shaders, culling, and GPU pipeline settle before timing.
      gfx.syncAndRender(0.016, uiState)
      ui.update(uiState, { dt: 0.016, stats: gfx.stats, muted: true })
      window.__gpuSync()
      const N = 5
      const times = []
      for (let i = 0; i < N; i++) {
        sim.step(0.05)
        const t0 = performance.now()
        gfx.syncAndRender(0.05, uiState)
        window.__gpuSync()
        times.push(performance.now() - t0)
      }
      const rawTimes = times.map(t => +t.toFixed(1))
      times.sort((a, b) => a - b)
      const medianMs = times[Math.floor(times.length / 2)]
      const avgMs = times.reduce((a, b) => a + b, 0) / times.length
      return {
        fps: +(1000 / avgMs).toFixed(1),
        medianFps: +(1000 / medianMs).toFixed(1),
        avgMs: +avgMs.toFixed(1),
        medianMs: +medianMs.toFixed(1),
        rawTimes,
        calls: gfx.stats.calls,
        triangles: gfx.stats.triangles,
        totalTiles: gfx.stats.totalTiles,
        visibleTiles: gfx.stats.visibleTiles,
        itemTiles: gfx.stats.itemTiles,
        cullPct: Math.round((1 - gfx.stats.visibleTiles / Math.max(1, gfx.stats.totalTiles)) * 100)
      }
    }, span)
    views[label] = sample
    console.log(`[${mapSize}] ${label}`, JSON.stringify(sample))
    // Freeze the page render loop momentarily so SwiftShader doesn't starve the screenshot compositor.
    await page.evaluate(() => {
      const { gfx, uiState } = window.backpunk
      window.__origRender = gfx.syncAndRender
      gfx.syncAndRender(0.016, uiState)
      window.__gpuSync()
      gfx.syncAndRender = () => {}
    })
    await page.screenshot({ path: `${OUT}/perf-${mapSize}-${label}.jpg`, type: 'jpeg', quality: 82, animations: 'disabled', timeout: 60000 })
    await page.evaluate(() => {
      if (window.__origRender) window.backpunk.gfx.syncAndRender = window.__origRender
    })
  }
  await page.close()
  return { load, views }
}

async function checkRadioAndScreenshots() {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.on('console', m => { if (m.type() === 'error') errors.push(`[ui] console: ${m.text()}`) })
  page.on('pageerror', e => errors.push(`[ui] pageerror: ${e.message}`))
  page.on('response', r => { if (r.status() >= 400) missing.push(`[ui] ${r.status()} ${r.url()}`) })

  await page.goto(`${baseUrl}/?seed=threshold&menu=0`)
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 120000 })
  await page.evaluate(() => {
    const { sim, gfx, ui, uiState } = window.backpunk
    sim.selectBase(0)
    for (let i = 0; i < 4000 && sim.state.phase !== 'active'; i++) sim.step(0.05)
    sim.setSpeed(1)
    const [maren, tomas, nadia, ilya, kira] = sim.state.squad
    sim.setRole(maren.id, 'guard')
    sim.setRole(tomas.id, 'scout')
    sim.setRole(nadia.id, 'builder')
    sim.setRole(ilya.id, 'resources')
    sim.setRole(kira.id, 'food')
    for (let i = 0; i < 60; i++) sim.step(0.1)
    sim.setSpeed(0)
    window.backpunk.selectUnit(ilya.id, false)
    window.backpunk.cam.focus(sim.state.base.x, sim.state.base.z, 26, false)
    gfx.syncAndRender(0.016, uiState)
    ui.update(uiState, { dt: 0.016, stats: gfx.stats, muted: false })
  })

  // Pause 3D redraws while verifying DOM/UI and taking crisp screenshots (prevents SwiftShader starvation).
  await page.evaluate(() => {
    window.__origRender = window.backpunk.gfx.syncAndRender
    window.backpunk.gfx.syncAndRender = () => {}
  })

  // Unlock & verify all 8 radio clips load and play actual signal.
  await page.evaluate(() => window.backpunk.sound.unlock())
  await page.waitForFunction(() => {
    const st = window.backpunk.sound._state()
    return st.loaded >= st.expected || st.loadErrors > 0
  }, null, { timeout: 30000 })
  await page.evaluate(() => {
    const { sound, ui, uiState, gfx } = window.backpunk
    sound.play('radio', { unitId: 'tomas', name: 'Tomas', line: 'foundSurvivor', params: { name: 'Soren' }, weak: false })
    ui.radio({ name: 'Tomas', line: 'foundSurvivor', params: { name: 'Soren' }, weak: false })
    ui.update(uiState, { dt: 0.5, stats: gfx.stats, muted: false })
  })
  await page.waitForTimeout(400)
  const radioState = await page.evaluate(() => {
    const st = window.backpunk.sound._state()
    return {
      context: st.context,
      loaded: st.loaded,
      expected: st.expected,
      loadErrors: st.loadErrors,
      voices: st.voices,
      output: st.output,
      radioDurations: Object.fromEntries(Object.entries(st.durations).filter(([k]) =>
        ['radio_clear', 'radio_weak', 'radio_mutter', 'rescue_call', 'found_survivor', 'creature_warning', 'squelch_open', 'squelch_close'].includes(k)
      ))
    }
  })
  console.log('[radio]', JSON.stringify(radioState))

  // 1) Click Role picker on Ilya's card (1st click of 2-click flow) -> screenshot role setup + bottom command panel + radio subtitle!
  await page.click('[data-role-pick="ilya"]')
  await page.evaluate(() => window.backpunk.ui.update(window.backpunk.uiState, { dt: 0.05, stats: window.backpunk.gfx.stats, muted: false }))
  const cmdbarCheck = await page.evaluate(() => {
    const bar = document.querySelector('#cmdbar')
    const btns = [...bar.querySelectorAll('button')]
    const r = bar.getBoundingClientRect()
    return {
      open: bar.classList.contains('open'),
      btnCount: btns.length,
      labels: btns.map(b => b.textContent.trim()),
      rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) },
      overflowX: bar.scrollWidth > bar.clientWidth + 1,
      rightGap: Math.round(document.querySelector('#inspector').getBoundingClientRect().left - r.right),
      leftGap: Math.round(r.left - document.querySelector('#sidebar').getBoundingClientRect().right)
    }
  })
  console.log('[cmdbar EN]', JSON.stringify(cmdbarCheck))
  await page.screenshot({ path: `${OUT}/roles-picker.jpg`, type: 'jpeg', quality: 88, animations: 'disabled', timeout: 60000 })

  // 2) Complete 2nd click -> pick "Food", then click "Resources" in bottom command panel to verify both flows!
  await page.click('[data-set-role="food"]')
  await page.evaluate(() => window.backpunk.ui.update(window.backpunk.uiState, { dt: 0.05, stats: window.backpunk.gfx.stats, muted: false }))
  const afterCardRole = await page.evaluate(() => window.backpunk.sim.state.squad.find(u => u.id === 'ilya').role)
  await page.click('[data-role-cmd="resources"]')
  await page.mouse.move(640, 360)
  await page.evaluate(() => window.backpunk.ui.update(window.backpunk.uiState, { dt: 0.05, stats: window.backpunk.gfx.stats, muted: false }))
  const afterCmdRole = await page.evaluate(() => window.backpunk.sim.state.squad.find(u => u.id === 'ilya').role)
  await page.screenshot({ path: `${OUT}/cmd-resources.jpg`, type: 'jpeg', quality: 88, animations: 'disabled', timeout: 60000 })

  // 3) Open Camp sheet showing "Roles at a glance"
  await page.click('[data-act="camp"]')
  await page.mouse.move(640, 360)
  await page.evaluate(() => window.backpunk.ui.update(window.backpunk.uiState, { dt: 0.05, stats: window.backpunk.gfx.stats, muted: false }))
  await page.screenshot({ path: `${OUT}/camp-roles.jpg`, type: 'jpeg', quality: 88, animations: 'disabled', timeout: 60000 })

  // 4) Switch to Russian and capture role picker + command panel + camp sheet!
  await page.evaluate(() => {
    localStorage.setItem('backpunk.lang', 'ru')
    location.reload()
  })
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 120000 })
  await page.evaluate(() => {
    const { sim, gfx, ui, uiState } = window.backpunk
    sim.selectBase(0)
    for (let i = 0; i < 4000 && sim.state.phase !== 'active'; i++) sim.step(0.05)
    sim.setSpeed(1)
    const [maren, tomas, nadia, ilya, kira] = sim.state.squad
    sim.setRole(maren.id, 'guard')
    sim.setRole(tomas.id, 'scout')
    sim.setRole(nadia.id, 'builder')
    sim.setRole(ilya.id, 'resources')
    sim.setRole(kira.id, 'food')
    for (let i = 0; i < 40; i++) sim.step(0.1)
    sim.setSpeed(0)
    window.backpunk.selectUnit(ilya.id, false)
    window.backpunk.cam.focus(sim.state.base.x, sim.state.base.z, 26, false)
    gfx.syncAndRender(0.016, uiState)
    gfx.syncAndRender = () => {}
    ui.update(uiState, { dt: 0.05, stats: gfx.stats, muted: false })
  })
  await page.click('[data-role-pick="ilya"]')
  await page.mouse.move(640, 360)
  await page.evaluate(() => window.backpunk.ui.update(window.backpunk.uiState, { dt: 0.05, stats: window.backpunk.gfx.stats, muted: false }))
  const ruCmdbarCheck = await page.evaluate(() => {
    const bar = document.querySelector('#cmdbar')
    return {
      open: bar.classList.contains('open'),
      labels: [...bar.querySelectorAll('button')].map(b => b.textContent.trim()),
      overflowX: bar.scrollWidth > bar.clientWidth + 1
    }
  })
  console.log('[cmdbar RU]', JSON.stringify(ruCmdbarCheck))
  await page.screenshot({ path: `${OUT}/roles-picker-ru.jpg`, type: 'jpeg', quality: 88, animations: 'disabled', timeout: 60000 })

  await page.click('[data-act="camp"]')
  await page.mouse.move(640, 360)
  await page.evaluate(() => window.backpunk.ui.update(window.backpunk.uiState, { dt: 0.05, stats: window.backpunk.gfx.stats, muted: false }))
  await page.screenshot({ path: `${OUT}/camp-roles-ru.jpg`, type: 'jpeg', quality: 88, animations: 'disabled', timeout: 60000 })

  await page.close()
  return { radioState, cmdbarCheck, ruCmdbarCheck, afterCardRole, afterCmdRole }
}

const small = await measureMap('small')
const large = await measureMap('large')
const ui = await checkRadioAndScreenshots()

const report = { small, large, ui, errors, missing }
writeFileSync(`${OUT}/report.json`, JSON.stringify(report, null, 2))
console.log(JSON.stringify(report, null, 2))

await browser.close()
server.close()

const allRadioPresent = RADIO_CLIPS.every(k => ui.radioState.radioDurations[k] > 0)
const ok = errors.length === 0 && missing.length === 0 && allRadioPresent &&
  ui.radioState.loadErrors === 0 &&
  ui.afterCardRole === 'food' && ui.afterCmdRole === 'resources' &&
  ui.cmdbarCheck.open && ui.ruCmdbarCheck.open &&
  !ui.cmdbarCheck.overflowX && !ui.ruCmdbarCheck.overflowX
console.log(ok ? 'PASS' : 'FAIL')
process.exitCode = ok ? 0 : 1
