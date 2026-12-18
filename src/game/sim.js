// Game rules. Plain data in, plain data out: no DOM, no three.js, runs in Node for the tests.
//
// The player directs, the squad fills in. An order (go and stay, haul, cook, rescue, a trip...) holds until
// it is done or the player cancels it: nothing pulls an ordered person away, not hunger, sleep or a
// creature. Only people with nothing from the player and their Auto-work switch on pick work themselves
// from the camp's priorities; with the switch off they only eat and sleep, and otherwise wait where they
// are. Every task carries why it was started (task.why), so the interface can say what and why.
//
// Log lines and radio calls are stored as {key, params}: the interface turns them into words in the
// player's language (i18n.js), so switching language changes them too.
import {
  ANIMATIONS, CLOCK, UNIT_DEFAULTS, STARTING_SQUAD, SURVIVOR_ROSTER, MORALE_STUB, CREATURE, FOOD,
  BUILDINGS, buildingDef, WORK_TYPES, DEFAULT_PRIORITIES, PRIORITY_PRESETS, WORK_RANGES, CAMP_RADIUS,
  ROLES, ROLE_NONE, GUARD,
  SKILLS, SKILL_MAX, SKILL_EFFECT, XP_PER_LEVEL, DARK_SLOW, FIRE_LIGHT, RADIO, salvageYield
} from './config.js'
import { createNavigator } from './pathfinding.js'

export function formatClock(totalMinutes) {
  const day = Math.floor(totalMinutes / 1440) + 1
  const mod = Math.floor(totalMinutes % 1440)
  const hh = String(Math.floor(mod / 60)).padStart(2, '0')
  const mm = String(mod % 60).padStart(2, '0')
  return { day, hh, mm, text: `${day} · ${hh}:${mm}` }
}

const DAY = 1440
const RADIO_GAP = 14 // seconds between two radio calls of one person

function hashSeed(s) {
  let h = 2166136261
  for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619)
  return (h >>> 0) || 1
}

// Rations a food crate gives: more the deeper it lies, so long trips pay.
export function foodYield(world, item) {
  const depth = world.rooms[item.room]?.depth ?? 0
  return 3 + Math.floor(depth * 6.5)
}

// Footprint of a building after rotation (turn = quarter turns).
export function footprint(kind, turn = 0) {
  const def = buildingDef(kind)
  const [w, d] = def.size
  return turn % 2 ? { w: d, d: w } : { w, d }
}

