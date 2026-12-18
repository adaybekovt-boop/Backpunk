// Game entry: main menu, save and continue, input, camera, sound and the frame loop.
import { generate } from '../generate.js'
import { createSimulation, formatClock } from './sim.js'
import { createGameCamera } from './camera.js'
import { createGameRenderer } from './render.js'
import { createPlaceholderAssets } from './assets.js'
import { loadVisuals, loadMenuVisuals, loadPlayVisuals } from '../visuals/index.js'
import { createGameAssets } from '../visuals/game.js'
import { createUI, DEFAULT_SETTINGS, ORDER_KEYS } from './ui.js'
import { createSound } from './sound.js'
import { buildingDef } from './config.js'
import { t, tName, traitText } from './i18n.js'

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
// Start requests before synchronous generation/navigation so network and CPU overlap.
const stagedMenu = !skipMenu && !autostart
const visualsLoading = stagedMenu ? loadMenuVisuals() : loadVisuals()
let playAssetsReady = !stagedMenu, pendingStart = null, warmingPlay = null
function warmPlayAssets(){
  return warmingPlay ??= loadPlayVisuals().then(()=>{playAssetsReady=true})
}
// The original moving menu needs no building or monster. A first click queues exactly once;
// a restored camp never starts ticking until every one of its original assets is available.
function withPlayAssets(action){
  if(playAssetsReady)return action()
  if(pendingStart)return pendingStart
  ui.setLoading(true)
  return pendingStart=warmPlayAssets().then(()=>{
    ui.setLoading(false)
    return action()
  }).catch(error=>{
    ui.setLoading(false)
    ui.showLoadError()
    console.error('Could not start the game:',error)
  }).finally(()=>{pendingStart=null})
}
const world = generate(seed)

const canvas = document.createElement('canvas')
document.body.append(canvas)

const sound = createSound()
const sim = createSimulation(world, { onEvent: (type, payload) => { sound.play(type, payload); onSimEvent(type, payload) } })
const cam = createGameCamera(world, canvas)
cam.frameStartAndNearestBase()

const uiState = {
  selectedUnitId: sim.state.squad[0].id,
  pointerWorld: null, pointerScreen: null, overUI: false,
  hoverBaseIndex: null, hoverEntity: null, tooltip: null,
  buildMenu: false,          // the build menu is open
  placing: null,             // {kind, turn} while a building follows the cursor
  ghost: null,               // {kind, x, z, turn, ok, reason}: where it would go
  selectedBuildingId: null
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
  if (cmd === 'food') return sim.commandFoodTrip(id)
  if (cmd === 'search') return sim.commandSearch(id)
  if (cmd === 'rescue') return sim.commandRescue(id)
  if (cmd === 'rest') return sim.commandRest(id)
  if (cmd === 'defend') return sim.commandDefend(id)
  if (cmd === 'auto') return sim.commandAuto(id)
  return false
}
function order(cmd) { sound.ui(command(cmd) === false ? 'deny' : 'confirm') }

// ---- Building ----------------------------------------------------------------------------------
function toggleBuildMenu(open = !(uiState.buildMenu || uiState.placing)) {
  uiState.buildMenu = open
  uiState.placing = null
  uiState.ghost = null
  if (open) uiState.selectedBuildingId = null
}
function startPlacing(kind) {
  uiState.placing = { kind, turn: uiState.placing?.turn ?? 0 }
  uiState.buildMenu = false
  uiState.selectedBuildingId = null
  if (uiState.pointerScreen) updateHover(uiState.pointerScreen.x, uiState.pointerScreen.y)
}
function stopPlacing(backToMenu = true) {
  uiState.placing = null
  uiState.ghost = null
  uiState.buildMenu = backToMenu
}
function rotatePlacing() {
  if (!uiState.placing) return
  uiState.placing.turn = (uiState.placing.turn + 1) % 4
  sound.ui('click')
  if (uiState.pointerScreen) updateHover(uiState.pointerScreen.x, uiState.pointerScreen.y)
}

