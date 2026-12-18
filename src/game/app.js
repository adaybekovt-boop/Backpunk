// Game entry: main menu, save and continue, input, camera, sound and the frame loop.
import { generate } from '../generate.js'
import { createSimulation, formatClock } from './sim.js'
import { createGameCamera } from './camera.js'
import { createGameRenderer } from './render.js'
import { createPlaceholderAssets } from './assets.js'
import { loadVisuals } from '../visuals/index.js'
import { createGameAssets } from '../visuals/game.js'
import { createUI, DEFAULT_SETTINGS } from './ui.js'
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
const tLoadStart = performance.now()
const mapSize = query.get('map') === 'small' ? 'small' : 'large'
const world = generate(seed, { size: mapSize })
const tGenDone = performance.now()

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
  buildCat: 'defense',       // the palette's open category
  placing: null,             // {kind, turn, moveId?} while a building (new or moved) follows the cursor
  ghost: null,               // {kind, x, z, turn, ok, reason}: where it would go
  tool: null,                // 'remove' while clicking buildings marks them to come down
  camp: false, help: false,  // sheets
  far: false,                // zoomed far out: person labels shrink to an icon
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
  if (cmd === 'stay') return sim.commandHold(id)
  if (cmd === 'cancel') return sim.commandCancel(id)
  return false
}
function order(cmd) { sound.ui(command(cmd) === false ? 'deny' : 'confirm') }

// ---- Building ----------------------------------------------------------------------------------
function closeSheets() { uiState.camp = false; uiState.help = false }
function toggleBuildMenu(open = !(uiState.buildMenu || uiState.placing || uiState.tool)) {
  uiState.buildMenu = open
  uiState.placing = null
  uiState.ghost = null
  uiState.tool = null
  if (open) { uiState.selectedBuildingId = null; closeSheets() }
}
function startPlacing(kind, moveId = null) {
  uiState.placing = { kind, turn: moveId != null ? sim.state.structures.find(s => s.id === moveId)?.turn ?? 0 : uiState.placing?.turn ?? 0, moveId }
  uiState.buildMenu = false
  uiState.tool = null
  uiState.selectedBuildingId = null
  closeSheets()
  if (uiState.pointerScreen) updateHover(uiState.pointerScreen.x, uiState.pointerScreen.y)
}
function stopPlacing(backToMenu = true) {
  const moving = uiState.placing?.moveId != null
  uiState.placing = null
  uiState.ghost = null
  uiState.tool = null
  uiState.buildMenu = backToMenu && !moving
}
function toggleRemoveTool() {
  const on = uiState.tool !== 'remove'
  uiState.tool = on ? 'remove' : null
  uiState.placing = null
  uiState.ghost = null
  uiState.buildMenu = !on
  if (on) { uiState.selectedBuildingId = null; closeSheets() }
}
function rotatePlacing() {
  if (!uiState.placing) return
  uiState.placing.turn = (uiState.placing.turn + 1) % 4
  sound.ui('click')
  if (uiState.pointerScreen) updateHover(uiState.pointerScreen.x, uiState.pointerScreen.y)
}
// Remove: a plan goes at once, a built one is marked (or unmarked) to come down.
function removeBuilding(id) {
  const r = sim.removeBuilding(id)
  sound.ui(r ? 'confirm' : 'deny')
  if (r === 'removed' && uiState.selectedBuildingId === id) uiState.selectedBuildingId = null
  return r
}
function buildingOp(op, id) {
  const st = sim.state.structures.find(s => s.id === id)
  if (!st) return
  const who = uiState.selectedUnitId
  if (op === 'move') return startPlacing(st.kind, id)
  if (op === 'remove') return removeBuilding(id)
  if (op === 'cook') { if (!who || !sim.commandCook(who, id)) sound.ui('deny'); return }
  if (op === 'work') { if (!who || !sim.commandBuild(who, id)) sound.ui('deny') }
}

