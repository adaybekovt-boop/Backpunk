// Before/after frame rate, GPU and CPU load, and side-by-side screenshots of two copies of the game.
//   node scripts/perf-compare.js --before=../backpunk-main [--size=1512x945] [--dpr=2] [--seconds=8] [--out=docs/round3/perf]
// --before is another checkout of the repository (git worktree add ../backpunk-main <commit>);
// this checkout is "after". Each build plays the same camp with the clock running, in three views.
//
// The browser runs with the display limit removed, the way a 120 Hz ProMotion display lets it run
// faster than 60: the game decides how often it draws. Reported per view and build:
//   fps        frames drawn per second
//   gpu %      share of the time the GPU was busy (GPU process CPU time when the GPU is software,
//              as in a cloud container; else frames x measured GPU time per frame)
//   cpu %      share of one core used by the page's main thread (JavaScript, layout, painting)
import { chromium } from 'playwright'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { once } from 'node:events'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const opt = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, v = '1'] = a.slice(2).split('='); return [k, v] }))
if (!opt.before) { console.error('Give --before=<path to the other checkout>'); process.exit(1) }
const [w, h] = (opt.size || '1512x945').split('x').map(Number)
const dpr = Number(opt.dpr || 2)
const seconds = Number(opt.seconds || 8)
const out = opt.out || 'docs/round3/perf'
mkdirSync(out, { recursive: true })

const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const executablePath = process.env.BROWSER_PATH || (!existsSync(chromium.executablePath()) && existsSync(brave) ? brave : undefined)
const VIEWS = (opt.views || 'camp,play,map').split(',').map(v => [v, { camp: 14, play: 30, map: 0 }[v]])

async function serve(dir) {
  const { start } = await import(pathToFileURL(resolve(dir, 'scripts/serve.js')).href)
  const server = start(0)
  await once(server, 'listening')
  return server
}

async function measureBuild(label, dir) {
  const server = await serve(dir)
  const browser = await chromium.launch({ executablePath, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--disable-frame-rate-limit', '--disable-gpu-vsync'] })
  const cdp = await browser.newBrowserCDPSession()
  const results = []
  try {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })
    const pcdp = await page.context().newCDPSession(page)
    await pcdp.send('Performance.enable')
    await page.goto(`http://127.0.0.1:${server.address().port}/?seed=${opt.seed || 'threshold'}&menu=0`)
    await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 120000 })
    const gpuName = await page.evaluate(() => { const gl = window.backpunk.gfx.renderer.getContext(); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown' })
    const software = /swiftshader|llvmpipe/i.test(gpuName)
    await page.evaluate(() => {
      const { sim } = window.backpunk
      Math.random = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7)
      sim.selectBase(0)
      for (let i = 0; i < 4000 && sim.state.phase !== 'active'; i++) sim.step(0.05)
      sim.setSpeed(1)
    })
    const procTimes = async () => {
      const { processInfo } = await cdp.send('SystemInfo.getProcessInfo')
      const sum = t => processInfo.filter(p => p.type === t).reduce((a, p) => a + p.cpuTime, 0)
      return { gpu: sum('GPU'), renderer: sum('renderer') }
    }
    const metric = async () => Object.fromEntries((await pcdp.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
    for (const [view, span] of VIEWS) {
      await page.evaluate(span => { const { sim, cam } = window.backpunk; if (span) cam.focus(sim.state.base.x, sim.state.base.z, span, false); else cam.overview() }, span)
      await page.waitForTimeout(1500)
      await page.screenshot({ path: `${out}/${label}-${view}.png` })
      const p0 = await procTimes(), m0 = await metric()
      // Frames drawn, and GPU time per frame from timer queries where the browser offers them.
      const frames = await page.evaluate(sec => new Promise(r => {
        const gfx = window.backpunk.gfx, gl = gfx.renderer.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2')
        let n = 0, gpuMs = 0, open = []
        const t0 = performance.now(), orig = gfx.syncAndRender
        const poll = () => { open = open.filter(q => { if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true; gpuMs += gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(q); return false }) }
        gfx.syncAndRender = (...a) => {
          n++
          if (!tq) return orig(...a)
          const q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); const v = orig(...a); gl.endQuery(tq.TIME_ELAPSED_EXT); open.push(q); poll(); return v
        }
        setTimeout(() => { gfx.syncAndRender = orig; const ms = performance.now() - t0; setTimeout(() => { poll(); r({ n, ms, gpuMs: tq ? gpuMs : null }) }, 300) }, sec * 1000)
      }), seconds)
      const p1 = await procTimes(), m1 = await metric()
      const wall = frames.ms / 1000
      const fps = frames.n / wall
      const cpu = (m1.TaskDuration - m0.TaskDuration) / wall * 100
      const gpu = software ? (p1.gpu - p0.gpu) / wall * 100 : frames.gpuMs !== null ? frames.gpuMs / frames.ms * 100 : null
      results.push({ build: label, view, fps: +fps.toFixed(1), gpuPct: gpu === null ? null : +gpu.toFixed(0), cpuPct: +cpu.toFixed(0) })
      console.log(JSON.stringify(results.at(-1)))
    }
    // How often the game draws when the display would let it draw as fast as it can (120 Hz and up):
    // drawing is switched off for this check, so the count is the game's own pacing.
    const pacing = {}
    for (const mode of ['running', 'paused']) {
      pacing[mode] = await page.evaluate(({ mode, sec }) => new Promise(r => {
        const { gfx, sim } = window.backpunk, orig = gfx.syncAndRender
        sim.setSpeed(mode === 'paused' ? 0 : 1)
        let n = 0
        setTimeout(() => {
          gfx.syncAndRender = () => { n++ }
          const t0 = performance.now()
          setTimeout(() => { gfx.syncAndRender = orig; r(+(n / (performance.now() - t0) * 1000).toFixed(0)) }, sec * 1000)
        }, 900)
      }), { mode, sec: 3 })
    }
    console.log(JSON.stringify({ build: label, drawsPerSecond: pacing }))
    return { gpuName, software, results, pacing }
  } finally {
    await browser.close()
    server.close()
  }
}

