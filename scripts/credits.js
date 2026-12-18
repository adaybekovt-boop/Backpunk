// Rewrites CREDITS.md from assets/manifest.json plus the list of assets made in this repo.
import { readFileSync, writeFileSync } from 'node:fs'
const m = JSON.parse(readFileSync('assets/manifest.json'))
const use = {
  carpet: 'carpet floors (corridors, column hall, showroom, playroom)', wallpaper: 'yellow wallpaper base',
  oldpaper: 'household and residence walls', checker: 'kitchen floor', pooltile: 'pool floor and walls',
  redplaster: 'red district walls', concrete: 'red district floor, cut wall tops', woodfloor: 'residence floor',
  plaster: 'classroom, gallery and speaker walls', linoleum: 'classroom floor', stone: 'gallery floor',
  wood: 'logs, prop detail normal, chalkboard frame', metal: 'flag pole and foot',
  fabric: 'hazmat suit and flag cloth normal; mattresses, tarp, speaker covering',
  planks: 'pallets, barricade timber, shelter poles', paintmetal: 'lockers, fridge, gas cylinder, bunk frame, sheet metal',
  veneer: 'kitchen cabinets',
}
// What each third-party model is used for.
const role = {
  Television_01: 'television (on vintage_wooden_drawer_01)', vintage_wooden_drawer_01: 'television stand',
  plastic_container: 'gear case', vintage_day_bed: 'bed', fancy_picture_frame_01: 'landscape painting',
  electric_stove: 'cooker in the kitchen run', marble_bust_01: 'bust on the gallery plinth',
  vintage_video_camera: 'camera, and on the tripod', stone_fire_pit: 'campfire ring',
  cement_bag: 'barricade wall', old_tyre: 'barricade wall', Barrel_01: 'barricade wall',
  wooden_crate_02: 'camp shelter', wooden_lantern_01: 'camp shelter', metal_jerrycan_green: 'camp shelter',
  Megaphone_01: 'noise jammer horn',
}
const kindOf = { barricade: 'structure "wall" (Barricade Wall)', shelter: 'structure "house" (Camp Shelter)', jammer: 'structure "jammer" (Noise Jammer)',
  tripod: 'item "tripod" (with vintage_video_camera)', kitchen: 'item "kitchen" (with electric_stove)', plinth: 'item "plinth" (with marble_bust_01)' }
let s = `# Credits

Every third-party asset in \`assets/\` is CC0 1.0 (public domain dedication): free for commercial use, modification and redistribution, no attribution required. Authors are listed anyway. \`assets/manifest.json\` holds the same data in machine-readable form; \`npm run assets\` downloads everything again from the sources below, and \`node scripts/credits.js\` rewrites this file.

## Textures (1K JPG: albedo, OpenGL normal, roughness, AO)

| Folder | Source | Author | License | Used for |
|---|---|---|---|---|
`
for (const [k, v] of Object.entries(m.textures)) s += `| assets/textures/${k} | [${v.id}](${v.source}) | ${v.authors.join(', ')} | ${v.license} | ${use[k] ?? ''} |\n`
s += `
## Models (glTF, 1K textures)

| Folder | Source | Author | License | Polygons | Used for |
|---|---|---|---|---|---|
`
for (const [k, v] of Object.entries(m.models)) s += `| assets/models/${k} | [${k}](${v.source}) | ${v.authors.join(', ')} | ${v.license} | ${v.polycount} | ${role[k] ?? 'world item'} |\n`
s += `
## Models made in this repository (Blender)

Authored for this game with Blender 5.3 run headless: \`/Applications/Blender.app/Contents/MacOS/Blender -b --python scripts/blender/props.py\`. The script builds every mesh from primitives (bevelled boxes, lathes, tubes, sheets), box-projects UVs in metres and bakes ambient occlusion into vertex colours. No third-party geometry and no image is inside these files; at load time src/visuals/items.js binds the CC0 texture sets named in the last column (rows of the texture table above) by material name. Released under CC0 1.0 like the rest of the assets.

| File | What | Used for | Triangles | Texture sets bound at load |
|---|---|---|---|---|
`
for (const [k, v] of Object.entries(m.made ?? {})) s += `| assets/${v.file} | ${v.title} | ${kindOf[k] ?? `item "${k}"`} | ${v.polycount} | ${v.textures.join(', ') || 'none'} |\n`
s += `
## Made in this repository (original, no third-party source)

| Asset | File | Notes |
|---|---|---|
| Hazmat people: assets/models/hazmat/hazmat.glb | scripts/blender/hazmat.py, scripts/blender/hazmat_clips.py, scripts/blender/common.py | Built by Blender 5.3 headless from primitives (voxel union, procedural folds, seams, tape and grime), textures baked by the script with Cycles. 14,768 triangles with all kit shown; 17 bones; clips idle, run, carry, work, plant-flag, sit, rest, defend, keyed by the script. Six variants (tint, size, kit) are set in src/visuals/people.js |
| Creature: assets/models/creature/creature.glb | scripts/blender/creature.py, scripts/blender/common.py | Same pipeline. 6,400 triangles, 17 bones, clips idle, run (stalk), work (attack) |
| Survivors waiting for rescue, chem-light | src/visuals/creature.js | The hazmat model in its sit clip; the chem-light and its glow are primitives and a shader |
| Base flag and its emblem | src/visuals/flag.js | Emblem drawn on a canvas at runtime |
| Flames, embers, smoke, coals, logs | src/visuals/campfire.js | Shaders and primitives; the stone ring is Poly Haven stone_fire_pit |
| Base structures: barricade wall, camp shelter, noise jammer | src/visuals/structures.js | Composed at load from the Blender parts above and the Poly Haven props marked in the models table; build stages, status light and lantern glow are code |
| Box layouts of every item kind | src/props.js | Only shown while the models are still loading |
| Interface icons, 57 in one style | src/game/icons.js | Drawn as SVG paths for this game; no icon font or icon pack |
| Interface: menu, top bar, command panel, person card | src/game/ui.js | HTML and CSS; system fonts only, no font files |
| Selection rings, camp-site markers, route dots | src/visuals/markers.js | Shaders and primitives |
| Wallpaper motif, floor stains, cut wall tops, water ripples, haze, film grain | src/material.js, src/render/lighting.js, src/atmosphere.js | Procedural shaders |

## AI-generated assets

None. No asset on this branch was produced by an AI image or 3D generator.
`
// Sections this script does not own (for example Sound, written with the audio) are kept as they are.
const own = /^(Textures|Models|Made in this repository|AI-generated assets)/
let kept = ''
try {
  kept = readFileSync('CREDITS.md', 'utf8').split(/^(?=## )/m).slice(1).filter(part => !own.test(part.slice(3))).join('')
} catch {}
if (kept) s += '\n' + kept
writeFileSync('CREDITS.md', s)
console.log('wrote CREDITS.md')
