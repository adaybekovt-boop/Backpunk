import * as THREE from 'three'
import { buildScene } from '../scene.js'
import { atmosphere } from '../atmosphere.js'
import { ANIMATIONS, FOG_STUB } from './config.js'
import { createPlaceholderAssets } from './assets.js'

export function createGameRenderer(world, sim, camCtrl, { canvas, assets = createPlaceholderAssets() } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
  renderer.setPixelRatio(Math.min(2, devicePixelRatio))
  renderer.setSize(innerWidth, innerHeight)
  if (!canvas) document.body.append(renderer.domElement)

  const { scene, fixtures, mounted } = buildScene(world, { renderer, includeItems: false, includeMarkers: false })
  const renderPass = atmosphere(renderer, scene, camCtrl.camera, mounted)

  // Dynamic gameplay layers
  const itemLayer = new THREE.Group()
  const markerLayer = new THREE.Group()
  const actorLayer = new THREE.Group()
  const pathLayer = new THREE.Group()
  const fogLayer = new THREE.Group()
  const cursorLayer = new THREE.Group()
  scene.add(itemLayer, markerLayer, pathLayer, actorLayer, fogLayer, cursorLayer)

  // Individual items (can be picked up and removed from the floor)
  const itemVisuals = sim.state.items.map(item => {
    const v = assets.createItem(item)
    itemLayer.add(v.root)
    return v
  })

  // Base site markers (shown during choose-base phase)
  const baseSiteMarkers = world.bases.map(site => {
    const m = assets.createBaseSiteMarker(site)
    markerLayer.add(m.root)
    return m
  })

  // Survivor beacons
  const survivorVisuals = sim.state.survivors.map(sv => {
    const v = assets.createSurvivor(sv)
    v.root.position.set(sv.x, 0, sv.z)
    actorLayer.add(v.root)
    return v
  })

  // Squad visuals (keyed by unit.id so rescued newcomers spawn automatically)
  const unitVisuals = new Map()
  const pathLines = new Map()
  const structureVisuals = new Map()
  const creatureVisuals = new Map()

  // Base flag & campfire (placed once a base is selected)
  const flagVisual = assets.createFlag()
  flagVisual.root.visible = false
  actorLayer.add(flagVisual.root)

  const campfireVisual = assets.createCampfire()
  campfireVisual.root.visible = false
  actorLayer.add(campfireVisual.root)

  // Base perimeter build slots (subtle markers shown when placing craft)
  const slotMeshes = []

  // Cursor / selection ring
  const cursorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.65, 0.85, 32),
    new THREE.MeshBasicMaterial({ color: '#ffe57a', side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
  )
  cursorRing.rotation.x = -Math.PI / 2
  cursorRing.position.y = 0.08
  cursorRing.visible = false
  cursorLayer.add(cursorRing)

  const hoverTargetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.58, 0.76, 28),
    new THREE.MeshBasicMaterial({ color: '#7ef7a5', side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
  )
  hoverTargetRing.rotation.x = -Math.PI / 2
  hoverTargetRing.position.y = 0.09
  hoverTargetRing.visible = false
  cursorLayer.add(hoverTargetRing)

  // [STUB: Fog of War — per-room dim veil plane]
  const fogPlanes = world.rooms.map(r => {
    const mat = new THREE.MeshBasicMaterial({
      color: '#11100d',
      transparent: true,
      opacity: sim.state.exploredRooms.has(r.id) ? 0 : FOG_STUB.UNEXPLORED_OPACITY,
      depthWrite: false
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.d), mat)
    mesh.rotation.x = -Math.PI / 2
    mesh.position.set(r.x + r.w / 2, r.height + 0.14, r.z + r.d / 2)
    fogLayer.add(mesh)
    return { room: r.id, mesh, mat }
  })

  function ensureUnitVisual(unit) {
    let v = unitVisuals.get(unit.id)
    if (!v) {
      v = assets.createUnit({ id: unit.id, name: unit.name, suitColor: unit.suitColor })
      actorLayer.add(v.root)
      unitVisuals.set(unit.id, v)
    }
    return v
  }

  function updatePathLine(unit, isSelected) {
    let line = pathLines.get(unit.id)
    if (!unit.path || unit.path.length === 0) {
      if (line) line.visible = false
      return
    }
    const pts = [new THREE.Vector3(unit.x, 0.09, unit.z)]
    for (const wp of unit.path) pts.push(new THREE.Vector3(wp.x, 0.09, wp.z))
    if (!line) {
      const geo = new THREE.BufferGeometry().setFromPoints(pts)
      const mat = new THREE.LineBasicMaterial({ color: '#ffe57a', transparent: true, opacity: 0.72 })
      line = new THREE.Line(geo, mat)
      pathLayer.add(line)
      pathLines.set(unit.id, line)
    } else {
      line.geometry.dispose()
      line.geometry = new THREE.BufferGeometry().setFromPoints(pts)
    }
    line.material.color.set(isSelected ? '#fff29c' : '#d8b44c')
    line.material.opacity = isSelected ? 0.92 : 0.42
    line.visible = true
  }

  function ensureBaseSlots() {
    if (!sim.state.base || slotMeshes.length > 0) return
    for (const slot of sim.state.base.slots) {
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.62, 20),
        new THREE.MeshBasicMaterial({ color: '#7ce2ff', side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false })
      )
      mesh.rotation.x = -Math.PI / 2
      mesh.position.set(slot.x, 0.07, slot.z)
      mesh.visible = false
      markerLayer.add(mesh)
      slotMeshes.push({ slot, mesh })
    }
  }

  let animTime = 0

  function syncAndRender(realDt, uiState) {
    const simDt = sim.state.paused ? 0 : realDt * sim.state.speed
    animTime += simDt > 0 ? simDt : realDt * 0.25 // gentle UI/cursor breathing even when paused
    const actorTime = sim.state.elapsedSeconds

    // Base site markers
    const choosing = sim.state.phase === 'choose-base'
    baseSiteMarkers.forEach((m, i) => {
      m.root.visible = choosing
      if (choosing) {
        m.setHighlighted(uiState.hoverBaseIndex === i, animTime)
      }
    })

    // Flag & campfire
    if (sim.state.base) {
      ensureBaseSlots()
      const b = sim.state.base
      const showFlag = b.flagPlanted || b.flagProgress > 0
      flagVisual.root.visible = showFlag
      flagVisual.root.position.set(b.flagX, 0, b.flagZ)
      if (showFlag) {
        flagVisual.setAnimation(
          b.flagPlanted ? ANIMATIONS.IDLE : ANIMATIONS.PLANT_FLAG,
          actorTime,
          b.flagProgress
        )
      }

      campfireVisual.root.visible = true
      campfireVisual.root.position.set(b.fireX, 0, b.fireZ)
      campfireVisual.setLit(b.campfireLit, actorTime)
    }

    // Build slot highlights when user is placing a craft recipe
    for (const { slot, mesh } of slotMeshes) {
      mesh.visible = Boolean(uiState.placingRecipe && slot.occupiedBy === null)
      if (mesh.visible) {
        const focused = uiState.hoverSlotId === slot.id
        mesh.material.color.set(focused ? '#7ef7a5' : '#7ce2ff')
        mesh.scale.setScalar(focused ? 1.2 : 1)
      }
    }

    // Items visibility
    sim.state.items.forEach((it, idx) => {
      const vis = itemVisuals[idx]
      vis.root.visible = it.status === 'world' || it.status === 'reserved'
    })

    // Survivors visibility & animation
    sim.state.survivors.forEach((sv, idx) => {
      const vis = survivorVisuals[idx]
      vis.root.visible = sv.status !== 'rescued'
      if (vis.root.visible) vis.setAnimation(ANIMATIONS.IDLE, animTime + idx)
    })

    // Squad units
    for (const unit of sim.state.squad) {
      const v = ensureUnitVisual(unit)
      v.root.position.set(unit.x, 0, unit.z)
      v.root.rotation.y = unit.facing
      v.setAnimation(unit.animation, actorTime)
      v.setCarryItem(unit.carryItem)
      v.setSelected(uiState.selectedUnitId === unit.id)
      updatePathLine(unit, uiState.selectedUnitId === unit.id)
    }

    // Structures
    const liveStructIds = new Set()
    for (const s of sim.state.structures) {
      liveStructIds.add(s.id)
      let v = structureVisuals.get(s.id)
      if (!v) {
        v = assets.createStructure(s.kind)
        v.root.position.set(s.x, 0, s.z)
        actorLayer.add(v.root)
        structureVisuals.set(s.id, v)
      }
      v.setProgress(s.progress, s.built, actorTime)
    }
    for (const [id, v] of structureVisuals.entries()) {
      if (!liveStructIds.has(id)) {
        actorLayer.remove(v.root)
        structureVisuals.delete(id)
      }
    }

    // Creatures
    const liveCreatureIds = new Set()
    for (const c of sim.state.creatures) {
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
    }
    for (const [id, v] of creatureVisuals.entries()) {
      if (!liveCreatureIds.has(id)) {
        actorLayer.remove(v.root)
        creatureVisuals.delete(id)
      }
    }

    // Fog of war smooth fade
    for (const f of fogPlanes) {
      const targetOpacity = sim.state.exploredRooms.has(f.room) ? 0 : FOG_STUB.UNEXPLORED_OPACITY
      if (Math.abs(f.mat.opacity - targetOpacity) > 0.005) {
        f.mat.opacity += (targetOpacity - f.mat.opacity) * Math.min(1, realDt * 4.5)
      } else {
        f.mat.opacity = targetOpacity
      }
      f.mesh.visible = f.mat.opacity > 0.01
    }

    // Hover cursor feedback
    if (uiState.pointerWorld) {
      cursorRing.visible = true
      if (choosing && uiState.hoverBaseIndex !== null) {
        const site = world.bases[uiState.hoverBaseIndex]
        cursorRing.position.set(site.x, 0.08, site.z)
        cursorRing.scale.setScalar(site.radius / 0.75)
        cursorRing.material.color.set('#7ef7a5')
      } else {
        cursorRing.position.set(uiState.pointerWorld.x, 0.08, uiState.pointerWorld.z)
        cursorRing.scale.setScalar(choosing ? 1.4 : 0.75)
        cursorRing.material.color.set(choosing ? '#ffcf6b' : '#ffe57a')
      }
    } else {
      cursorRing.visible = false
    }

    if (uiState.hoverEntity) {
      hoverTargetRing.visible = true
      hoverTargetRing.position.set(uiState.hoverEntity.x, 0.09, uiState.hoverEntity.z)
      hoverTargetRing.scale.setScalar(uiState.hoverEntity.radius ?? 1)
      hoverTargetRing.material.color.set(uiState.hoverEntity.color ?? '#7ef7a5')
    } else {
      hoverTargetRing.visible = false
    }

    const { x, z, span } = camCtrl.getState()
    renderPass(x, z, span, 0, 0)
  }

  function resize() {
    renderer.setSize(innerWidth, innerHeight)
    camCtrl.apply()
  }

  addEventListener('resize', resize)

  return {
    renderer,
    scene,
    fixtures,
    syncAndRender
  }
}
