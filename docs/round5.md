# Round 5: persistent roles, bigger map, radio voices

## 1. Roles for every person

Six persistent roles can be assigned to any squad member. A person with a role keeps doing that work autonomously and visibly (status text, floating label icon/color, and sidebar badge), while still obeying direct orders and returning to the role afterward:

| Role | Color | What they do on their own |
|---|---|---|
| **Resources** | `#e9c05a` | Hauls non-food items home and dismantles stashed items into materials |
| **Food** | `#8fd6a0` | Cooks at a free kitchen, hauls food crates / fridges, or explores for food when none is known |
| **Builder** | `#f0a04e` | Builds placed plans and demolishes marked structures |
| **Scout/Rescue** | `#7fd4e6` | Rescues known survivors and explores far out (prefers deeper rooms; triggers radio calls) |
| **Guard** | `#ef7a62` | Stands watch / patrols around camp and intercepts creatures at 22 m regardless of morale |
| **Rest** | `#b8a4e8` | Rests in the best available bed (or by the fire) until hungry or given a direct order |

Starting squad members default to `General (Auto)` so a hands-off camp still works as before.

Where roles are set and shown:
- **Two clicks on the person's card** (`#inspector`): click the **Role** row (`Change ▾`), then click any role (or `General (Auto)` to clear).
- **Bottom command panel** (`#cmdbar`): always visible when a person is selected, with **Resources** first, followed by **Food**, **Builder**, **Scout**, **Guard**, **Rest**, and **Auto**. No horizontal overflow in EN (`670×60`, 15 px gap on both sides at `1280×720`) or RU.
- **Camp view** (`C`): **Roles at a glance** lists every role and the people currently assigned to it; clicking a name jumps to and selects that person.
- **Localization**: EN and RU `i18n.js` keys are checked for exact parity by `npm test`.

Headless check (`node scripts/role-check.js --seed=threshold`, also part of `npm test`):

| Check | Result | Details |
|---|---|---|
| `resources` | PASS | 2692 haul steps, 491 dismantle steps, 22 items dismantled, 0 wrong |
| `food` | PASS | 2004 cook steps, 5 meals cooked, 0 wrong |
| `builder` | PASS | 48 build steps, 11 demolish steps, 1 structure built, 0 wrong |
| `scout` | PASS | 1374 explore steps, 545 rescue steps, max dist 174 m, 170 rooms explored, 5 radio calls, 0 wrong |
| `guard` | PASS | 3098 guard steps, 98 defend steps, 0 wrong |
| `rest` | PASS | 400 rest steps, 250 stayed resting, tiredness 0 |
| `override` | PASS | 300 held steps, 0 broke order, role preserved, resumed immediately on cancel |

![role picker EN](round5/roles-picker.jpg) ![role picker RU](round5/roles-picker-ru.jpg)
![command bar EN](round5/cmd-resources.jpg)
![camp roles EN](round5/camp-roles.jpg) ![camp roles RU](round5/camp-roles-ru.jpg)

## 2. Bigger map and rendering optimization

`generate(seed, { size = 'large' })` enlarges the default map while preserving the `v2` data format and strict seed reproducibility (`?map=small` keeps the previous compact map for comparison):

- Guaranteed 4-neighbor stamp overlap for bent arms and side branches so flood fill never disconnects.
- Two extra `household` districts on `large` maps (`[...special, 'household', 'household', ...common(14..21)]`) so food density keeps pace with the larger footprint instead of starving hands-off camps.
- `threshold` map comparison: `518` → `1308` rooms (2.5×), `2260` → `5763` walls (2.5×), `1283` → `2863` items (2.2×), `2872` → `6913` lamps (2.4×), max walk `472 m` → `792 m`.
- Optimization without changing visual style:
  - Spatial 16 m room lookup (`roomAt`, `roomsNear`) and single-source binary-heap Dijkstra (`allRoomDistances`) in `src/game/pathfinding.js`.
  - 24 m chunked `InstancedMesh` tiles for world items (`src/game/render.js`) and wall-lamp halos (`src/material.js`), plus delta-only visibility matrix updates.
  - Exact 3D camera `THREE.Frustum` culling against each tile's bounding box, off-screen survivor culling, hiding `itemLayer` in the far top-down map overview (`view.span > VIEW.PLAY_MAX_SPAN * 1.15`), capping `floorPlan` at 3072 px and `fogK` at 2048 px, and incremental `fadingRooms` fog updates.

