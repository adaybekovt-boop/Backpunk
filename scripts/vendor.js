// The parts of three.js the game imports, copied from node_modules into vendor/three/ (kept in git).
// With them in the repo, the project folder itself runs as plain static files: a host that uploads the
// repository without building it (no node_modules) still serves a working game.
//   npm run vendor    (after changing the three version or adding a three/addons import)
import { cpSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const walk = dir => readdirSync(dir).flatMap(n => { const p = join(dir, n); return statSync(p).isDirectory() ? walk(p) : [p] })
const importsOf = text => [...text.matchAll(/(?:import|export)\s[^'"]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)].map(m => m[1] ?? m[2])

// Paths inside the three package the game needs: the core and every example module reachable from src/.
export function threeFiles() {
  const three = join(root, 'node_modules/three')
  const files = new Set(['build/three.module.js', 'build/three.core.js'])
  const add = file => {
    const rel = relative(three, file)
    if (files.has(rel)) return
    files.add(rel)
    for (const spec of importsOf(readFileSync(file, 'utf8'))) if (spec.startsWith('.')) add(resolve(dirname(file), spec))
  }
  for (const f of walk(join(root, 'src')).filter(f => f.endsWith('.js'))) {
    for (const spec of importsOf(readFileSync(f, 'utf8'))) if (spec.startsWith('three/addons/')) add(join(three, 'examples/jsm', spec.slice('three/addons/'.length)))
  }
  return [...files].sort()
}

export function vendorThree() {
  const out = join(root, 'vendor/three')
  rmSync(out, { recursive: true, force: true })
  const files = threeFiles()
  for (const rel of files) {
    mkdirSync(dirname(join(out, rel)), { recursive: true })
    cpSync(join(root, 'node_modules/three', rel), join(out, rel))
  }
  cpSync(join(root, 'node_modules/three/LICENSE'), join(out, 'LICENSE'))
  return files
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const files = vendorThree()
  const version = JSON.parse(readFileSync(join(root, 'node_modules/three/package.json'), 'utf8')).version
  console.log(`vendor/three: three ${version}, ${files.length} files`)
}
