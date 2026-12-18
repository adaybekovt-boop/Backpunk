// Game entry: main menu, save and continue, input, camera, sound and the frame loop.
import { generate } from '../generate.js'
import { createSimulation, formatClock } from './sim.js'
import { createGameCamera } from './camera.js'
import { createGameRenderer } from './render.js'
import { createPlaceholderAssets } from './assets.js'
import { loadVisuals } from '../visuals/index.js'
import { createGameAssets } from '../visuals/game.js'
import { createUI, DEFAULT_SETTINGS, ORDER_KEYS, BUILD_KEY_CODES } from './ui.js'
import { createSound } from './sound.js'
import { RECIPES } from './config.js'

const SAVE_KEY = 'backpunk.save.v1'
const SETTINGS_KEY = 'backpunk.settings.v1'
const AUTOSTART_KEY = 'backpunk.autostart'
const PIXEL_RATIO = { low: 1, balanced: 1.5, full: 2 }

const readJson = (store, key) => { try { return JSON.parse(store.getItem(key)) } catch { return null } }
const writeJson = (store, key, value) => { try { store.setItem(key, JSON.stringify(value)); return true } catch { return false } }

const query = new URLSearchParams(location.search)
const settings = { ...DEFAULT_SETTINGS, ...(readJson(localStorage, SETTINGS_KEY) ?? {}) }
let save = readJson(localStorage, SAVE_KEY)
if (save && (!save.seed || !save.state)) save = null

// What to do on load: ?seed=…&menu=0 starts at once (scripts); after "New game" or "Continue" needed
// another world, the page reloads with a note in sessionStorage; otherwise the menu opens.
const autostart = sessionStorage.getItem(AUTOSTART_KEY)
sessionStorage.removeItem(AUTOSTART_KEY)
const skipMenu = query.get('menu') === '0'
const wantContinue = autostart === 'continue' && save
const seed = query.get('seed') || (autostart === 'new' ? null : save?.seed) || crypto.randomUUID().slice(0, 8)
const world = generate(seed)
document.title = 'Backpunk · The Complex'

const canvas = document.createElement('canvas')
document.body.append(canvas)

const sound = createSound()
const sim = createSimulation(world, { onEvent: (type, payload) => { sound.play(type, payload); onSimEvent(type, payload) } })
const cam = createGameCamera(world, canvas)
cam.frameStartAndNearestBase()

const uiState = {
  selectedUnitId: sim.state.squad[0].id,
  pointerWorld: null, pointerScreen: null, overUI: false,
  hoverBaseIndex: null, hoverEntity: null, hoverSlotId: null, placingRecipe: null, tooltip: null
}

let playing = false   // false while the menu is open: the simulation stands still
let pristine = true   // the simulation in memory has not been played or restored yet

function applySettings() {
  sound.setVolume({ master: settings.master, ambience: settings.ambience, effects: settings.effects, interface: settings.interface })
  gfx?.applySettings({ pixelRatio: PIXEL_RATIO[settings.resolution] ?? 2, bloom: settings.bloom, grain: settings.grain })
}

const selectedUnit = () => sim.state.squad.find(u => u.id === uiState.selectedUnitId) ?? null
function backToSquad() {
  const s = sim.state
  if (s.base && s.phase === 'active') return cam.focus(s.base.x, s.base.z, 24, true)
  if (s.phase === 'choose-base') return cam.frameStartAndNearestBase()
  const u = selectedUnit() ?? s.squad[0]
  if (u) cam.focus(u.x, u.z, 24, true)
}
function selectUnit(id, center = false) {
  uiState.selectedUnitId = id
  const u = selectedUnit()
  if (center && u) cam.focus(u.x, u.z, 20, true)
}
function command(cmd) {
  const id = uiState.selectedUnitId
  if (!id) return false
  if (cmd === 'scavenge') return sim.commandScavenge(id)
  if (cmd === 'food') return sim.commandFoodRun(id)
  if (cmd === 'rescue') return sim.commandRescue(id)
  if (cmd === 'rest') return sim.commandRest(id)
  if (cmd === 'defend') return sim.commandDefend(id)
  return false
}

