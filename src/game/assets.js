import * as THREE from 'three'
import { model } from '../props.js'
import { ANIMATIONS } from './config.js'

/**
 * Visuals integration contract (agreed names with the visuals branch):
 *
 * Every animated actor exposes:
 *   - root: THREE.Object3D
 *   - setAnimation(name, time, progress?)
 *       where name is one of: 'idle' | 'run' | 'carry' | 'work' | 'plant-flag'
 *
 * Units additionally expose:
 *   - setCarryItem(item | null)
 *   - setSelected(selected: boolean)
 *
 * Campfire exposes:
 *   - root: THREE.Object3D
 *   - setLit(lit: boolean, time: number)
 *
 * Flag exposes:
 *   - root: THREE.Object3D
 *   - setAnimation(name: 'idle' | 'plant-flag', time: number, progress?: number)
 *
 * Items, structures, survivors, creatures expose:
 *   - root: THREE.Object3D
 */

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1)
const sharedMatCache = new Map()

function flatMat(color, opts = {}) {
  const key = color + JSON.stringify(opts)
  if (!sharedMatCache.has(key)) {
    sharedMatCache.set(key, new THREE.MeshBasicMaterial({ color, ...opts }))
  }
  return sharedMatCache.get(key)
}

function makeBox(w, h, d, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(UNIT_BOX, flatMat(color))
  m.scale.set(w, h, d)
  m.position.set(x, y, z)
  return m
}

// Merge procedural prop boxes from src/props.js into one BufferGeometry per item
// so items look authentic while staying individually removable & highlightable.
const itemMat = new THREE.MeshBasicMaterial({ vertexColors: true })

function buildItemMesh(item) {
  const positions = []
  const colors = []
  const indices = []
  const baseGeo = new THREE.BoxGeometry(1, 1, 1)
  const basePos = baseGeo.getAttribute('position')
  const baseNorm = baseGeo.getAttribute('normal')
  const baseIdx = baseGeo.getIndex()
  const mat4 = new THREE.Matrix4()
  const rot = new THREE.Euler()
  const q = new THREE.Quaternion()
  const pos = new THREE.Vector3()
  const scl = new THREE.Vector3()
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()
  const col = new THREE.Color()
  const normalMat = new THREE.Matrix3()

  let vertOffset = 0
  const localItem = { ...item, x: 0, z: 0 }

  model((x, y, z, w, h, d, color, angle = 0, lean = 0) => {
    pos.set(x, y + h / 2, z)
    scl.set(w, h, d)
    rot.set(0, angle, lean)
    q.setFromEuler(rot)
    mat4.compose(pos, q, scl)
    normalMat.getNormalMatrix(mat4)
    col.set(color)

    for (let i = 0; i < basePos.count; i++) {
      v.fromBufferAttribute(basePos, i).applyMatrix4(mat4)
      n.fromBufferAttribute(baseNorm, i).applyMatrix3(normalMat).normalize()
      const shade = 0.58 + 0.42 * Math.max(0, n.y) + 0.16 * Math.max(0, n.z)
      positions.push(v.x, v.y, v.z)
      colors.push(
        Math.min(1, col.r * shade),
        Math.min(1, col.g * shade),
        Math.min(1, col.b * shade)
      )
    }
    for (let i = 0; i < baseIdx.count; i++) {
      indices.push(baseIdx.getX(i) + vertOffset)
    }
    vertOffset += basePos.count
  }, localItem)

  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geo.setIndex(indices)
  const mesh = new THREE.Mesh(geo, itemMat)
  return mesh
}