export function createSimulation(world, { onEvent = () => {} } = {}) {
  const items = world.items.map((raw, index) => {
    const food = raw.category === 'food' || raw.kind === 'rations'
    return {
      index,
      ...raw,
      food,
      yields: food ? { rations: foodYield(world, raw) } : salvageYield(raw),
      status: 'world', // 'world' | 'reserved' | 'carried' | 'stashed' | 'dismantled'
      reservedBy: null
    }
  })

  const state = {
    seed: world.seed,
    world,
    phase: 'choose-base', // 'choose-base' | 'founding' | 'active' | 'gameover'
    gameTime: CLOCK.START_MINUTE,
    foundedAtMinutes: null,
    elapsedSeconds: 0,
    speed: 1,
    prevSpeed: 1,
    paused: false,
    base: null,
    squad: [],
    items,
    survivors: [],
    stockpile: { rations: 0, materials: { wood: 0, metal: 0, plastic: 0, parts: 0 }, items: [] },
    structures: [],
    creatures: [],
    exploredRooms: new Set([world.start.room]),
    knownSurvivors: [],         // survivor indexes the squad knows about
    morale: MORALE_STUB.START,
    priorities: { ...DEFAULT_PRIORITIES },
    range: 'wide',
    autoDefault: true,          // Auto-work for people who join later
    meal: { last: null, served: [] }, // last meal time called, ids who ate at it
    threat: { nextAttack: null, warned: false, attacks: 0, signal: null },
    radioPostAt: null,
    stats: { itemsCollected: 0, itemsDismantled: 0, structuresBuilt: 0, survivorsRescued: 0, creaturesRepelled: 0, attacks: 0, meals: 0 },
    log: [],
    nextId: 1,
    rng: hashSeed(world.seed)
  }

  function random() {
    // xorshift32, state kept in the save so a restored game continues the same way
    let x = state.rng
    x ^= x << 13; x >>>= 0
    x ^= x >>> 17
    x ^= x << 5; x >>>= 0
    state.rng = x || 1
    return state.rng / 4294967296
  }
  const between = ([a, b]) => a + (b - a) * random()

  const isItemSolid = index => { const it = items[index]; return it && (it.status === 'world' || it.status === 'reserved') }
  const solidsByRoom = new Map()
  function rebuildSolids() {
    solidsByRoom.clear()
    for (const st of state.structures) {
      if (buildingDef(st.kind).defense) continue // people climb over barricades; the creature has to break them
      const f = footprint(st.kind, st.turn)
      if (!solidsByRoom.has(st.room)) solidsByRoom.set(st.room, [])
      // People walk up to a building, so only its core blocks the way.
      solidsByRoom.get(st.room).push({ x: st.x, z: st.z, w: Math.max(0.1, f.w - 0.5), d: Math.max(0.1, f.d - 0.5) })
    }
  }
  const nav = createNavigator(world, isItemSolid, room => solidsByRoom.get(room) ?? [])

  state.survivors = world.survivors.map((raw, index) => {
    const profile = SURVIVOR_ROSTER[index % SURVIVOR_ROSTER.length]
    return { index, ...raw, ...profile, status: 'waiting', assignedTo: null }
  })

  function newPerson(tpl, x, z, room, extra = {}) {
    return {
      id: tpl.id, name: tpl.name, trait: tpl.trait, traitDesc: tpl.traitDesc, suitColor: tpl.suitColor ?? '#e4be38',
      speedMult: tpl.speedMult ?? 1, workMult: tpl.workMult ?? 1, fatigueMult: tpl.fatigueMult ?? 1,
      moraleResist: tpl.moraleResist ?? 0, sightBonus: tpl.sightBonus ?? 0,
      belongings: (tpl.belongings ?? []).map(b => ({ ...b })),
      x, z, room, facing: 0, state: 'idle', animation: ANIMATIONS.IDLE, task: null, path: [],
      mode: 'auto', auto: true, role: ROLE_NONE, hunger: 10, tiredness: 8, carryItem: null, workTimer: 0, workDuration: 0,
      skills: { work: 0, carry: 0, dark: 0, nerve: 0 }, xp: 0, level: 0, points: 0,
      far: false, lastRadio: -99, ateAt: null, panic: false, idleReason: null, ...extra
    }
  }
  const startOffsets = [[0, 0], [-0.95, 0.75], [0.95, 0.75], [-0.95, -0.75], [0.95, -0.75]]
  state.squad = STARTING_SQUAD.map((tpl, i) => newPerson(tpl, world.start.x + startOffsets[i][0], world.start.z + startOffsets[i][1], world.start.room, { hunger: 8 + i * 2, tiredness: 5 + i * 2 }))

  // ---- Log, events, radio --------------------------------------------------------------------------
  function addLog(key, params = {}, tone = 'info') {
    state.log.unshift({ id: state.nextId++, at: state.gameTime, key, params, tone })
    if (state.log.length > 40) state.log.length = 40
  }
  const emit = (type, payload = {}) => onEvent(type, payload)
  // A notification card: what happened, in a few words. radio: who said it (for the subtitle).
  function notify(key, params = {}, { tone = 'info', icon = 'info', radioFrom = null, line = null } = {}) {
    emit('notify', { key, params, tone, icon, radioFrom, line })
  }
  // Someone far from the fire calls in: a muttered radio line with a subtitle. note: also a
  // notification card (sent even when the person is close, then without the radio).
  function radio(unit, line, params = {}, note = null) {
    if (!state.base) return false
    const dist = baseDistance(unit.room)
    if (dist <= RADIO.RANGE) {
      if (note) notify(note.key, note.params ?? params, note)
      return Boolean(note)
    }
    if (!note && state.elapsedSeconds - unit.lastRadio < RADIO_GAP) return false
    unit.lastRadio = state.elapsedSeconds
    // Beyond handheld reach without a radio post: the words break up into static.
    const weak = !hasRadioPost() && dist > RADIO.HANDHELD
    emit('radio', { unitId: unit.id, name: unit.name, line, params, weak })
    if (note) notify(note.key, note.params ?? params, { ...note, radioFrom: unit.name, line, weak })
    return true
  }

  // ---- Geometry helpers ----------------------------------------------------------------------------
  let baseDist = null // route metres from the camp room to every room
  function baseDistance(room) {
    if (!state.base) return 0
    if (!baseDist) baseDist = nav.allRoomDistances(state.base.room)
    return baseDist[room] ?? Infinity
  }
  const hasRadioPost = () => state.structures.some(s => s.built && buildingDef(s.kind).radio)
  const built = flag => state.structures.filter(s => s.built && buildingDef(s.kind)[flag])
  function foodCap() {
    return FOOD.BASE_CAP + built('foodCap').reduce((a, s) => a + buildingDef(s.kind).foodCap, 0)
  }
  function isLit(x, z) {
    const b = state.base
    if (!b) return false
    if (Math.hypot(x - b.fireX, z - b.fireZ) < FIRE_LIGHT) return true
    return built('light').some(s => Math.hypot(x - s.x, z - s.z) < buildingDef(s.kind).light)
  }
  const atCamp = u => state.base && Math.hypot(u.x - state.base.fireX, u.z - state.base.fireZ) < CAMP_RADIUS
  function darkFactor(u) {
    if (!state.base || isLit(u.x, u.z) || baseDistance(u.room) < 18) return 0
    return 1 - u.skills.dark * SKILL_EFFECT.dark
  }

  function revealAround(unit, x, z, sightRadius) {
    const near = nav.roomsNear(x, z, sightRadius)
    for (const r of near) {
      if (state.exploredRooms.has(r.id)) continue
      const cx = Math.max(r.x, Math.min(r.x + r.w, x))
      const cz = Math.max(r.z, Math.min(r.z + r.d, z))
      if (Math.hypot(x - cx, z - cz) <= sightRadius) {
        state.exploredRooms.add(r.id)
        if (unit) discoveredRoom(unit, r.id)
      }
    }
  }
  function discoveredRoom(unit, roomId) {
    if (state.phase !== 'active') return
    for (const sv of state.survivors) {
      if (sv.room !== roomId || sv.status !== 'waiting' || state.knownSurvivors.includes(sv.index)) continue
      state.knownSurvivors.push(sv.index)
      addLog('log.survivorFound', { who: unit.name, name: sv.name }, 'good')
      radio(unit, 'foundSurvivor', { name: sv.name }, { key: 'note.survivorFound', params: { name: sv.name, who: unit.name }, tone: 'good', icon: 'survivor' })
      emit('survivor-found', { survivorIndex: sv.index, unitId: unit.id })
    }
    if (unit.mode === 'order' && unit.task?.type === 'search') {
      const food = items.filter(it => it.room === roomId && it.status === 'world' && it.food).length
      if (food) unit.task.foundFood = (unit.task.foundFood ?? 0) + food
    }
  }
  revealAround(null, world.start.x, world.start.z, UNIT_DEFAULTS.BASE_SIGHT_RADIUS + 4)
  addLog('log.entered', {}, 'accent')

  const getUnit = id => state.squad.find(u => u.id === id) ?? null

  function canAfford(cost) {
    for (const [mat, qty] of Object.entries(cost)) if ((state.stockpile.materials[mat] ?? 0) < qty) return false
    return true
  }
  function spend(cost, sign = -1) {
    for (const [mat, qty] of Object.entries(cost)) state.stockpile.materials[mat] = (state.stockpile.materials[mat] ?? 0) + sign * qty
  }

  function release(unit) {
    const t = unit.task
    if (!t) return
    if (t.itemIndex != null) {
      const it = items[t.itemIndex]
      if (it && it.status === 'reserved' && it.reservedBy === unit.id) { it.status = 'world'; it.reservedBy = null }
    }
    if (t.survivorIndex != null) {
      const sv = state.survivors[t.survivorIndex]
      if (sv && sv.status === 'targeted' && sv.assignedTo === unit.id) { sv.status = 'waiting'; sv.assignedTo = null }
    }
    if (t.stashedId != null) {
      const st = state.stockpile.items.find(s => s.id === t.stashedId)
      if (st && st.dismantlingBy === unit.id) st.dismantlingBy = null
    }
    if (t.structureId != null) {
      const st = state.structures.find(s => s.id === t.structureId)
      if (st && st.builderId === unit.id) st.builderId = null
    }
    if (t.bedId != null) {
      const st = state.structures.find(s => s.id === t.bedId)
      if (st) st.sleepers = st.sleepers.filter(id => id !== unit.id)
    }
    if (t.kitchenId != null) {
      const st = state.structures.find(s => s.id === t.kitchenId)
      if (st && st.cookId === unit.id) { st.cookId = null; st.cooking = false }
    }
  }
  function setTask(unit, task, mode = unit.mode) {
    release(unit)
    unit.task = task
    unit.mode = mode
    unit.panic = false
    unit.workTimer = 0
    unit.state = task ? task.type : 'idle'
    unit.animation = task ? ANIMATIONS.RUN : ANIMATIONS.IDLE
  }
  function goTo(unit, x, z, room = nav.roomAt(x, z)) {
    const path = nav.findPath(unit.x, unit.z, x, z, { startRoom: unit.room, goalRoom: room })
    unit.path = path ? path.slice() : []
    return Boolean(path)
  }
  function endTask(unit) {
    release(unit)
    unit.task = null
    unit.state = 'idle'
    unit.animation = ANIMATIONS.IDLE
    unit.path = []
    if (unit.mode === 'order') {
      unit.mode = 'auto'
      if (unit.far || baseDistance(unit.room) > RADIO.RANGE) radio(unit, 'returning')
    }
  }
  const spotNearFire = (unit, r = 1.25) => {
    const a = (state.squad.indexOf(unit) * 1.3) + 0.4
    return { x: state.base.fireX + Math.cos(a) * r, z: state.base.fireZ + Math.sin(a) * r }
  }
  const workSpot = st => {
    const f = footprint(st.kind, st.turn)
    const dx = state.base.fireX - st.x, dz = state.base.fireZ - st.z
    // Stand on the side that faces the fire, just outside the footprint.
    if (Math.abs(dx) * f.d > Math.abs(dz) * f.w) return { x: st.x + Math.sign(dx) * (f.w / 2 + 0.45), z: st.z }
    return { x: st.x, z: st.z + Math.sign(dz || 1) * (f.d / 2 + 0.45) }
  }

  // ---- Founding ------------------------------------------------------------------------------------
  function selectBase(siteIndex) {
    if (state.phase !== 'choose-base') return false
    const site = world.bases[siteIndex]
    if (!site) return false
    state.base = {
      siteIndex, room: site.room, x: site.x, z: site.z, radius: site.radius,
      flagX: site.x - 0.75, flagZ: site.z - 0.55, fireX: site.x + 0.35, fireZ: site.z + 0.2,
      flagProgress: 0, flagPlanted: false, campfireLit: false, belongingsUnloaded: false
    }
    baseDist = null
    state.phase = 'founding'
    if (state.paused) setSpeed(state.prevSpeed || 1)
    const spots = [[state.base.flagX + 0.45, state.base.flagZ + 0.25], [site.x + 1.25, site.z - 0.5], [site.x + 1.15, site.z + 1.05], [site.x - 0.65, site.z + 1.2], [site.x - 1.25, site.z + 0.35]]
    state.squad.forEach((unit, idx) => {
      const [tx, tz] = spots[idx % spots.length]
      unit.task = { type: idx === 0 ? 'plant-flag' : 'setup-camp', targetX: tx, targetZ: tz, arrived: false }
      unit.state = 'move'
      unit.animation = ANIMATIONS.RUN
      goTo(unit, tx, tz, site.room)
    })
    addLog('log.moving', { area: world.areas[world.rooms[site.room].area].kind }, 'accent')
    emit('command', { type: 'select-base', siteIndex })
    return true
  }

  function finishCampSetup() {
    if (!state.base || state.base.campfireLit) return
    Object.assign(state.base, { flagPlanted: true, flagProgress: 1, campfireLit: true, belongingsUnloaded: true })
    let rations = 0
    for (const unit of state.squad) {
      for (const b of unit.belongings) {
        if (b.kind === 'rations') { state.stockpile.rations += b.amount * 2; rations += b.amount * 2 } else state.stockpile.materials[b.kind] = (state.stockpile.materials[b.kind] ?? 0) + b.amount
      }
      unit.belongings = []
      unit.task = null
      unit.state = 'idle'
      unit.animation = ANIMATIONS.IDLE
    }
    state.stockpile.materials.wood += 2
    state.phase = 'active'
    state.foundedAtMinutes = state.gameTime
    state.threat.nextAttack = state.gameTime + between(CREATURE.FIRST_ATTACK_DAYS) * DAY
    revealAround(null, state.base.x, state.base.z, UNIT_DEFAULTS.BASE_SIGHT_RADIUS + 4)
    addLog('log.founded', { rations }, 'good')
    emit('campfire-lit', { base: state.base })
  }

  // ---- Buildings -----------------------------------------------------------------------------------
  // Where a building may stand: in a room, near the fire, clear of walls, doors, furniture and other
  // buildings. Returns {ok, reason}; reason is an i18n key suffix.
  // ignoreId: a building being moved (it does not block itself, is not counted twice, costs nothing).
  function canPlace(kind, x, z, turn = 0, { ignoreId = null } = {}) {
    const def = buildingDef(kind)
    if (!def || !state.base || state.phase !== 'active') return { ok: false, reason: 'notYet' }
    if (def.unique && state.structures.some(s => s.kind === kind && s.id !== ignoreId)) return { ok: false, reason: 'unique' }
    if (ignoreId == null && !canAfford(def.cost)) return { ok: false, reason: 'cost' }
    const f = footprint(kind, turn)
    if (Math.hypot(x - state.base.fireX, z - state.base.fireZ) > CAMP_RADIUS) return { ok: false, reason: 'far' }
    const room = nav.roomAt(x, z)
    const r = world.rooms[room]
    const m = def.defense ? 0 : 0.3
    if (!def.defense && (x - f.w / 2 < r.x + m || x + f.w / 2 > r.x + r.w - m || z - f.d / 2 < r.z + m || z + f.d / 2 > r.z + r.d - m)) return { ok: false, reason: 'wall' }
    const rectDist = (px, pz) => Math.hypot(Math.max(0, Math.abs(px - x) - f.w / 2), Math.max(0, Math.abs(pz - z) - f.d / 2))
    // Barricades may close a doorway (that is what they are for); everything else keeps it free.
    if (!def.defense) for (const p of world.passages) if ((p.a === room || p.b === room) && rectDist(p.x, p.z) < 1.3) return { ok: false, reason: 'door' }
    if (rectDist(state.base.fireX, state.base.fireZ) < 1.0 || rectDist(state.base.flagX, state.base.flagZ) < 0.35) return { ok: false, reason: 'fire' }
    const overlap = (o, gap) => Math.abs(o.x - x) < (o.w + f.w) / 2 + gap && Math.abs(o.z - z) < (o.d + f.d) / 2 + gap
    for (const st of state.structures) if (st.id !== ignoreId && overlap({ x: st.x, z: st.z, ...footprint(st.kind, st.turn) }, 0.2)) return { ok: false, reason: 'blocked' }
    for (const o of world.obstacles) if (o.room === room && overlap(o, 0.15)) return { ok: false, reason: 'blocked' }
    for (const it of items) if (it.room === room && (it.status === 'world' || it.status === 'reserved') && overlap(it, 0.1)) return { ok: false, reason: 'blocked' }
    return { ok: true, room }
  }

  function placeBuilding(kind, x, z, turn = 0) {
    const ok = canPlace(kind, x, z, turn)
    if (!ok.ok) return ok
    const def = buildingDef(kind)
    spend(def.cost)
    const st = { id: state.nextId++, kind, x, z, turn: turn & 3, room: ok.room, built: false, progress: 0, buildTime: def.time, hp: 1, maxHp: def.hp, builderId: null, sleepers: [] }
    state.structures.push(st)
    rebuildSolids()
    nav.invalidateRoom(st.room)
    emit('command', { type: 'place', kind })
    return { ok: true, id: st.id }
  }
  function releaseUsers(st) {
    for (const u of state.squad) if (u.task && (u.task.structureId === st.id || u.task.bedId === st.id || u.task.kitchenId === st.id)) endTask(u)
  }
  function dropStructure(st) {
    state.structures = state.structures.filter(s => s !== st)
    rebuildSolids()
    nav.invalidateRoom(st.room)
  }
  // Remove: a plan (nothing built yet) goes at once with every material back. A finished building is
  // marked to be taken down: someone comes, takes it apart and brings every material back. Asking
  // again on a marked building unmarks it. Returns 'removed' | 'marked' | 'unmarked' | false.
  function removeBuilding(id) {
    const st = state.structures.find(s => s.id === id)
    if (!st) return false
    if (!st.built) {
      if (!st.moving) spend(buildingDef(st.kind).cost, +1)
      releaseUsers(st)
      dropStructure(st)
      emit('command', { type: 'remove', kind: st.kind })
      return 'removed'
    }
    st.removing = !st.removing
    if (!st.removing) { st.progress = 1; for (const u of state.squad) if (u.task?.type === 'demolish' && u.task.structureId === id) endTask(u) }
    emit('command', { type: st.removing ? 'mark-remove' : 'unmark-remove', kind: st.kind })
    return st.removing ? 'marked' : 'unmarked'
  }
  // Move: the building comes down here and goes up at the new spot (no cost, half the build time).
  // It gets a new id. Returns {ok, id} or {ok:false, reason}.
  function moveBuilding(id, x, z, turn = 0) {
    const st = state.structures.find(s => s.id === id)
    if (!st) return { ok: false, reason: 'notYet' }
    const ok = canPlace(st.kind, x, z, turn, { ignoreId: id })
    if (!ok.ok) return ok
    releaseUsers(st)
    const oldRoom = st.room
    Object.assign(st, { id: state.nextId++, x, z, turn: turn & 3, room: ok.room, built: false, progress: 0, buildTime: buildingDef(st.kind).time * 0.5,
      hp: 1, builderId: null, sleepers: [], cookId: null, cooking: false, removing: false, moving: true })
    rebuildSolids()
    nav.invalidateRoom(oldRoom)
    nav.invalidateRoom(st.room)
    emit('command', { type: 'move', kind: st.kind })
    return { ok: true, id: st.id }
  }
  function damageStructure(st, amount) {
    st.hp -= amount
    if (st.hp > 0) return
    releaseUsers(st)
    dropStructure(st)
    addLog('log.destroyed', { kind: st.kind }, 'danger')
    emit('structure-destroyed', { kind: st.kind })
  }

  // ---- Choosing work -------------------------------------------------------------------------------
  function itemScore(unit, it) {
    return baseDistance(it.room) + Math.hypot(it.x - unit.x, it.z - unit.z) * 0.3
  }
  const foodLow = () => state.stockpile.rations < state.squad.length * 2 && (state.priorities.food ?? 0) > 0
  function workLevel(type) {
    let lvl = state.priorities[type] ?? 0
    // Low on food: fetching food, and looking for it, come first.
    if (foodLow() && (type === 'food' || type === 'explore')) lvl = Math.max(lvl, Math.min(3, (state.priorities.food ?? 0) + 1))
    // Plenty of materials in stock: hauling more furniture can wait.
    if (type === 'haul' && lvl > 0) {
      const m = state.stockpile.materials
      const least = Math.min(m.wood, m.metal)
      if (least >= 60 && state.stockpile.items.length) lvl = 0
      else if (state.stockpile.items.length >= 6 || least >= 25) lvl -= 1
    }
    return lvl
  }
  function findJob(unit, type) {
    const rangeLimit = WORK_RANGES[state.range] ?? Infinity
    if (type === 'build') {
      let best = null, bd = Infinity
      for (const st of state.structures) {
        if (st.builderId || (st.built && !st.removing)) continue
        const d = Math.hypot(st.x - unit.x, st.z - unit.z)
        if (d < bd) { bd = d; best = st }
      }
      return best && { type: best.built ? 'demolish' : 'build', structureId: best.id, phase: 'to-site', cost: bd }
    }
    if (type === 'salvage') {
      const st = state.stockpile.items.find(s => !s.dismantlingBy)
      return st && { type: 'dismantle', stashedId: st.id, phase: 'to-bench', cost: 0 }
    }
    if (type === 'food' || type === 'haul') {
      const wantFood = type === 'food'
      if (wantFood && state.stockpile.rations >= foodCap()) return null
      // A free kitchen near the fire beats a walk: one cook per kitchen.
      const kitchen = wantFood && freeKitchen(unit)
      if (kitchen) return { type: 'cook', kitchenId: kitchen.id, phase: 'go', cost: Math.hypot(kitchen.x - unit.x, kitchen.z - unit.z) * 0.3 }
      // Short of food, people go as far as it takes; food in a fridge or kitchen counts too.
      const range = wantFood && foodLow() ? Infinity : rangeLimit
      let best = null, bs = Infinity
      for (const it of items) {
        if (it.status !== 'world' || !state.exploredRooms.has(it.room)) continue
        const edible = it.food || (it.yields.rations ?? 0) > 0
        if (wantFood ? !edible : it.food) continue
        if (baseDistance(it.room) > range) continue
        const s = itemScore(unit, it)
        if (s < bs) { bs = s; best = it }
      }
      return best && { type: 'haul', itemIndex: best.index, phase: 'to-item', cost: bs }
    }
    if (type === 'explore') {
      const others = state.squad.filter(u => u !== unit && u.task?.type === 'explore').length
      if (others >= (foodLow() ? 2 : 1)) return null
      const taken = state.squad.map(u => u.task?.type === 'explore' ? u.task.room : null)
      const room = nearestUnexplored(unit, foodLow() ? Infinity : rangeLimit, 0, taken)
      return room != null && { type: 'explore', room, phase: 'go', cost: baseDistance(room) }
    }
    return null
  }
  function freeKitchen(unit) {
    let best = null, bd = Infinity
    for (const st of built('cook')) {
      if (st.cookId) continue
      const d = Math.hypot(st.x - unit.x, st.z - unit.z)
      if (d < bd) { bd = d; best = st }
    }
    return best
  }
  // What a kitchen is doing, for the interface: building, cooking, coming (cook on the way), full, noCook.
  function kitchenStatus(st) {
    if (!st.built) return 'building'
    if (state.stockpile.rations >= foodCap()) return 'full'
    if (st.cookId) return st.cooking ? 'cooking' : 'coming'
    return 'noCook'
  }
  // Rations a day this kitchen makes with this person cooking (or an untrained cook).
  function kitchenRate(st, unit = null) {
    const def = buildingDef(st.kind)
    return def.cook * (unit ? unit.workMult * (1 + unit.skills.work * SKILL_EFFECT.work) : 1)
  }
  const mealOpenFor = unit => state.meal.last !== null && state.gameTime - state.meal.last < 120 && !state.meal.served.includes(unit.id)
  function jobDistance(job) {
    if (job.type === 'haul') return baseDistance(items[job.itemIndex].room)
    if (job.type === 'explore') return baseDistance(job.room)
    return 0
  }
  function nearestUnexplored(unit, range = Infinity, minDist = 0, skip = [], { preferFar = false } = {}) {
    let best = null, bestScore = preferFar ? -Infinity : Infinity
    for (const p of world.passages) {
      if (p.kind === 'crawl') continue
      for (const [from, to] of [[p.a, p.b], [p.b, p.a]]) {
        if (!state.exploredRooms.has(from) || state.exploredRooms.has(to) || skip.includes(to)) continue
        const d = baseDistance(to)
        if (d > range || d < minDist) continue
        if (preferFar ? d > bestScore : d < bestScore) { bestScore = d; best = to }
      }
    }
    return best
  }

  function guardPost(unit, post = 0) {
    const idx = Math.max(0, state.squad.indexOf(unit))
    const angle = (idx * 1.57 + post * 1.57 + 0.35)
    const r = world.rooms[state.base.room]
    const cx = state.base.fireX + Math.cos(angle) * GUARD.PATROL_RADIUS
    const cz = state.base.fireZ + Math.sin(angle) * GUARD.PATROL_RADIUS
    return {
      x: Math.max(r.x + 0.8, Math.min(r.x + r.w - 0.8, cx)),
      z: Math.max(r.z + 0.8, Math.min(r.z + r.d - 0.8, cz)),
      angle
    }
  }

  function findRoleJob(unit) {
    const role = unit.role
    if (!role || role === ROLE_NONE) return null
    const alert = state.threat.warned || state.creatures.length > 0
    unit.idleReason = null

    if (role === 'rest') {
      const bed = state.structures.filter(s => s.built && buildingDef(s.kind).beds && s.sleepers.length < buildingDef(s.kind).beds)
        .sort((a, b) => buildingDef(b.kind).rest - buildingDef(a.kind).rest)[0]
      return { type: 'rest', phase: 'go', bedId: bed?.id ?? null, why: 'role', role: 'rest', workType: 'rest' }
    }
    if (role === 'guard') {
      const threat = state.creatures.find(c => Math.hypot(c.x - state.base.fireX, c.z - state.base.fireZ) < GUARD.INTERCEPT_RANGE)
      if (threat) return { type: 'defend', creatureId: threat.id, why: 'role', role: 'guard', workType: 'guard' }
      const post = ((unit.guardPost ?? 0) + 1) % 4
      unit.guardPost = post
      const pt = guardPost(unit, post)
      return { type: 'guard', x: pt.x, z: pt.z, faceAngle: pt.angle, phase: 'go', watchTime: 0, why: 'role', role: 'guard', workType: 'guard' }
    }
    if (role === 'builder') {
      let best = null, bd = Infinity
      for (const st of state.structures) {
        if (st.builderId || (st.built && !st.removing)) continue
        const d = Math.hypot(st.x - unit.x, st.z - unit.z)
        if (d < bd) { bd = d; best = st }
      }
      if (!best) { unit.idleReason = 'noPlans'; return null }
      return { type: best.built ? 'demolish' : 'build', structureId: best.id, phase: 'to-site', why: 'role', role: 'builder', workType: 'build' }
    }
    if (role === 'resources') {
      const stashed = state.stockpile.items.find(s => !s.dismantlingBy)
      if (stashed) return { type: 'dismantle', stashedId: stashed.id, phase: 'to-bench', why: 'role', role: 'resources', workType: 'salvage' }
      if (alert) { unit.idleReason = 'alert'; return null }
      let best = null, bs = Infinity
      for (const it of items) {
        if (it.status !== 'world' || it.food || !state.exploredRooms.has(it.room)) continue
        const s = itemScore(unit, it)
        if (s < bs) { bs = s; best = it }
      }
      if (best) return { type: 'haul', itemIndex: best.index, phase: 'to-item', why: 'role', role: 'resources', workType: 'haul' }
      const taken = state.squad.map(u => (u.task?.type === 'explore' || u.task?.type === 'search') ? u.task.room : null)
      const room = nearestUnexplored(unit, Infinity, 0, taken)
      if (room != null) return { type: 'explore', room, phase: 'go', why: 'role', role: 'resources', workType: 'explore' }
      unit.idleReason = 'noItems'
      return null
    }
    if (role === 'food') {
      if (state.stockpile.rations >= foodCap()) { unit.idleReason = 'full'; return null }
      const kitchen = freeKitchen(unit)
      if (kitchen) return { type: 'cook', kitchenId: kitchen.id, phase: 'go', why: 'role', role: 'food', workType: 'food' }
      if (alert) { unit.idleReason = 'alert'; return null }
      let best = null, bs = Infinity
      for (const it of items) {
        if (it.status !== 'world' || !state.exploredRooms.has(it.room)) continue
        const edible = it.food || (it.yields.rations ?? 0) > 0
        if (!edible) continue
        const s = itemScore(unit, it)
        if (s < bs) { bs = s; best = it }
      }
      if (best) return { type: 'haul', itemIndex: best.index, phase: 'to-item', why: 'role', role: 'food', workType: 'food' }
      const taken = state.squad.map(u => (u.task?.type === 'explore' || u.task?.type === 'search') ? u.task.room : null)
      const room = nearestUnexplored(unit, Infinity, 0, taken)
      if (room != null) return { type: 'explore', room, phase: 'go', why: 'role', role: 'food', workType: 'food' }
      unit.idleReason = 'noFood'
      return null
    }
    if (role === 'scout') {
      if (alert) { unit.idleReason = 'alert'; return null }
      let sv = null, bd = Infinity
      for (const c of state.survivors) {
        if (c.status !== 'waiting' || c.assignedTo || !state.knownSurvivors.includes(c.index)) continue
        const d = baseDistance(c.room)
        if (d < bd) { bd = d; sv = c }
      }
      if (sv) return { type: 'rescue', survivorIndex: sv.index, phase: 'go', why: 'role', role: 'scout', workType: 'rescue' }
      const taken = state.squad.map(u => (u.task?.type === 'explore' || u.task?.type === 'search') ? u.task.room : null)
      const room = nearestUnexplored(unit, Infinity, 0, taken, { preferFar: true })
      if (room != null) return { type: 'explore', room, phase: 'go', why: 'role', role: 'scout', workType: 'explore' }
      unit.idleReason = 'explored'
      return null
    }
    return null
  }

  function startJob(unit, job) {
    if (!job.why) job.why = 'work'
    setTask(unit, job, 'auto')
    if (job.type === 'build' || job.type === 'demolish') {
      const st = state.structures.find(s => s.id === job.structureId)
      st.builderId = unit.id
      const spot = workSpot(st)
      goTo(unit, spot.x, spot.z, st.room)
    } else if (job.type === 'dismantle') {
      const st = state.stockpile.items.find(s => s.id === job.stashedId)
      st.dismantlingBy = unit.id
      const bench = built('bench')[0]
      const spot = bench ? workSpot(bench) : { x: state.base.x + 0.95, z: state.base.z + 0.55 }
      job.bench = Boolean(bench)
      goTo(unit, spot.x, spot.z, bench ? bench.room : state.base.room)
    } else if (job.type === 'haul') {
      const it = items[job.itemIndex]
      it.status = 'reserved'
      it.reservedBy = unit.id
      goTo(unit, it.x, it.z, it.room)
    } else if (job.type === 'explore') {
      const r = world.rooms[job.room]
      goTo(unit, r.x + r.w / 2, r.z + r.d / 2, r.id)
    } else if (job.type === 'cook') {
      goToKitchen(unit, job)
    } else if (job.type === 'rescue') {
      const sv = state.survivors[job.survivorIndex]
      sv.status = 'targeted'
      sv.assignedTo = unit.id
      goTo(unit, sv.x, sv.z, sv.room)
    } else if (job.type === 'guard') {
      goTo(unit, job.x, job.z, state.base.room)
    } else if (job.type === 'defend') {
      const threat = state.creatures.find(c => c.id === job.creatureId)
      if (threat) goTo(unit, threat.x, threat.z, threat.room)
    } else if (job.type === 'rest') {
      const bed = job.bedId != null ? state.structures.find(s => s.id === job.bedId) : null
      if (bed) {
        bed.sleepers.push(unit.id)
        const spot = workSpot(bed)
        goTo(unit, spot.x, spot.z, bed.room)
      } else {
        const s = spotNearFire(unit, 1.15)
        goTo(unit, s.x, s.z, state.base.room)
      }
    }
  }
  function goToKitchen(unit, task) {
    const st = state.structures.find(s => s.id === task.kitchenId)
    st.cookId = unit.id
    st.cooking = false
    task.shift = 0
    const spot = workSpot(st)
    goTo(unit, spot.x, spot.z, st.room)
  }

  function startEat(unit, why = 'hungry') {
    const s = spotNearFire(unit, 1.2)
    setTask(unit, { type: 'eat', phase: 'go', why }, unit.mode === 'order' ? 'order' : 'auto')
    goTo(unit, s.x, s.z, state.base.room)
  }
  function startRest(unit, mode = 'auto', why = mode === 'order' ? 'order' : 'tired') {
    const bed = state.structures.filter(s => s.built && buildingDef(s.kind).beds && s.sleepers.length < buildingDef(s.kind).beds)
      .sort((a, b) => buildingDef(b.kind).rest - buildingDef(a.kind).rest)[0]
    setTask(unit, { type: 'rest', phase: 'go', bedId: bed?.id ?? null, why }, mode)
    if (bed) {
      bed.sleepers.push(unit.id)
      const spot = workSpot(bed)
      goTo(unit, spot.x, spot.z, bed.room)
    } else {
      const s = spotNearFire(unit, 1.15)
      goTo(unit, s.x, s.z, state.base.room)
    }
  }

  // What an auto person does next. Needs first, then their assigned role (if any), else camp priorities.
  function think(unit) {
    if (state.phase !== 'active') return
    const mealOpen = mealOpenFor(unit)
    if (state.stockpile.rations > 0 && (unit.hunger >= FOOD.SNACK_AT || (mealOpen && unit.hunger > FOOD.MEAL_FROM))) return startEat(unit, mealOpen ? 'meal' : 'hungry')
    if (unit.role === 'rest' && unit.auto) {
      const job = findRoleJob(unit)
      if (job) return startJob(unit, job)
    }
    if (unit.tiredness >= 75) return startRest(unit, 'auto', 'tired')
    // Auto-work off: eat and sleep, otherwise wait right here for the player.
    if (!unit.auto) return
    if (unit.role && unit.role !== ROLE_NONE) {
      const job = findRoleJob(unit)
      if (job) return startJob(unit, job)
      // Nothing left for this role right now: stand by the fire with the role idle reason visible.
      if (!atCamp(unit) || Math.hypot(unit.x - state.base.fireX, unit.z - state.base.fireZ) > 2.4) {
        const s = spotNearFire(unit, 1.6)
        setTask(unit, { type: 'idle', phase: 'go', why: 'role', role: unit.role }, 'auto')
        goTo(unit, s.x, s.z, state.base.room)
      }
      return
    }
    unit.idleReason = null
    // A long trip starts fed and rested.
    const fresh = unit.tiredness < 50 && (unit.hunger < 50 || state.stockpile.rations === 0)
    let best = null
    // Warned of an attack, or one is under way: everyone stays at camp work until it is over.
    const alert = state.threat.warned || state.creatures.length > 0
    for (let lvl = 3; lvl >= 1 && !best; lvl--) {
      for (const type of WORK_TYPES) {
        if (alert && type !== 'build' && type !== 'salvage' && type !== 'food') continue
        if (workLevel(type) !== lvl) continue
        const job = findJob(unit, type)
        if (job) job.workType = type
        if (alert && job && job.type !== 'cook' && type === 'food') continue
        if (job && !fresh && jobDistance(job) > CAMP_RADIUS * 2) continue
        if (job && (!best || job.cost < best.cost)) best = job
      }
    }
    // Everything in range is done: one person scouts beyond it rather than the whole camp sitting idle.
    if (!best && !fresh) {
      if (unit.hunger >= 50 && state.stockpile.rations > 0) return startEat(unit, 'hungry')
      if (unit.tiredness >= 50) return startRest(unit, 'auto', 'tired')
    }
    if (!best && fresh && !alert && (state.priorities.explore ?? 0) > 0 && !state.squad.some(u => u !== unit && u.task?.type === 'explore')) {
      const room = nearestUnexplored(unit)
      if (room != null) best = { type: 'explore', room, phase: 'go', cost: baseDistance(room), workType: 'explore' }
    }
    if (best) return startJob(unit, best)
    // Nothing to do: sit by the fire and rest a little.
    if (!atCamp(unit) || Math.hypot(unit.x - state.base.fireX, unit.z - state.base.fireZ) > 2.4) {
      const s = spotNearFire(unit, 1.6)
      setTask(unit, { type: 'idle', phase: 'go', why: 'nothing' }, 'auto')
      goTo(unit, s.x, s.z, state.base.room)
    }
  }

  // ---- Orders --------------------------------------------------------------------------------------
  const canOrder = unit => state.phase === 'active' && Boolean(unit)
  function dropCarried(unit) {
    // Dropping everything: a carried item goes back where it came from, not into the void.
    if (!unit.carryItem) return
    const it = items[unit.carryItem.itemIndex]
    if (it) { it.status = 'world'; it.reservedBy = null; nav.invalidateRoom(it.room) }
    unit.carryItem = null
  }
  function order(unitId, task, go) {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    dropCarried(unit)
    task.why = 'order'
    setTask(unit, task, 'order')
    go(unit)
    emit('command', { type: task.type, unitId })
    return true
  }
  // Go there and stay there until the player says otherwise.
  function commandMove(unitId, x, z) {
    return order(unitId, { type: 'hold', x, z, phase: 'go' }, u => goTo(u, x, z))
  }
  // Stay right here.
  function commandHold(unitId) {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    return order(unitId, { type: 'hold', x: unit.x, z: unit.z, phase: 'stay' }, u => { u.path = [] })
  }
  function commandScavenge(unitId, itemIndex = null) {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    let it = itemIndex != null ? items[itemIndex] : null
    if (it && it.status !== 'world') return false
    if (!it) {
      const job = findJob(unit, 'haul') || findJob(unit, 'food')
      it = job && items[job.itemIndex]
    }
    if (!it) return false
    return order(unitId, { type: 'haul', itemIndex: it.index, phase: 'to-item', far: baseDistance(it.room) > RADIO.RANGE }, u => {
      it.status = 'reserved'; it.reservedBy = u.id
      goTo(u, it.x, it.z, it.room)
    })
  }
  // Food trip: the crate that gives the most rations for the walk, wherever it is known.
  function commandFoodTrip(unitId) {
    const unit = getUnit(unitId)
    if (!canOrder(unit) || state.stockpile.rations >= foodCap()) return false
    let best = null, bs = -Infinity
    for (const it of items) {
      if (it.status !== 'world' || !it.food || !state.exploredRooms.has(it.room)) continue
      const s = it.yields.rations / (20 + baseDistance(it.room))
      if (s > bs) { bs = s; best = it }
    }
    if (!best) return commandSearch(unitId, 'food')
    return commandScavenge(unitId, best.index)
  }
  // Search: walk to unexplored rooms far out, look around, come back with news.
  function commandSearch(unitId, aim = 'any') {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    const room = nearestUnexplored(unit, Infinity, 25) ?? nearestUnexplored(unit)
    if (room == null) return false
    return order(unitId, { type: 'search', room, phase: 'go', aim, hops: 0, foundFood: 0 }, u => {
      const r = world.rooms[room]
      goTo(u, r.x + r.w / 2, r.z + r.d / 2, room)
    })
  }
  function commandRescue(unitId, survivorIndex = null) {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    let sv = survivorIndex != null ? state.survivors[survivorIndex] : null
    if (sv && (sv.status !== 'waiting' || !(state.knownSurvivors.includes(sv.index) || state.exploredRooms.has(sv.room)))) return false
    if (!sv) {
      let bd = Infinity
      for (const c of state.survivors) {
        if (c.status !== 'waiting' || !state.knownSurvivors.includes(c.index)) continue
        const d = baseDistance(c.room)
        if (d < bd) { bd = d; sv = c }
      }
    }
    if (!sv) return false
    return order(unitId, { type: 'rescue', survivorIndex: sv.index, phase: 'go' }, u => {
      sv.status = 'targeted'; sv.assignedTo = u.id
      goTo(u, sv.x, sv.z, sv.room)
    })
  }
  function commandRest(unitId) {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    dropCarried(unit)
    startRest(unit, 'order')
    return true
  }
  function commandDefend(unitId, creatureId = null) {
    const target = creatureId != null ? state.creatures.find(c => c.id === creatureId) : state.creatures[0]
    if (!target) return false
    return order(unitId, { type: 'defend', creatureId: target.id }, u => goTo(u, target.x, target.z, target.room))
  }
  // Build this plan, or take this marked building down, now.
  function commandBuild(unitId, structureId) {
    const st = state.structures.find(s => s.id === structureId)
    if (!st || (st.built && !st.removing)) return false
    const other = st.builderId && getUnit(st.builderId)
    if (other && other.id !== unitId) { if (other.mode === 'order') return false; endTask(other) }
    return order(unitId, { type: st.built ? 'demolish' : 'build', structureId, phase: 'to-site' }, u => {
      st.builderId = u.id
      const spot = workSpot(st)
      goTo(u, spot.x, spot.z, st.room)
    })
  }
  // Cook: work the given kitchen (or the nearest one), taking over from an auto cook if need be.
  function commandCook(unitId, kitchenId = null) {
    const unit = getUnit(unitId)
    if (!canOrder(unit)) return false
    const kitchens = built('cook')
    let st = kitchenId != null ? kitchens.find(k => k.id === kitchenId) : null
    if (kitchenId == null) st = freeKitchen(unit) ?? kitchens.find(k => getUnit(k.cookId)?.mode === 'auto') ?? null
    if (!st) return false
    if (st.cookId === unit.id) { unit.mode = 'order'; return true }
    const other = st.cookId && getUnit(st.cookId)
    if (other) { if (other.mode === 'order') return false; endTask(other) }
    return order(unitId, { type: 'cook', kitchenId: st.id, phase: 'go' }, u => goToKitchen(u, u.task))
  }
  // Cancel the player's order: the person is free again (Auto-work decides what happens next).
  function commandCancel(unitId) {
    const unit = getUnit(unitId)
    if (!unit || state.phase !== 'active' || unit.mode !== 'order') return false
    if (unit.carryItem && unit.task?.type === 'haul') { unit.mode = 'auto'; unit.task.why = 'finish'; return true }
    setTask(unit, null, 'auto')
    unit.path = []
    emit('command', { type: 'cancel', unitId })
    return true
  }
  const commandAuto = commandCancel
  // Auto-work switch, per person. Switching it off stops camp work at once (a carried item is delivered
  // first); the player's own orders are never touched.
  function setAuto(unitId, on) {
    const unit = getUnit(unitId)
    if (!unit) return false
    unit.auto = Boolean(on)
    if (!unit.auto && unit.mode === 'auto' && unit.task && (unit.task.why === 'work' || unit.task.why === 'role')) {
      if (unit.carryItem) unit.task.why = 'finish'
      else { setTask(unit, null, 'auto'); unit.path = [] }
    }
    return true
  }
  // Assign a persistent role ('none' | 'resources' | 'food' | 'builder' | 'scout' | 'guard' | 'rest').
  // Immediately switches away from non-carrying tasks so the role starts right away; direct orders
  // given *after* this still override the role temporarily until done or cancelled.
  function setRole(unitId, role) {
    const unit = getUnit(unitId)
    if (!unit || (role !== ROLE_NONE && !ROLES.includes(role))) return false
    unit.role = role
    unit.idleReason = null
    if (role !== ROLE_NONE) unit.auto = true
    if (unit.carryItem && unit.task?.type === 'haul') {
      unit.mode = 'auto'
      unit.task.why = 'finish'
    } else if (state.phase === 'active') {
      setTask(unit, null, 'auto')
      unit.path = []
    }
    emit('command', { type: 'role', unitId, role })
    return true
  }
  // The same switch for the whole camp, and for everyone who joins later.
  function setAutoAll(on) {
    state.autoDefault = Boolean(on)
    for (const u of state.squad) setAuto(u.id, on)
    return true
  }
  // Why a person is doing what they do: order | finish | meal | hungry | tired | role | work | nothing |
  // off (Auto-work off, waiting) | threat | fear | setup | joining.
  function whyOf(u) {
    if (state.phase === 'founding') return 'setup'
    if (u.panic) return 'fear'
    const t = u.task
    if (!t) return !u.auto ? 'off' : (u.role && u.role !== ROLE_NONE ? 'role' : 'nothing')
    if (u.mode === 'order') return 'order'
    if (t.type === 'move') return 'joining'
    if (t.type === 'defend') return t.why === 'role' ? 'role' : 'threat'
    return t.why ?? 'work'
  }

  function setPriority(type, level) {
    if (!WORK_TYPES.includes(type)) return false
    state.priorities[type] = Math.max(0, Math.min(3, level))
    return true
  }
  function setPreset(name) {
    const p = PRIORITY_PRESETS[name]
    if (!p) return false
    Object.assign(state.priorities, p)
    return true
  }
  function setRange(name) {
    if (!(name in WORK_RANGES)) return false
    state.range = name
    return true
  }
  function spendSkill(unitId, skill) {
    const u = getUnit(unitId)
    if (!u || u.points <= 0 || !SKILLS.includes(skill) || u.skills[skill] >= SKILL_MAX) return false
    u.skills[skill]++
    u.points--
    emit('command', { type: 'skill', unitId, skill })
    return true
  }
  function gainXp(u, amount) {
    if (state.phase !== 'active') return
    u.xp += amount
    const need = XP_PER_LEVEL(u.level)
    if (u.xp >= need && u.level < SKILLS.length * SKILL_MAX) {
      u.xp -= need
      u.level++
      u.points++
      addLog('log.levelUp', { who: u.name }, 'good')
      notify('note.levelUp', { who: u.name }, { tone: 'good', icon: 'star' })
      emit('levelup', { unitId: u.id })
    }
  }

  function setSpeed(next) {
    if (!CLOCK.SPEEDS.includes(next)) return
    if (next === 0) {
      if (state.speed > 0) state.prevSpeed = state.speed
      state.speed = 0
      state.paused = true
    } else {
      state.speed = next
      state.prevSpeed = next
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
      const dx = wp.x - entity.x, dz = wp.z - entity.z
      const dist = Math.hypot(dx, dz)
      if (dist > 1e-4) entity.facing = Math.atan2(dx, dz)
      if (dist <= remain) {
        entity.x = wp.x; entity.z = wp.z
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
  // Work in progress: returns true once the work is done.
  function work(unit, dt, duration) {
    unit.animation = ANIMATIONS.WORK
    if (!unit.workDuration) unit.workDuration = duration
    const starving = unit.hunger >= FOOD.STARVING ? 0.7 : 1
    const rate = unit.workMult * (1 + unit.skills.work * SKILL_EFFECT.work) * (1 - DARK_SLOW * darkFactor(unit)) * starving * (isLit(unit.x, unit.z) && built('light').length ? 1.1 : 1)
    unit.workTimer += dt * rate
    gainXp(unit, dt)
    if (unit.workTimer < unit.workDuration) return false
    unit.workTimer = 0
    unit.workDuration = 0
    return true
  }

  // ---- One person, one step ------------------------------------------------------------------------
  function updateUnit(unit, dt) {
    revealAround(unit, unit.x, unit.z, UNIT_DEFAULTS.BASE_SIGHT_RADIUS + unit.sightBonus + unit.skills.dark * 2)
    const active = state.phase === 'active'
    const task = unit.task
    const resting = task?.type === 'rest' && task.phase === 'sleep'
    if (active) {
      unit.hunger = Math.min(100, unit.hunger + FOOD.HUNGER_PER_SEC * dt)
      if (resting) {
        const bed = task.bedId != null ? state.structures.find(s => s.id === task.bedId) : null
        const mult = bed ? buildingDef(bed.kind).rest : 1
        unit.tiredness = Math.max(0, unit.tiredness - UNIT_DEFAULTS.REST_RECOVER_PER_SEC * mult * dt)
      } else if (!task || task.type === 'idle' || task.type === 'eat' || (task.type === 'hold' && task.phase === 'stay')) {
        unit.tiredness = Math.max(0, unit.tiredness - (atCamp(unit) ? 0.5 : -0.08) * dt)
      } else {
        unit.tiredness = Math.min(100, unit.tiredness + UNIT_DEFAULTS.TIRED_ACTIVE_PER_SEC * unit.fatigueMult * dt)
      }
      const dark = darkFactor(unit)
      if (dark > 0) gainXp(unit, dt * 0.4)
      // Far away and in trouble: they call it in.
      const far = baseDistance(unit.room) > RADIO.RANGE
      const onTrip = unit.mode === 'order' || task?.why === 'role'
      if (far && !unit.far && task && task.phase !== 'home' && task.phase !== 'to-base') {
        const t = task.type
        const line = t === 'search' || t === 'explore' ? 'outSearch' : t === 'rescue' ? 'outRescue' : t === 'haul' && items[task.itemIndex]?.food ? 'outFood' : 'far'
        if (onTrip) radio(unit, line, { name: state.survivors[task.survivorIndex]?.name ?? '' })
      }
      unit.far = far
      // An order never stops for food or sleep, so the player hears about it once per order.
      if (unit.mode === 'order' && !task.warned && (unit.hunger >= FOOD.STARVING || unit.tiredness >= 95)) {
        task.warned = true
        notify(unit.hunger >= FOOD.STARVING ? 'note.orderHungry' : 'note.orderTired', { who: unit.name }, { tone: 'warn', icon: unit.hunger >= FOOD.STARVING ? 'food' : 'rest' })
      }
      if (far && onTrip && unit.hunger > 80 && !task.saidHungry) { task.saidHungry = true; radio(unit, 'hungry') }
      if (far && onTrip && unit.tiredness > 85 && !task.saidTired) { task.saidTired = true; radio(unit, 'tired') }
      // Worn out on camp work: drop it and sleep (a carried item is finished first).
      if (unit.mode === 'auto' && unit.tiredness >= 95 && task && !unit.carryItem && !['rest', 'eat', 'defend'].includes(task.type)) { startRest(unit); return }
    }

    // A creature at camp: guards intercept widely and always stand ground; others fight if brave.
    if (active && state.creatures.length && atCamp(unit) && unit.mode === 'auto' && !unit.carryItem) {
      const isGuard = unit.role === 'guard' && unit.auto
      const threat = state.creatures.find(c => Math.hypot(c.x - state.base.fireX, c.z - state.base.fireZ) < (isGuard ? GUARD.INTERCEPT_RANGE : 7))
      if (threat) {
        gainXp(unit, dt * 0.6)
        const brave = isGuard || unit.skills.nerve >= 1 || state.morale >= 45
        const d = Math.hypot(threat.x - unit.x, threat.z - unit.z)
        if (brave && unit.tiredness < (isGuard ? 95 : 90)) {
          if (task?.type !== 'defend') setTask(unit, { type: 'defend', creatureId: threat.id, auto: true, why: isGuard ? 'role' : 'threat', role: isGuard ? 'guard' : undefined }, 'auto')
        } else if (d < 4 && !unit.panic) {
          setTask(unit, null, 'auto')
          unit.panic = true
          const s = spotNearFire(unit, 0.9)
          goTo(unit, s.x, s.z, state.base.room)
        }
      }
    }

    const starving = unit.hunger >= FOOD.STARVING ? 0.85 : 1
    const tiredPenalty = unit.tiredness > 85 ? 0.72 : 1
    const carry = unit.carryItem ? UNIT_DEFAULTS.CARRY_SPEED_MULT * (1 + unit.skills.carry * SKILL_EFFECT.carry) : 1
    const speed = UNIT_DEFAULTS.BASE_WALK_SPEED * unit.speedMult * tiredPenalty * carry * starving * (1 - 0.15 * darkFactor(unit))
    if (unit.carryItem && unit.path?.length) gainXp(unit, dt * 0.5)

    if (!task) {
      if (unit.panic) {
        if (moveAlongPath(unit, dt, speed)) unit.animation = ANIMATIONS.IDLE
        else unit.animation = ANIMATIONS.RUN
        if (!state.creatures.length) unit.panic = false
        return
      }
      unit.state = 'idle'
      unit.animation = ANIMATIONS.IDLE
      if (active) think(unit)
      return
    }

    const walk = () => { unit.animation = unit.carryItem ? ANIMATIONS.CARRY : ANIMATIONS.RUN; return moveAlongPath(unit, dt, speed) }

    switch (task.type) {
      case 'plant-flag':
        if (!task.arrived) {
          if (walk()) {
            task.arrived = true
            unit.state = 'plant-flag'
            unit.workDuration = UNIT_DEFAULTS.PLANT_FLAG_TIME
            emit('flag-plant', { unitId: unit.id })
          }
        } else {
          unit.animation = ANIMATIONS.PLANT_FLAG
          unit.workTimer += dt
          state.base.flagProgress = Math.min(1, unit.workTimer / unit.workDuration)
          if (unit.workTimer >= unit.workDuration) finishCampSetup()
        }
        return
      case 'setup-camp':
        if (!task.arrived) { if (walk()) task.arrived = true } else unit.animation = ANIMATIONS.WORK
        return
      case 'idle':
        if (walk()) { unit.animation = ANIMATIONS.IDLE; task.phase = 'sit'; if ((task.wait = (task.wait ?? 0) + dt) > 3) endTask(unit) }
        return
      case 'move':
        if (walk()) endTask(unit)
        return
      case 'hold':
        if (task.phase === 'go') { if (walk()) task.phase = 'stay'; return }
        unit.animation = ANIMATIONS.IDLE
        return
      case 'guard': {
        if (task.phase === 'go') {
          if (walk()) { task.phase = 'watch'; task.watchTime = 0 }
          return
        }
        unit.animation = ANIMATIONS.IDLE
        unit.facing = task.faceAngle ?? unit.facing
        task.watchTime = (task.watchTime ?? 0) + dt
        if (task.watchTime >= GUARD.WATCH_SECONDS) endTask(unit)
        return
      }
      case 'eat': {
        if (task.phase === 'go') { if (walk()) { task.phase = 'eating'; unit.workDuration = 0 } return }
        unit.animation = 'sit'
        unit.workTimer += dt
        if (unit.workTimer < 1.6) return
        if (state.stockpile.rations > 0) {
          state.stockpile.rations--
          const kitchen = built('meal')[0]
          unit.hunger = Math.max(0, unit.hunger - (kitchen ? buildingDef(kitchen.kind).meal : FOOD.MEAL))
          unit.ateAt = state.gameTime
          state.stats.meals++
          if (state.meal.last !== null && state.gameTime - state.meal.last < 120) state.meal.served.push(unit.id)
          emit('eat', { unitId: unit.id })
          if (state.stockpile.rations === 0) {
            addLog('log.foodOut', {}, 'danger')
            notify('note.foodOut', {}, { tone: 'danger', icon: 'food' })
          }
        }
        endTask(unit)
        return
      }
      case 'rest': {
        if (task.phase === 'go') { if (walk()) task.phase = 'sleep'; return }
        unit.animation = 'rest'
        const keepResting = unit.role === 'rest' && task.why === 'role'
        const hungryForMeal = unit.mode !== 'order' && state.stockpile.rations > 0 && (unit.hunger >= FOOD.SNACK_AT + 10 || (mealOpenFor(unit) && unit.hunger > FOOD.MEAL_FROM && keepResting))
        if (hungryForMeal || (!keepResting && unit.tiredness <= 8)) endTask(unit)
        return
      }
      case 'haul': {
        const it = items[task.itemIndex]
        if (task.phase === 'to-item') {
          if (!it || it.status !== 'reserved' || it.reservedBy !== unit.id) { endTask(unit); return }
          if (walk()) task.phase = 'picking'
        } else if (task.phase === 'picking') {
          if (!work(unit, dt, UNIT_DEFAULTS.SCAVENGE_TIME)) return
          it.status = 'carried'
          it.reservedBy = null
          nav.invalidateRoom(it.room)
          unit.carryItem = { itemIndex: it.index, kind: it.kind, category: it.category, food: it.food, yields: { ...it.yields } }
          task.phase = 'to-base'
          const drop = spotNearFire(unit, 1.35)
          goTo(unit, drop.x, drop.z, state.base.room)
          emit('pickup', { unitId: unit.id, itemIndex: it.index, kind: it.kind })
          if (baseDistance(it.room) > RADIO.RANGE) {
            if (it.food) radio(unit, 'foundFood', { n: it.yields.rations }, { key: 'note.foodFound', params: { who: unit.name, n: it.yields.rations }, tone: 'good', icon: 'food' })
            else if (unit.mode === 'order' || task.why === 'role') radio(unit, 'gotItem', { item: it.kind })
          }
        } else if (walk()) {
          const c = unit.carryItem
          unit.carryItem = null
          state.stats.itemsCollected++
          if (c.food) {
            const room = foodCap() - state.stockpile.rations
            const gain = Math.max(0, Math.min(room, c.yields.rations))
            state.stockpile.rations += gain
            it.status = 'dismantled'
            addLog(gain < c.yields.rations ? 'log.foodFull' : 'log.food', { who: unit.name, n: gain }, 'good')
          } else {
            it.status = 'stashed'
            state.stockpile.items.push({ id: state.nextId++, itemIndex: c.itemIndex, kind: c.kind, yields: c.yields, dismantlingBy: null })
            addLog('log.stashed', { who: unit.name, item: c.kind }, 'good')
          }
          emit('deliver', { unitId: unit.id, kind: c.kind })
          endTask(unit)
        }
        return
      }
      case 'dismantle': {
        const st = state.stockpile.items.find(s => s.id === task.stashedId)
        if (!st) { endTask(unit); return }
        if (task.phase === 'to-bench') { if (walk()) task.phase = 'working'; return }
        if (!work(unit, dt, UNIT_DEFAULTS.DISMANTLE_TIME * (task.bench ? 0.55 : 1))) return
        const yields = { ...st.yields }
        if (task.bench) {
          const main = Object.entries(yields).sort((a, b) => b[1] - a[1])[0]
          if (main) yields[main[0]]++
        }
        for (const [mat, qty] of Object.entries(yields)) {
          if (mat === 'rations') state.stockpile.rations = Math.min(foodCap(), state.stockpile.rations + qty)
          else state.stockpile.materials[mat] = (state.stockpile.materials[mat] ?? 0) + qty
        }
        state.stockpile.items = state.stockpile.items.filter(s => s.id !== st.id)
        if (items[st.itemIndex]) items[st.itemIndex].status = 'dismantled'
        state.stats.itemsDismantled++
        addLog('log.dismantled', { who: unit.name, item: st.kind, yields }, 'good')
        emit('dismantle', { unitId: unit.id, kind: st.kind, yields })
        endTask(unit)
        return
      }
      case 'build': {
        const st = state.structures.find(s => s.id === task.structureId)
        if (!st || st.built) { endTask(unit); return }
        if (task.phase === 'to-site') { if (walk()) { task.phase = 'working'; unit.workTimer = st.progress * st.buildTime; unit.workDuration = st.buildTime } return }
        unit.facing = Math.atan2(st.x - unit.x, st.z - unit.z)
        const done = work(unit, dt, st.buildTime)
        st.progress = Math.min(1, Math.max(st.progress, unit.workTimer / st.buildTime))
        if (!done) return
        st.built = true
        st.progress = 1
        st.hp = st.maxHp
        st.builderId = null
        st.moving = false
        state.stats.structuresBuilt++
        state.morale = Math.min(MORALE_STUB.MAX, state.morale + MORALE_STUB.CRAFT_BONUS)
        addLog('log.built', { who: unit.name, kind: st.kind }, 'good')
        emit('craft', { unitId: unit.id, kind: st.kind, structureId: st.id })
        if (buildingDef(st.kind).radio) { state.radioPostAt = state.gameTime; notify('note.radioPost', {}, { tone: 'good', icon: 'radio' }) }
        endTask(unit)
        return
      }
      case 'cook': {
        const st = state.structures.find(s => s.id === task.kitchenId)
        if (!st || !st.built || st.cookId !== unit.id) { endTask(unit); return }
        if (task.phase === 'go') { if (walk()) task.phase = 'cooking'; return }
        // Stop for food, sleep, a full stock or, on camp work, at the end of a shift.
        const ordered = unit.mode === 'order'
        const hungry = state.stockpile.rations > 0 && (unit.hunger >= FOOD.SNACK_AT || (mealOpenFor(unit) && unit.hunger > FOOD.MEAL_FROM))
        const shiftOver = task.shift >= FOOD.COOK_SHIFT
        if (!ordered && (hungry || unit.tiredness >= 75 || state.stockpile.rations >= foodCap() || shiftOver)) { endTask(unit); return }
        // An ordered cook keeps the kitchen until told otherwise; with the stock full they wait at it.
        if (state.stockpile.rations >= foodCap()) { st.cooking = false; unit.animation = ANIMATIONS.IDLE; return }
        unit.facing = Math.atan2(st.x - unit.x, st.z - unit.z)
        unit.animation = ANIMATIONS.WORK
        st.cooking = true
        task.shift += dt
        const starving = unit.hunger >= FOOD.STARVING ? 0.7 : 1
        st.cooked = (st.cooked ?? 0) + kitchenRate(st, unit) * starving * dt * CLOCK.GAME_MINUTES_PER_REAL_SEC / DAY
        gainXp(unit, dt * 0.8)
        if (st.cooked >= 1) {
          st.cooked -= 1
          state.stockpile.rations = Math.min(foodCap(), state.stockpile.rations + 1)
          state.stats.cooked = (state.stats.cooked ?? 0) + 1
          emit('cooked', { unitId: unit.id, structureId: st.id })
        }
        return
      }
      case 'demolish': {
        const st = state.structures.find(s => s.id === task.structureId)
        if (!st || !st.removing) { endTask(unit); return }
        const time = buildingDef(st.kind).time * 0.5
        if (task.phase === 'to-site') { if (walk()) { task.phase = 'working'; unit.workTimer = (1 - st.progress) * time; unit.workDuration = time } return }
        unit.facing = Math.atan2(st.x - unit.x, st.z - unit.z)
        const done = work(unit, dt, time)
        st.progress = Math.max(0, 1 - unit.workTimer / time)
        if (!done) return
        spend(buildingDef(st.kind).cost, +1)
        releaseUsers(st)
        dropStructure(st)
        addLog('log.takenDown', { who: unit.name, kind: st.kind, yields: { ...buildingDef(st.kind).cost } }, 'good')
        emit('dismantle', { unitId: unit.id, kind: st.kind, yields: buildingDef(st.kind).cost })
        endTask(unit)
        return
      }
      case 'explore': {
        if (task.phase === 'go') {
          if (walk() || state.exploredRooms.has(task.room)) { task.phase = 'look'; unit.workTimer = 0; unit.path = [] }
          return
        }
        if (work(unit, dt, 1.2)) endTask(unit)
        return
      }
      case 'search': {
        if (task.phase === 'go') {
          if (!walk()) return
          task.phase = 'look'
          return
        }
        if (task.phase === 'look') {
          if (!work(unit, dt, 2)) return
          task.hops++
          const next = task.hops < 3 ? nearestUnexplored(unit, Infinity, baseDistance(unit.room)) : null
          if (next != null && baseDistance(next) < baseDistance(unit.room) + 30) {
            task.room = next
            task.phase = 'go'
            const r = world.rooms[next]
            goTo(unit, r.x + r.w / 2, r.z + r.d / 2, next)
            return
          }
          // Report and come home.
          const food = task.foundFood
          if (food) radio(unit, 'searchFood', { n: food }, { key: 'note.searchFood', params: { who: unit.name, n: food }, tone: 'good', icon: 'food' })
          else radio(unit, 'searchDone')
          task.phase = 'home'
          const s = spotNearFire(unit, 1.6)
          goTo(unit, s.x, s.z, state.base.room)
          return
        }
        if (walk()) endTask(unit)
        return
      }
      case 'rescue': {
        const sv = state.survivors[task.survivorIndex]
        if (!sv || sv.status === 'rescued') { endTask(unit); return }
        if (task.phase === 'go') { if (walk()) task.phase = 'talk'; return }
        if (task.phase === 'talk') {
          if (!work(unit, dt, UNIT_DEFAULTS.RESCUE_TIME)) return
          sv.status = 'rescued'
          sv.assignedTo = null
          const newcomer = newPerson({ ...sv, id: `survivor-${sv.index}`, suitColor: '#e4be38' }, sv.x, sv.z, sv.room, { hunger: 45, tiredness: 40, mode: 'auto', auto: state.autoDefault })
          newcomer.task = { type: 'move', targetX: state.base.x, targetZ: state.base.z }
          newcomer.state = 'move'
          newcomer.animation = ANIMATIONS.RUN
          newcomer.path = nav.findPath(sv.x, sv.z, state.base.x, state.base.z, { startRoom: sv.room, goalRoom: state.base.room }) ?? []
          state.squad.push(newcomer)
          state.stats.survivorsRescued++
          state.morale = Math.min(MORALE_STUB.MAX, state.morale + MORALE_STUB.RESCUE_BONUS)
          addLog('log.rescued', { who: unit.name, name: sv.name }, 'good')
          radio(unit, 'rescued', { name: sv.name }, { key: 'note.rescued', params: { who: unit.name, name: sv.name }, tone: 'good', icon: 'rescue' })
          emit('rescue', { unitId: unit.id, newcomerId: newcomer.id })
          task.phase = 'home'
          const s = spotNearFire(unit, 1.6)
          goTo(unit, s.x, s.z, state.base.room)
          return
        }
        if (walk()) endTask(unit)
        return
      }
      case 'defend': {
        const threat = state.creatures.find(c => c.id === task.creatureId)
        if (!threat) { endTask(unit); return }
        const dist = Math.hypot(threat.x - unit.x, threat.z - unit.z)
        if (dist > 2.2) {
          if (!unit.path.length || (task.retarget = (task.retarget ?? 0) + dt) > 1) { task.retarget = 0; goTo(unit, threat.x, threat.z, threat.room) }
          walk()
        } else {
          unit.animation = 'defend'
          unit.facing = Math.atan2(threat.x - unit.x, threat.z - unit.z)
          threat.hp -= CREATURE.DEFEND_DPS * (1 + 0.25 * unit.skills.nerve) * dt
          gainXp(unit, dt)
        }
        return
      }
      default:
        endTask(unit)
    }
  }

  // ---- Meals ---------------------------------------------------------------------------------------
  function updateMeals() {
    if (state.phase !== 'active') return
    const day = Math.floor(state.gameTime / DAY), minute = state.gameTime % DAY
    for (const m of FOOD.MEALS) {
      const at = day * DAY + m
      if (minute >= m && minute < m + 20 && state.meal.last !== at) {
        state.meal.last = at
        state.meal.served = []
        const need = state.squad.filter(u => u.hunger > FOOD.MEAL_FROM).length
        if (need) addLog(state.stockpile.rations >= need ? 'log.meal' : state.stockpile.rations > 0 ? 'log.mealShort' : 'log.mealNone', { n: Math.min(need, state.stockpile.rations), need }, state.stockpile.rations >= need ? 'info' : 'warn')
        emit('meal', {})
        // People busy in camp stop for food; those away eat when back.
        for (const u of state.squad) {
          if (u.mode === 'auto' && u.auto && (u.task?.why === 'work' || u.task?.why === 'role') && atCamp(u) && !u.carryItem && u.hunger > FOOD.MEAL_FROM && state.stockpile.rations > 0 && u.task?.type !== 'defend' && u.task?.type !== 'eat') startEat(u, 'meal')
        }
      }
    }
  }

  // ---- Creatures -----------------------------------------------------------------------------------
  function spawnCreature() {
    if (!state.base) return
    const scored = world.rooms
      .filter(r => r.id !== state.base.room && world.areas[r.area].kind !== 'pool')
      .map(r => ({ r, d: baseDistance(r.id) }))
      .filter(o => Number.isFinite(o.d) && o.d >= 22)
      .sort((a, b) => Math.abs(a.d - 36) - Math.abs(b.d - 36))
    const pick = scored[Math.floor(random() * Math.min(4, scored.length))]?.r ?? world.rooms.at(-1)
    const cx = pick.x + pick.w / 2, cz = pick.z + pick.d / 2
    const hp = CREATURE.MAX_HP + state.threat.attacks * CREATURE.HP_PER_ATTACK
    const c = {
      id: state.nextId++, x: cx, z: cz, room: pick.id, facing: 0, state: 'stalk', animation: ANIMATIONS.RUN,
      hp, maxHp: hp, attackCooldown: 0, atCamp: 0, leaving: false,
      path: nav.findPath(cx, cz, state.base.fireX, state.base.fireZ, { startRoom: pick.id, goalRoom: state.base.room }) ?? []
    }
    state.creatures.push(c)
    state.threat.attacks++
    state.stats.attacks++
    addLog('log.creature', {}, 'danger')
    notify('note.creature', {}, { tone: 'danger', icon: 'creature' })
    emit('alert', { type: 'creature-spawn', creatureId: c.id })
    return c
  }
  function scheduleNext() {
    state.threat.nextAttack = state.gameTime + between(CREATURE.INTERVAL_DAYS) * DAY
    state.threat.warned = false
  }
  function updateCreatures(dt) {
    if (state.phase !== 'active' || !state.base) return
    const t = state.threat
    if (t.nextAttack !== null && !state.creatures.length) {
      if (!t.warned && state.gameTime >= t.nextAttack - CREATURE.WARNING_MINUTES) {
        t.warned = true
        addLog('log.warning', {}, 'warn')
        emit('creature-warning', {})
        const away = state.squad.find(u => baseDistance(u.room) > RADIO.RANGE)
        if (away) radio(away, 'creatureNear', {}, { key: 'note.warning', params: { who: away.name }, tone: 'warn', icon: 'creature' })
        else notify('note.warningCamp', {}, { tone: 'warn', icon: 'creature' })
      }
      if (state.gameTime >= t.nextAttack) { spawnCreature(); t.nextAttack = null }
    }
    const jammers = built('jam'), lamps = built('light')
    for (let i = state.creatures.length - 1; i >= 0; i--) {
      const c = state.creatures[i]
      const jammed = jammers.filter(j => Math.hypot(c.x - j.x, c.z - j.z) < buildingDef(j.kind).jam)
      if (jammed.length) c.hp -= CREATURE.JAMMER_DAMAGE_PER_SEC * jammed.length * dt
      const lit = lamps.some(l => Math.hypot(c.x - l.x, c.z - l.z) < buildingDef(l.kind).light)
      if (c.hp <= 0 || (c.leaving && !c.path.length)) {
        state.creatures.splice(i, 1)
        if (c.hp <= 0) {
          state.stats.creaturesRepelled++
          addLog('log.repelled', {}, 'good')
          notify('note.repelled', {}, { tone: 'good', icon: 'defend' })
          emit('creature-repelled', { creatureId: c.id })
        } else {
          addLog('log.creatureLeft', {}, 'info')
          emit('creature-left', { creatureId: c.id })
        }
        if (!state.creatures.length) scheduleNext()
        continue
      }
      if (c.leaving) { c.animation = ANIMATIONS.RUN; moveAlongPath(c, dt, CREATURE.WALK_SPEED); continue }
      const toFire = Math.hypot(c.x - state.base.fireX, c.z - state.base.fireZ)
      const wall = state.structures.find(s => s.built && buildingDef(s.kind).defense && Math.hypot(s.x - c.x, s.z - c.z) < 2.1)
      if (wall || toFire <= CREATURE.ATTACK_RANGE + 0.6) {
        c.state = 'attack'
        c.animation = ANIMATIONS.WORK
        c.atCamp += dt
        if (wall) c.facing = Math.atan2(wall.x - c.x, wall.z - c.z)
        c.attackCooldown -= dt
        if (c.attackCooldown <= 0) {
          c.attackCooldown = CREATURE.ATTACK_COOLDOWN
          emit('creature-attack', { creatureId: c.id })
          if (wall) damageStructure(wall, CREATURE.WALL_DAMAGE)
          else {
            const near = state.structures.filter(s => Math.hypot(s.x - c.x, s.z - c.z) < 3)
            if (near.length) damageStructure(near[0], CREATURE.CAMP_DAMAGE)
            const victim = state.squad.filter(u => Math.hypot(u.x - c.x, u.z - c.z) < 2.6).sort((a, b) => a.skills.nerve - b.skills.nerve)[0]
            if (victim) { victim.tiredness = Math.min(100, victim.tiredness + 22); state.morale = Math.max(0, state.morale - 1 * (1 - victim.skills.nerve * SKILL_EFFECT.nerve)) }
          }
        }
        if (c.atCamp > CREATURE.GIVE_UP_SECONDS) leave(c)
      } else {
        c.state = 'approach'
        c.animation = ANIMATIONS.RUN
        if (!c.path.length) c.path = nav.findPath(c.x, c.z, state.base.fireX, state.base.fireZ, { startRoom: c.room, goalRoom: state.base.room }) ?? []
        const spd = CREATURE.WALK_SPEED * (jammed.length ? CREATURE.JAMMED_SPEED_MULT : 1) * (lit ? CREATURE.LIT_SPEED_MULT : 1)
        moveAlongPath(c, dt, spd)
        c.atCamp += dt * 0.25
        if (c.atCamp > CREATURE.GIVE_UP_SECONDS) leave(c)
      }
    }
  }
  function leave(c) {
    if (c.leaving) return
    c.leaving = true
    const far = world.rooms.filter(r => baseDistance(r.id) > 30)
    const r = far[Math.floor(random() * far.length)] ?? world.rooms[0]
    c.path = nav.findPath(c.x, c.z, r.x + r.w / 2, r.z + r.d / 2, { startRoom: c.room, goalRoom: r.id }) ?? []
  }

  // ---- Radio post: calls from survivors nobody has found yet ----------------------------------------
  function updateRadioPost() {
    if (state.radioPostAt === null || !hasRadioPost()) return
    if (state.gameTime - state.radioPostAt < DAY * 0.45) return
    state.radioPostAt = state.gameTime
    const unknown = state.survivors.filter(sv => sv.status === 'waiting' && !state.knownSurvivors.includes(sv.index))
      .sort((a, b) => baseDistance(a.room) - baseDistance(b.room))[0]
    if (!unknown) return
    state.knownSurvivors.push(unknown.index)
    addLog('log.radioCall', { name: unknown.name }, 'good')
    notify('note.radioCall', { name: unknown.name }, { tone: 'good', icon: 'radio', radioFrom: unknown.name, line: 'call' })
    emit('radio', { unitId: null, name: unknown.name, line: 'call', params: {} })
    emit('survivor-found', { survivorIndex: unknown.index })
  }

  function updateMorale(dt) {
    if (state.phase !== 'active' || !state.base) return
    let delta = MORALE_STUB.CAMPFIRE_GAIN_PER_SEC
    for (const s of state.structures) if (s.built && buildingDef(s.kind).morale) delta += buildingDef(s.kind).morale
    let loss = 0
    for (const u of state.squad) {
      const calm = 1 - Math.min(0.75, u.moraleResist + u.skills.nerve * SKILL_EFFECT.nerve)
      if (u.hunger >= FOOD.STARVING) loss += MORALE_STUB.HUNGRY_LOSS_PER_SEC * calm
      if (u.tiredness > 92) loss += MORALE_STUB.TIRED_LOSS_PER_SEC * calm
    }
    if (state.creatures.some(c => c.state === 'attack')) loss += MORALE_STUB.CREATURE_LOSS_PER_SEC
    state.morale = Math.max(MORALE_STUB.MIN, Math.min(MORALE_STUB.MAX, state.morale + (delta - loss) * dt))
    if (state.morale <= 0) {
      state.phase = 'gameover'
      setSpeed(0)
      addLog('log.gameover', {}, 'danger')
      emit('gameover', { day: formatClock(state.gameTime).day })
    }
  }

  function step(realDt) {
    if (state.paused || state.speed === 0 || state.phase === 'gameover') return
    const dt = Math.min(0.25, Math.max(0, realDt)) * state.speed
    if (dt <= 0) return
    state.elapsedSeconds += dt
    state.gameTime += dt * CLOCK.GAME_MINUTES_PER_REAL_SEC
    updateMeals()
    for (const unit of [...state.squad]) updateUnit(unit, dt)
    updateCreatures(dt)
    updateRadioPost()
    updateMorale(dt)
  }

  // What the camp is doing right now, for the interface: activity -> count.
  function campSummary() {
    const out = {}
    for (const u of state.squad) {
      const k = activityKind(u)
      out[k] = (out[k] ?? 0) + 1
    }
    return out
  }
  function activityKind(u) {
    const t = u.task?.type
    if (u.panic) return 'hide'
    if (!t || t === 'idle') return 'idle'
    if (t === 'haul') return u.carryItem?.food || items[u.task.itemIndex]?.food ? 'food' : 'haul'
    if (t === 'dismantle') return 'salvage'
    if (t === 'cook') return 'cook'
    if (t === 'plant-flag' || t === 'setup-camp') return 'setup'
    return t
  }
  function daysOfFood() {
    const perDay = Math.max(1, state.squad.length)
    return state.stockpile.rations / perDay
  }

  // Save games: plain data that refers to items, survivors and structures by index or id.
  function serialize() {
    const { world: _w, exploredRooms, ...rest } = state
    return JSON.parse(JSON.stringify({ ...rest, exploredRooms: [...exploredRooms], version: 3 }))
  }
  function restore(data) {
    if (!data || data.version !== 3 || data.seed !== world.seed || data.items?.length !== items.length) return false
    const copy = JSON.parse(JSON.stringify(data))
    copy.items.forEach((it, i) => Object.assign(items[i], it))
    copy.survivors.forEach((sv, i) => Object.assign(state.survivors[i], sv))
    for (const key of Object.keys(copy)) {
      if (key === 'items' || key === 'survivors' || key === 'exploredRooms' || key === 'seed' || key === 'version') continue
      state[key] = copy[key]
    }
    state.exploredRooms = new Set(copy.exploredRooms)
    // Buildings that no longer exist (grow bed, stove from older saves) are dropped.
    state.structures = state.structures.filter(st => buildingDef(st.kind))
    for (const u of state.squad) u.role ??= ROLE_NONE
    baseDist = null
    rebuildSolids()
    world.rooms.forEach(r => nav.invalidateRoom(r.id))
    return true
  }

  return {
    state, nav, step, serialize, restore, selectBase, setSpeed, togglePause, canAfford,
    canPlace, placeBuilding, removeBuilding, moveBuilding, commandBuild,
    commandMove, commandScavenge, commandFoodTrip, commandSearch, commandRescue, commandRest, commandDefend, commandAuto, commandCancel, commandHold, commandCook, setAuto, setAutoAll, setRole, whyOf,
    setPriority, setPreset, setRange, spendSkill,
    spawnCreature, campSummary, activityKind, daysOfFood, foodCap, baseDistance, isLit, kitchenStatus, kitchenRate,
    footprint, buildings: BUILDINGS
  }
}
