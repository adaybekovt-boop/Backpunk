import {
  ANIMATIONS, CLOCK, UNIT_DEFAULTS, STARTING_SQUAD, SURVIVOR_ROSTER,
  RECIPES, MORALE_STUB, CREATURE_STUB, itemLabel, salvageYield
} from './config.js'
import { createNavigator } from './pathfinding.js'

export function formatClock(totalMinutes) {
  const day = Math.floor(totalMinutes / 1440) + 1
  const mod = Math.floor(totalMinutes % 1440)
  const hh = String(Math.floor(mod / 60)).padStart(2, '0')
  const mm = String(mod % 60).padStart(2, '0')
  return { day, hh, mm, text: `Day ${day} · ${hh}:${mm}` }
}

export function createSimulation(world, { onEvent = () => {} } = {}) {
  const items = world.items.map((raw, index) => ({
    index,
    ...raw,
    label: itemLabel(raw.kind),
    yields: salvageYield(raw),
    status: 'world', // 'world' | 'reserved' | 'carried' | 'stashed' | 'dismantled'
    reservedBy: null
  }))

  const isItemSolid = (index) => {
    const it = items[index]
    return it && (it.status === 'world' || it.status === 'reserved')
  }

  const nav = createNavigator(world, isItemSolid)

  const survivors = world.survivors.map((raw, index) => {
    const profile = SURVIVOR_ROSTER[index % SURVIVOR_ROSTER.length]
    return {
      index,
      ...raw,
      ...profile,
      status: 'waiting', // 'waiting' | 'targeted' | 'rescued'
      assignedTo: null
    }
  })

  // Spawn 5 yellow-suit squad members in a neat formation around world.start
  const startOffsets = [
    [0, 0], [-0.95, 0.75], [0.95, 0.75], [-0.95, -0.75], [0.95, -0.75]
  ]
  const squad = STARTING_SQUAD.map((tpl, i) => {
    const [ox, oz] = startOffsets[i]
    const x = world.start.x + ox
    const z = world.start.z + oz
    return {
      id: tpl.id,
      name: tpl.name,
      trait: tpl.trait,
      traitDesc: tpl.traitDesc,
      suitColor: tpl.suitColor,
      speedMult: tpl.speedMult ?? 1,
      workMult: tpl.workMult ?? 1,
      fatigueMult: tpl.fatigueMult ?? 1,
      moraleResist: tpl.moraleResist ?? 0,
      sightBonus: tpl.sightBonus ?? 0,
      belongings: tpl.belongings.map(b => ({ ...b })),
      x,
      z,
      room: world.start.room,
      facing: 0,
      state: 'idle',
      animation: ANIMATIONS.IDLE,
      task: null,
      path: [],
      hunger: 8 + i * 2,
      tiredness: 5 + i * 2,
      carryItem: null,
      workTimer: 0,
      workDuration: 0
    }
  })

  const state = {
    seed: world.seed,
    world,
    phase: 'choose-base', // 'choose-base' | 'founding' | 'active' | 'gameover'
    gameTime: CLOCK.START_MINUTE,
    foundedAtMinutes: null,
    nextWaveMinutes: null,
    elapsedSeconds: 0,
    speed: 1,
    prevSpeed: 1,
    paused: false,
    base: null,
    squad,
    items,
    survivors,
    stockpile: {
      rations: 0,
      materials: { wood: 0, metal: 0, plastic: 0, parts: 0 },
      items: [] // { id, itemIndex, kind, label, yields, dismantlingBy }
    },
    structures: [],
    creatures: [],
    exploredRooms: new Set([world.start.room]),
    morale: MORALE_STUB.START,
    stats: {
      itemsCollected: 0,
      itemsDismantled: 0,
      structuresBuilt: 0,
      survivorsRescued: 0,
      creaturesRepelled: 0
    },
    log: [],
    nextId: 1
  }

  function addLog(text, tone = 'info') {
    const { text: stamp } = formatClock(state.gameTime)
    state.log.unshift({ id: state.nextId++, time: stamp, text, tone })
    if (state.log.length > 30) state.log.length = 30
  }

  function emit(type, payload = {}) {
    onEvent(type, payload)
  }

  function revealAround(x, z, sightRadius) {
    for (const r of world.rooms) {
      if (state.exploredRooms.has(r.id)) continue
      const cx = Math.max(r.x, Math.min(r.x + r.w, x))
      const cz = Math.max(r.z, Math.min(r.z + r.d, z))
      if (Math.hypot(x - cx, z - cz) <= sightRadius) {
        state.exploredRooms.add(r.id)
      }
    }
  }

  // Reveal starting chamber and adjacent corridors
  revealAround(world.start.x, world.start.z, UNIT_DEFAULTS.BASE_SIGHT_RADIUS + 4)
  addLog('Squad entered the Complex. Choose a base site to set up camp.', 'accent')

  function getUnit(unitId) {
    return state.squad.find(u => u.id === unitId) ?? null
  }

  function canAfford(cost) {
    for (const [mat, qty] of Object.entries(cost)) {
      if ((state.stockpile.materials[mat] ?? 0) < qty) return false
    }
    return true
  }

  function spendMaterials(cost) {
    for (const [mat, qty] of Object.entries(cost)) {
      state.stockpile.materials[mat] = (state.stockpile.materials[mat] ?? 0) - qty
    }
  }

  function releaseTaskReservations(unit) {
    if (!unit.task) return
    if (unit.task.type === 'scavenge' && unit.task.itemIndex != null) {
      const it = state.items[unit.task.itemIndex]
      if (it && it.status === 'reserved' && it.reservedBy === unit.id) {
        it.status = 'world'
        it.reservedBy = null
      }
    }
    if (unit.task.type === 'rescue' && unit.task.survivorIndex != null) {
      const sv = state.survivors[unit.task.survivorIndex]
      if (sv && sv.status === 'targeted' && sv.assignedTo === unit.id) {
        sv.status = 'waiting'
        sv.assignedTo = null
      }
    }
    if (unit.task.type === 'dismantle' && unit.task.stashedId != null) {
      const st = state.stockpile.items.find(s => s.id === unit.task.stashedId)
      if (st && st.dismantlingBy === unit.id) st.dismantlingBy = null
    }
    if (unit.task.type === 'build' && unit.task.structureId != null) {
      const st = state.structures.find(s => s.id === unit.task.structureId)
      if (st && st.builderId === unit.id) st.builderId = null
    }
  }

  function setUnitPath(unit, gx, gz, goalRoom = null) {
    const path = nav.findPath(unit.x, unit.z, gx, gz, {
      startRoom: unit.room,
      goalRoom: goalRoom ?? nav.roomAt(gx, gz)
    })
    unit.path = path ? path.slice() : []
  }

  function buildSlotsForSite(site) {
    const slots = []
    const rings = [2.25, 2.9]
    const angles = [0, Math.PI / 4, Math.PI / 2, 3 * Math.PI / 4, Math.PI, -3 * Math.PI / 4, -Math.PI / 2, -Math.PI / 4]
    const r = world.rooms[site.room]
    const doors = world.passages.filter(p => p.a === site.room || p.b === site.room)

    for (const rad of rings) {
      for (const a of angles) {
        const x = +(site.x + Math.cos(a) * rad).toFixed(2)
        const z = +(site.z + Math.sin(a) * rad).toFixed(2)
        if (x < r.x + 0.9 || x > r.x + r.w - 0.9 || z < r.z + 0.9 || z > r.z + r.d - 0.9) continue
        if (!nav.isWalkable(x, z, site.room)) continue
        if (doors.some(d => Math.hypot(d.x - x, d.z - z) < 1.8)) continue
        if (slots.some(s => Math.hypot(s.x - x, s.z - z) < 1.35)) continue
        slots.push({ id: slots.length, x, z, room: site.room, occupiedBy: null })
        if (slots.length >= 10) return slots
      }
    }
    return slots
  }

  function selectBase(siteIndex) {
    if (state.phase !== 'choose-base') return false
    const site = world.bases[siteIndex]
    if (!site) return false

    state.base = {
      siteIndex,
      room: site.room,
      x: site.x,
      z: site.z,
      radius: site.radius,
      flagX: site.x - 0.75,
      flagZ: site.z - 0.55,
      fireX: site.x + 0.35,
      fireZ: site.z + 0.2,
      flagProgress: 0,
      flagPlanted: false,
      campfireLit: false,
      belongingsUnloaded: false,
      slots: buildSlotsForSite(site)
    }
    state.phase = 'founding'
    if (state.paused) setSpeed(state.prevSpeed || 1)

    // Assign leader to plant flag, others to circle campfire and unload belongings
    const spots = [
      [state.base.flagX + 0.45, state.base.flagZ + 0.25],
      [site.x + 1.25, site.z - 0.5],
      [site.x + 1.15, site.z + 1.05],
      [site.x - 0.65, site.z + 1.2],
      [site.x - 1.25, site.z + 0.35]
    ]

    state.squad.forEach((unit, idx) => {
      const [tx, tz] = spots[idx % spots.length]
      unit.task = idx === 0
        ? { type: 'plant-flag', targetX: tx, targetZ: tz, arrived: false }
        : { type: 'setup-camp', targetX: tx, targetZ: tz, arrived: false }
      unit.state = 'move'
      unit.animation = ANIMATIONS.RUN
      setUnitPath(unit, tx, tz, site.room)
    })

    const areaKind = world.areas[world.rooms[site.room].area].kind
    addLog(`Squad moving to establish base in ${areaKind} sector.`, 'accent')
    emit('command', { type: 'select-base', siteIndex })
    return true
  }

  function finishCampSetup() {
    if (!state.base || state.base.campfireLit) return
    state.base.flagPlanted = true
    state.base.flagProgress = 1
    state.base.campfireLit = true
    state.base.belongingsUnloaded = true

    let rationsAdded = 0
    const matAdded = {}
    for (const unit of state.squad) {
      for (const b of unit.belongings) {
        if (b.kind === 'rations') {
          state.stockpile.rations += b.amount
          rationsAdded += b.amount
        } else {
          state.stockpile.materials[b.kind] = (state.stockpile.materials[b.kind] ?? 0) + b.amount
          matAdded[b.kind] = (matAdded[b.kind] ?? 0) + b.amount
        }
      }
      unit.belongings = []
      if (unit.task && (unit.task.type === 'plant-flag' || unit.task.type === 'setup-camp')) {
        unit.task = null
        unit.state = 'idle'
        unit.animation = ANIMATIONS.IDLE
        unit.workTimer = 0
      }
    }

    state.phase = 'active'
    state.foundedAtMinutes = state.gameTime
    state.nextWaveMinutes = state.gameTime + CREATURE_STUB.FIRST_WAVE_MINUTES
    revealAround(state.base.x, state.base.z, UNIT_DEFAULTS.BASE_SIGHT_RADIUS + 4)

    const matSummary = Object.entries(matAdded).map(([k, v]) => `+${v} ${k}`).join(', ')
    addLog(`Flag planted & campfire lit! Unloaded +${rationsAdded} rations${matSummary ? ', ' + matSummary : ''}.`, 'good')
    emit('campfire-lit', { base: state.base })
  }

  function pickNearestItem(originRoom, originX, originZ, filterFn) {
    let best = null
    let bestScore = Infinity
    for (const it of state.items) {
      if (it.status !== 'world') continue
      if (!filterFn(it)) continue
      const approx = Math.hypot(it.x - originX, it.z - originZ)
      if (approx > bestScore * 1.45 && best) continue
      const d = nav.roomDistance(originRoom, it.room) + approx * 0.25
      if (d < bestScore) { bestScore = d; best = it }
    }
    return best
  }

  function commandScavenge(unitId, itemIndex = null) {
    if (state.phase !== 'active') return false
    const unit = getUnit(unitId)
    if (!unit || unit.carryItem) return false

    let target = itemIndex != null ? state.items[itemIndex] : null
    if (target && target.status !== 'world') return false
    if (!target) {
      // Prefer break-downable furniture/equipment for resource runs; fallback to any item
      target = pickNearestItem(state.base.room, state.base.x, state.base.z, it => it.category !== 'food')
        || pickNearestItem(state.base.room, state.base.x, state.base.z, () => true)
    }
    if (!target) {
      addLog('No unclaimed items remain in the Complex.', 'warn')
      return false
    }

    releaseTaskReservations(unit)
    target.status = 'reserved'
    target.reservedBy = unit.id
    unit.task = { type: 'scavenge', itemIndex: target.index, phase: 'to-item' }
    unit.state = 'scavenge'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, target.x, target.z, target.room)
    addLog(`${unit.name} headed out to scavenge ${target.label}.`, 'info')
    emit('command', { type: 'scavenge', unitId, itemIndex: target.index })
    return true
  }

  function commandFoodRun(unitId) {
    if (state.phase !== 'active') return false
    const unit = getUnit(unitId)
    if (!unit || unit.carryItem) return false

    const target = pickNearestItem(state.base.room, state.base.x, state.base.z, it => it.category === 'food')
    if (!target) {
      addLog('No ration crates left to collect.', 'warn')
      return false
    }

    releaseTaskReservations(unit)
    target.status = 'reserved'
    target.reservedBy = unit.id
    unit.task = { type: 'scavenge', itemIndex: target.index, phase: 'to-item', expedition: 'food' }
    unit.state = 'scavenge'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, target.x, target.z, target.room)
    addLog(`${unit.name} sent on a food run for ${target.label}.`, 'info')
    emit('command', { type: 'food-run', unitId, itemIndex: target.index })
    return true
  }

  function commandRescue(unitId, survivorIndex = null) {
    if (state.phase !== 'active') return false
    const unit = getUnit(unitId)
    if (!unit || unit.carryItem) return false

    let sv = survivorIndex != null ? state.survivors[survivorIndex] : null
    if (sv && sv.status !== 'waiting') return false
    if (!sv) {
      let bestDist = Infinity
      for (const cand of state.survivors) {
        if (cand.status !== 'waiting') continue
        const d = nav.roomDistance(state.base.room, cand.room)
        if (d < bestDist) { bestDist = d; sv = cand }
      }
    }
    if (!sv) {
      addLog('All survivors have already been rescued.', 'info')
      return false
    }

    releaseTaskReservations(unit)
    sv.status = 'targeted'
    sv.assignedTo = unit.id
    unit.task = { type: 'rescue', survivorIndex: sv.index, phase: 'to-survivor' }
    unit.state = 'rescue'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, sv.x, sv.z, sv.room)
    addLog(`${unit.name} dispatched to rescue survivor ${sv.name}.`, 'accent')
    emit('command', { type: 'rescue', unitId, survivorIndex: sv.index })
    return true
  }

  function pickWorkerForBaseJob(preferredUnitId) {
    if (preferredUnitId) {
      const pref = getUnit(preferredUnitId)
      if (pref && !pref.carryItem && pref.state !== 'dismantle' && pref.state !== 'build') return pref
    }
    const candidates = state.squad
      .filter(u => !u.carryItem && (u.state === 'idle' || u.state === 'rest'))
      .sort((a, b) => Math.hypot(a.x - state.base.x, a.z - state.base.z) - Math.hypot(b.x - state.base.x, b.z - state.base.z))
    if (candidates.length) return candidates[0]
    return state.squad.find(u => !u.carryItem && u.state !== 'dismantle' && u.state !== 'build') ?? null
  }

  function commandDismantle(stashedItemId, unitId = null) {
    if (state.phase !== 'active') return false
    const stashed = state.stockpile.items.find(s => s.id === stashedItemId && !s.dismantlingBy)
    if (!stashed) return false
    const unit = pickWorkerForBaseJob(unitId)
    if (!unit) {
      addLog('No free squad member to break down items right now.', 'warn')
      return false
    }

    releaseTaskReservations(unit)
    stashed.dismantlingBy = unit.id
    const benchX = state.base.x + 0.95
    const benchZ = state.base.z + 0.55
    unit.task = { type: 'dismantle', stashedId: stashed.id, phase: 'to-bench' }
    unit.state = 'dismantle'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, benchX, benchZ, state.base.room)
    addLog(`${unit.name} assigned to break down ${stashed.label}.`, 'info')
    emit('command', { type: 'dismantle', unitId: unit.id, stashedItemId })
    return true
  }

  function commandCraft(recipeKind, slotOrPos = null, unitId = null) {
    if (state.phase !== 'active') return false
    const recipe = RECIPES.find(r => r.kind === recipeKind)
    if (!recipe) return false
    if (!canAfford(recipe.cost)) {
      addLog(`Not enough materials for ${recipe.label}.`, 'warn')
      return false
    }

    let slot = null
    if (typeof slotOrPos === 'number') {
      slot = state.base.slots[slotOrPos]
      if (!slot || slot.occupiedBy !== null) slot = null
    } else if (slotOrPos && typeof slotOrPos.x === 'number') {
      // Snap to nearest open slot or use custom walkable spot near base
      const freeSlots = state.base.slots.filter(s => s.occupiedBy === null)
      if (freeSlots.length) {
        freeSlots.sort((a, b) => Math.hypot(a.x - slotOrPos.x, a.z - slotOrPos.z) - Math.hypot(b.x - slotOrPos.x, b.z - slotOrPos.z))
        slot = freeSlots[0]
      }
    }
    if (!slot) {
      slot = state.base.slots.find(s => s.occupiedBy === null)
    }
    if (!slot) {
      addLog('No clear build space left around this campfire.', 'warn')
      return false
    }

    const unit = pickWorkerForBaseJob(unitId)
    if (!unit) {
      addLog('No free squad member available to build right now.', 'warn')
      return false
    }

    spendMaterials(recipe.cost)
    const structure = {
      id: state.nextId++,
      kind: recipe.kind,
      label: recipe.label,
      x: slot.x,
      z: slot.z,
      room: slot.room,
      slotId: slot.id,
      built: false,
      progress: 0,
      buildTime: recipe.buildTime,
      hp: 1,
      maxHp: recipe.maxHp,
      builderId: unit.id
    }
    slot.occupiedBy = structure.id
    state.structures.push(structure)

    releaseTaskReservations(unit)
    unit.task = { type: 'build', structureId: structure.id, phase: 'to-site' }
    unit.state = 'build'
    unit.animation = ANIMATIONS.RUN
    const bdx = state.base.x - structure.x
    const bdz = state.base.z - structure.z
    const bdist = Math.hypot(bdx, bdz) || 1
    const standX = structure.x + (bdx / bdist) * 0.85
    const standZ = structure.z + (bdz / bdist) * 0.85
    setUnitPath(unit, standX, standZ, structure.room)
    addLog(`${unit.name} started building ${recipe.label}.`, 'accent')
    emit('command', { type: 'craft', kind: recipeKind, unitId: unit.id, structureId: structure.id })
    return true
  }

  function commandRest(unitId) {
    if (state.phase !== 'active' || !state.base) return false
    const unit = getUnit(unitId)
    if (!unit || unit.carryItem) return false
    releaseTaskReservations(unit)
    const angle = (state.squad.indexOf(unit) * 1.3)
    const tx = state.base.fireX + Math.cos(angle) * 1.15
    const tz = state.base.fireZ + Math.sin(angle) * 1.15
    unit.task = { type: 'rest', arrived: false }
    unit.state = 'rest'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, tx, tz, state.base.room)
    addLog(`${unit.name} heading back to rest by the campfire.`, 'info')
    return true
  }

  function commandMove(unitId, x, z) {
    if (state.phase !== 'active') return false
    const unit = getUnit(unitId)
    if (!unit || unit.carryItem) return false
    const room = nav.roomAt(x, z)
    releaseTaskReservations(unit)
    unit.task = { type: 'move', targetX: x, targetZ: z }
    unit.state = 'move'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, x, z, room)
    emit('command', { type: 'move', unitId, x, z })
    return true
  }

  function commandDefend(unitId, creatureId = null) {
    if (state.phase !== 'active') return false
    const unit = getUnit(unitId)
    if (!unit || unit.carryItem) return false
    const target = creatureId != null
      ? state.creatures.find(c => c.id === creatureId)
      : state.creatures[0]
    if (!target) return false
    releaseTaskReservations(unit)
    unit.task = { type: 'defend', creatureId: target.id }
    unit.state = 'defend'
    unit.animation = ANIMATIONS.RUN
    setUnitPath(unit, target.x, target.z, target.room)
    addLog(`${unit.name} moving to drive back the creature!`, 'warn')
    return true
  }

  function setSpeed(nextSpeed) {
    if (!CLOCK.SPEEDS.includes(nextSpeed)) return
    if (nextSpeed === 0) {
      if (state.speed > 0) state.prevSpeed = state.speed
      state.speed = 0
      state.paused = true
    } else {
      state.speed = nextSpeed
      state.prevSpeed = nextSpeed
      state.paused = false
    }
  }

  function togglePause() {
    if (state.paused || state.speed === 0) setSpeed(state.prevSpeed || 1)
    else setSpeed(0)
  }

  function moveAlongPath(entity, dt, speed) {
    if (!entity.path || entity.path.length === 0) return true
    let remain = speed * dt
    while (remain > 0 && entity.path.length > 0) {
      const wp = entity.path[0]
      const dx = wp.x - entity.x
      const dz = wp.z - entity.z
      const dist = Math.hypot(dx, dz)
      if (dist > 1e-4) entity.facing = Math.atan2(dx, dz)
      if (dist <= remain) {
        entity.x = wp.x
        entity.z = wp.z
        if (wp.room !== undefined) entity.room = wp.room
        entity.path.shift()
        remain -= dist
      } else {
        entity.x += (dx / dist) * remain
        entity.z += (dz / dist) * remain
        remain = 0
      }
    }
    return entity.path.length === 0
  }

  function spawnCreatureWave() {
    if (!state.base) return
    // Pick a room 22m - 48m away from base (fallback to farthest room)
    const scored = world.rooms
      .filter(r => r.id !== state.base.room && world.areas[r.area].kind !== 'pool')
      .map(r => ({ r, d: nav.roomDistance(state.base.room, r.id) }))
      .filter(o => Number.isFinite(o.d) && o.d >= 16)
      .sort((a, b) => Math.abs(a.d - 30) - Math.abs(b.d - 30))

    const chosen = scored[0]?.r ?? world.rooms[world.rooms.length - 1]
    const cx = chosen.x + chosen.w / 2
    const cz = chosen.z + chosen.d / 2
    const creature = {
      id: state.nextId++,
      x: cx,
      z: cz,
      room: chosen.id,
      facing: 0,
      state: 'stalk',
      animation: ANIMATIONS.RUN,
      hp: CREATURE_STUB.MAX_HP,
      maxHp: CREATURE_STUB.MAX_HP,
      path: nav.findPath(cx, cz, state.base.x, state.base.z, { startRoom: chosen.id, goalRoom: state.base.room }) ?? [],
      attackCooldown: 0
    }
    state.creatures.push(creature)
    addLog('Movement in the halls — a Backrooms creature is heading toward camp!', 'danger')
    emit('alert', { type: 'creature-spawn', creatureId: creature.id })
  }

  function updateUnit(unit, dt) {
    const atBase = state.base && Math.hypot(unit.x - state.base.x, unit.z - state.base.z) < 4.5
    const hasShelter = state.structures.some(s => s.kind === 'house' && s.built)

    // Exploration sight
    revealAround(unit.x, unit.z, UNIT_DEFAULTS.BASE_SIGHT_RADIUS + unit.sightBonus)

    // Hunger & tiredness during active survival
    if (state.phase === 'active') {
      unit.hunger = Math.min(100, unit.hunger + UNIT_DEFAULTS.HUNGER_PER_SEC * dt)
      if (atBase && unit.hunger >= UNIT_DEFAULTS.EAT_THRESHOLD && state.stockpile.rations > 0) {
        state.stockpile.rations -= 1
        unit.hunger = Math.max(0, unit.hunger - UNIT_DEFAULTS.EAT_RESTORE)
        if (state.stockpile.rations <= 1) {
          addLog('Rations are running low! Send someone on a food run.', 'warn')
        }
      }

      if (unit.state === 'rest' || (unit.state === 'idle' && atBase)) {
        const mult = unit.state === 'rest' ? (hasShelter ? UNIT_DEFAULTS.SHELTER_REST_MULT : 1) : 0.45
        unit.tiredness = Math.max(0, unit.tiredness - UNIT_DEFAULTS.REST_RECOVER_PER_SEC * mult * dt)
      } else {
        const activeRate = unit.state === 'idle' ? UNIT_DEFAULTS.TIRED_IDLE_PER_SEC : UNIT_DEFAULTS.TIRED_ACTIVE_PER_SEC
        unit.tiredness = Math.min(100, unit.tiredness + activeRate * unit.fatigueMult * dt)
      }
    }

    const tiredPenalty = unit.tiredness > 85 ? 0.72 : 1
    const carryPenalty = unit.carryItem ? UNIT_DEFAULTS.CARRY_SPEED_MULT : 1
    const walkSpeed = UNIT_DEFAULTS.BASE_WALK_SPEED * unit.speedMult * tiredPenalty * carryPenalty

    if (!unit.task) {
      // Idle units near base automatically defend against attacking creatures
      if (state.phase === 'active' && atBase && state.creatures.length > 0) {
        const threat = state.creatures.find(c => Math.hypot(c.x - state.base.x, c.z - state.base.z) < 6.5)
        if (threat) {
          unit.animation = ANIMATIONS.WORK
          unit.facing = Math.atan2(threat.x - unit.x, threat.z - unit.z)
          threat.hp -= CREATURE_STUB.DEFEND_DPS * dt
          return
        }
      }
      unit.state = 'idle'
      unit.animation = ANIMATIONS.IDLE
      return
    }

    const task = unit.task

    if (task.type === 'plant-flag') {
      if (!task.arrived) {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.arrived = true
          unit.state = 'plant-flag'
          unit.animation = ANIMATIONS.PLANT_FLAG
          unit.workTimer = 0
          unit.workDuration = UNIT_DEFAULTS.PLANT_FLAG_TIME
          emit('flag-plant', { unitId: unit.id })
        }
      } else {
        unit.animation = ANIMATIONS.PLANT_FLAG
        unit.workTimer += dt
        state.base.flagProgress = Math.min(1, unit.workTimer / unit.workDuration)
        if (unit.workTimer >= unit.workDuration) {
          finishCampSetup()
        }
      }
      return
    }

    if (task.type === 'setup-camp') {
      if (!task.arrived) {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.arrived = true
          unit.state = 'work'
          unit.animation = ANIMATIONS.WORK
        }
      } else {
        unit.animation = ANIMATIONS.WORK
      }
      return
    }

    if (task.type === 'move') {
      unit.animation = ANIMATIONS.RUN
      if (moveAlongPath(unit, dt, walkSpeed)) {
        unit.task = null
        unit.state = 'idle'
        unit.animation = ANIMATIONS.IDLE
      }
      return
    }

    if (task.type === 'rest') {
      if (!task.arrived) {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.arrived = true
          unit.animation = ANIMATIONS.IDLE
        }
      } else {
        unit.animation = ANIMATIONS.IDLE
        if (unit.tiredness <= 5) {
          unit.task = null
          unit.state = 'idle'
        }
      }
      return
    }

    if (task.type === 'scavenge') {
      const it = state.items[task.itemIndex]
      if (task.phase === 'to-item') {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.phase = 'picking'
          unit.workTimer = 0
          unit.workDuration = UNIT_DEFAULTS.SCAVENGE_TIME / unit.workMult
          unit.animation = ANIMATIONS.WORK
        }
      } else if (task.phase === 'picking') {
        unit.animation = ANIMATIONS.WORK
        unit.workTimer += dt
        if (unit.workTimer >= unit.workDuration) {
          it.status = 'carried'
          it.reservedBy = null
          nav.invalidateRoom(it.room)
          unit.carryItem = {
            itemIndex: it.index,
            kind: it.kind,
            category: it.category,
            label: it.label,
            yields: { ...it.yields }
          }
          task.phase = 'to-base'
          unit.state = 'return-item'
          unit.animation = ANIMATIONS.CARRY
          const dropAngle = (state.squad.indexOf(unit) * 1.25) + 0.4
          const dropX = state.base.fireX + Math.cos(dropAngle) * 1.25
          const dropZ = state.base.fireZ + Math.sin(dropAngle) * 1.25
          setUnitPath(unit, dropX, dropZ, state.base.room)
          emit('pickup', { unitId: unit.id, itemIndex: it.index, kind: it.kind })
        }
      } else if (task.phase === 'to-base') {
        unit.animation = ANIMATIONS.CARRY
        if (moveAlongPath(unit, dt, walkSpeed)) {
          const carried = unit.carryItem
          unit.carryItem = null
          state.stats.itemsCollected += 1
          if (carried.category === 'food' || carried.kind === 'rations') {
            const deepBonus = world.rooms[it.room].depth > 0.35 ? 1 : 0
            const gain = (carried.yields.rations ?? 2) + deepBonus
            state.stockpile.rations += gain
            it.status = 'dismantled'
            addLog(`${unit.name} returned with ${carried.label} (+${gain} rations).`, 'good')
          } else {
            it.status = 'stashed'
            state.stockpile.items.push({
              id: state.nextId++,
              itemIndex: carried.itemIndex,
              kind: carried.kind,
              label: carried.label,
              yields: carried.yields,
              dismantlingBy: null
            })
            addLog(`${unit.name} brought back ${carried.label} to base stash.`, 'good')
          }
          emit('deliver', { unitId: unit.id, kind: carried.kind })
          unit.task = null
          unit.state = 'idle'
          unit.animation = ANIMATIONS.IDLE
        }
      }
      return
    }

    if (task.type === 'dismantle') {
      const stashed = state.stockpile.items.find(s => s.id === task.stashedId)
      if (!stashed) {
        unit.task = null; unit.state = 'idle'; unit.animation = ANIMATIONS.IDLE; return
      }
      if (task.phase === 'to-bench') {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.phase = 'working'
          unit.workTimer = 0
          unit.workDuration = UNIT_DEFAULTS.DISMANTLE_TIME / unit.workMult
          unit.animation = ANIMATIONS.WORK
        }
      } else {
        unit.animation = ANIMATIONS.WORK
        unit.workTimer += dt
        if (unit.workTimer >= unit.workDuration) {
          const partsText = []
          for (const [mat, qty] of Object.entries(stashed.yields)) {
            if (mat === 'rations') state.stockpile.rations += qty
            else state.stockpile.materials[mat] = (state.stockpile.materials[mat] ?? 0) + qty
            partsText.push(`+${qty} ${mat}`)
          }
          state.stockpile.items = state.stockpile.items.filter(s => s.id !== stashed.id)
          if (state.items[stashed.itemIndex]) state.items[stashed.itemIndex].status = 'dismantled'
          state.stats.itemsDismantled += 1
          addLog(`${unit.name} broke down ${stashed.label} (${partsText.join(', ')}).`, 'good')
          emit('dismantle', { unitId: unit.id, kind: stashed.kind, yields: stashed.yields })
          unit.task = null
          unit.state = 'idle'
          unit.animation = ANIMATIONS.IDLE
        }
      }
      return
    }

    if (task.type === 'build') {
      const struct = state.structures.find(s => s.id === task.structureId)
      if (!struct || struct.built) {
        unit.task = null; unit.state = 'idle'; unit.animation = ANIMATIONS.IDLE; return
      }
      if (task.phase === 'to-site') {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.phase = 'working'
          unit.workTimer = 0
          unit.workDuration = struct.buildTime / unit.workMult
          unit.animation = ANIMATIONS.WORK
        }
      } else {
        unit.animation = ANIMATIONS.WORK
        unit.workTimer += dt
        struct.progress = Math.min(1, unit.workTimer / unit.workDuration)
        if (unit.workTimer >= unit.workDuration) {
          struct.built = true
          struct.progress = 1
          struct.hp = struct.maxHp
          struct.builderId = null
          state.stats.structuresBuilt += 1
          state.morale = Math.min(MORALE_STUB.MAX, state.morale + MORALE_STUB.CRAFT_BONUS)
          addLog(`${unit.name} finished building ${struct.label}!`, 'good')
          emit('craft', { unitId: unit.id, kind: struct.kind, structureId: struct.id })
          unit.task = null
          unit.state = 'idle'
          unit.animation = ANIMATIONS.IDLE
        }
      }
      return
    }

    if (task.type === 'rescue') {
      const sv = state.survivors[task.survivorIndex]
      if (!sv || sv.status === 'rescued') {
        unit.task = null; unit.state = 'idle'; unit.animation = ANIMATIONS.IDLE; return
      }
      if (task.phase === 'to-survivor') {
        unit.animation = ANIMATIONS.RUN
        if (moveAlongPath(unit, dt, walkSpeed)) {
          task.phase = 'recruiting'
          unit.workTimer = 0
          unit.workDuration = UNIT_DEFAULTS.RESCUE_TIME / unit.workMult
          unit.animation = ANIMATIONS.WORK
        }
      } else if (task.phase === 'recruiting') {
        unit.animation = ANIMATIONS.WORK
        unit.workTimer += dt
        if (unit.workTimer >= unit.workDuration) {
          sv.status = 'rescued'
          sv.assignedTo = null
          const newcomer = {
            id: `survivor-${sv.index}`,
            name: sv.name,
            trait: sv.trait,
            traitDesc: sv.traitDesc,
            suitColor: '#e4be38',
            speedMult: sv.speedMult ?? 1,
            workMult: sv.workMult ?? 1,
            fatigueMult: sv.fatigueMult ?? 1,
            moraleResist: sv.moraleResist ?? 0,
            sightBonus: sv.sightBonus ?? 0,
            belongings: [],
            x: sv.x,
            z: sv.z,
            room: sv.room,
            facing: 0,
            state: 'move',
            animation: ANIMATIONS.RUN,
            task: { type: 'move', targetX: state.base.x, targetZ: state.base.z },
            path: nav.findPath(sv.x, sv.z, state.base.x, state.base.z, { startRoom: sv.room, goalRoom: state.base.room }) ?? [],
            hunger: 35,
            tiredness: 30,
            carryItem: null,
            workTimer: 0,
            workDuration: 0
          }
          state.squad.push(newcomer)
          state.stats.survivorsRescued += 1
          state.morale = Math.min(MORALE_STUB.MAX, state.morale + MORALE_STUB.RESCUE_BONUS)
          addLog(`${unit.name} rescued ${sv.name} (${sv.trait})! Returning to camp.`, 'good')
          emit('rescue', { unitId: unit.id, newcomerId: newcomer.id })
          // Escort back to base
          unit.task = { type: 'move', targetX: state.base.x, targetZ: state.base.z }
          unit.state = 'move'
          unit.animation = ANIMATIONS.RUN
          setUnitPath(unit, state.base.x, state.base.z, state.base.room)
        }
      }
      return
    }

    if (task.type === 'defend') {
      const threat = state.creatures.find(c => c.id === task.creatureId)
      if (!threat) {
        unit.task = null; unit.state = 'idle'; unit.animation = ANIMATIONS.IDLE; return
      }
      const dist = Math.hypot(threat.x - unit.x, threat.z - unit.z)
      if (dist > 2.2) {
        unit.animation = ANIMATIONS.RUN
        if (unit.path.length === 0) setUnitPath(unit, threat.x, threat.z, threat.room)
        moveAlongPath(unit, dt, walkSpeed)
      } else {
        unit.animation = ANIMATIONS.WORK
        unit.facing = Math.atan2(threat.x - unit.x, threat.z - unit.z)
        threat.hp -= CREATURE_STUB.DEFEND_DPS * dt
      }
    }
  }

  function updateCreatures(dt) {
    if (state.phase !== 'active' || !state.base) return

    if (state.nextWaveMinutes !== null && state.gameTime >= state.nextWaveMinutes) {
      spawnCreatureWave()
      state.nextWaveMinutes = state.gameTime + CREATURE_STUB.WAVE_INTERVAL_MINUTES
    }

    const builtJammers = state.structures.filter(s => s.kind === 'jammer' && s.built)
    const builtWalls = state.structures.filter(s => s.kind === 'wall' && s.built)

    for (let i = state.creatures.length - 1; i >= 0; i--) {
      const c = state.creatures[i]
      const distToBase = Math.hypot(c.x - state.base.x, c.z - state.base.z)
      const jammed = builtJammers.length > 0 && distToBase < 9.5

      if (jammed) {
        c.hp -= CREATURE_STUB.JAMMER_DAMAGE_PER_SEC * builtJammers.length * dt
      }

      if (c.hp <= 0) {
        state.creatures.splice(i, 1)
        state.stats.creaturesRepelled += 1
        addLog('The Backrooms creature recoiled and vanished into the halls.', 'good')
        emit('creature-repelled', { creatureId: c.id })
        continue
      }

      // Check barricades first
      const nearWall = builtWalls.find(w => Math.hypot(w.x - c.x, w.z - c.z) < 2.1)
      if (nearWall || distToBase <= CREATURE_STUB.ATTACK_RANGE) {
        c.state = 'attack'
        c.animation = ANIMATIONS.WORK
        c.attackCooldown -= dt
        if (c.attackCooldown <= 0) {
          c.attackCooldown = CREATURE_STUB.ATTACK_COOLDOWN
          if (nearWall) {
            nearWall.hp -= CREATURE_STUB.WALL_DAMAGE
            if (nearWall.hp <= 0) {
              const slot = state.base.slots.find(s => s.id === nearWall.slotId)
              if (slot) slot.occupiedBy = null
              state.structures = state.structures.filter(s => s.id !== nearWall.id)
              addLog('A Barricade Wall collapsed under attack!', 'danger')
            }
          }
        }
      } else {
        c.state = 'approach'
        c.animation = ANIMATIONS.RUN
        const spd = CREATURE_STUB.WALK_SPEED * (jammed ? CREATURE_STUB.JAMMED_SPEED_MULT : 1)
        moveAlongPath(c, dt, spd)
      }
    }
  }

  function updateMorale(dt) {
    if (state.phase !== 'active' || !state.base) return

    let delta = MORALE_STUB.CAMPFIRE_GAIN_PER_SEC
    const shelters = state.structures.filter(s => s.kind === 'house' && s.built).length
    delta += Math.min(2, shelters) * MORALE_STUB.SHELTER_GAIN_PER_SEC

    const avgResist = state.squad.reduce((s, u) => s + u.moraleResist, 0) / Math.max(1, state.squad.length)
    let loss = 0
    for (const u of state.squad) {
      if (u.hunger > 75) loss += MORALE_STUB.HUNGRY_LOSS_PER_SEC
      if (u.tiredness > 85) loss += MORALE_STUB.TIRED_LOSS_PER_SEC
    }
    const attacking = state.creatures.some(c => c.state === 'attack')
    if (attacking) loss += MORALE_STUB.CREATURE_LOSS_PER_SEC

    delta -= loss * (1 - avgResist)
    state.morale = Math.max(MORALE_STUB.MIN, Math.min(MORALE_STUB.MAX, state.morale + delta * dt))

    if (state.morale <= 0) {
      state.phase = 'gameover'
      setSpeed(0)
      addLog('Camp morale collapsed. The expedition has fallen.', 'danger')
      emit('gameover', { day: formatClock(state.gameTime).day })
    }
  }

  function step(realDt) {
    if (state.paused || state.speed === 0 || state.phase === 'gameover') return
    const clamped = Math.min(0.25, Math.max(0, realDt))
    const dt = clamped * state.speed
    if (dt <= 0) return

    state.elapsedSeconds += dt
    state.gameTime += dt * CLOCK.GAME_MINUTES_PER_REAL_SEC

    for (const unit of state.squad) {
      updateUnit(unit, dt)
    }
    updateCreatures(dt)
    updateMorale(dt)
  }

  function getSnapshot() {
    const clock = formatClock(state.gameTime)
    return {
      phase: state.phase,
      clock,
      speed: state.speed,
      paused: state.paused,
      morale: Math.round(state.morale),
      rations: state.stockpile.rations,
      materials: { ...state.stockpile.materials },
      stashedItems: state.stockpile.items.length,
      structures: state.structures.length,
      squadSize: state.squad.length,
      creatures: state.creatures.length,
      exploredCount: state.exploredRooms.size,
      totalRooms: world.rooms.length,
      stats: { ...state.stats }
    }
  }

  // Save games: the whole state is plain data that refers to items, survivors and structures by
  // index or id, so it round-trips through JSON. The world itself is rebuilt from the seed.
  function serialize() {
    const { world: _world, exploredRooms, ...rest } = state
    return JSON.parse(JSON.stringify({ ...rest, exploredRooms: [...exploredRooms] }))
  }

  function restore(data) {
    if (!data || data.seed !== world.seed || data.items?.length !== items.length) return false
    const copy = JSON.parse(JSON.stringify(data))
    copy.items.forEach((it, i) => Object.assign(items[i], it))
    copy.survivors.forEach((sv, i) => Object.assign(survivors[i], sv))
    for (const key of Object.keys(copy)) {
      if (key === 'items' || key === 'survivors' || key === 'exploredRooms' || key === 'seed') continue
      state[key] = copy[key]
    }
    state.exploredRooms = new Set(copy.exploredRooms)
    return true
  }

  return {
    state,
    nav,
    step,
    serialize,
    restore,
    selectBase,
    setSpeed,
    togglePause,
    canAfford,
    commandScavenge,
    commandFoodRun,
    commandRescue,
    commandDismantle,
    commandCraft,
    commandRest,
    commandMove,
    commandDefend,
    spawnCreatureWave,
    getSnapshot
  }
}
