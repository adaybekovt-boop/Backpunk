# Visuals: look, assets and the API for the game logic

Branch `visuals`. Rendering and asset files only: no game rules, controls, UI or sound, and the map data format is unchanged.

## What the world looks like

Side-by-side sheets: each reference frame (left) is next to the same kind of area rendered by Three.js (right), seed `threshold`. To rebuild them, run `npm run compare`. This needs `refimages/`, which is not in git, plus Brave or `BROWSER_PATH`.

| Area | Sheet |
|---|---|
| Yellow corridor | [yellow.jpg](visuals/yellow.jpg) |
| Column hall | [chamber.jpg](visuals/chamber.jpg) |
| Kitchen | [household.jpg](visuals/household.jpg) |
| Red district | [red.jpg](visuals/red.jpg) |
| Pool | [pool.jpg](visuals/pool.jpg) |
| Squad, campfire and flag (tilted camera) | [squad.jpg](visuals/squad.jpg) |
| Same squad, game camera (straight down) | [squadTop.jpg](visuals/squadTop.jpg) |
| Residence, classroom | [residence.jpg](visuals/residence.jpg), [classroom.jpg](visuals/classroom.jpg) |

The look in brief:

- **Light is baked on the GPU when the map loads** (the whole page, bake included, is ready in about 0.45 s on this Mac). Every lamp is a tube or panel emitter. Wall shadows are ray-marched against a wall/lintel/pillar map, and a wall-aware blur adds one bounce. At render time the baked light feeds Three's standard PBR material as a virtual light per texel, so normal maps, roughness and AO respond to it.
- **Surfaces** use CC0 PBR sets (albedo, normal, roughness, AO), projected in world space per district: carpet and yellow wallpaper, checker tile and old paper, linoleum, pool tile, red plaster and concrete, worn wood. See [CREDITS.md](../CREDITS.md).
- **Atmosphere** comes from haze that is thicker away from the focus and lit from inside by the bake, a 6-level bloom, ACES tone mapping, a muted yellow-olive grade, vignette, grain and slight chromatic fringe.
- **Readable on purpose:** the edges sink into haze, but the area in play keeps its light pools; people get a small lift and a blob shadow, and items are full-colour models.
- **Straight-down camera:** the game camera on `game-logic` is orthographic and looks straight down. At spans up to about 60 m the haze and grade fade in, and they fade out toward the whole-map view. In this view lamp housings stop glowing from above, the flag cloth leans toward the camera and the fire uses a camera-facing flame.

## Performance (MacBook Pro, Apple M5 Pro, built-in 3024×1964 Retina display)

Measured in Brave with Metal ANGLE, at a 1512×945 window and DPR 2, so a 3024×1890 drawing buffer (`npm run look -- out squadGame,... --squad --fps --dpr=2 --size=1512x945 --headed`):

| View | Uncapped fps | Draw calls | Triangles |
|---|---|---|---|
| Game camera, default span 44, squad + fire + flag | 338 | 195 | 2.27 M |
| Game camera, close (span 14) | 293 | 102 | 1.04 M |
| Tilted close-up, squad | 273 | 98 | 0.83 M |
| Yellow corridor / column hall / kitchen / red / pool | 354 / 312 / 297 / 330 / 308 | 52–110 | 0.05–1.04 M |
| Whole map from above | 287 | 835 | 8.1 M |

With vsync on, every view holds **120 fps**, the panel's refresh rate.

**Inside the game from `game-logic`** (trial merge, `createGameAssets` in place of the placeholders, the HUD on top, the same 3024×1890 buffer): **244 fps** uncapped and **120 fps** with vsync. Frames from that run, taken by the logic's own playthrough script: [camp lit](visuals/game-camp.jpg), [carrying an item](visuals/game-carry.jpg). The HUD in them belongs to `game-logic`.

What was cut to keep it there:

- **No real-time shadow maps and no Three.js point lights.** All lamp light is baked, people and props get soft blob shadows, and campfires are 4 custom wall-aware light slots (`MAX_FIRES`). A fifth fire draws but gives no light.
- **No SSAO, SSR, volumetric ray-marched fog or depth of field.** Contact darkening is stamped into the floor plan, and the haze is analytic in the material shader.
- **1K textures only,** in two texture arrays (11 layers each), so every wall and floor shares one material.
- **Items are instanced per 24 m tile** (few draw calls, culled per tile), and people are rigid-skinned with one skeleton and two materials each.
- **Knobs** live in `quality` (`src/atmosphere.js`): `scale` (render resolution), `samples` (MSAA), `bloom` and `grain`. At the numbers above there is no need to lower them.

