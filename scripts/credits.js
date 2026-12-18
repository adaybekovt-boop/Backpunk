// Rewrites CREDITS.md from assets/manifest.json plus the list of assets made in this repo.
import { readFileSync, writeFileSync } from 'node:fs'
const m = JSON.parse(readFileSync('assets/manifest.json'))
const use = {
  carpet: 'carpet floors (corridors, column hall, showroom, playroom)', wallpaper: 'yellow wallpaper base',
  oldpaper: 'household and residence walls', checker: 'kitchen floor', pooltile: 'pool floor and walls',
  redplaster: 'red district walls', concrete: 'red district floor, cut wall tops', woodfloor: 'residence floor',
  plaster: 'classroom, gallery and speaker walls', linoleum: 'classroom floor', stone: 'gallery floor',
  wood: 'logs, prop detail normal', metal: 'flag pole and foot', fabric: 'hazmat suit and flag cloth normal',
}
let s = `# Credits

Every third-party asset in \`assets/\` is CC0 1.0 (public domain dedication): free for commercial use, modification and redistribution, no attribution required. Authors are listed anyway. \`assets/manifest.json\` holds the same data in machine-readable form; \`npm run assets\` downloads everything again from the sources below, and \`node scripts/credits.js\` rewrites this file.

## Textures (1K JPG: albedo, OpenGL normal, roughness, AO)

| Folder | Source | Author | License | Used for |
|---|---|---|---|---|
`
for (const [k, v] of Object.entries(m.textures)) s += `| assets/textures/${k} | [${v.id}](${v.source}) | ${v.authors.join(', ')} | ${v.license} | ${use[k] ?? ''} |\n`
s += `
## Models (glTF, 1K textures)

| Folder | Source | Author | License | Polygons |
|---|---|---|---|---|
`
for (const [k, v] of Object.entries(m.models)) s += `| assets/models/${k} | [${k}](${v.source}) | ${v.authors.join(', ')} | ${v.license} | ${v.polycount} |\n`
s += `
## Made in this repository (original, no third-party source)

| Asset | File | Notes |
|---|---|---|
| Hazmat people, 6 variants, 5 animations | src/visuals/people.js | Procedural geometry and keyframes |
| Base flag and its emblem | src/visuals/flag.js | Emblem drawn on a canvas at runtime |
| Flames, embers, smoke, coals, logs | src/visuals/campfire.js | Shaders and primitives; the stone ring is Poly Haven stone_fire_pit |
| Lockers, fridge, kitchen, board, bunk, bed, plinth, tripod, blocks, speaker, gear case, cylinder, landscape, TV cabinet | src/props.js | Box layouts, lit with the wood detail normal |
| Wallpaper motif, water ripples, haze, film grain | src/material.js, src/render/lighting.js, src/atmosphere.js | Procedural shaders |

## AI-generated assets

None. No asset on this branch was produced by an AI image or 3D generator.
`
writeFileSync('CREDITS.md', s)
console.log('wrote CREDITS.md')