const before = await measureBuild('before', opt.before)
const after = await measureBuild('after', '.')
// Side-by-side sheets.
const browser = await chromium.launch({ executablePath })
const page = await browser.newPage({ viewport: { width: 1600, height: 560 } })
const { readFileSync } = await import('node:fs')
for (const [view] of VIEWS) {
  const img = l => 'data:image/png;base64,' + readFileSync(`${out}/${l}-${view}.png`).toString('base64')
  await page.setContent(`<body style="margin:0;background:#111;color:#ddd;font:600 16px system-ui;display:flex;gap:8px;padding:8px">
    ${['before', 'after'].map(l => `<figure style="margin:0;flex:1"><figcaption style="padding:4px 0">${l}</figcaption><img src="${img(l)}" style="width:100%"></figure>`).join('')}</body>`)
  await page.screenshot({ path: `${out}/compare-${view}.png`, fullPage: true })
}
await browser.close()
const rows = VIEWS.map(([view]) => {
  const b = before.results.find(r => r.view === view), a = after.results.find(r => r.view === view)
  const pct = v => v === null ? 'n/a' : v + ' %'
  return `| ${view} | ${b.fps} | ${a.fps} | ${pct(b.gpuPct)} | ${pct(a.gpuPct)} | ${b.cpuPct} % | ${a.cpuPct} % |`
})
const table = [`GPU: ${after.gpuName}, ${w} x ${h} at pixel ratio ${dpr}, ${seconds} s per view, display limit removed.`, '',
  '| View | FPS before | FPS after | GPU before | GPU after | CPU before | CPU after |', '|---|---|---|---|---|---|---|', ...rows].join('\n')
const pacing = `\n\nDraws per second the game asks for on a display without a 60 Hz limit (drawing itself switched off):\n\n| Clock | Before | After |\n|---|---|---|\n| running | ${before.pacing.running} | ${after.pacing.running} |\n| paused, view still | ${before.pacing.paused} | ${after.pacing.paused} |`
writeFileSync(`${out}/results.md`, table + pacing + '\n')
console.log(pacing)
console.log('\n' + table)
