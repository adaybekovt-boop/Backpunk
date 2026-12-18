// Where a frame's time goes, in the real game. node scripts/profile.js [--size=1512x945] [--dpr=2] [--frames=40]
// Prints GPU time per render pass (timer queries when the browser offers them, else gl.finish around
// each pass), CPU time per part of the frame loop, and the effect of switching single features off.
// BROWSER_PATH picks the browser (on a Mac it defaults to Brave on Metal, like scripts/fps.js).
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, v = '1'] = a.slice(2).split('='); return [k, v] }))
const [w, h] = (opt.size || '1512x945').split('x').map(Number)
const dpr = Number(opt.dpr || 2)
const frames = Number(opt.frames || 40)
const server = opt.url ? null : start(0)
if (server) await once(server, 'listening')
const base = opt.url || `http://127.0.0.1:${server.address().port}`
const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const executablePath = process.env.BROWSER_PATH || (!existsSync(chromium.executablePath()) && existsSync(brave) ? brave : undefined)
const browser = await chromium.launch({ executablePath, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
  page.on('pageerror', e => console.error('page error:', e.message))
  await page.goto(`${base}/?seed=${opt.seed || 'threshold'}&menu=0`)
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 60000 })
  await page.evaluate(() => {
    const { sim } = window.backpunk
    sim.selectBase(0)
    for (let i = 0; i < 4000 && sim.state.phase !== 'active'; i++) sim.step(0.05)
    sim.state.squad.slice(0, 3).forEach(u => sim.commandScavenge?.(u.id))
  })
  const info = await page.evaluate(() => {
    const gl = window.backpunk.gfx.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info')
    return { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown', timer: Boolean(gl.getExtension('EXT_disjoint_timer_query_webgl2')), drawingBuffer: [gl.drawingBufferWidth, gl.drawingBufferHeight] }
  })
  console.log(JSON.stringify({ ...info, size: `${w}x${h}`, dpr }))

  // Instruments the page: frames are drawn in a tight loop with the simulation paused and the camera
  // still, so every variant draws the same picture. GPU time per pass is taken by waiting for the GPU
  // (a one-pixel read) after each pass.
  await page.evaluate(() => {
    const bp = window.backpunk, r = bp.gfx.renderer, gl = r.getContext()
    const P = window.__prof = { on: false, gpu: {}, off: {} }
    const px = new Uint8Array(4), pxf = new Uint16Array(4)
    const sync = () => { const t = r.getRenderTarget(); if (t && t.samples > 0) gl.finish(); else if (t) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.HALF_FLOAT, pxf); else gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px) }
    const passOf = () => { const t = r.getRenderTarget(); return !t ? 'final' : t.depthBuffer ? 'scene' : 'bloom' }
    const render = r.render.bind(r)
    r.render = (scene, camera) => {
      if (!P.on) return render(scene, camera)
      const k = passOf(); sync(); const t0 = performance.now(); render(scene, camera); sync()
      P.gpu[k] = (P.gpu[k] ?? 0) + performance.now() - t0
    }
    const env = bp.gfx.env
    const force = (u, name, value) => { let real = u.value; Object.defineProperty(u, 'value', { configurable: true, get: () => P.off[name] ? value : real, set: x => { real = x } }) }
    force(env.peekN, 'peek', 0)
    force(env.hazeGain, 'haze', 0)
    const fires = env.fireC.value.map(c => c.clone())
    P.setFire = on => env.fireC.value.forEach((c, i) => on ? c.copy(fires[i]) : c.set(0, 0, 0))
    P.measure = (n, setup) => {
      const { sim, gfx, uiState, ui, sound } = bp
      const was = sim.state.paused; sim.state.paused = true
      setup?.(true)
      gfx.syncAndRender(0, uiState); gl.finish()
      const cpu = { scene: 0, interface: 0, sim: 0 }, frame = []
      P.gpu = {}
      for (let i = 0; i < n; i++) {
        P.on = false
        let t = performance.now(); sim.step(1 / 60); cpu.sim += performance.now() - t
        t = performance.now(); ui.update(uiState, { dt: 1 / 60, stats: gfx.stats }); cpu.interface += performance.now() - t
        P.on = true
        const f0 = performance.now(); gfx.syncAndRender(1 / 60, uiState); gl.finish(); frame.push(performance.now() - f0)
      }
      P.on = false
      setup?.(false)
      sim.state.paused = was
      const per = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +(v / n).toFixed(2)]))
      const gpu = per(P.gpu)
      frame.sort((a, b) => a - b)
      return { gpuMs: gpu, gpuTotal: +Object.values(gpu).reduce((a, b) => a + b, 0).toFixed(2), cpuMs: per(cpu), medianRenderMs: +frame[n >> 1].toFixed(2), draws: gfx.stats.calls, triangles: gfx.stats.triangles }
    }
  })

  const view = (span) => page.evaluate(async span => {
    const { sim, cam } = window.backpunk
    if (span) cam.focus(sim.state.base.x, sim.state.base.z, span, false); else cam.overview()
    await new Promise(r => setTimeout(r, 400))
  }, span)
  const measure = (setup) => page.evaluate(({ frames, setup }) => window.__prof.measure(frames, setup && (on => { const P = window.__prof; if (setup === 'fire') P.setFire(!on); else P.off[setup] = on })), { frames, setup })

  const views = [['camp close-up', 14], ['normal play', 30], ['whole map', 0]]
  for (const [label, span] of views) {
    await view(span)
    console.log(JSON.stringify({ view: label, ...await measure(null) }))
  }
  if (!opt.quick) {
    // One feature off at a time at normal play zoom, alternating with the full picture.
    await view(30)
    for (const name of ['peek', 'haze', 'fire']) {
      const a = await measure(null), b = await measure(name), c = await measure(null)
      console.log(JSON.stringify({ off: name, sceneMsWith: +((a.gpuMs.scene + c.gpuMs.scene) / 2).toFixed(2), sceneMsWithout: b.gpuMs.scene }))
    }
  }
} finally {
  await browser.close()
  server?.close()
}