const ui = createUI(sim, {
  onSelectUnit: selectUnit,
  onOrder: order,
  onSkill: skill => sim.spendSkill(uiState.selectedUnitId, skill),
  onPlace: startPlacing,
  onRemoveBuilding(id) { sim.removeBuilding(id); uiState.selectedBuildingId = null },
  onCook(kitchenId) { const id = uiState.selectedUnitId; if (!id || !sim.commandCook(id, kitchenId)) sound.ui('deny') },
  onAction(act) {
    if (act === 'build') toggleBuildMenu()
    else if (act === 'rotate') rotatePlacing()
    else if (act === 'cancel-place') stopPlacing()
    else if (act === 'close-building') uiState.selectedBuildingId = null
    else if (act === 'center-base') backToSquad()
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
}, { settings, sound, world, project: (x, z, h) => cam.worldToScreen(x, z, h) })

await visualsLoading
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
function newGame(){return withPlayAssets(startNewGame)}
function startNewGame() {
  // A fresh world needs a fresh page: the scene, light bake and navigation are built once per seed.
  if (!pristine || (save && save.seed === world.seed)) { clearSave(); return reloadInto('new') }
  pristine = false
  startPlaying()
}
function continueGame(){return withPlayAssets(startContinueGame)}
function startContinueGame() {
  if (!save) return
  if (save.seed !== world.seed || !pristine) return reloadInto('continue')
  if (!sim.restore(save.state)) { clearSave(); return reloadInto('new') }
  pristine = false
  if (sim.state.squad.some(u => u.id === save.selected)) uiState.selectedUnitId = save.selected
  startPlaying()
}
function openMenu(mode = 'pause', summary = '', summaryParams = null) {
  if (ui.isMenuOpen()) return
  if (mode === 'pause') saveGame()
  playing = false
  sound.ui('open')
  ui.showMenu({ mode, save: saveInfo(), summary, summaryParams })
}
function closeMenu() {
  if (pristine || sim.state.phase === 'gameover') return
  sound.ui('close')
  playing = true
  ui.hideMenu()
}
function onSimEvent(type, payload) {
  if (type === 'notify') return ui.notify(payload)
  if (type === 'radio') return ui.radio(payload)
  if (type !== 'gameover') return
  clearSave()
  const s = sim.state, clock = formatClock(s.gameTime)
  const params = { day: clock.day, time: `${clock.hh}:${clock.mm}`, items: s.stats.itemsCollected, built: s.stats.structuresBuilt, n: s.squad.length }
  setTimeout(() => openMenu('over', '', params), 2200)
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
  for (const st of s.structures) {
    const f = sim.footprint(st.kind, st.turn)
    const d = Math.hypot(Math.max(0, Math.abs(wp.x - st.x) - f.w / 2), Math.max(0, Math.abs(wp.z - st.z) - f.d / 2))
    if (d < 0.15) return { kind: 'building', entity: st }
  }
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
// Where a building would go under the cursor: on a quarter-metre grid, checked against the camp.
function updateGhost(wp) {
  const p = uiState.placing
  if (!p || !wp) { uiState.ghost = null; return }
  const x = Math.round(wp.x * 4) / 4, z = Math.round(wp.z * 4) / 4
  const r = sim.canPlace(p.kind, x, z, p.turn)
  uiState.ghost = { kind: p.kind, x, z, turn: p.turn, ok: r.ok, reason: r.reason ?? null }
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
      const body = t('tip.site.body', { area: kind, d: dist })
      uiState.tooltip = { icon: 'site', title: t('tip.site', { n: idx + 1 }), body: body[0].toUpperCase() + body.slice(1), hint: t('tip.site.hint') }
    }
    return null
  }
  if (s.phase !== 'active') return null
  if (uiState.placing) { updateGhost(wp); return null }
  const hit = pickTarget(clientX, clientY, wp)
  const who = tName(selectedUnit()?.name ?? '')
  const cap = str => str ? str[0].toUpperCase() + str.slice(1) : str
  if (hit?.kind === 'unit') {
    const u = hit.entity
    uiState.hoverEntity = { x: u.x, z: u.z, radius: 0.7, color: '#fff3a8' }
    uiState.tooltip = { icon: 'people', title: tName(u.name), body: `${t('trait.' + u.trait)} · ${traitText(u)}`, hint: u.id === uiState.selectedUnitId ? '' : t('tip.select') }
  } else if (hit?.kind === 'creature') {
    uiState.hoverEntity = { x: hit.entity.x, z: hit.entity.z, radius: 1.1, color: '#ff6659' }
    uiState.tooltip = { icon: 'creature', title: t('tip.creature'), body: t('tip.creature.body'), hint: t('tip.creature.hint', { who }) }
  } else if (hit?.kind === 'survivor') {
    const sv = hit.entity
    uiState.hoverEntity = { x: sv.x, z: sv.z, radius: 0.9, color: '#6ef2b8' }
    uiState.tooltip = { icon: 'survivor', title: t('tip.survivor', { name: sv.name }), body: t('trait.' + sv.trait), hint: t('tip.survivor.hint', { who }) }
  } else if (hit?.kind === 'building') {
    const st = hit.entity, f = sim.footprint(st.kind, st.turn)
    uiState.hoverEntity = { x: st.x, z: st.z, radius: Math.max(f.w, f.d) * 0.62, color: '#8ad4ff' }
    const cook = st.built && sim.buildings.find(b => b.kind === st.kind).cook ? sim.kitchenStatus(st) : null
    const cookName = st.cookId ? sim.state.squad.find(u => u.id === st.cookId)?.name ?? '' : ''
    uiState.tooltip = { icon: st.kind, title: t('b.' + st.kind), body: cook ? t('kitchen.' + cook, { who: cookName }) : undefined, hint: t('tip.building.hint') }
  } else if (hit?.kind === 'item') {
    const it = hit.entity
    uiState.hoverEntity = { x: it.x, z: it.z, radius: Math.max(0.7, Math.max(it.w, it.d) * 0.72), color: '#ffe078' }
    uiState.tooltip = { icon: it.food ? 'rations' : 'crate', title: cap(t('item.' + it.kind)), yields: it.yields, hint: t('tip.item.hint', { who }) }
  }
  return hit
}