## API for the game logic

Everything is under `src/visuals/`. Call `await loadVisuals()` once before `buildScene()` or any `create*`. It loads the surface textures, the CC0 models and the fire pit.

### Drop-in for `src/game/render.js` (contract from `game-logic`'s `src/game/assets.js`)

```js
import { loadVisuals } from '../visuals/index.js'
import { createGameAssets } from '../visuals/game.js'
import { createPlaceholderAssets } from './assets.js'

await loadVisuals()
const assets = createGameAssets(createPlaceholderAssets())   // structures, survivors, creatures, markers stay placeholders
createGameRenderer(world, sim, cam, { canvas, assets })
// and in render.js: buildScene(world, { renderer, includeItems: false, includeMarkers: false })
```

| Contract | Implemented by |
|---|---|
| `createUnit({id,name})` → `{root, setAnimation(name,time), setCarryItem(item), setSelected(bool)}` | hazmat person, variant picked from `id`; carried items are shrunk to about 0.55 m |
| `createFlag()` → `{root, setAnimation('idle'\|'plant-flag', time, progress)}` | flag raised by `progress` (0–1) |
| `createCampfire()` → `{root, setLit(lit, time)}` | fire pit, flames, embers, smoke and a fire-light slot |
| `createItem(item)` → `{root}` | the catalog model for `item.kind`, turned by `item.turn`, plus the food/equipment badge |

Animation names are exactly `idle`, `run`, `carry`, `work` and `plant-flag`. Clip speeds are scaled so that feet match the logic's speeds: run 3.1 m/s, carry 2.6 m/s, plant 1.8 s. `time` is the absolute time render.js passes in, so pausing freezes the animation and 2× or 4× speeds it up.

### Direct use (without the adapter)

```js
const v = createVisuals(complex)            // complex = {scene, onFrame}; ticks everything it creates
const p = v.person({ variant: 'lamp' })     // or 0..5: standard, pack, tank, lamp, faded, orange
p.object.position.set(x, 0, z); p.face(dx, dz); p.play('run', { speed: 1 })
p.hold(createItem('rations'), 'carry')      // sockets: carry, handR, handL, back
const fire = v.campfire(); fire.setLit(false)
const flag = v.flag({ color: '#d8b21e' }); flag.setRaised(0.5)
v.remove(p)
```

- People face +Z at rotation 0, which is `rotation.y = atan2(dx, dz)`, the same convention as `sim.js`. They are life-size, with hips at about 1 m.
- `RUN_SPEED` (3.4 m/s) and `CARRY_SPEED` (1.5 m/s) are the speeds at which the clips have no foot sliding at `speed: 1`.
- `createItem(kind)` covers every kind in `src/catalog.js`. 16 kinds use Poly Haven models fitted to the catalog sizes. The rest use the box layouts from `props.js`, lit with the same materials.

## Merging with `game-logic`

A trial merge in a throwaway worktree (not committed anywhere) conflicts in three files. Every conflict is mechanical:

| File | Resolution |
|---|---|
| `src/scene.js` | Take `visuals`. It has the same `includeItems` / `includeMarkers` options plus `renderer`. |
| `scripts/serve.js` | Take `visuals`. It allows `src/<dir>/<name>.js` like `game-logic` does, plus `/assets/` and `three/addons`. |
| `index.html` | Take `game-logic` (entry `src/game/app.js`), and keep the `"three/addons/"` importmap line from `visuals`. |

After that, apply the three edits shown above to `app.js` and `render.js`. With them, the `game-logic` playthrough (`scripts/playthrough.js`) ran start to finish in this trial merge on the GPU: it picked a base, planted the flag, lit the fire, carried and stashed an item, and crafted. It reported no console errors. The playthrough still launches SwiftShader (CPU WebGL), which is very slow with the baked light. Use `--use-angle=metal` on a Mac.

## Known gaps

- Red plaster bleeds onto the cut end of a wall where the red district meets the pool.
- Seen straight down, people read as yellow figures with a selection ring, not as detailed suits. That is fine at the default span of 44, but small at the whole-map view.
- Structures, survivors, creatures and base-site markers are still the logic's placeholders; they were not in this brief.
