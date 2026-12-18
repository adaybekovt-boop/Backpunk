// Dev tool: screenshot the running game after evaluating a snippet in the page.
//   node scripts/shot.js out.png "js to run in the page" [--query=seed=threshold] [--size=1440x900] [--dpr=1] [--wait=800] [--port=4173]
import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
const args = process.argv.slice(2)
const opt = Object.fromEntries(args.filter(a => a.startsWith('--')).map(a => a.slice(2).split(/=(.*)/s).slice(0, 2)))
const [out, code = ''] = args.filter(a => !a.startsWith('--'))
const [w, h] = (opt.size || '1440x900').split('x').map(Number)
const brave = '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const executablePath = process.env.BROWSER_PATH || (!existsSync(chromium.executablePath()) && existsSync(brave) ? brave : undefined)
const browser = await chromium.launch({ executablePath, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] })
try {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(opt.dpr || 1) })
  page.on('pageerror', e => console.log('PAGEERROR', e.message))
  page.on('console', m => { if (m.type() === 'error' || opt.log) console.log('CONSOLE', m.type(), m.text()) })
  await page.goto(`http://127.0.0.1:${opt.port || 4173}/${opt.path || ''}?${opt.query || 'seed=threshold&menu=0'}`)
  await page.waitForFunction(() => window.backpunk !== undefined, null, { timeout: 30000 })
  await page.waitForTimeout(400)
  if (code) { const r = await page.evaluate(`(async()=>{${code}})()`); if (r !== undefined) console.log(JSON.stringify(r)) }
  await page.waitForTimeout(Number(opt.wait || 800))
  await page.screenshot({ path: out })
} finally { await browser.close() }