const ui = createUI(sim, {
  onSelectUnit: selectUnit,
  onCommand: command,
  onDismantle: id => sim.commandDismantle(id, uiState.selectedUnitId),
  onCraft: kind => sim.commandCraft(kind, null, uiState.selectedUnitId),
  onAction(act) {
    if (act === 'center-base') backToSquad()
    else if (act === 'locate-unit') selectUnit(uiState.selectedUnitId, true)
    else if (act === 'zoom-in') cam.zoomBy(0.76)
    else if (act === 'zoom-out') cam.zoomBy(1.32)
    else if (act === 'overview') cam.overview()
    else if (act === 'menu') openMenu()
    else if (act === 'mute') sound.toggleMute()
  },
  onSettings() { writeJson(localStorage, SETTINGS_KEY, settings); applySettings() },
  onMenu(id) {
    if (id === 'resume') return closeMenu()
    if (id === 'continue') return continueGame()
    if (id === 'new') return newGame()
  }
}, { settings, sound })

await loadVisuals()
const gfx = createGameRenderer(world, sim, cam, {
  canvas, assets: createGameAssets(createPlaceholderAssets()),
  settings: { pixelRatio: PIXEL_RATIO[settings.resolution] ?? 2, bloom: settings.bloom, grain: settings.grain }
})
applySettings()

// ---- Save, continue, new game ------------------------------------------------------------------
function saveInfo(s = save) {
  if (!s) return null
  return { day: s.day, time: s.time, people: s.people }
}
function saveGame() {
  const s = sim.state
  if (pristine || s.phase === 'gameover') return
  const clock = formatClock(s.gameTime)
  save = { seed: world.seed, savedAt: Date.now(), day: clock.day, time: `${clock.hh}:${clock.mm}`, people: s.squad.length, selected: uiState.selectedUnitId, state: sim.serialize() }
  writeJson(localStorage, SAVE_KEY, save)
}
function clearSave() { save = null; try { localStorage.removeItem(SAVE_KEY) } catch {} }
function reloadInto(mode) {
  sessionStorage.setItem(AUTOSTART_KEY, mode)
  location.assign(location.pathname)
}
function startPlaying() {
  playing = true
  ui.hideMenu()
  backToSquad()
}
function newGame() {
  // A fresh world needs a fresh page: the scene, light bake and navigation are built once per seed.
  if (!pristine || (save && save.seed === world.seed)) { clearSave(); return reloadInto('new') }
  pristine = false
  startPlaying()
}
function continueGame() {
  if (!save) return
  if (save.seed !== world.seed || !pristine) return reloadInto('continue')
  if (!sim.restore(save.state)) { clearSave(); return reloadInto('new') }
  pristine = false
  if (sim.state.squad.some(u => u.id === save.selected)) uiState.selectedUnitId = save.selected
  startPlaying()
}
function openMenu(mode = 'pause', summary = '') {
  if (ui.isMenuOpen()) return
  if (mode === 'pause') saveGame()
  playing = false
  sound.ui('open')
  ui.showMenu({ mode, save: saveInfo(), summary })
}
function closeMenu() {
  if (pristine || sim.state.phase === 'gameover') return
  sound.ui('close')
  playing = true
  ui.hideMenu()
}
function onSimEvent(type) {
  if (type !== 'gameover') return
  clearSave()
  const s = sim.state, clock = formatClock(s.gameTime)
  setTimeout(() => openMenu('over', `The expedition lasted until day ${clock.day}, ${clock.hh}:${clock.mm}. ${s.stats.itemsCollected} items carried home, ${s.stats.structuresBuilt} structures built, ${s.squad.length} people at the end.`), 2200)
}
addEventListener('visibilitychange', () => { if (document.hidden && playing) saveGame() })
addEventListener('pagehide', () => { if (playing) saveGame() })