### Measured small vs. big map comparison (`scripts/round5-check.js`)

Captured on `threshold` at `1280×720` in headless Chromium (SwiftShader CPU software WebGL2, 4× MSAA, full bloom/haze). Timings below use a `1×1 gl.readPixels` fence per frame (5 timed frames after warm-up) so SwiftShader truly drains each frame before measurement (an earlier `gl.finish()` pass only flushed JS command submission, not the out-of-process software rasterizer).

| Map / View | Load (`gen` / `assets` / `scene` / `total`) | Median ms (readPixels) | Draw calls | Triangles | Visible / Total tiles | Culled |
|---|---|---|---|---|---|---|
| Small · Play | 99 / 2813 / 11993 / **14924 ms** | **2510.7 ms** (avg 2525.2) | 155 | 341,283 | 91 / 1973 | **95%** |
| Small · Map | — | **2851.4 ms** (avg 2846.7) | 298 | 370,141 | 1970 / 1973 | 0% |
| Large · Play | 172 / 2813 / 27261 / **30271 ms** | **7257.6 ms** (avg 7273.8) | 493 | 5,142,651 | 459 / 4642 | **90%** |
| Large · Map | — | **4026.6 ms** (avg 4002.1) | 481 | 613,345 | 4641 / 4642 | 0% |

Notes:
- Map generation stays sub-second (`99 ms` → `172 ms`); `sceneBuildMs` is dominated by the GPU light-bake raymarch over `6,913` lamps in software WebGL2.
- On `threshold` large, `base 0` sits right beside 26 `dining` sets (`dining_chair_02` is 22,013 tris × 4 = 88,052 tris per set) and 32 `rations` crates (16,952 tris each), which accounts for the 5.14M triangles in the `play` viewport even with 90% of tiles culled. In the full `map` overview (with `itemLayer` hidden), the 2.5× larger map renders in `4.03 s` vs `2.85 s` (1.4×) with `613K` vs `370K` triangles.
- JS CPU command-submit time measured separately stayed at ~8.3–8.8 ms/frame on `large` `play` after shader warm-up.

![small play](round5/perf-small-play.jpg) ![large play](round5/perf-large-play.jpg)
![small map](round5/perf-small-map.jpg) ![large map](round5/perf-large-map.jpg)

## 3. Radio voices

Commit `4fecbe7` (already on `main`) replaced the earlier synthetic radio chatter with the 8-clip radio voice kit in `assets/audio/` (sources in `audio-src/radio/`) and documented them in `CREDITS.md`. No `assets/radio-new/` directory exists in the repo. Verified in `scripts/round5-check.js`:
- `70/70` audio files loaded and decoded (`loadErrors: 0`), Web Audio context `running`.
- All 8 radio clips report real durations: `radio_clear` (3.265 s), `radio_weak` (3.272 s), `radio_mutter` (6.808 s), `rescue_call` (3.570 s), `found_survivor` (3.285 s), `creature_warning` (3.332 s), `squelch_open` (0.156 s), `squelch_close` (0.137 s).
- Live radio playback produced non-silent output (`peakDb: -27.6`, `rmsDb: -37.9`, `voices: 2` with squelch) and triggered on the `foundSurvivor` line shown in the screenshots above.
- `CREDITS.md` matches all 8 files in `assets/audio/`.
- Note: on the disabled `Defend` button in `Direct orders`, Chromium SwiftShader occasionally composites a stale 53×48 offscreen `opacity: 0.4` layer from the adjacent `Rescue` button during single-frame screenshots; DOM inspection confirmed the `Defend` element, icon, text, and bounding box are clean.
