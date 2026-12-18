// Static build for any plain file host (Cloudflare Pages: build command `npm run build`, output folder `dist`).
// Copies the page, the game sources, the assets it loads and the parts of three.js it imports into dist/,
// three.js from vendor/ (see scripts/vendor.js) and every URL relative, so dist/ runs from any folder of any host.
// No bundler: the browser loads the same ES modules as in development.
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { vendorThree } from './vendor.js'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'dist')
const MAX_FILE = 25 * 1024 * 1024 // Cloudflare Pages: 25 MiB per file
const MAX_FILES = 20000           // Cloudflare Pages (free plan): files per site
const ASSET_TYPES = /\.(json|gltf|glb|bin|jpg|png|webp|svg|ogg|mp3|wav|css)$/

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p] })
const copy = (from, to = from) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(join(root, from), join(out, to)) }

// The page. It already loads three.js from vendor/.
const page = readFileSync(join(root, 'index.html'), 'utf8')
if (/(src|href)="\/|node_modules/.test(page)) throw new Error('index.html still points at node_modules or a root-absolute URL')
writeFileSync(join(out, 'index.html'), page)

// Game sources (the world generator runs in the browser too).
const sources = walk(join(root, 'src')).filter(f => f.endsWith('.js'))
for (const f of sources) {
  const text = readFileSync(f, 'utf8')
  if (/['"`]\/(assets|node_modules|src)\//.test(text)) throw new Error(`${relative(root, f)} has a root-absolute URL`)
  copy(relative(root, f))
}

// Assets the game loads.
for (const f of walk(join(root, 'assets'))) if (ASSET_TYPES.test(f) && !f.endsWith('earshot-spec.json')) copy(relative(root, f))

// three.js: refreshed from node_modules when it is installed, then copied as vendored in the repo.
if (existsSync(join(root, 'node_modules/three'))) vendorThree()
for (const f of walk(join(root, 'vendor/three'))) copy(relative(root, f))

// Limits.
const files = walk(out)
const big = files.filter(f => statSync(f).size > MAX_FILE)
if (big.length) throw new Error('Over 25 MiB: ' + big.map(f => relative(out, f)).join(', '))
if (files.length > MAX_FILES) throw new Error(`${files.length} files, over ${MAX_FILES}`)
const total = files.reduce((a, f) => a + statSync(f).size, 0)
const largest = files.reduce((a, f) => statSync(f).size > statSync(a).size ? f : a)
console.log(`dist/: ${files.length} files, ${(total / 1048576).toFixed(1)} MiB; largest ${relative(out, largest)} (${(statSync(largest).size / 1048576).toFixed(1)} MiB)`)