export function createPlaceholderAssets() {
  function createUnit({ suitColor = '#e6be32' } = {}) {
    const root = new THREE.Group()

    // Soft ground shadow
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.46, 20),
      flatMat('#0d0b08', { transparent: true, opacity: 0.42, depthWrite: false })
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.025
    root.add(shadow)

    // Selection ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.54, 0.72, 28),
      new THREE.MeshBasicMaterial({ color: '#fff3a8', side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04
    ring.visible = false
    root.add(ring)

    // Animated body rig (hazmat yellow suit readable from straight above)
    const body = new THREE.Group()
    root.add(body)

    const torso = makeBox(0.54, 0.72, 0.38, suitColor, 0, 0.92, 0)
    const pack = makeBox(0.38, 0.48, 0.2, '#4a473a', 0, 0.96, -0.24)
    const hood = makeBox(0.46, 0.44, 0.46, '#f6d85a', 0, 1.5, 0.02)
    const visor = makeBox(0.34, 0.22, 0.12, '#1f2c33', 0, 1.52, 0.24)

    const leftArm = makeBox(0.18, 0.56, 0.18, suitColor, -0.36, 0.92, 0)
    const rightArm = makeBox(0.18, 0.56, 0.18, suitColor, 0.36, 0.92, 0)
    const leftLeg = makeBox(0.2, 0.52, 0.22, '#c79e22', -0.14, 0.28, 0)
    const rightLeg = makeBox(0.2, 0.52, 0.22, '#c79e22', 0.14, 0.28, 0)

    // Carried item bundle (visible during 'carry')
    const carryBundle = new THREE.Group()
    carryBundle.position.set(0, 1.08, 0.44)
    const bundleBox = makeBox(0.42, 0.36, 0.36, '#b87f47', 0, 0, 0)
    const bundleStrap = makeBox(0.45, 0.1, 0.39, '#4e4132', 0, 0, 0)
    carryBundle.add(bundleBox, bundleStrap)
    carryBundle.visible = false

    body.add(torso, pack, hood, visor, leftArm, rightArm, leftLeg, rightLeg, carryBundle)

    function setAnimation(name, time) {
      body.position.y = 0
      body.rotation.x = 0
      leftArm.rotation.x = 0
      rightArm.rotation.x = 0
      leftLeg.rotation.x = 0
      rightLeg.rotation.x = 0

      if (name === ANIMATIONS.IDLE) {
        body.position.y = Math.sin(time * 2.2) * 0.03
      } else if (name === ANIMATIONS.RUN) {
        const s = Math.sin(time * 11)
        body.position.y = Math.abs(s) * 0.09
        body.rotation.x = 0.12
        leftLeg.rotation.x = s * 0.65
        rightLeg.rotation.x = -s * 0.65
        leftArm.rotation.x = -s * 0.55
        rightArm.rotation.x = s * 0.55
      } else if (name === ANIMATIONS.CARRY) {
        const s = Math.sin(time * 8.5)
        body.position.y = Math.abs(s) * 0.06
        leftLeg.rotation.x = s * 0.45
        rightLeg.rotation.x = -s * 0.45
        leftArm.rotation.x = -0.95
        rightArm.rotation.x = -0.95
      } else if (name === ANIMATIONS.WORK) {
        const w = Math.sin(time * 9)
        body.rotation.x = 0.18 + w * 0.08
        leftArm.rotation.x = -0.8 + w * 0.45
        rightArm.rotation.x = -0.8 - w * 0.45
      } else if (name === ANIMATIONS.PLANT_FLAG) {
        const p = Math.sin(time * 6)
        body.rotation.x = 0.12
        leftArm.rotation.x = -1.25 + p * 0.25
        rightArm.rotation.x = -1.25 + p * 0.25
      }
    }

    function setCarryItem(item) {
      carryBundle.visible = Boolean(item)
      if (item) {
        const color = item.category === 'food' ? '#68a357' : item.category === 'equipment' ? '#6d8ca8' : '#b87f47'
        bundleBox.material = flatMat(color)
      }
    }

    function setSelected(selected) {
      ring.visible = selected
    }

    return { root, setAnimation, setCarryItem, setSelected }
  }

  function createFlag() {
    const root = new THREE.Group()
    const base = makeBox(0.48, 0.12, 0.48, '#5b5648', 0, 0.06, 0)
    const poleGroup = new THREE.Group()
    const pole = makeBox(0.12, 2.75, 0.12, '#e2dfd2', 0, 1.38, 0)
    const finial = makeBox(0.2, 0.2, 0.2, '#f7d959', 0, 2.8, 0)
    const banner = makeBox(1.22, 0.68, 0.34, '#f5d24c', 0.64, 2.34, 0)
    const emblem = makeBox(0.52, 0.7, 0.38, '#2f6e56', 0.56, 2.34, 0)
    const tail = makeBox(0.32, 0.52, 0.22, '#e8bc32', 1.32, 2.34, 0)
    poleGroup.add(pole, finial, banner, emblem, tail)
    root.add(base, poleGroup)

    function setAnimation(name, time, progress = 1) {
      if (name === ANIMATIONS.PLANT_FLAG) {
        const eased = 1 - Math.pow(1 - Math.max(0, Math.min(1, progress)), 3)
        poleGroup.position.y = -0.9 * (1 - eased)
        poleGroup.rotation.z = (1 - eased) * 0.55
        banner.scale.x = 0.25 + 0.75 * eased
        emblem.scale.x = 0.25 + 0.75 * eased
        tail.visible = eased > 0.7
      } else {
        poleGroup.position.y = 0
        poleGroup.rotation.z = 0
        banner.scale.x = 1
        emblem.scale.x = 1
        tail.visible = true
        const wave = Math.sin(time * 3.8) * 0.18
        banner.rotation.y = wave
        emblem.rotation.y = wave
        tail.rotation.y = wave * 1.4
      }
    }

    return { root, setAnimation }
  }

  function createRadialGlowTexture() {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d')
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 62)
    g.addColorStop(0, 'rgba(255, 196, 86, 0.58)')
    g.addColorStop(0.35, 'rgba(255, 140, 42, 0.30)')
    g.addColorStop(0.7, 'rgba(255, 98, 24, 0.09)')
    g.addColorStop(1, 'rgba(255, 80, 10, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
    const tex = new THREE.CanvasTexture(c)
    tex.needsUpdate = true
    return tex
  }

  function createCampfire() {
    const root = new THREE.Group()

    // Soft feathered warm light pool on floor
    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(7.2, 7.2),
      new THREE.MeshBasicMaterial({
        map: createRadialGlowTexture(),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      })
    )
    glow.rotation.x = -Math.PI / 2
    glow.position.y = 0.035
    root.add(glow)

    // Stone ring
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const stone = makeBox(0.28, 0.18, 0.24, '#6e6a60', Math.cos(a) * 0.62, 0.09, Math.sin(a) * 0.62)
      stone.rotation.y = a
      root.add(stone)
    }

    // Crossed logs
    const log1 = makeBox(0.88, 0.15, 0.18, '#5a3a22', 0, 0.12, 0)
    log1.rotation.y = 0.55
    const log2 = makeBox(0.88, 0.15, 0.18, '#4a2f1b', 0, 0.15, 0)
    log2.rotation.y = -0.65
    root.add(log1, log2)

    // Flames
    const flameGroup = new THREE.Group()
    const outer = new THREE.Mesh(
      new THREE.ConeGeometry(0.42, 1.05, 6),
      new THREE.MeshBasicMaterial({ color: '#ff6f1f' })
    )
    outer.position.y = 0.62
    const inner = new THREE.Mesh(
      new THREE.ConeGeometry(0.24, 0.72, 6),
      new THREE.MeshBasicMaterial({ color: '#ffe169' })
    )
    inner.position.y = 0.52
    flameGroup.add(outer, inner)
    root.add(flameGroup)

    function setLit(lit, time) {
      flameGroup.visible = lit
      glow.visible = lit
      if (lit) {
        const flicker = 0.9 + Math.sin(time * 13) * 0.11 + Math.cos(time * 21) * 0.06
        flameGroup.scale.set(flicker, 0.88 + Math.sin(time * 17) * 0.18, flicker)
        flameGroup.rotation.y = time * 1.4
        glow.scale.setScalar(0.95 + Math.sin(time * 9) * 0.07)
      }
    }

    return { root, setLit }
  }

  function createItem(item) {
    const root = new THREE.Group()
    const mesh = buildItemMesh(item)
    root.add(mesh)
    root.position.set(item.x, 0, item.z)

    // Subtle category indicator dot on rations / equipment so supplies read clearly from top-down
    if (item.category === 'food' || item.category === 'equipment') {
      const badge = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.44, 16),
        flatMat(item.category === 'food' ? '#70c462' : '#6cb4e8', { side: THREE.DoubleSide, transparent: true, opacity: 0.65, depthWrite: false })
      )
      badge.rotation.x = -Math.PI / 2
      badge.position.y = 0.035
      root.add(badge)
    }

    return { root }
  }

  function createStructure(kind) {
    const root = new THREE.Group()
    const body = new THREE.Group()
    root.add(body)

    const blueprintRing = new THREE.Mesh(
      new THREE.RingGeometry(0.62, 0.78, 24),
      new THREE.MeshBasicMaterial({ color: '#8ad4ff', side: THREE.DoubleSide, transparent: true, opacity: 0.75, depthWrite: false })
    )
    blueprintRing.rotation.x = -Math.PI / 2
    blueprintRing.position.y = 0.04
    root.add(blueprintRing)

    let pulseRing = null

    if (kind === 'wall') {
      body.add(
        makeBox(1.55, 0.88, 0.44, '#8c6239', 0, 0.44, 0),
        makeBox(1.62, 0.18, 0.48, '#545b5e', 0, 0.86, 0),
        makeBox(1.4, 0.12, 0.5, '#e8b931', 0, 0.54, 0)
      )
    } else if (kind === 'house') {
      body.add(
        makeBox(1.68, 0.96, 1.38, '#a67b46', 0, 0.48, 0),
        makeBox(1.82, 0.24, 1.54, '#e0b93d', 0, 1.06, 0),
        makeBox(1.25, 0.24, 1.04, '#c79f2a', 0, 1.28, 0),
        makeBox(0.38, 0.65, 0.08, '#3b2b1d', 0, 0.34, 0.71)
      )
    } else if (kind === 'jammer') {
      body.add(
        makeBox(0.75, 0.45, 0.75, '#475259', 0, 0.22, 0),
        makeBox(0.16, 1.65, 0.16, '#b8c4c9', 0, 1.0, 0),
        makeBox(0.55, 0.14, 0.55, '#59d2e8', 0, 1.72, 0)
      )
      pulseRing = new THREE.Mesh(
        new THREE.RingGeometry(1.1, 1.24, 32),
        new THREE.MeshBasicMaterial({ color: '#59d2e8', side: THREE.DoubleSide, transparent: true, opacity: 0.4, depthWrite: false })
      )
      pulseRing.rotation.x = -Math.PI / 2
      pulseRing.position.y = 0.04
      root.add(pulseRing)
    }

    function setProgress(progress, built, time) {
      const s = 0.2 + 0.8 * Math.max(0, Math.min(1, progress))
      body.scale.set(1, s, 1)
      blueprintRing.visible = !built
      if (pulseRing) {
        pulseRing.visible = built
        if (built) {
          const p = (time * 0.7) % 1
          pulseRing.scale.setScalar(1 + p * 5.2)
          pulseRing.material.opacity = (1 - p) * 0.45
        }
      }
    }

    return { root, setProgress }
  }

  function createSurvivor() {
    const root = new THREE.Group()
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.85, 24),
      new THREE.MeshBasicMaterial({ color: '#6ef2b8', side: THREE.DoubleSide, transparent: true, opacity: 0.8, depthWrite: false })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04
    root.add(ring)

    const figure = new THREE.Group()
    figure.add(
      makeBox(0.46, 0.65, 0.34, '#d9e3da', 0, 0.82, 0),
      makeBox(0.38, 0.38, 0.38, '#f0d8b6', 0, 1.36, 0),
      makeBox(0.16, 0.5, 0.16, '#588c75', -0.32, 0.9, 0),
      makeBox(0.16, 0.5, 0.16, '#588c75', 0.32, 0.9, 0)
    )
    root.add(figure)

    function setAnimation(_name, time) {
      const pulse = 1 + Math.sin(time * 3.5) * 0.16
      ring.scale.setScalar(pulse)
      figure.position.y = Math.abs(Math.sin(time * 2.8)) * 0.08
    }

    return { root, setAnimation }
  }

  function createCreature() {
    const root = new THREE.Group()
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.65, 20),
      new THREE.MeshBasicMaterial({ color: '#140507', transparent: true, opacity: 0.62, depthWrite: false })
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.y = 0.03
    root.add(shadow)

    const body = new THREE.Group()
    body.add(
      makeBox(0.48, 1.4, 0.42, '#1d1419', 0, 1.05, 0),
      makeBox(0.42, 0.42, 0.42, '#120b0f', 0, 1.92, 0.06),
      makeBox(0.1, 0.08, 0.08, '#ff4d4d', -0.1, 1.96, 0.27),
      makeBox(0.1, 0.08, 0.08, '#ff4d4d', 0.1, 1.96, 0.27),
      makeBox(0.14, 0.95, 0.14, '#241820', -0.34, 1.0, 0.12),
      makeBox(0.14, 0.95, 0.14, '#241820', 0.34, 1.0, 0.12)
    )
    root.add(body)

    function setAnimation(name, time) {
      if (name === ANIMATIONS.WORK) {
        body.rotation.x = 0.25 + Math.sin(time * 14) * 0.2
      } else {
        body.rotation.x = 0.1
        body.position.y = Math.abs(Math.sin(time * 8)) * 0.12
      }
    }

    return { root, setAnimation }
  }

  function createBaseSiteMarker(site) {
    const root = new THREE.Group()
    root.position.set(site.x, 0, site.z)

    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(site.radius * 0.86, 32),
      new THREE.MeshBasicMaterial({ color: '#f7d959', transparent: true, opacity: 0.14, depthWrite: false })
    )
    disc.rotation.x = -Math.PI / 2
    disc.position.y = 0.03
    root.add(disc)

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(site.radius * 0.82, site.radius * 0.94, 36),
      new THREE.MeshBasicMaterial({ color: '#f7d959', side: THREE.DoubleSide, transparent: true, opacity: 0.72, depthWrite: false })
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.04
    root.add(ring)

    const crossA = makeBox(0.9, 0.04, 0.14, '#fff2b0', 0, 0.05, 0)
    const crossB = makeBox(0.14, 0.04, 0.9, '#fff2b0', 0, 0.05, 0)
    root.add(crossA, crossB)

    function setHighlighted(active, time) {
      const pulse = 1 + Math.sin(time * 4) * (active ? 0.06 : 0.025)
      ring.scale.setScalar(pulse)
      ring.material.color.set(active ? '#7ef7a5' : '#f7d959')
      ring.material.opacity = active ? 0.98 : 0.65
      disc.material.color.set(active ? '#7ef7a5' : '#f7d959')
      disc.material.opacity = active ? 0.28 : 0.12
    }

    return { root, setHighlighted }
  }

  return {
    animations: ANIMATIONS,
    createUnit,
    createFlag,
    createCampfire,
    createItem,
    createStructure,
    createSurvivor,
    createCreature,
    createBaseSiteMarker
  }
}