// ---- Picking -----------------------------------------------------------------------------------
// People are picked on screen (the body stands up from the floor under the tilted camera);
// items and sites are picked on the floor.
function bodyDistance(sx, sy, x, z, height) {
  const a = cam.worldToScreen(x, z, 0), b = cam.worldToScreen(x, z, height)
  if (!a.visible) return Infinity
  const dx = b.x - a.x, dy = b.y - a.y
  const len2 = dx * dx + dy * dy || 1
  const t = Math.max(0, Math.min(1, ((sx - a.x) * dx + (sy - a.y) * dy) / len2))
  const d = Math.hypot(sx - (a.x + dx * t), sy - (a.y + dy * t))
  const perMetre = Math.sqrt(len2) / height
  return d / Math.max(14, perMetre * 0.55) // 1 = edge of the pickable body
}
function findHoveredBase(wx, wz) {
  let bestIdx = null, bestDist = Infinity
  for (let i = 0; i < world.bases.length; i++) {
    const b = world.bases[i], r = world.rooms[b.room]
    const inRoom = wx >= r.x && wx <= r.x + r.w && wz >= r.z && wz <= r.z + r.d
    const dist = Math.hypot(wx - b.x, wz - b.z)
    if ((inRoom || dist <= b.radius + 1.8) && dist < bestDist) { bestDist = dist; bestIdx = i }
  }
  return bestIdx
}
function pickTarget(sx, sy, wp) {
  const s = sim.state
  let best = null, bestD = 1
  for (const u of s.squad) { const d = bodyDistance(sx, sy, u.x, u.z, 1.8); if (d < bestD) { bestD = d; best = { kind: 'unit', entity: u } } }
  if (best) return best
  for (const c of s.creatures) { const d = bodyDistance(sx, sy, c.x, c.z, 2.2); if (d < bestD) { bestD = d; best = { kind: 'creature', entity: c } } }
  if (best) return best
  for (const sv of s.survivors) {
    if (sv.status === 'rescued' || !s.exploredRooms.has(sv.room)) continue
    const d = bodyDistance(sx, sy, sv.x, sv.z, 1.4)
    if (d < bestD) { bestD = d; best = { kind: 'survivor', entity: sv } }
  }
  if (best) return best
  let bestItem = null, bestItemD = 0.75
  for (const it of s.items) {
    if (it.status !== 'world') continue
    const d = Math.hypot(Math.max(0, Math.abs(wp.x - it.x) - it.w / 2), Math.max(0, Math.abs(wp.z - it.z) - it.d / 2))
    if (d < bestItemD) { bestItemD = d; bestItem = it }
  }
  return bestItem ? { kind: 'item', entity: bestItem } : null
}
function clearHover() {
  uiState.hoverBaseIndex = null
  uiState.hoverEntity = null
  uiState.tooltip = null
}
function updateHover(clientX, clientY) {
  uiState.pointerScreen = { x: clientX, y: clientY }
  uiState.overUI = false
  const wp = uiState.pointerWorld = cam.screenToWorld(clientX, clientY)
  clearHover()
  if (!playing || !wp) return null
  const s = sim.state
  if (s.phase === 'choose-base') {
    const idx = uiState.hoverBaseIndex = findHoveredBase(wp.x, wp.z)
    if (idx !== null) {
      const b = world.bases[idx]
      const kind = world.areas[world.rooms[b.room].area].kind
      const dist = Math.round(sim.nav.roomDistance(world.start.room, b.room))
      uiState.tooltip = { icon: 'site', title: `Camp site ${idx + 1}`, body: `${kind[0].toUpperCase() + kind.slice(1)} area, about ${dist} m from the squad.`, hint: 'Click to make camp here' }
    }
    return null
  }
  if (s.phase !== 'active') return null
  const hit = pickTarget(clientX, clientY, wp)
  const who = selectedUnit()?.name ?? 'someone'
  if (hit?.kind === 'unit') {
    const u = hit.entity
    uiState.hoverEntity = { x: u.x, z: u.z, radius: 0.7, color: '#fff3a8' }
    uiState.tooltip = { icon: 'people', title: u.name, body: u.trait, hint: u.id === uiState.selectedUnitId ? '' : 'Click to select' }
  } else if (hit?.kind === 'creature') {
    uiState.hoverEntity = { x: hit.entity.x, z: hit.entity.z, radius: 1.1, color: '#ff6659' }
    uiState.tooltip = { icon: 'creature', title: 'Creature', body: 'Tears down barricades and frightens the camp.', hint: `Click to send ${who} to drive it off` }
  } else if (hit?.kind === 'survivor') {
    const sv = hit.entity
    uiState.hoverEntity = { x: sv.x, z: sv.z, radius: 0.9, color: '#6ef2b8' }
    uiState.tooltip = { icon: 'survivor', title: `Survivor: ${sv.name}`, body: sv.trait, hint: `Click to send ${who} to bring them in` }
  } else if (hit?.kind === 'item') {
    const it = hit.entity
    uiState.hoverEntity = { x: it.x, z: it.z, radius: Math.max(0.7, Math.max(it.w, it.d) * 0.72), color: '#ffe078' }
    uiState.tooltip = { icon: it.category === 'food' ? 'rations' : 'crate', title: it.label, yields: it.yields, hint: `Click to send ${who} to carry it to camp` }
  }
  return hit
}

