import * as THREE from 'three'
import { VIEW } from './config.js'

// Tilted perspective camera for the game. The viewing angle is VIEW.TILT_DEG (config.js).
// Trackpad: two-finger scroll pans, pinch zooms. Mouse: wheel zooms, right or middle drag pans.
// Zooming far out flattens the view into a top-down map.
export function createGameCamera(world, domElement) {
  const camera = new THREE.PerspectiveCamera(VIEW.FOV_DEG, 1, 1, 4000)

  const left = Math.min(...world.rooms.map(r => r.x))
  const right = Math.max(...world.rooms.map(r => r.x + r.w))
  const topZ = Math.min(...world.rooms.map(r => r.z))
  const bottom = Math.max(...world.rooms.map(r => r.z + r.d))

  const tilt0 = THREE.MathUtils.degToRad(VIEW.TILT_DEG)
  const yaw = THREE.MathUtils.degToRad(VIEW.YAW_DEG)
  const minSpan = VIEW.MIN_SPAN
  const getMaxSpan = () => Math.max(140, (right - left) * innerHeight / Math.max(1, innerWidth) * 1.25, (bottom - topZ) * 1.25)

  let x = world.start.x
  let z = world.start.z
  let span = VIEW.START_SPAN
  let targetX = x, targetZ = z, targetSpan = span
  let smoothing = false
  let follow = null // () => ({x, z}) | null

  const tiltAt = s => tilt0 * (1 - THREE.MathUtils.smoothstep(s, VIEW.PLAY_MAX_SPAN, VIEW.PLAY_MAX_SPAN * 1.7))
  const size = () => {
    const r = domElement.getBoundingClientRect()
    return { left: r.left, top: r.top, w: Math.max(1, r.width || innerWidth), h: Math.max(1, r.height || innerHeight) }
  }

  function clampPosition() {
    x = THREE.MathUtils.clamp(x, left - 8, right + 8)
    z = THREE.MathUtils.clamp(z, topZ - 8, bottom + 8)
  }

  function apply() {
    const { w, h } = size()
    const t = tiltAt(span)
    const s = Math.sin(yaw), c = Math.cos(yaw)
    const dist = span / (2 * Math.tan(THREE.MathUtils.degToRad(VIEW.FOV_DEG) / 2))
    camera.aspect = w / h
    camera.near = Math.max(0.5, dist * 0.2)
    camera.far = dist * 3 + 400
    camera.position.set(x + dist * Math.sin(t) * s, dist * Math.cos(t), z + dist * Math.sin(t) * c)
    camera.up.set(-s * Math.cos(t), Math.sin(t), -c * Math.cos(t))
    camera.lookAt(x, 0, z)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
  }

  const ray = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const v3 = new THREE.Vector3()

  // Floor point (y = 0) under a screen position.
  function screenToWorld(clientX, clientY) {
    const r = size()
    ndc.set((clientX - r.left) / r.w * 2 - 1, -((clientY - r.top) / r.h * 2 - 1))
    ray.setFromCamera(ndc, camera)
    const o = ray.ray.origin, d = ray.ray.direction
    const k = d.y < -1e-5 ? -o.y / d.y : 0
    return { x: o.x + d.x * k, z: o.z + d.z * k }
  }

  function worldToScreen(wx, wz, wy = 0) {
    const r = size()
    v3.set(wx, wy, wz).project(camera)
    return { x: r.left + (v3.x + 1) / 2 * r.w, y: r.top + (1 - v3.y) / 2 * r.h, visible: v3.z < 1 && Math.abs(v3.x) < 1.1 && Math.abs(v3.y) < 1.1 }
  }

  function focus(nx, nz, nextSpan = span, smooth = false) {
    const clampedSpan = THREE.MathUtils.clamp(nextSpan, minSpan, getMaxSpan())
    follow = null
    if (smooth) {
      targetX = nx; targetZ = nz; targetSpan = clampedSpan
      smoothing = true
    } else {
      x = nx; z = nz; span = clampedSpan
      clampPosition()
      smoothing = false
      apply()
    }
  }

  function zoomBy(factor, clientX, clientY) {
    smoothing = false
    const r = size()
    const cx = clientX ?? r.left + r.w / 2, cy = clientY ?? r.top + r.h / 2
    const before = screenToWorld(cx, cy)
    span = THREE.MathUtils.clamp(span * factor, minSpan, getMaxSpan())
    apply()
    const after = screenToWorld(cx, cy)
    x += before.x - after.x
    z += before.z - after.z
    clampPosition()
    apply()
  }

  function panByPixels(dx, dy) {
    smoothing = false
    follow = null
    const { h } = size()
    const scale = span / h
    const s = Math.sin(yaw), c = Math.cos(yaw)
    const fwd = dy * scale / Math.max(0.35, Math.cos(tiltAt(span)))
    const side = dx * scale
    // Screen right is (c, -s) on the floor, screen down is (s, c).
    x += side * c + fwd * s
    z += -side * s + fwd * c
    clampPosition()
    apply()
  }

  // Trackpad two-finger scroll pans; pinch (ctrlKey) zooms. A mouse wheel (large line steps) zooms.
  domElement.addEventListener('wheel', e => {
    e.preventDefault()
    const mouseWheel = e.deltaMode === 1 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 100 && Number.isInteger(e.deltaY))
    if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(e.deltaY * 0.008), e.clientX, e.clientY)
    else if (mouseWheel) zoomBy(Math.exp(Math.sign(e.deltaY) * 0.16), e.clientX, e.clientY)
    else panByPixels(e.deltaX, e.deltaY)
  }, { passive: false })

  let dragLast = null
  domElement.addEventListener('pointerdown', e => {
    if (e.button === 1 || e.button === 2) {
      dragLast = { x: e.clientX, y: e.clientY }
      domElement.setPointerCapture(e.pointerId)
    }
  })
  domElement.addEventListener('pointermove', e => {
    if (!dragLast) return
    panByPixels(dragLast.x - e.clientX, dragLast.y - e.clientY)
    dragLast = { x: e.clientX, y: e.clientY }
  })
  domElement.addEventListener('pointerup', () => { dragLast = null })
  domElement.addEventListener('pointercancel', () => { dragLast = null })
  domElement.addEventListener('contextmenu', e => e.preventDefault())

  const keys = new Set()
  let enabled = true
  addEventListener('keydown', e => {
    if (!enabled || (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName))) return
    keys.add(e.code)
    if (e.key === '+' || e.key === '=') zoomBy(0.82)
    if (e.key === '-' || e.key === '_') zoomBy(1.22)
  })
  addEventListener('keyup', e => keys.delete(e.code))
  addEventListener('blur', () => keys.clear())

  function update(dt) {
    const panStep = 520 * dt
    let kx = 0, kz = 0
    if (enabled) {
      if (keys.has('KeyW') || keys.has('ArrowUp')) kz -= panStep
      if (keys.has('KeyS') || keys.has('ArrowDown')) kz += panStep
      if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= panStep
      if (keys.has('KeyD') || keys.has('ArrowRight')) kx += panStep
    }
    if (kx || kz) panByPixels(kx, kz)

    if (follow) {
      const p = follow()
      if (p) { targetX = p.x; targetZ = p.z; smoothing = true } else follow = null
    }
    if (smoothing) {
      const k = 1 - Math.exp(-7 * dt)
      x += (targetX - x) * k
      z += (targetZ - z) * k
      span += (targetSpan - span) * k
      if (!follow && Math.hypot(targetX - x, targetZ - z) < 0.03 && Math.abs(targetSpan - span) < 0.03) {
        x = targetX; z = targetZ; span = targetSpan
        smoothing = false
      }
      clampPosition()
      apply()
    }
  }

  function frameStartAndNearestBase() {
    const b0 = world.bases[0]
    if (!b0) return focus(world.start.x, world.start.z, 30)
    const cx = (world.start.x + b0.x) / 2
    const cz = (world.start.z + b0.z) / 2
    const dist = Math.hypot(b0.x - world.start.x, b0.z - world.start.z)
    focus(cx, cz, Math.max(30, Math.min(64, dist * 1.5)))
  }

  function overview() {
    focus((left + right) / 2, (topZ + bottom) / 2, getMaxSpan(), true)
  }

  apply()

  return {
    camera,
    getState: () => ({ x, z, span, angle: tiltAt(span), yaw }),
    focus,
    // Keep the camera on a moving point until the player pans. getPoint returns {x, z} or null.
    followPoint(getPoint, nextSpan = span) { follow = getPoint; targetSpan = THREE.MathUtils.clamp(nextSpan, minSpan, getMaxSpan()); smoothing = true },
    zoomBy,
    panByPixels,
    screenToWorld,
    worldToScreen,
    update,
    apply,
    setEnabled(v) { enabled = v; if (!v) keys.clear() },
    frameStartAndNearestBase,
    overview
  }
}

// Old name, kept for scripts that import it.
export const createTopDownCamera = createGameCamera
