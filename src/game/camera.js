import * as THREE from 'three'

// Always-top-down orthographic camera with trackpad two-finger pan and pinch/button zoom.
export function createTopDownCamera(world, domElement) {
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000)

  const left = Math.min(...world.rooms.map(r => r.x))
  const right = Math.max(...world.rooms.map(r => r.x + r.w))
  const topZ = Math.min(...world.rooms.map(r => r.z))
  const bottom = Math.max(...world.rooms.map(r => r.z + r.d))

  const minSpan = 9
  const getMaxSpan = () => Math.max(120, (right - left) * innerHeight / Math.max(1, innerWidth) * 1.12, (bottom - topZ) * 1.12)

  let x = world.start.x
  let z = world.start.z
  let span = 44
  let targetX = x
  let targetZ = z
  let targetSpan = span
  let smoothing = false

  function clampPosition() {
    x = THREE.MathUtils.clamp(x, left - 12, right + 12)
    z = THREE.MathUtils.clamp(z, topZ - 12, bottom + 12)
  }

  function apply() {
    const aspect = innerWidth / Math.max(1, innerHeight)
    const w = span * aspect
    camera.left = -w / 2
    camera.right = w / 2
    camera.top = span / 2
    camera.bottom = -span / 2
    camera.position.set(x, 700, z)
    camera.up.set(0, 0, -1)
    camera.lookAt(x, 0, z)
    camera.updateProjectionMatrix()
  }

  function focus(nx, nz, nextSpan = span, smooth = false) {
    const clampedSpan = THREE.MathUtils.clamp(nextSpan, minSpan, getMaxSpan())
    if (smooth) {
      targetX = nx
      targetZ = nz
      targetSpan = clampedSpan
      smoothing = true
    } else {
      x = nx; z = nz; span = clampedSpan
      clampPosition()
      smoothing = false
      apply()
    }
  }

  function zoomBy(factor, clientX = innerWidth / 2, clientY = innerHeight / 2) {
    smoothing = false
    const next = THREE.MathUtils.clamp(span * factor, minSpan, getMaxSpan())
    const wxBefore = x + (clientX - innerWidth / 2) * span / Math.max(1, innerHeight)
    const wzBefore = z + (clientY - innerHeight / 2) * span / Math.max(1, innerHeight)
    span = next
    const wxAfter = x + (clientX - innerWidth / 2) * span / Math.max(1, innerHeight)
    const wzAfter = z + (clientY - innerHeight / 2) * span / Math.max(1, innerHeight)
    x += wxBefore - wxAfter
    z += wzBefore - wzAfter
    clampPosition()
    apply()
  }

  function panByPixels(dx, dy) {
    smoothing = false
    const scale = span / Math.max(1, innerHeight)
    x += dx * scale
    z += dy * scale
    clampPosition()
    apply()
  }

  function screenToWorld(clientX, clientY) {
    const rect = domElement.getBoundingClientRect()
    const px = clientX - rect.left
    const py = clientY - rect.top
    const scale = span / Math.max(1, rect.height)
    return {
      x: x + (px - rect.width / 2) * scale,
      z: z + (py - rect.height / 2) * scale
    }
  }

  function worldToScreen(wx, wz) {
    const rect = domElement.getBoundingClientRect()
    const scale = Math.max(1, rect.height) / span
    return {
      x: rect.left + rect.width / 2 + (wx - x) * scale,
      y: rect.top + rect.height / 2 + (wz - z) * scale
    }
  }

  // Trackpad two-finger scroll pans; pinch (ctrlKey) zooms.
  domElement.addEventListener('wheel', e => {
    e.preventDefault()
    if (e.ctrlKey || e.metaKey) {
      zoomBy(Math.exp(e.deltaY * 0.008), e.clientX, e.clientY)
    } else {
      panByPixels(e.deltaX, e.deltaY)
    }
  }, { passive: false })

  // Secondary mouse-drag fallback (right or middle mouse button) so left-click stays 100% for commands.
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

  // Smooth optional camera tween & keyboard panning
  const keys = new Set()
  addEventListener('keydown', e => {
    if (e.target && ['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return
    keys.add(e.code)
    if (e.key === '+' || e.key === '=') zoomBy(0.82)
    if (e.key === '-' || e.key === '_') zoomBy(1.22)
  })
  addEventListener('keyup', e => keys.delete(e.code))

  function update(dt) {
    const panStep = 260 * dt
    let kx = 0, kz = 0
    if (keys.has('KeyW') || keys.has('ArrowUp')) kz -= panStep
    if (keys.has('KeyS') || keys.has('ArrowDown')) kz += panStep
    if (keys.has('KeyA') || keys.has('ArrowLeft')) kx -= panStep
    if (keys.has('KeyD') || keys.has('ArrowRight')) kx += panStep
    if (kx || kz) panByPixels(kx, kz)

    if (smoothing) {
      const k = 1 - Math.exp(-8 * dt)
      x += (targetX - x) * k
      z += (targetZ - z) * k
      span += (targetSpan - span) * k
      if (Math.hypot(targetX - x, targetZ - z) < 0.05 && Math.abs(targetSpan - span) < 0.05) {
        x = targetX; z = targetZ; span = targetSpan
        smoothing = false
      }
      clampPosition()
      apply()
    }
  }

  function frameStartAndNearestBase() {
    const b0 = world.bases[0]
    if (!b0) return focus(world.start.x, world.start.z, 36)
    const cx = (world.start.x + b0.x) / 2
    const cz = (world.start.z + b0.z) / 2
    const dist = Math.hypot(b0.x - world.start.x, b0.z - world.start.z)
    focus(cx, cz, Math.max(36, Math.min(72, dist * 1.9)))
  }

  function overview() {
    focus((left + right) / 2, (topZ + bottom) / 2, getMaxSpan(), true)
  }

  apply()

  return {
    camera,
    getState: () => ({ x, z, span }),
    focus,
    zoomBy,
    panByPixels,
    screenToWorld,
    worldToScreen,
    update,
    apply,
    frameStartAndNearestBase,
    overview
  }
}