canvas.addEventListener('pointermove', e => updateHover(e.clientX, e.clientY))
canvas.addEventListener('pointerleave', () => { uiState.pointerWorld = null; uiState.pointerScreen = null; uiState.overUI = true; clearHover() })
canvas.addEventListener('click', e => {
  if (e.button !== 0 || !playing) return
  const hit = updateHover(e.clientX, e.clientY)
  const wp = uiState.pointerWorld
  if (!wp) return
  const s = sim.state
  if (s.phase === 'choose-base') {
    const idx = uiState.hoverBaseIndex
    if (idx !== null && sim.selectBase(idx)) {
      const site = world.bases[idx]
      sound.ui('confirm')
      clearHover()
      // Follow the squad on its run to the site, then settle on the camp.
      cam.focus((site.x + s.squad[0].x) / 2, (site.z + s.squad[0].z) / 2, Math.max(26, Math.hypot(site.x - s.squad[0].x, site.z - s.squad[0].z) * 1.5), true)
    }
    return
  }
  if (s.phase !== 'active') return
  if (hit?.kind === 'unit') { sound.ui('select'); return selectUnit(hit.entity.id) }
  const id = uiState.selectedUnitId || s.squad[0]?.id
  if (!id) return
  let ok
  if (hit?.kind === 'creature') ok = sim.commandDefend(id, hit.entity.id)
  else if (hit?.kind === 'survivor') ok = sim.commandRescue(id, hit.entity.index)
  else if (hit?.kind === 'item') ok = sim.commandScavenge(id, hit.entity.index)
  else ok = sim.commandMove(id, wp.x, wp.z)
  sound.ui(ok === false ? 'deny' : hit ? 'confirm' : 'click')
})

// ---- Keyboard ----------------------------------------------------------------------------------
addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code === 'Escape') { if (ui.isMenuOpen()) closeMenu(); else openMenu(); return }
  if (!playing) return
  if (e.code === 'Space') { e.preventDefault(); sound.ui(sim.state.paused ? 'resume' : 'pause'); sim.togglePause() }
  else if (e.code === 'Digit1') sim.setSpeed(1)
  else if (e.code === 'Digit2') sim.setSpeed(2)
  else if (e.code === 'Digit3') sim.setSpeed(4)
  else if (e.code === 'KeyH') backToSquad()
  else if (e.code === 'KeyM') cam.overview()
  else if (e.code === 'Tab') {
    e.preventDefault()
    const squad = sim.state.squad
    const i = squad.findIndex(u => u.id === uiState.selectedUnitId)
    selectUnit(squad[(i + (e.shiftKey ? squad.length - 1 : 1)) % squad.length].id, true)
    sound.ui('select')
  } else if (ORDER_KEYS[e.code] && sim.state.phase === 'active') sound.ui(command(ORDER_KEYS[e.code]) === false ? 'deny' : 'confirm')
  else if (BUILD_KEY_CODES[e.code] && sim.state.phase === 'active') {
    const recipe = RECIPES.find(r => r.kind === BUILD_KEY_CODES[e.code])
    const ok = recipe && sim.canAfford(recipe.cost) && sim.commandCraft(recipe.kind, null, uiState.selectedUnitId) !== false
    sound.ui(ok ? 'confirm' : 'deny')
  }
})
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => sound.unlock(), { once: true, capture: true })

