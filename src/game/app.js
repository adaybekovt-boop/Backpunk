import { generate } from '../generate.js'
import { createSimulation } from './sim.js'
import { createTopDownCamera } from './camera.js'
import { createGameRenderer } from './render.js'
import { createPlaceholderAssets } from './assets.js'
import { loadVisuals } from '../visuals/index.js'
import { createGameAssets } from '../visuals/game.js'
import { createUI } from './ui.js'
import { createSoundStub } from './sound.js'

const query = new URLSearchParams(location.search)
const seed = query.get('seed') || crypto.randomUUID().slice(0, 8)
const world = generate(seed)
document.title = `Backpunk · ${seed}`

const canvas = document.createElement('canvas')
document.body.append(canvas)

const sound = createSoundStub()
const sim = createSimulation(world, {
  onEvent: (type, payload) => sound.play(type, payload)
})

const cam = createTopDownCamera(world, canvas)
cam.frameStartAndNearestBase()

await loadVisuals()
const gfx = createGameRenderer(world, sim, cam, { canvas, assets: createGameAssets(createPlaceholderAssets()) })

const uiState = {
  selectedUnitId: sim.state.squad[0].id,
  pointerWorld: null,
  pointerScreen: null,
  hoverBaseIndex: null,
  hoverEntity: null,
  hoverSlotId: null,
  placingRecipe: null,
  tooltipText: ''
}

function findHoveredBase(wx, wz) {
  let bestIdx = null
  let bestDist = Infinity
  for (let i = 0; i < world.bases.length; i++) {
    const b = world.bases[i]
    const r = world.rooms[b.room]
    const inRoom = wx >= r.x && wx <= r.x + r.w && wz >= r.z && wz <= r.z + r.d
    const dist = Math.hypot(wx - b.x, wz - b.z)
    if ((inRoom || dist <= b.radius + 1.8) && dist < bestDist) {
      bestDist = dist
      bestIdx = i
    }
  }
  return bestIdx
}

function pickWorldTarget(wx, wz) {
  // Priority 1: squad member
  let bestUnit = null, bestUnitD = 1.15
  for (const u of sim.state.squad) {
    const d = Math.hypot(wx - u.x, wz - u.z)
    if (d < bestUnitD) { bestUnitD = d; bestUnit = u }
  }
  if (bestUnit) return { kind: 'unit', entity: bestUnit }

  // Priority 2: active creature
  for (const c of sim.state.creatures) {
    if (Math.hypot(wx - c.x, wz - c.z) < 1.35) return { kind: 'creature', entity: c }
  }

  // Priority 3: waiting survivor
  for (const sv of sim.state.survivors) {
    if (sv.status !== 'rescued' && Math.hypot(wx - sv.x, wz - sv.z) < 1.35) {
      return { kind: 'survivor', entity: sv }
    }
  }

  // Priority 4: world item
  let bestItem = null, bestItemD = Infinity
  for (const it of sim.state.items) {
    if (it.status !== 'world') continue
    const dx = Math.max(0, Math.abs(wx - it.x) - it.w / 2)
    const dz = Math.max(0, Math.abs(wz - it.z) - it.d / 2)
    const d = Math.hypot(dx, dz)
    if (d < 0.75 && d < bestItemD) { bestItemD = d; bestItem = it }
  }
  if (bestItem) return { kind: 'item', entity: bestItem }

  return null
}

function updateHover(clientX, clientY) {
  uiState.pointerScreen = { x: clientX, y: clientY }
  const wp = cam.screenToWorld(clientX, clientY)
  uiState.pointerWorld = wp
  uiState.hoverBaseIndex = null
  uiState.hoverEntity = null
  uiState.tooltipText = ''

  if (sim.state.phase === 'choose-base') {
    const idx = findHoveredBase(wp.x, wp.z)
    uiState.hoverBaseIndex = idx
    if (idx !== null) {
      const b = world.bases[idx]
      const areaKind = world.areas[world.rooms[b.room].area].kind
      const dist = Math.round(sim.nav.roomDistance(world.start.room, b.room))
      uiState.tooltipText = `Base Site #${idx + 1} (${areaKind}, ~${dist}m) — Click to establish camp`
    } else {
      uiState.tooltipText = 'Move cursor to a glowing Base Site to establish camp'
    }
    return
  }

  if (sim.state.phase === 'active') {
    const hit = pickWorldTarget(wp.x, wp.z)
    if (hit?.kind === 'unit') {
      uiState.hoverEntity = { x: hit.entity.x, z: hit.entity.z, radius: 0.9, color: '#fff3a8' }
      uiState.tooltipText = `${hit.entity.name} (${hit.entity.trait}) — Click to select`
    } else if (hit?.kind === 'creature') {
      uiState.hoverEntity = { x: hit.entity.x, z: hit.entity.z, radius: 1.1, color: '#ff6659' }
      uiState.tooltipText = 'Backrooms Creature — Click to send selected person to defend'
    } else if (hit?.kind === 'survivor') {
      uiState.hoverEntity = { x: hit.entity.x, z: hit.entity.z, radius: 1.15, color: '#6ef2b8' }
      uiState.tooltipText = `Survivor ${hit.entity.name} (${hit.entity.trait}) — Click to send rescue`
    } else if (hit?.kind === 'item') {
      const it = hit.entity
      uiState.hoverEntity = { x: it.x, z: it.z, radius: Math.max(0.75, Math.max(it.w, it.d) * 0.72), color: '#ffe078' }
      uiState.tooltipText = `${it.label} — Click to send selected person to scavenge`
    }
  }
}

