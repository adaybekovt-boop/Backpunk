// Static build for any plain file host (Cloudflare Pages: build command `npm run build`, output folder `dist`).
// Copies the page, the game sources, the assets it loads and the parts of three.js it imports into dist/,
// with three.js under vendor/ and every URL relative, so dist/ runs from any folder of any host.
// No bundler: the browser loads the same ES modules as in development.
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import {packGltf} from './pack-gltf.js'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'dist')
const three = join(root, 'node_modules/three')
const MAX_FILE = 25 * 1024 * 1024 // Cloudflare Pages: 25 MiB per file
const MAX_FILES = 20000           // Cloudflare Pages (free plan): files per site
const ASSET_TYPES = /\.(json|gltf|glb|bin|jpg|png|webp|svg|ogg|mp3|wav|css)$/

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p] })
const copy = (from, to = from) => { mkdirSync(dirname(join(out, to)), { recursive: true }); cpSync(join(root, from), join(out, to)) }

// The page, pointed at the vendored three.js.
const page = readFileSync(join(root, 'index.html'), 'utf8').replaceAll('./node_modules/three/', './vendor/three/').replaceAll('build/three.module.js','build/three.module.min.js').replaceAll('build/three.core.js','build/three.core.min.js')
if (/(src|href)="\/|"\/node_modules/.test(page)) throw new Error('index.html still has a root-absolute URL')
writeFileSync(join(out, 'index.html'), page)

// Game sources (the world generator runs in the browser too).
const sources = walk(join(root, 'src')).filter(f => f.endsWith('.js'))
for (const f of sources) {
  const text = readFileSync(f, 'utf8')
  if (/['"`]\/(assets|node_modules|src)\//.test(text)) throw new Error(`${relative(root, f)} has a root-absolute URL`)
  copy(relative(root, f))
}

// Keep development sources unchanged. In the distribution each model is a single request:
// original geometry, images and materials, minus the JSON -> binary + texture waterfall.
const consumed=new Set()
for (const file of walk(join(root,'assets','models')).filter(f=>f.endsWith('.gltf'))){
  const {bytes,consumed:parts}=packGltf(file)
  const dest=join(out,relative(root,file).replace(/\.gltf$/,'.glb'))
  mkdirSync(dirname(dest),{recursive:true})
  writeFileSync(dest,bytes)
  for(const part of parts)consumed.add(part)
}
writeFileSync(join(out,'src/visuals/model-format.js'),'export const packedModels=true\n')
for (const f of walk(join(root, 'assets'))) if (!consumed.has(f)&&ASSET_TYPES.test(f) && !f.endsWith('earshot-spec.json')) copy(relative(root, f))

// three.js: the core, and every example module reachable from the game's imports.
copy('node_modules/three/build/three.module.min.js', 'vendor/three/build/three.module.min.js')
copy('node_modules/three/build/three.core.min.js', 'vendor/three/build/three.core.min.js')
const seen = new Set()
const importsOf = text => [...text.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1] ?? m[2])
function addExample(file) {
  if (seen.has(file)) return
  seen.add(file)
  const text = readFileSync(file, 'utf8')
  copy(relative(root, file), join('vendor/three', relative(three, file)))
  for (const spec of importsOf(text)) if (spec.startsWith('.')) addExample(resolve(dirname(file), spec))
}
for (const f of sources) for (const spec of importsOf(readFileSync(f, 'utf8'))) {
  if (spec.startsWith('three/addons/')) addExample(join(three, 'examples/jsm', spec.slice('three/addons/'.length)))
}

// Limits.
const files = walk(out)
const big = files.filter(f => statSync(f).size > MAX_FILE)
if (big.length) throw new Error('Over 25 MiB: ' + big.map(f => relative(out, f)).join(', '))
if (files.length > MAX_FILES) throw new Error(`${files.length} files, over ${MAX_FILES}`)
const total = files.reduce((a, f) => a + statSync(f).size, 0)
const largest = files.reduce((a, f) => statSync(f).size > statSync(a).size ? f : a)
console.log(`dist/: ${files.length} files, ${(total / 1048576).toFixed(1)} MiB; largest ${relative(out, largest)} (${(statSync(largest).size / 1048576).toFixed(1)} MiB)`)
