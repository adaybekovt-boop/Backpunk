import * as THREE from 'three'
import { buildScene } from '../scene.js'
import { atmosphere, quality } from '../atmosphere.js'
import { env, MAX_PEEK } from '../render/lighting.js'
import { ANIMATIONS, VIEW, CAMP_RADIUS } from './config.js'
import { createPlaceholderAssets } from './assets.js'
import { itemPieces } from '../visuals/items.js'
import { ring, rect, pathDots, createBaseSiteMarker } from '../visuals/markers.js'

// Draws the simulation with the tilted game camera: walls cut to VIEW.WALL_CUT_HEIGHT, anything
// between the camera and a person dithered away, unexplored rooms dimmed by a fog-of-war map.
export function createGameRenderer(world, sim, camCtrl, { canvas, assets = createPlaceholderAssets(), settings = {} } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' })
  let pixelRatio = Math.min(settings.pixelRatio ?? 2, devicePixelRatio)
  renderer.setPixelRatio(pixelRatio)
  renderer.setSize(innerWidth, innerHeight)
  renderer.info.autoReset = false
  if (!canvas) document.body.append(renderer.domElement)

  env.wallCut.value = VIEW.WALL_CUT_HEIGHT
  // Haze and vignette strength at play zoom; both fade out toward the whole-map view.
  const look = { haze: 0.95, grade: 0.55 }
  quality.tint.setRGB(0.8, 1.0, 0.6)
  quality.saturation = 0.95
  quality.exposure = 1.3
  const { scene, fixtures, mounted, cullables: sceneCullables = [] } = buildScene(world, {
    renderer, includeItems: false, includeMarkers: false, lampHeight: VIEW.WALL_CUT_HEIGHT - 0.3,
    lampYaw: THREE.MathUtils.degToRad(VIEW.YAW_DEG)
  })
  const renderPass = atmosphere(renderer, scene, camCtrl.camera, mounted)

  // Fog of war: capped to 2048 px on the long edge so huge maps stay compact in memory.
  const frame = env.bakeFrame.value
  const fogK = Math.min(2, 2048 / Math.max(frame.z, frame.w))
  const fogW = Math.ceil(frame.z * fogK), fogH = Math.ceil(frame.w * fogK)
  const fogData = new Uint8Array(fogW * fogH)
  const fogTex = new THREE.DataTexture(fogData, fogW, fogH, THREE.RedFormat)
  fogTex.magFilter = fogTex.minFilter = THREE.LinearFilter
  fogTex.unpackAlignment = 1
  env.exploredMap.value = fogTex
  const roomSeen = new Float32Array(world.rooms.length)
  const fadingRooms = new Set()
  let seenCount = 0
  function paintRoom(r, v) {
    const i0 = Math.max(0, Math.round((r.x - frame.x) * fogK)), i1 = Math.min(fogW, Math.round((r.x + r.w - frame.x) * fogK))
    const j0 = Math.max(0, Math.round((r.z - frame.y) * fogK)), j1 = Math.min(fogH, Math.round((r.z + r.d - frame.y) * fogK))
    const byte = Math.round(v * 255)
    for (let j = j0; j < j1; j++) fogData.fill(byte, j * fogW + i0, j * fogW + i1)
  }
  for (const r of world.rooms) {
    const v = sim.state.exploredRooms.has(r.id) ? 1 : 0
    roomSeen[r.id] = v
    if (v) { paintRoom(r, v); seenCount++ }
  }
  fogTex.needsUpdate = true

  const itemLayer = new THREE.Group()
  const markerLayer = new THREE.Group()
  const actorLayer = new THREE.Group()
  const pathLayer = new THREE.Group()
  const cursorLayer = new THREE.Group()
  scene.add(itemLayer, markerLayer, pathLayer, actorLayer, cursorLayer)

  // World items: spatially chunked 24 m instanced meshes (cuts thousands of draw calls to ~20-60)
  // with per-item instance handles so only items whose visibility changes touch the GPU buffer.
  const ITEM_TILE = 24
  const itemGroups = new Map() // pieceKey -> Map(tileKey -> { piece, entries, x0, z0, x1, z1 })
  const itemKinds = new Set(sim.state.items.map(it => it.kind))
  const piecesByKind = new Map()
  for (const k of itemKinds) piecesByKind.set(k, itemPieces(k))
  const itemRefs = sim.state.items.map(() => [])
  const itemVisible = new Uint8Array(sim.state.items.length)
  const tmpM = new THREE.Matrix4(), tmpT = new THREE.Matrix4(), zeroM = new THREE.Matrix4().makeScale(0, 0, 0)
  for (let idx = 0; idx < sim.state.items.length; idx++) {
    const it = sim.state.items[idx]
    const vis = it.status === 'world' || it.status === 'reserved'
    itemVisible[idx] = vis ? 1 : 0
    tmpT.makeRotationY((it.turn ?? 0) * Math.PI / 2)
    tmpT.premultiply(new THREE.Matrix4().makeTranslation(it.x, 0, it.z))
    const sc = it.scale ?? 1
    tmpT.multiply(new THREE.Matrix4().makeScale(sc, sc, sc))
    const tk = Math.floor(it.x / ITEM_TILE) + ',' + Math.floor(it.z / ITEM_TILE)
    const hr = Math.max(it.w ?? 1, it.d ?? 1) * 0.75 + 0.5
    for (const [pi, p] of piecesByKind.get(it.kind).entries()) {
      const key = it.kind + '#' + pi
      let byTile = itemGroups.get(key)
      if (!byTile) itemGroups.set(key, byTile = new Map())
      let bucket = byTile.get(tk)
      if (!bucket) byTile.set(tk, bucket = { piece: p, entries: [], x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity })
      if (it.x - hr < bucket.x0) bucket.x0 = it.x - hr
      if (it.x + hr > bucket.x1) bucket.x1 = it.x + hr
      if (it.z - hr < bucket.z0) bucket.z0 = it.z - hr
      if (it.z + hr > bucket.z1) bucket.z1 = it.z + hr
      bucket.entries.push({ idx, matrix: tmpM.copy(tmpT).multiply(p.matrix).clone(), vis })
    }
  }
  const itemCullables = []
  for (const byTile of itemGroups.values()) {
    for (const bucket of byTile.values()) {
      const mesh = new THREE.InstancedMesh(bucket.piece.geometry, bucket.piece.material, bucket.entries.length)
      bucket.entries.forEach((e, i) => {
        mesh.setMatrixAt(i, e.vis ? e.matrix : zeroM)
        itemRefs[e.idx].push({ mesh, i, matrix: e.matrix })
      })
      mesh.userData.tile = { x0: bucket.x0, z0: bucket.z0, x1: bucket.x1, z1: bucket.z1 }
      mesh.computeBoundingSphere()
      itemLayer.add(mesh)
      itemCullables.push(mesh)
    }
  }
  const cullables = [...sceneCullables, ...itemCullables]

  const baseSiteMarkers = world.bases.map((site, i) => {
    const m = createBaseSiteMarker(site, i)
    markerLayer.add(m.root)
    return m
  })

  const survivorVisuals = sim.state.survivors.map(sv => {
    const v = assets.createSurvivor(sv)
    v.root.position.set(sv.x, 0, sv.z)
    actorLayer.add(v.root)
    return v
  })

  const unitVisuals = new Map()
  const unitRings = new Map()
  const pathLines = new Map()
  const structureVisuals = new Map()
  const creatureVisuals = new Map()

  const flagVisual = assets.createFlag()
  flagVisual.root.visible = false
  actorLayer.add(flagVisual.root)

  const campfireVisual = assets.createCampfire()
  campfireVisual.root.visible = false
  actorLayer.add(campfireVisual.root)

  // Placement: the building on the cursor, its footprint, and how far from the fire it may go.
  const ghosts = new Map()
  const ghostRect = rect()
  ghostRect.visible = false
  const campRing = ring({ color: '#8ad4ff', radius: CAMP_RADIUS, width: 0.12, opacity: 0.55, dashes: 48, spin: 0.02 })
  campRing.visible = false
  const buildingRing = ring({ color: '#8ad4ff', radius: 1, width: 0.09, opacity: 0.95 })
  buildingRing.visible = false

  const cursorRing = ring({ color: '#ffe27a', radius: 0.42, width: 0.06, opacity: 0.75 })
  cursorRing.visible = false
  const hoverRing = ring({ color: '#9df5b4', radius: 1, width: 0.09, opacity: 0.95, dashes: 10, spin: 0.25 })
  hoverRing.visible = false
  const goalRing = ring({ color: '#ffe27a', radius: 0.34, width: 0.07, opacity: 0.85, fill: 0.2 })
  goalRing.visible = false
  cursorLayer.add(cursorRing, hoverRing, goalRing, ghostRect, campRing, buildingRing)

  function ensureUnitVisual(unit) {
    let v = unitVisuals.get(unit.id)
    if (!v) {
      v = assets.createUnit({ id: unit.id, name: unit.name, suitColor: unit.suitColor })
      v.setSelected(false)
      actorLayer.add(v.root)
      unitVisuals.set(unit.id, v)
      const r = ring({ color: '#ffe27a', radius: 0.62, width: 0.085, opacity: 0.95 })
      cursorLayer.add(r)
      unitRings.set(unit.id, r)
    }
    return v
  }

  function updatePath(unit, isSelected) {
    let line = pathLines.get(unit.id)
    if (!unit.path || unit.path.length === 0) {
      if (line) line.points.visible = false
      return null
    }
    if (!line) {
      line = pathDots()
      pathLayer.add(line.points)
      pathLines.set(unit.id, line)
    }
    line.update([{ x: unit.x, z: unit.z }, ...unit.path], isSelected, pixelRatio)
    return unit.path.at(-1)
  }

  function ghostFor(kind) {
    let g = ghosts.get(kind)
    if (!g) {
      g = assets.createStructure(kind, { ghost: true })
      g.setProgress(1, true, 0)
      actorLayer.add(g.root)
      ghosts.set(kind, g)
    }
    return g
  }

  const peek = env.peek.value
  let peekCount = 0
  const addPeek = (x, y, z, r) => { if (peekCount < MAX_PEEK) peek[peekCount++].set(x, y, z, r) }

  const stats = { fps: 0, frameMs: 0, calls: 0, triangles: 0, totalTiles: cullables.length, visibleTiles: cullables.length, itemTiles: itemCullables.length }
  let fpsFrames = 0, fpsTime = 0
  let animTime = 0
  let lastCullKey = ''
  const viewBounds = { x0: -Infinity, z0: -Infinity, x1: Infinity, z1: Infinity }

  const frustum = new THREE.Frustum()
  const projScreen = new THREE.Matrix4()
  const tileBox = new THREE.Box3()
  const tileMin = new THREE.Vector3()
  const tileMax = new THREE.Vector3()

  function updateCulling(view) {
    const key = `${view.x.toFixed(1)}|${view.z.toFixed(1)}|${view.span.toFixed(1)}|${view.angle.toFixed(3)}|${innerWidth}x${innerHeight}`
    if (key === lastCullKey) return
    lastCullKey = key
    const cam = camCtrl.camera
    cam.updateMatrixWorld()
    projScreen.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    frustum.setFromProjectionMatrix(projScreen)
    const corners = [
      camCtrl.screenToWorld(0, 0),
      camCtrl.screenToWorld(innerWidth, 0),
      camCtrl.screenToWorld(0, innerHeight),
      camCtrl.screenToWorld(innerWidth, innerHeight)
    ]
    const margin = Math.max(8, view.span * 0.14)
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
    for (const c of corners) {
      if (c.x < x0) x0 = c.x
      if (c.x > x1) x1 = c.x
      if (c.z < z0) z0 = c.z
      if (c.z > z1) z1 = c.z
    }
    x0 -= margin; z0 -= margin; x1 += margin; z1 += margin
    viewBounds.x0 = x0; viewBounds.z0 = z0; viewBounds.x1 = x1; viewBounds.z1 = z1
    let vis = 0
    for (let i = 0; i < cullables.length; i++) {
      const m = cullables[i]
      const t = m.userData.tile
      tileMin.set(t.x0, -0.5, t.z0)
      tileMax.set(t.x1, 4.2, t.z1)
      tileBox.set(tileMin, tileMax)
      const show = frustum.intersectsBox(tileBox)
      if (m.visible !== show) m.visible = show
      if (show) vis++
    }
    stats.visibleTiles = vis
  }

  function syncAndRender(realDt, uiState) {
    const s = sim.state
    animTime += realDt
    const actorTime = s.elapsedSeconds
    const view = camCtrl.getState()
    const tilted = view.angle > 0.2
    peekCount = 0

    updateCulling(view)
    // In the far top-down map overview, individual chairs are ~1 px wide; hide itemLayer for crisp speed.
    itemLayer.visible = view.span <= VIEW.PLAY_MAX_SPAN * 1.15

    const choosing = s.phase === 'choose-base'
    baseSiteMarkers.forEach((m, i) => {
      m.root.visible = choosing
      if (choosing) m.setHighlighted(uiState.hoverBaseIndex === i, animTime)
    })

    if (s.base) {
      const b = s.base
      const showFlag = b.flagPlanted || b.flagProgress > 0
      flagVisual.root.visible = showFlag
      flagVisual.root.position.set(b.flagX, 0, b.flagZ)
      if (showFlag) flagVisual.setAnimation(b.flagPlanted ? ANIMATIONS.IDLE : ANIMATIONS.PLANT_FLAG, actorTime, b.flagProgress)
      campfireVisual.root.visible = true
      campfireVisual.root.position.set(b.fireX, 0, b.fireZ)
      campfireVisual.setLit(b.campfireLit, actorTime)
    }

    const g = uiState.placing && !uiState.overUI ? uiState.ghost : null
    for (const [kind, v] of ghosts) v.root.visible = Boolean(g && g.kind === kind)
    ghostRect.visible = Boolean(g)
    campRing.visible = Boolean(uiState.placing && s.base)
    if (campRing.visible) { campRing.position.set(s.base.fireX, 0.04, s.base.fireZ); campRing.material.uniforms.time.value = animTime }
    if (g) {
      const v = ghostFor(g.kind)
      v.root.visible = true
      v.root.position.set(g.x, 0, g.z)
      v.root.rotation.y = -g.turn * Math.PI / 2
      v.setProgress(1, true, actorTime)
      const f = sim.footprint(g.kind, g.turn)
      ghostRect.position.set(g.x, 0.045, g.z)
      ghostRect.userData.setSize(f.w, f.d)
      ghostRect.userData.setColor(g.ok ? '#9df5b4' : '#ff6659')
      ghostRect.material.uniforms.time.value = animTime
      addPeek(g.x, 0.9, g.z, VIEW.PEEK_RADIUS)
    }

    // Update instanced item visibility only for items whose status changed.
    for (let i = 0; i < s.items.length; i++) {
      const it = s.items[i]
      const vis = (it.status === 'world' || it.status === 'reserved') ? 1 : 0
      if (itemVisible[i] === vis) continue
      itemVisible[i] = vis
      for (const ref of itemRefs[i]) {
        ref.mesh.setMatrixAt(ref.i, vis ? ref.matrix : zeroM)
        ref.mesh.instanceMatrix.needsUpdate = true
      }
    }

    s.survivors.forEach((sv, idx) => {
      const vis = survivorVisuals[idx]
      const inView = sv.x >= viewBounds.x0 && sv.x <= viewBounds.x1 && sv.z >= viewBounds.z0 && sv.z <= viewBounds.z1
      vis.root.visible = sv.status !== 'rescued' && inView
      if (vis.root.visible) {
        vis.setAnimation(ANIMATIONS.IDLE, animTime + idx * 1.7)
        if (s.exploredRooms.has(sv.room)) addPeek(sv.x, 0.6, sv.z, VIEW.PEEK_RADIUS * 0.85)
      }
    })

    let goal = null
    for (const unit of s.squad) {
      const v = ensureUnitVisual(unit)
      const selected = uiState.selectedUnitId === unit.id
      v.root.position.set(unit.x, 0, unit.z)
      v.root.rotation.y = unit.facing
      v.setAnimation(unit.animation, actorTime, unit)
      v.setCarryItem(unit.carryItem)
      const r = unitRings.get(unit.id)
      r.visible = selected
      if (selected) {
        r.position.set(unit.x, 0.035, unit.z)
        r.userData.setRadius(0.62 + 0.03 * Math.sin(animTime * 3))
      }
      const end = updatePath(unit, selected)
      if (selected && end) goal = end
    }
    // Selected person first, so they always get a peek hole.
    const sel = s.squad.find(u => u.id === uiState.selectedUnitId)
    if (sel) addPeek(sel.x, 0.95, sel.z, VIEW.PEEK_RADIUS)
    for (const unit of s.squad) if (unit !== sel) addPeek(unit.x, 0.95, unit.z, VIEW.PEEK_RADIUS)
    goalRing.visible = Boolean(goal)
    if (goal) goalRing.position.set(goal.x, 0.04, goal.z)

    const liveStructIds = new Set()
    for (const st of s.structures) {
      liveStructIds.add(st.id)
      let v = structureVisuals.get(st.id)
      if (!v) {
        v = assets.createStructure(st.kind)
        v.root.position.set(st.x, 0, st.z)
        v.root.rotation.y = -(st.turn ?? 0) * Math.PI / 2
        actorLayer.add(v.root)
        structureVisuals.set(st.id, v)
      }
      v.setProgress(st.progress, st.built && !(st.removing && st.progress < 1), actorTime, st.cooking === true)
    }
    for (const [id, v] of structureVisuals.entries()) {
      if (!liveStructIds.has(id)) { actorLayer.remove(v.root); v.dispose?.(); structureVisuals.delete(id) }
    }
    const bsel = uiState.selectedBuildingId != null ? s.structures.find(x => x.id === uiState.selectedBuildingId) : null
    buildingRing.visible = Boolean(bsel)
    if (bsel) {
      const f = sim.footprint(bsel.kind, bsel.turn)
      buildingRing.position.set(bsel.x, 0.04, bsel.z)
      buildingRing.userData.setRadius(Math.max(f.w, f.d) * 0.62 + 0.04 * Math.sin(animTime * 3))
    }

    const liveCreatureIds = new Set()
    for (const c of s.creatures) {
      liveCreatureIds.add(c.id)
      let v = creatureVisuals.get(c.id)
      if (!v) {
        v = assets.createCreature(c)
        actorLayer.add(v.root)
        creatureVisuals.set(c.id, v)
      }
      v.root.position.set(c.x, 0, c.z)
      v.root.rotation.y = c.facing
      v.setAnimation(c.animation, actorTime)
      addPeek(c.x, 1.3, c.z, VIEW.PEEK_RADIUS * 1.25)
    }
    for (const [id, v] of creatureVisuals.entries()) {
      if (!liveCreatureIds.has(id)) { actorLayer.remove(v.root); creatureVisuals.delete(id) }
    }

    // Fog of war: only process newly explored or actively fading rooms.
    if (s.exploredRooms.size !== seenCount) {
      for (const id of s.exploredRooms) {
        if (roomSeen[id] < 1) fadingRooms.add(id)
      }
      seenCount = s.exploredRooms.size
    }
    if (fadingRooms.size) {
      let fogDirty = false
      const step = Math.min(1, realDt * 3.5)
      for (const id of fadingRooms) {
        roomSeen[id] += (1 - roomSeen[id]) * step
        if (1 - roomSeen[id] < 0.02) { roomSeen[id] = 1; fadingRooms.delete(id) }
        paintRoom(world.rooms[id], roomSeen[id])
        fogDirty = true
      }
      if (fogDirty) fogTex.needsUpdate = true
    }

    // Cursor feedback
    hoverRing.material.uniforms.time.value = animTime
    if (uiState.pointerWorld && !uiState.overUI) {
      cursorRing.visible = !uiState.hoverEntity && !uiState.placing && !(choosing && uiState.hoverBaseIndex !== null)
      cursorRing.position.set(uiState.pointerWorld.x, 0.035, uiState.pointerWorld.z)
      if (tilted) addPeek(uiState.pointerWorld.x, 0.5, uiState.pointerWorld.z, 0.9)
    } else cursorRing.visible = false
    if (uiState.hoverEntity && !uiState.overUI) {
      hoverRing.visible = true
      hoverRing.position.set(uiState.hoverEntity.x, 0.04, uiState.hoverEntity.z)
      hoverRing.userData.setRadius(uiState.hoverEntity.radius ?? 1)
      hoverRing.userData.setColor(uiState.hoverEntity.color ?? '#9df5b4')
    } else hoverRing.visible = false

    env.peekN.value = tilted ? peekCount : 0

    // Mood: close views are hazy and graded; the far map view is clear.
    const close = 1 - THREE.MathUtils.smoothstep(view.span, VIEW.PLAY_MAX_SPAN * 0.75, VIEW.PLAY_MAX_SPAN * 1.5)
    renderer.info.reset()
    renderPass(view.x, view.z, view.span, view.angle, view.yaw, { closeup: close, haze: look.haze * close, grade: look.grade * close + 0.08 })
    stats.calls = renderer.info.render.calls
    stats.triangles = renderer.info.render.triangles
    fpsFrames++; fpsTime += realDt
    if (fpsTime >= 0.5) { stats.fps = fpsFrames / fpsTime; stats.frameMs = fpsTime / fpsFrames * 1000; fpsFrames = 0; fpsTime = 0 }
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight)
    lastCullKey = ''
    camCtrl.apply()
  }
  addEventListener('resize', resize)

  // Graphics settings: {pixelRatio: 1..2, bloom: bool, grain: bool, samples: 0|2|4}
  function applySettings(next) {
    if (next.pixelRatio !== undefined) {
      pixelRatio = Math.min(next.pixelRatio, devicePixelRatio)
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(innerWidth, innerHeight)
    }
    // Four samples per pixel smooth edges at pixel ratio 1; on a Retina-density target two are
    // indistinguishable and halve the memory traffic of the scene pass.
    quality.samples = pixelRatio >= 1.75 ? 2 : 4
    if (next.bloom !== undefined) quality.bloom = next.bloom ? 0.5 : 0
    if (next.grain !== undefined) quality.grain = next.grain ? 0.016 : 0
  }
  applySettings(settings)

  return { renderer, scene, fixtures, syncAndRender, applySettings, stats, unitVisuals, env, quality, look }
}