const ui = createUI(sim, {
  onSelectUnit: selectUnit,
  onOrder: order,
  onSetRole: (id, role) => sim.setRole(id, role),
  onRoleCommand: role => {
    const id = uiState.selectedUnitId
    if (!id) return false
    return sim.setRole(id, role)
  },
  onSkill: skill => sim.spendSkill(uiState.selectedUnitId, skill),
  onPlace: kind => startPlacing(kind),
  onBuilding: buildingOp,
  onRowContext(id, x, y) { selectUnit(id); personMenu(sim.state.squad.find(u => u.id === id), x, y) },
  onAction(act, d) {
    if (act === 'build') toggleBuildMenu()
    else if (act === 'category') uiState.buildCat = d.cat
    else if (act === 'remove-tool') toggleRemoveTool()
    else if (act === 'camp') { const open = !uiState.camp; closeSheets(); uiState.camp = open }
    else if (act === 'help') { const open = !uiState.help; closeSheets(); uiState.help = open }
    else if (act === 'stay' || act === 'cancel') order(act)
    else if (act === 'toggle-auto') { const u = selectedUnit(); if (u) sim.setAuto(u.id, !u.auto) }
    else if (act === 'auto-all') sim.setAutoAll(!sim.state.squad.every(u => u.auto))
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

const tBeforeAssets = performance.now()
await loadVisuals()
const tAssetsDone = performance.now()
const gfx = createGameRenderer(world, sim, cam, {
  canvas, assets: createGameAssets(createPlaceholderAssets()),
  settings: { pixelRatio: PIXEL_RATIO[settings.resolution] ?? 2, bloom: settings.bloom, grain: settings.grain }
})
const tRenderDone = performance.now()
const loadMetrics = {
  mapSize,
  rooms: world.rooms.length,
  walls: world.walls.length,
  items: world.items.length,
  lamps: world.lamps.length,
  genMs: Math.round(tGenDone - tLoadStart),
  assetsMs: Math.round(tAssetsDone - tBeforeAssets),
  sceneBuildMs: Math.round(tRenderDone - tAssetsDone),
  totalMs: Math.round(tRenderDone - tLoadStart)
}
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
  const r = sim.canPlace(p.kind, x, z, p.turn, { ignoreId: p.moveId ?? null })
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
  if (uiState.tool === 'remove') {
    if (hit?.kind !== 'building') return null
    const st = hit.entity, f = sim.footprint(st.kind, st.turn)
    uiState.hoverEntity = { x: st.x, z: st.z, radius: Math.max(f.w, f.d) * 0.62, color: st.removing ? '#9df5b4' : '#ff6659' }
    uiState.tooltip = { icon: st.kind, title: t('b.' + st.kind), yields: buildingDef(st.kind).cost, hint: t(st.removing ? 'tip.building.keep' : 'tip.building.remove') }
    return hit
  }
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
    uiState.tooltip = { icon: st.kind, title: t('b.' + st.kind), body: st.removing ? t('bi.removing') : cook ? t('kitchen.' + cook, { who: cookName }) : undefined, hint: t('tip.building.hint') }
  } else if (hit?.kind === 'item') {
    const it = hit.entity
    uiState.hoverEntity = { x: it.x, z: it.z, radius: Math.max(0.7, Math.max(it.w, it.d) * 0.72), color: '#ffe078' }
    uiState.tooltip = { icon: it.food ? 'rations' : 'crate', title: cap(t('item.' + it.kind)), yields: it.yields, hint: t('tip.item.hint', { who }) }
  }
  return hit
}

canvas.addEventListener('pointermove', e => updateHover(e.clientX, e.clientY))
// Right-click: cancels placing; otherwise (a click, not a drag of the view) opens the menu for what is under the cursor.
let rightDown = null
canvas.addEventListener('pointerdown', e => { if (e.button === 2) rightDown = { x: e.clientX, y: e.clientY } })
canvas.addEventListener('pointerup', e => {
  if (e.button !== 2 || !rightDown) return
  const moved = Math.hypot(e.clientX - rightDown.x, e.clientY - rightDown.y)
  rightDown = null
  if (moved > 6 || !playing) return
  if (uiState.placing || uiState.tool) { stopPlacing(); sound.ui('close'); return }
  contextAt(e.clientX, e.clientY)
})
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
    const g = uiState.ghost, moveId = uiState.placing.moveId
    if (!g) return
    const r = !g.ok ? g : moveId != null ? sim.moveBuilding(moveId, g.x, g.z, g.turn) : sim.placeBuilding(g.kind, g.x, g.z, g.turn)
    sound.ui(r.ok ? 'confirm' : 'deny')
    if (r.ok && moveId != null) { stopPlacing(false); uiState.selectedBuildingId = r.id }
    else if (r.ok && !e.shiftKey) stopPlacing(false)
    else updateGhost(wp)
    return
  }
  if (uiState.tool === 'remove') {
    if (hit?.kind === 'building') { removeBuilding(hit.entity.id); updateHover(e.clientX, e.clientY) } else sound.ui('deny')
    return
  }
  if (hit?.kind === 'unit') { sound.ui('select'); uiState.selectedBuildingId = null; return selectUnit(hit.entity.id) }
  if (hit?.kind === 'building') { sound.ui('select'); uiState.selectedBuildingId = hit.entity.id; return }
  // With a building open, a click elsewhere just closes it; with nobody selected, nothing to send.
  if (uiState.selectedBuildingId != null) { uiState.selectedBuildingId = null; return }
  const id = uiState.selectedUnitId
  if (!id) return
  let ok
  if (hit?.kind === 'creature') ok = sim.commandDefend(id, hit.entity.id)
  else if (hit?.kind === 'survivor') ok = sim.commandRescue(id, hit.entity.index)
  else if (hit?.kind === 'item') ok = sim.commandScavenge(id, hit.entity.index)
  else ok = sim.commandMove(id, wp.x, wp.z)
  sound.ui(ok === false ? 'deny' : hit ? 'confirm' : 'click')
})