// ---- Frame loop --------------------------------------------------------------------------------
const roomAt = (x, z) => world.rooms.find(r => x >= r.x && x <= r.x + r.w && z >= r.z && z <= r.z + r.d)
const surfaceOf = kind => kind === 'pool' ? 'wet' : kind === 'common' || kind === 'chamber' || kind === 'office' ? 'carpet' : 'hard'
function soundScene() {
  const s = sim.state, c = cam.getState()
  const room = roomAt(c.x, c.z)
  return {
    listener: { x: c.x, z: c.z, span: c.span }, paused: s.paused, speed: s.speed, inMenu: !playing,
    units: s.squad.map(u => {
      const r = roomAt(u.x, u.z)
      const moving = (u.path?.length ?? 0) > 0
      return { id: u.id, x: u.x, z: u.z, animation: u.animation ?? (moving ? (u.carryItem ? 'carry' : 'run') : u.state), surface: surfaceOf(r ? world.areas[r.area].kind : 'common') }
    }),
    fire: s.base ? { x: s.base.x, z: s.base.z, lit: s.phase === 'active' } : null,
    creatures: s.creatures.map(k => ({ id: k.id, x: k.x, z: k.z })),
    jammers: s.structures.filter(st => st.kind === 'jammer' && st.built).map(st => ({ x: st.x, z: st.z })),
    areaKind: room ? world.areas[room.area].kind : 'common'
  }
}

// Frame pacing. The browser calls back at the display's rate (120 Hz on ProMotion MacBooks); the game
// draws at most FPS_PLAY times a second while time runs, FPS_STILL while paused or in the menu with
// nobody touching the view. Fewer frames is the largest saving there is: each one is a full redraw.
const FPS_PLAY = 60, FPS_STILL = 30
let lastInput = 0
for (const type of ['pointermove', 'pointerdown', 'wheel', 'keydown']) addEventListener(type, () => { lastInput = performance.now() }, { passive: true, capture: true })
let lastFrame = performance.now(), saveTimer = 0, menuTime = 0, lastPhase = sim.state.phase
function frame(now) {
  const still = (!playing || sim.state.paused) && now - lastInput > 600
  const interval = 1000 / (still ? FPS_STILL : (settings.fpsCap || FPS_PLAY))
  if (now - lastFrame < interval - 2.5) { requestAnimationFrame(frame); return }
  const dt = Math.min(0.1, (now - lastFrame) / 1000)
  lastFrame = now
  if (playing) {
    sim.step(dt)
    saveTimer += dt
    if (saveTimer > 8) { saveTimer = 0; saveGame() }
    if (lastPhase === 'founding' && sim.state.phase === 'active') backToSquad()
    lastPhase = sim.state.phase
  } else if (pristine) {
    // Behind the main menu the view drifts slowly around the squad.
    menuTime += dt
    cam.focus(world.start.x + Math.sin(menuTime * 0.07) * 4 + 5, world.start.z + Math.cos(menuTime * 0.05) * 3, 21, false)
  }
  cam.update(dt)
  gfx.syncAndRender(dt, uiState)
  ui.update(uiState, { dt, stats: gfx.stats, muted: sound.isMuted() })
  try { sound.update(dt, soundScene()) } catch {}
  requestAnimationFrame(frame)
}

ui.loaded()
if (skipMenu) { pristine = false; startPlaying() }
else if (wantContinue) continueGame()
else if (autostart === 'new') newGame()
else ui.showMenu({ mode: 'boot', save: saveInfo(), summary: '' })
requestAnimationFrame(frame)

window.complex = { world, focus: (x, z, span = 22) => cam.focus(x, z, span, false), home: () => cam.overview(), fixtures: gfx.fixtures }
window.backpunk = { sim, cam, gfx, sound, ui, uiState, settings, selectUnit, updateHover, command, saveGame, openMenu, closeMenu, newGame, continueGame, isPlaying: () => playing }