canvas.addEventListener('pointermove', e => {
  updateHover(e.clientX, e.clientY)
})

canvas.addEventListener('pointerleave', () => {
  uiState.pointerWorld = null
  uiState.pointerScreen = null
  uiState.hoverBaseIndex = null
  uiState.hoverEntity = null
  uiState.tooltipText = ''
})

canvas.addEventListener('click', e => {
  if (e.button !== 0) return
  updateHover(e.clientX, e.clientY)
  const wp = uiState.pointerWorld
  if (!wp) return

  if (sim.state.phase === 'choose-base') {
    if (uiState.hoverBaseIndex !== null) {
      const site = world.bases[uiState.hoverBaseIndex]
      if (sim.selectBase(uiState.hoverBaseIndex)) {
        uiState.hoverBaseIndex = null
        uiState.tooltipText = ''
        cam.focus(site.x, site.z, 22, true)
      }
    }
    return
  }

  if (sim.state.phase !== 'active') return

  const hit = pickWorldTarget(wp.x, wp.z)
  if (hit?.kind === 'unit') {
    uiState.selectedUnitId = hit.entity.id
    return
  }

  const unitId = uiState.selectedUnitId || sim.state.squad[0]?.id
  if (!unitId) return

  if (hit?.kind === 'creature') {
    sim.commandDefend(unitId, hit.entity.id)
  } else if (hit?.kind === 'survivor') {
    sim.commandRescue(unitId, hit.entity.index)
  } else if (hit?.kind === 'item') {
    sim.commandScavenge(unitId, hit.entity.index)
  } else {
    sim.commandMove(unitId, wp.x, wp.z)
  }
})

const ui = createUI(sim, {
  onSelectUnit(unitId, center) {
    uiState.selectedUnitId = unitId
    if (center) {
      const u = sim.state.squad.find(x => x.id === unitId)
      if (u) cam.focus(u.x, u.z, 20, true)
    }
  },
  onCommand(cmd) {
    const unitId = uiState.selectedUnitId
    if (!unitId) return
    if (cmd === 'scavenge') sim.commandScavenge(unitId)
    else if (cmd === 'food') sim.commandFoodRun(unitId)
    else if (cmd === 'rescue') sim.commandRescue(unitId)
    else if (cmd === 'rest') sim.commandRest(unitId)
    else if (cmd === 'defend') sim.commandDefend(unitId)
  },
  onDismantle(stashedItemId) {
    sim.commandDismantle(stashedItemId, uiState.selectedUnitId)
  },
  onCraft(recipeKind) {
    sim.commandCraft(recipeKind, null, uiState.selectedUnitId)
  },
  onAction(act) {
    if (act === 'center-base') {
      if (sim.state.base) cam.focus(sim.state.base.x, sim.state.base.z, 22, true)
      else cam.frameStartAndNearestBase()
    } else if (act === 'zoom-in') {
      cam.zoomBy(0.76)
    } else if (act === 'zoom-out') {
      cam.zoomBy(1.32)
    } else if (act === 'overview') {
      cam.overview()
    } else if (act === 'new-seed') {
      location.assign('/')
    }
  }
})

// Keyboard shortcuts
addEventListener('keydown', e => {
  if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
  if (e.code === 'Space') { e.preventDefault(); sim.togglePause() }
  if (e.code === 'Digit1') sim.setSpeed(1)
  if (e.code === 'Digit2') sim.setSpeed(2)
  if (e.code === 'Digit3') sim.setSpeed(4)
  if (e.code === 'KeyH') {
    if (sim.state.base) cam.focus(sim.state.base.x, sim.state.base.z, 22, true)
    else cam.frameStartAndNearestBase()
  }
  if (e.code === 'Digit0') cam.overview()
  if (e.code === 'KeyN') location.assign('/')
})

// Main real-time loop
let lastFrame = performance.now()
function frame(now) {
  const realDt = Math.min(0.1, (now - lastFrame) / 1000)
  lastFrame = now
  sim.step(realDt)
  cam.update(realDt)
  gfx.syncAndRender(realDt, uiState)
  ui.update(uiState)
  requestAnimationFrame(frame)
}
requestAnimationFrame(frame)

// Expose clean handles for inspection, screenshots, and compatibility
window.complex = {
  world,
  focus: (x, z, span = 22) => cam.focus(x, z, span, false),
  home: () => cam.overview(),
  fixtures: gfx.fixtures
}
window.backpunk = {
  sim,
  cam,
  sound,
  uiState,
  selectUnit: (id) => { uiState.selectedUnitId = id },
  updateHover
}
