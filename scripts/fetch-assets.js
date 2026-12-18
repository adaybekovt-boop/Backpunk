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
]
export const models = [
  'sofa_03', 'Sofa_01', 'ArmChair_01', 'CoffeeTable_01', 'Television_01', 'wooden_bookshelf_worn',
  'steel_frame_shelves_01', 'dining_table', 'dining_chair_02', 'SchoolDesk_01', 'SchoolChair_01',
  'metal_office_desk', 'painted_wooden_bench', 'cardboard_box_01', 'drawer_cabinet',
  'vintage_video_camera', 'stone_fire_pit', 'WoodenTable_01',
]

async function json(url) { const r = await fetch(url, H); if (!r.ok) throw Error(url + ' ' + r.status); return r.json() }
async function save(url, file) {
  if (existsSync(file)) return
  const r = await fetch(url, H)
  if (!r.ok) throw Error(url + ' ' + r.status)
  await writeFile(file, Buffer.from(await r.arrayBuffer()))
}

const manifest = { textures: {}, models: {} }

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
await writeFile(join(root, 'manifest.json'), JSON.stringify(manifest, null, 1))
console.log('wrote assets/manifest.json; run node scripts/credits.js to refresh CREDITS.md')
