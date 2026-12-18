// Downloads the CC0 textures and models used by the renderer into assets/
// and writes assets/manifest.json with source, author and license per asset.
// Run once: `npm run assets`. The files are committed, so the game runs offline.
import { mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const root = new URL('../assets/', import.meta.url).pathname
const H = { headers: { 'User-Agent': 'backpunk-asset-fetch/1.0' } }

// Surface sets: [layer name, source, id]. Order is the texture-array layer index.
export const surfaces = [
  ['carpet', 'ambientcg', 'Carpet016'],
  ['wallpaper', 'ambientcg', 'Wallpaper001C'],
  ['oldpaper', 'polyhaven', 'decrepit_wallpaper'],
  ['checker', 'polyhaven', 'floor_tiles_06'],
  ['pooltile', 'polyhaven', 'rounded_square_tiled_wall'],
  ['redplaster', 'polyhaven', 'red_plaster_weathered'],
  ['concrete', 'polyhaven', 'concrete_floor_worn_001'],
  ['woodfloor', 'polyhaven', 'wood_floor_worn'],
  ['plaster', 'polyhaven', 'painted_plaster_wall'],
  ['linoleum', 'polyhaven', 'linoleum_brown'],
  ['stone', 'polyhaven', 'interior_tiles'],
]
// Detail sets for props and characters (separate textures, not array layers).
export const details = [
  ['wood', 'polyhaven', 'wood_cabinet_worn_long'],
  ['metal', 'polyhaven', 'metal_plate_02'],
  ['fabric', 'polyhaven', 'fabric_pattern_07'],
  ['planks', 'polyhaven', 'weathered_brown_planks'],
  ['paintmetal', 'polyhaven', 'rusty_metal_sheet'],
  ['veneer', 'polyhaven', 'plywood'],
]
export const models = [
  'sofa_03', 'Sofa_01', 'ArmChair_01', 'CoffeeTable_01', 'Television_01', 'wooden_bookshelf_worn',
  'steel_frame_shelves_01', 'dining_table', 'dining_chair_02', 'SchoolDesk_01', 'SchoolChair_01',
  'metal_office_desk', 'painted_wooden_bench', 'cardboard_box_01', 'drawer_cabinet',
  'vintage_video_camera', 'stone_fire_pit', 'WoodenTable_01',
  // World items added in round 2.
  'plastic_container', 'vintage_day_bed', 'fancy_picture_frame_01', 'electric_stove', 'vintage_wooden_drawer_01',
  'marble_bust_01',
  // Parts of the craftable base structures (src/visuals/structures.js).
  'cement_bag', 'old_tyre', 'Barrel_01', 'wooden_crate_02', 'wooden_lantern_01', 'metal_jerrycan_green',
  'Megaphone_01',
]
// Models authored in this repository with headless Blender (scripts/blender/props.py, `npm run assets`
// does not rebuild them). They ship geometry, UVs, tints and baked vertex AO only; the renderer binds
// the CC0 texture sets listed here from assets/textures/ by material name.
export const authored = {
  locker: 'Two-door steel locker', fridge: 'Refrigerator', kitchen: 'Kitchen run with sink and wall cabinets',
  board: 'Wall chalkboard with map roll', bunk: 'Steel bunk bed', tripod: 'Camera tripod', plinth: 'Gallery plinth',
  block: 'Soft play block', speaker: 'PA speaker', cylinder: 'Gas cylinder',
  barricade: 'Barricade wall parts (pallets, sheet metal, timber)', shelter: 'Camp shelter parts (frame, tarp, cot)',
  jammer: 'Noise jammer parts (pallet, batteries, speaker, mast, cables)',
}

async function json(url) { const r = await fetch(url, H); if (!r.ok) throw Error(url + ' ' + r.status); return r.json() }
async function save(url, file) {
  if (existsSync(file)) return
  const r = await fetch(url, H)
  if (!r.ok) throw Error(url + ' ' + r.status)
  await writeFile(file, Buffer.from(await r.arrayBuffer()))
}

const manifestFile = join(root, 'manifest.json')
// Entries written by other tools (for example character models) survive a re-run.
const manifest = { ...(existsSync(manifestFile) ? JSON.parse(await readFile(manifestFile)) : {}), textures: {}, models: {}, made: {} }

// Triangle count and material names of a binary glTF.
async function glbInfo(file) {
  const b = await readFile(file)
  const g = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString())
  let triangles = 0
  for (const m of g.meshes ?? []) for (const p of m.primitives) triangles += g.accessors[p.indices ?? p.attributes.POSITION].count / 3
  return { triangles: Math.round(triangles), materials: (g.materials ?? []).map(m => m.name) }
}