canvas.addEventListener('pointermove', e => updateHover(e.clientX, e.clientY))
canvas.addEventListener('contextmenu', e => { if (uiState.placing) { e.preventDefault(); stopPlacing(); sound.ui('close') } })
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
  if (uiState.placing) {
    const g = uiState.ghost
    if (!g) return
    const r = g.ok ? sim.placeBuilding(g.kind, g.x, g.z, g.turn) : g
    sound.ui(r.ok ? 'confirm' : 'deny')
    if (r.ok && !e.shiftKey) stopPlacing(false)
    else updateGhost(wp)
    return
  }
  if (hit?.kind === 'unit') { sound.ui('select'); uiState.selectedBuildingId = null; return selectUnit(hit.entity.id) }
  if (hit?.kind === 'building') { sound.ui('select'); uiState.selectedBuildingId = hit.entity.id; return }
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
  if (e.code === 'Escape') {
    if (ui.isMenuOpen()) closeMenu()
    else if (uiState.placing) stopPlacing()
    else if (uiState.buildMenu) toggleBuildMenu(false)
    else if (uiState.selectedBuildingId != null) uiState.selectedBuildingId = null
    else openMenu()
    return
  }
  if (!playing) return
  const active = sim.state.phase === 'active'
  if (e.code === 'KeyR' && uiState.placing) return rotatePlacing()
  if (e.code === 'KeyB' && active) { sound.ui('click'); return toggleBuildMenu() }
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
  } else if (ORDER_KEYS[e.code] && active) order(ORDER_KEYS[e.code])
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
// The remaining original bytes can transfer while the player is reading the menu. A rapid click
// uses the same in-flight work; direct launch and reload-into-save still take the single-stage path.
if(stagedMenu)requestAnimationFrame(()=>setTimeout(()=>{warmPlayAssets().catch(()=>{})},0))

window.complex = { world, focus: (x, z, span = 22) => cam.focus(x, z, span, false), home: () => cam.overview(), fixtures: gfx.fixtures }
window.backpunk = { sim, cam, gfx, sound, ui, uiState, settings, selectUnit, updateHover, command, saveGame, openMenu, closeMenu, newGame, continueGame,
  toggleBuildMenu, startPlacing, stopPlacing, isPlaying: () => playing }