// ---- Context menus ------------------------------------------------------------------------------
const nameOf = u => tName(u?.name ?? '')
function personMenu(u, x, y) {
  if (!u) return
  const active = sim.state.phase === 'active', ordered = u.mode === 'order'
  const why = active ? '' : t('reason.notYet')
  const run = cmd => () => { selectUnit(u.id); order(cmd) }
  ui.openContext(x, y, nameOf(u), [
    { label: t('insp.stay'), icon: 'pin', key: 'H', off: !active, why, run: run('stay') },
    { label: t('insp.cancel'), icon: 'close', key: 'X', off: !ordered, why: t('insp.cancel.none'), run: run('cancel') },
    { label: t('auto.title'), check: u.auto, run: () => sim.setAuto(u.id, !u.auto) },
    'sep',
    { label: t('order.food'), icon: 'food', off: !active, why, run: run('food') },
    { label: t('order.search'), icon: 'search', off: !active, why, run: run('search') },
    { label: t('order.rescue'), icon: 'rescue', off: !active, why, run: run('rescue') },
    { label: t('order.rest'), icon: 'rest', off: !active, why, run: run('rest') },
    'sep',
    { label: t('cm.center'), icon: 'locate', run: () => selectUnit(u.id, true) }
  ])
}
function buildingMenu(st, x, y) {
  const u = selectedUnit(), who = nameOf(u)
  const def = buildingDef(st.kind)
  const items = [{ label: t('cm.details'), icon: 'info', run: () => { uiState.selectedBuildingId = st.id } },
    { label: t('bi.move'), icon: 'move', run: () => buildingOp('move', st.id) }]
  if (!st.built) items.push({ label: t('bi.cancel'), icon: 'close', key: t('kbd.del'), run: () => removeBuilding(st.id) })
  else if (st.removing) items.push({ label: t('bi.keep'), icon: 'check', key: t('kbd.del'), run: () => removeBuilding(st.id) })
  else items.push({ label: t('bi.down'), icon: 'dismantle', key: t('kbd.del'), run: () => removeBuilding(st.id) })
  if (u && (!st.built || st.removing)) items.push('sep', { label: t(st.built ? 'bi.downNow' : 'bi.buildNow', { who }), icon: st.built ? 'dismantle' : 'build', run: () => buildingOp('work', st.id) })
  if (u && st.built && def.cook) items.push('sep', { label: t('cm.cook', { who }), icon: 'kitchen', run: () => buildingOp('cook', st.id) })
  ui.openContext(x, y, t('b.' + st.kind), items)
}
function contextAt(sx, sy) {
  const hit = updateHover(sx, sy)
  const wp = uiState.pointerWorld
  const s = sim.state
  if (!wp || s.phase === 'choose-base') return
  if (hit?.kind === 'unit') { selectUnit(hit.entity.id); uiState.selectedBuildingId = null; return personMenu(hit.entity, sx, sy) }
  if (hit?.kind === 'building') return buildingMenu(hit.entity, sx, sy)
  const u = selectedUnit(), who = nameOf(u)
  const active = s.phase === 'active'
  const off = !u || !active, why = !u ? t('cm.noOne') : t('reason.notYet')
  const send = fn => () => sound.ui(fn(u.id) === false ? 'deny' : 'confirm')
  if (hit?.kind === 'item') {
    const it = hit.entity
    return ui.openContext(sx, sy, t('item.' + it.kind), [{ label: t('cm.bring', { who }), icon: it.food ? 'food' : 'carry', off, why, run: send(id => sim.commandScavenge(id, it.index)) }])
  }
  if (hit?.kind === 'survivor') return ui.openContext(sx, sy, t('tip.survivor', { name: hit.entity.name }), [{ label: t('cm.rescue', { who }), icon: 'rescue', off, why, run: send(id => sim.commandRescue(id, hit.entity.index)) }])
  if (hit?.kind === 'creature') return ui.openContext(sx, sy, t('tip.creature'), [{ label: t('cm.fight', { who }), icon: 'defend', off, why, run: send(id => sim.commandDefend(id, hit.entity.id)) }])
  ui.openContext(sx, sy, t('cm.ground'), [
    { label: t('cm.goStay', { who }), icon: 'pin', off, why, run: send(id => sim.commandMove(id, wp.x, wp.z)) },
    { label: t('cm.build'), icon: 'build', key: 'B', off: !active, why: t('reason.notYet'), run: () => toggleBuildMenu(true) },
    'sep',
    { label: t('cm.center'), icon: 'locate', run: () => cam.focus(wp.x, wp.z, cam.getState().span, true) }
  ])
}