async function polyhavenTexture(name, id, dir) {
  const [info, files] = await Promise.all([json('https://api.polyhaven.com/info/' + id), json('https://api.polyhaven.com/files/' + id)])
  const pick = { albedo: 'Diffuse', normal: 'nor_gl', rough: 'Rough', ao: 'AO' }
  for (const [out, key] of Object.entries(pick)) {
    const f = files[key]?.['1k']?.jpg
    if (f) await save(f.url, join(dir, out + '.jpg'))
  }
  return { source: 'https://polyhaven.com/a/' + id, authors: Object.keys(info.authors || {}), license: 'CC0 1.0' }
}

async function ambientTexture(name, id, dir) {
  const zip = join(tmpdir(), id + '_1K-JPG.zip')
  await save(`https://ambientcg.com/get?file=${id}_1K-JPG.zip`, zip)
  const tmp = join(tmpdir(), 'acg-' + id)
  await rm(tmp, { recursive: true, force: true })
  execFileSync('unzip', ['-o', '-q', zip, '-d', tmp])
  const pick = { albedo: 'Color', normal: 'NormalGL', rough: 'Roughness', ao: 'AmbientOcclusion' }
  for (const [out, key] of Object.entries(pick)) {
    const src = join(tmp, `${id}_1K-JPG_${key}.jpg`)
    if (existsSync(src)) await writeFile(join(dir, out + '.jpg'), await readFile(src))
  }
  return { source: 'https://ambientcg.com/view?id=' + id, authors: ['ambientCG (Lennart Demes)'], license: 'CC0 1.0' }
}

async function texture([name, source, id]) {
  const dir = join(root, 'textures', name)
  await mkdir(dir, { recursive: true })
  const meta = source === 'polyhaven' ? await polyhavenTexture(name, id, dir) : await ambientTexture(name, id, dir)
  const maps = ['albedo', 'normal', 'rough', 'ao'].filter(m => existsSync(join(dir, m + '.jpg')))
  manifest.textures[name] = { id, ...meta, maps }
  console.log('texture', name, id)
}

async function model(id) {
  const dir = join(root, 'models', id)
  await mkdir(dir, { recursive: true })
  const [info, files] = await Promise.all([json('https://api.polyhaven.com/info/' + id), json('https://api.polyhaven.com/files/' + id)])
  const g = files.gltf['1k'].gltf
  await save(g.url, join(dir, id + '.gltf'))
  for (const [path, f] of Object.entries(g.include)) {
    await mkdir(join(dir, path, '..'), { recursive: true })
    await save(f.url, join(dir, path))
  }
  manifest.models[id] = { source: 'https://polyhaven.com/a/' + id, authors: Object.keys(info.authors || {}), license: 'CC0 1.0',
    file: `models/${id}/${id}.gltf`, polycount: info.polycount }
  console.log('model', id)
}

for (const t of [...surfaces, ...details]) await texture(t)
for (const m of models) await model(m)
for (const [id, title] of Object.entries(authored)) {
  const file = join(root, 'models', id, id + '.glb')
  if (!existsSync(file)) { console.log('missing authored model', id, '(run the Blender script)'); continue }
  const { triangles, materials } = await glbInfo(file)
  const sets = [...new Set(materials.map(m => m.split(':')[0]))].filter(s => manifest.textures[s])
  manifest.made[id] = { title, file: `models/${id}/${id}.glb`, madeWith: 'Blender 5.3, scripts/blender/props.py', license: 'CC0 1.0',
    polycount: triangles, textures: sets }
}
await writeFile(manifestFile, JSON.stringify(manifest, null, 1))
console.log('wrote assets/manifest.json; run node scripts/credits.js to refresh CREDITS.md')
