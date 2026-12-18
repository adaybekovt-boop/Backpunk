// Measures frame rate in the real game: node scripts/fps.js [--size=1512x945] [--dpr=2] [--uncapped]
// Three views are timed for 6 s each after a camp is set up: camp close-up, normal play zoom, whole map.
// --uncapped removes the display's 60 Hz limit to show the headroom.
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, v = '1'] = a.slice(2).split('='); return [k, v] }))
const [w, h] = (opt.size || '1512x945').split('x').map(Number)
const dpr = Number(opt.dpr || 2)
const server = start(0)
await once(server, 'listening')
const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const executablePath = process.env.BROWSER_PATH || (!existsSync(chromium.executablePath()) && existsSync(brave) ? brave : undefined)
const args = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
if (opt.uncapped) args.push('--disable-frame-rate-limit', '--disable-gpu-vsync')
const browser = await chromium.launch({ executablePath, args, headless: !opt.headed })
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  await page.goto(`http://127.0.0.1:${server.address().port}/?seed=${opt.seed || 'threshold'}&menu=0`)
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 30000 })
  const gpu = await page.evaluate(() => { const gl = window.backpunk.gfx.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })
  await page.evaluate(() => {
    const { sim } = window.backpunk
    sim.selectBase(0)
    for (let i = 0; i < 4000 && sim.state.phase !== 'active'; i++) sim.step(0.05)
    sim.state.squad.slice(0, 3).forEach(u => sim.commandScavenge(u.id))
  })
  const measure = (label, span) => page.evaluate(async ({ label, span }) => {
    const { sim, cam, gfx } = window.backpunk
    if (span) cam.focus(sim.state.base.x, sim.state.base.z, span, false); else cam.overview()
    await new Promise(r => setTimeout(r, 1500))
    const times = []
    let last = performance.now()
    await new Promise(done => { const t0 = last; (function tick(now) { times.push(now - last); last = now; now - t0 < 6000 ? requestAnimationFrame(tick) : done() })(last) })
    times.shift(); times.sort((a, b) => a - b)
    const avg = times.reduce((a, b) => a + b, 0) / times.length
    return { view: label, fps: +(1000 / avg).toFixed(1), worst1pctMs: +times[Math.floor(times.length * 0.99)].toFixed(1), draws: gfx.stats.calls, triangles: gfx.stats.triangles }
  }, { label, span })
  console.log(JSON.stringify({ gpu, size: `${w}x${h}`, dpr, uncapped: Boolean(opt.uncapped) }))
  for (const [label, span] of [['camp close-up', 14], ['normal play', 30], ['whole map', 0]]) console.log(JSON.stringify(await measure(label, span)))
} finally {
  await browser.close()
  server.close()
}