// ---- Keyboard ----------------------------------------------------------------------------------
addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (e.code === 'Escape') {
    if (ui.isMenuOpen()) closeMenu()
    else if (ui.isContextOpen()) ui.closeContext()
    else if (ui.isRolePickerOpen()) ui.closeRolePicker()
    else if (uiState.help || uiState.camp) closeSheets()
    else if (uiState.placing || uiState.tool) stopPlacing()
    else if (uiState.buildMenu) toggleBuildMenu(false)
    else if (uiState.selectedBuildingId != null) uiState.selectedBuildingId = null
    else if (uiState.selectedUnitId != null) uiState.selectedUnitId = null
    else openMenu()
    return
  }
  if (!playing) return
  const active = sim.state.phase === 'active'
  if (e.key === '?' || (e.code === 'Slash' && e.shiftKey)) { const open = !uiState.help; closeSheets(); uiState.help = open; return }
  if (e.code === 'KeyR' && uiState.placing) return rotatePlacing()
  if (e.code === 'KeyB' && active) { sound.ui('click'); return toggleBuildMenu() }
  if (e.code === 'KeyC' && active) { sound.ui('click'); const open = !uiState.camp; closeSheets(); uiState.camp = open; return }
  if (e.code === 'Space') { e.preventDefault(); sound.ui(sim.state.paused ? 'resume' : 'pause'); sim.togglePause() }
  else if (e.code === 'Digit1') sim.setSpeed(1)
  else if (e.code === 'Digit2') sim.setSpeed(2)
  else if (e.code === 'Digit3') sim.setSpeed(4)
  else if (e.code === 'KeyH' && active) order('stay')
  else if (e.code === 'KeyX' && active) order('cancel')
  else if ((e.code === 'Delete' || e.code === 'Backspace') && uiState.selectedBuildingId != null) removeBuilding(uiState.selectedBuildingId)
  else if (e.code === 'Home') backToSquad()
  else if (e.code === 'KeyM') cam.overview()
  else if (e.code === 'Tab') {
    e.preventDefault()
    const squad = sim.state.squad
    const i = squad.findIndex(u => u.id === uiState.selectedUnitId)
    selectUnit(squad[(i + (e.shiftKey ? squad.length - 1 : 1)) % squad.length].id, true)
    uiState.selectedBuildingId = null
    sound.ui('select')
  }
})
for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => sound.unlock(), { once: true, capture: true })

// ---- Frame loop --------------------------------------------------------------------------------
const roomAt = (x, z) => world.rooms[sim.nav.roomAt(x, z)]
const surfaceOf = kind => kind === 'pool' ? 'wet' : kind === 'common' || kind === 'chamber' || kind === 'office' ? 'carpet' : 'hard'
function soundScene() {
  const s = sim.state, c = cam.getState()
  const room = roomAt(c.x, c.z)
  return {
    listener: { x: c.x, z: c.z, span: c.span }, paused: s.paused, speed: s.speed, inMenu: !playing,
    units: s.squad.map(u => {
      const r = world.rooms[u.room] ?? roomAt(u.x, u.z)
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
  uiState.far = cam.getState().span > 46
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
window.backpunk = { sim, cam, gfx, sound, ui, uiState, settings, selectUnit, updateHover, command, saveGame, openMenu, closeMenu, newGame, continueGame,
  toggleBuildMenu, startPlacing, stopPlacing, toggleRemoveTool, buildingOp, contextAt, personMenu, isPlaying: () => playing, loadMetrics }
