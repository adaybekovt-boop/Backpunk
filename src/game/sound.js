// Sound: plain Web Audio, no libraries. Every file under assets/audio/ was made with earshot (see CREDITS.md).
// The module must stay importable in Node (no window / AudioContext at import time) and must never throw:
// a missing file or a missing AudioContext only means silence.

// Relative to this module, so the game runs from any folder of any host.
const AUDIO_DIR = new URL('../../assets/audio/', import.meta.url).href

// name -> [file stem(s), base gain]. Gains bring the files (about -17..-22 LUFS one-shots, -30 LUFS beds)
// down to a quiet mix with a lot of headroom.
const FILES = {
  amb_hum_a: 1, amb_hum_b: 1, amb_room: 1, amb_pool: 1, amb_red: 1, fire_loop: 1, jammer_hum: 1,
  far_door: 1, far_clank: 1, far_knock: 1, far_thud: 1, far_scrape: 1, far_groan: 1, tink: 2,
  step_carpet: 5, step_hard: 5, step_wet: 5, rustle: 3,
  fire_ignite: 1, flag_plant: 1, pickup: 1, deliver: 1, dismantle: 1, work_hit: 3, build_done: 1, rescue: 1, eat: 1,
  ui_click: 1, ui_hover: 1, ui_select: 1, ui_confirm: 1, ui_deny: 1, ui_open: 1, ui_close: 1, ui_pause: 1,
  ui_resume: 1, ui_speed: 1, ui_start: 1,
  creature_spawn: 1, creature_idle: 3, creature_hit: 1, creature_repelled: 1, gameover: 1,
  radio_clear: 1, radio_weak: 1, radio_mutter: 1, rescue_call: 1, found_survivor: 1, creature_warning: 1,
  squelch_open: 1, squelch_close: 1
}

// Load order: what the first seconds need comes first.
const PRIORITY = ['amb_hum_a', 'ui_click', 'ui_hover', 'ui_start', 'ui_select', 'ui_confirm', 'amb_room', 'amb_hum_b', 'amb_red']

const GAIN = {
  // beds (multiplied by the bed targets in update())
  amb_hum_a: 1.0, amb_hum_b: 1.0, amb_room: 0.9, amb_pool: 1.3, amb_red: 0.8, fire_loop: 1.3, jammer_hum: 0.9,
  // world one-shots
  far_door: 0.5, far_clank: 0.3, far_knock: 0.34, far_thud: 0.6, far_scrape: 0.4, far_groan: 0.3, tink: 0.1,
  step_carpet: 0.3, step_hard: 0.24, step_wet: 0.24, rustle: 0.1,
  fire_ignite: 0.42, flag_plant: 0.7, pickup: 0.3, deliver: 0.34, dismantle: 0.34, work_hit: 0.16, build_done: 0.42,
  rescue: 0.3, eat: 0.3,
  creature_spawn: 0.6, creature_idle: 0.42, creature_hit: 0.75, creature_repelled: 0.42, gameover: 0.7,
  radio_clear: 0.62, radio_weak: 0.62, radio_mutter: 0.6, rescue_call: 0.62, found_survivor: 0.62, creature_warning: 0.66,
  squelch_open: 0.34, squelch_close: 0.34,
  // interface
  ui_click: 0.3, ui_hover: 0.1, ui_select: 0.26, ui_confirm: 0.32, ui_deny: 0.42, ui_open: 0.3, ui_close: 0.26,
  ui_pause: 0.3, ui_resume: 0.3, ui_speed: 0.26, ui_start: 0.6
}

const UI_NAMES = {
  click: 'ui_click', hover: 'ui_hover', select: 'ui_select', confirm: 'ui_confirm', deny: 'ui_deny',
  open: 'ui_open', close: 'ui_close', pause: 'ui_pause', resume: 'ui_resume', speed: 'ui_speed', start: 'ui_start'
}

const DEFAULT_VOLUME = { master: 0.8, ambience: 0.55, effects: 0.7, interface: 0.5 }
const STEP_RATE = { run: 2.9, carry: 1.9 }
const MAX_VOICES = 22
const MAX_STEP_VOICES = 5
const DISTANT = ['far_door', 'far_clank', 'far_knock', 'far_thud', 'far_scrape', 'far_groan', 'far_thud', 'far_knock', 'tink']

// Which radio take goes with which line. A weak signal always gets the take that breaks up.
const RADIO_CLIP = { call: 'rescue_call', foundSurvivor: 'found_survivor', rescued: 'found_survivor', creatureNear: 'creature_warning',
  hungry: 'radio_mutter', tired: 'radio_mutter' }
const radioClip = (line, weak) => line === 'call' ? 'rescue_call' : weak ? 'radio_weak' : RADIO_CLIP[line] ?? 'radio_clear'

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const clamp01 = v => clamp(Number.isFinite(v) ? v : 0, 0, 1)
const rand = (lo, hi) => lo + Math.random() * (hi - lo)

export function createSound() {
  const history = []
  const volume = { ...DEFAULT_VOLUME }
  let muted = false

  let ctx = null
  let failed = false
  let nodes = null          // { master, ambience, effects, interface, world, reverb }
  let loadStarted = false
  let loaded = 0
  let loadErrors = 0
  const buffers = new Map() // file stem -> AudioBuffer
  const beds = new Map()    // name -> { source, gain, filter?, panner?, level }
  const stepClock = new Map() // unit id -> { phase, work }
  const creatureClock = new Map() // creature id -> { idle, hit }
  let voices = 0
  let radioBusyUntil = 0
  let stepVoices = 0
  let lastStepAt = -1
  let lastHoverAt = -1
  let distantIn = rand(14, 30)
  let humDrift = 0
  let scene = null          // last scene passed to update()
  let unlockedOnce = false
  let meter = null

  function record(eventName, payload) {
    history.push({ time: Date.now(), eventName, payload })
    if (history.length > 50) history.shift()
  }

  // ---------- graph

  function makeImpulse(seconds) {
    // A long, dark, slightly uneven tail: the empty corridor. Exponentially decaying noise, low-passed
    // more and more towards the end, with a few early reflections.
    const rate = ctx.sampleRate
    const length = Math.floor(rate * seconds)
    const impulse = ctx.createBuffer(2, length, rate)
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch)
      let low = 0
      for (let i = 0; i < length; i++) {
        const t = i / length
        const k = 0.5 - 0.42 * t // one-pole low-pass that closes as the tail goes on
        low += k * ((Math.random() * 2 - 1) - low)
        data[i] = low * Math.pow(1 - t, 2.4) * Math.exp(-3.2 * t)
      }
      for (let r = 0; r < 6; r++) {
        const at = Math.floor(rate * (0.018 + 0.021 * r + Math.random() * 0.012))
        if (at < length) data[at] += (Math.random() > 0.5 ? 1 : -1) * 0.5 / (r + 1)
      }
    }
    return impulse
  }

  function ensureContext() {
    if (ctx || failed) return !!ctx
    try {
      const Ctor = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!Ctor) { failed = true; return false }
      ctx = new Ctor({ latencyHint: 'interactive' })

      const limiter = ctx.createDynamicsCompressor()
      limiter.threshold.value = -10
      limiter.knee.value = 8
      limiter.ratio.value = 12
      limiter.attack.value = 0.004
      limiter.release.value = 0.25
      limiter.connect(ctx.destination)
      meter = ctx.createAnalyser() // debug only: lets a test read the output level
      meter.fftSize = 2048
      limiter.connect(meter)

      const master = ctx.createGain()
      master.gain.value = 0
      master.connect(limiter)

      const bus = name => { const g = ctx.createGain(); g.gain.value = volume[name]; g.connect(master); return g }
      const ambience = bus('ambience')
      const effects = bus('effects')
      const iface = bus('interface')

      // Everything that belongs to the world (not the beds, not the interface) passes through `world`,
      // which fades out when the game is paused or in the menu.
      const world = ctx.createGain()
      world.gain.value = 1
      world.connect(effects)

      const reverb = ctx.createConvolver()
      reverb.buffer = makeImpulse(3.2)
      const reverbReturn = ctx.createGain()
      reverbReturn.gain.value = 0.5
      reverb.connect(reverbReturn)
      reverbReturn.connect(world)

      nodes = { master, ambience, effects, interface: iface, world, reverb }
      applyMaster(0.6)
      return true
    } catch {
      failed = true
      ctx = null
      nodes = null
      return false
    }
  }

  function ramp(param, value, seconds = 0.25) {
    try {
      param.setTargetAtTime(value, ctx.currentTime, Math.max(0.005, seconds / 3))
    } catch { /* fail soft */ }
  }

  function applyMaster(seconds = 0.2) {
    if (nodes) ramp(nodes.master.gain, muted ? 0 : volume.master, seconds)
  }

  // ---------- loading

  function stems() {
    const all = []
    for (const [name, count] of Object.entries(FILES)) {
      if (count === 1) all.push(name)
      else for (let i = 1; i <= count; i++) all.push(`${name}_${i}`)
    }
    const first = PRIORITY.filter(s => all.includes(s))
    return [...first, ...all.filter(s => !first.includes(s))]
  }

  async function loadOne(stem) {
    try {
      const response = await fetch(`${AUDIO_DIR}${stem}.ogg`)
      if (!response.ok) throw new Error(String(response.status))
      const bytes = await response.arrayBuffer()
      const buffer = await ctx.decodeAudioData(bytes)
      buffers.set(stem, buffer)
      loaded++
    } catch {
      loadErrors++
    }
  }

  async function loadAll() {
    if (loadStarted || !ctx || typeof fetch !== 'function') return
    loadStarted = true
    const queue = stems()
    const worker = async () => { while (queue.length) await loadOne(queue.shift()) }
    try { await Promise.all([worker(), worker(), worker(), worker()]) } catch { /* fail soft */ }
  }

  function pick(name) {
    const count = FILES[name]
    if (!count) return null
    return buffers.get(count === 1 ? name : `${name}_${1 + Math.floor(Math.random() * count)}`) || null
  }

  // ---------- positional model

  // Top-down strategy camera: the ear sits at the camera focus. Full level inside 0.3 × span,
  // gone (and dull) by 1.5 × span; a wide view is also a more distant one.
  function locate(x, z) {
    const listener = scene?.listener
    if (!listener || !Number.isFinite(x) || !Number.isFinite(z)) return { gain: 1, cutoff: 18000, pan: 0, t: 0 }
    const span = Math.max(4, listener.span || 20)
    const dx = x - listener.x
    const dz = z - listener.z
    const d = Math.hypot(dx, dz)
    const t = clamp01((d - 0.3 * span) / (1.2 * span))
    const height = clamp(Math.pow(18 / span, 0.6), 0.45, 1.15)
    return {
      gain: (1 - t) * (1 - t) * height,
      cutoff: 18000 * Math.pow(0.035, t) * clamp(22 / span, 0.45, 1),
      pan: clamp(dx / (span * 0.9), -1, 1) * 0.75,
      t
    }
  }

  function unitPosition(id) {
    const unit = scene?.units?.find(u => u.id === id)
    return unit ? { x: unit.x, z: unit.z } : null
  }

  // ---------- voices

  function fire(name, { bus = 'world', gain = 1, rate = 1, pan = 0, cutoff = 0, send = 0, step = false, delay = 0 } = {}) {
    if (!ctx || !nodes || ctx.state !== 'running') return false
    const buffer = pick(name)
    if (!buffer) return false
    if (voices >= MAX_VOICES || (step && stepVoices >= MAX_STEP_VOICES)) return false
    try {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.playbackRate.value = rate
      let tail = source
      if (cutoff > 0 && cutoff < 17000) {
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = clamp(cutoff, 120, 20000)
        filter.Q.value = 0.5
        tail.connect(filter)
        tail = filter
      }
      const level = ctx.createGain()
      level.gain.value = (GAIN[name] ?? 0.3) * gain
      tail.connect(level)
      tail = level
      if (pan && ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner()
        panner.pan.value = clamp(pan, -1, 1)
        tail.connect(panner)
        tail = panner
      }
      tail.connect(nodes[bus] || nodes.world)
      if (send > 0) {
        const wet = ctx.createGain()
        wet.gain.value = send
        tail.connect(wet)
        wet.connect(nodes.reverb)
      }
      voices++
      if (step) stepVoices++
      source.onended = () => {
        voices = Math.max(0, voices - 1)
        if (step) stepVoices = Math.max(0, stepVoices - 1)
        try { tail.disconnect() } catch { /* already gone */ }
      }
      source.start(ctx.currentTime + delay)
      return true
    } catch {
      return false
    }
  }

  // A one-shot at a place in the world.
  function at(name, pos, { gain = 1, send = 0.18, rate = rand(0.97, 1.03), floor = 0, step = false } = {}) {
    const where = pos ? locate(pos.x, pos.z) : { gain: 1, cutoff: 0, pan: 0, t: 0 }
    const audible = Math.max(where.gain, floor)
    if (audible < 0.02) return false
    return fire(name, { gain: gain * audible, rate, pan: where.pan, cutoff: where.cutoff, send: send * (0.6 + where.t), step })
  }

  // ---------- beds (loops)

  function bed(name, { positional = false } = {}) {
    let entry = beds.get(name)
    if (entry) return entry
    const buffer = buffers.get(name)
    if (!buffer || !ctx || !nodes) return null
    try {
      const source = ctx.createBufferSource()
      source.buffer = buffer
      source.loop = true
      const gain = ctx.createGain()
      gain.gain.value = 0
      entry = { source, gain, level: 0 }
      if (positional) {
        const filter = ctx.createBiquadFilter()
        filter.type = 'lowpass'
        filter.frequency.value = 18000
        filter.Q.value = 0.5
        source.connect(filter)
        filter.connect(gain)
        entry.filter = filter
        if (ctx.createStereoPanner) {
          const panner = ctx.createStereoPanner()
          gain.connect(panner)
          panner.connect(nodes.world)
          entry.panner = panner
        } else gain.connect(nodes.world)
      } else {
        source.connect(gain)
        gain.connect(nodes.ambience)
      }
      // Start at a random point so two beds of the same length never line up.
      source.start(0, Math.random() * buffer.duration)
      beds.set(name, entry)
      return entry
    } catch {
      return null
    }
  }

  function setBed(name, level, seconds = 1.2, where = null) {
    if (level <= 0.001 && !beds.has(name)) return
    const entry = bed(name, { positional: !!where })
    if (!entry) return
    const target = Math.max(0, level) * (GAIN[name] ?? 1)
    if (Math.abs(target - entry.level) > 0.002) {
      entry.level = target
      ramp(entry.gain.gain, target, seconds)
    }
    if (where && entry.filter) {
      ramp(entry.filter.frequency, clamp(where.cutoff, 200, 18000), 0.2)
      if (entry.panner) ramp(entry.panner.pan, where.pan, 0.2)
    }
  }

  // ---------- public API

  function unlock() {
    try {
      if (!ensureContext()) return false
      if (ctx.state === 'suspended') ctx.resume().catch(() => {})
      loadAll()
      if (!unlockedOnce) {
        unlockedOnce = true
        applyMaster(1.5)
      }
      return true
    } catch {
      return false
    }
  }

  function ui(name) {
    try {
      record('ui', { name })
      const file = UI_NAMES[name]
      if (!file || muted) return
      if (name === 'hover') {
        // Hover is barely there, and never a rattle when the pointer sweeps a row of buttons.
        const now = ctx ? ctx.currentTime : 0
        if (now - lastHoverAt < 0.07) return
        lastHoverAt = now
      }
      fire(file, { bus: 'interface', rate: name === 'hover' ? rand(0.97, 1.03) : rand(0.985, 1.015), send: name === 'start' ? 0.25 : 0 })
    } catch { /* fail soft */ }
  }

  const COMMAND_UI = { 'select-base': 'ui_confirm', move: 'ui_click' }

  function play(eventName, payload = {}) {
    try {
      record(eventName, payload)
      if (muted || !ctx) return
      const data = payload || {}
      const unitAt = () => unitPosition(data.unitId)
      const fireAt = () => scene?.fire || (data.base && Number.isFinite(data.base.x) ? { x: data.base.x, z: data.base.z } : null)
      switch (eventName) {
        case 'command':
          // An order given: answered by the interface, so it is heard even while paused.
          fire(COMMAND_UI[data.type] || 'ui_confirm', { bus: 'interface', gain: 0.85, rate: rand(0.98, 1.02) })
          break
        case 'campfire-lit':
          at('fire_ignite', fireAt(), { floor: 0.5, send: 0.25 })
          break
        case 'flag-plant':
          at('flag_plant', unitAt() || fireAt(), { floor: 0.6, send: 0.3 })
          break
        case 'pickup':
          at('pickup', unitAt(), { floor: 0.12 })
          break
        case 'deliver':
          at('deliver', unitAt() || fireAt(), { floor: 0.12 })
          break
        case 'dismantle':
          at('dismantle', unitAt() || fireAt(), { floor: 0.15, send: 0.22 })
          break
        case 'craft':
          at('build_done', unitAt() || fireAt(), { floor: 0.35, send: 0.22 })
          break
        case 'rescue':
          at('rescue', unitAt(), { floor: 0.4, send: 0.3, rate: rand(0.96, 1.0) })
          break
        case 'eat':
        case 'ration':
          at('eat', unitAt() || fireAt(), { floor: 0.1 })
          break
        case 'alert':
          if (data.type === 'creature-spawn') fire('creature_spawn', { pan: rand(-0.5, 0.5), send: 0.35, rate: rand(0.94, 1.0) })
          break
        case 'creature-attack':
        case 'creature-hit':
          at('creature_hit', creaturePosition(data.creatureId) || fireAt(), { floor: 0.3, send: 0.3, rate: rand(0.92, 1.02) })
          break
        case 'creature-repelled':
          at('creature_repelled', creaturePosition(data.creatureId) || fireAt(), { floor: 0.35, send: 0.4, rate: rand(0.95, 1.02) })
          break
        case 'gameover':
          fire('gameover', { bus: 'interface', gain: 1.4, send: 0 })
          break
        case 'radio': {
          // Squelch opens, the voice take, squelch closes. One transmission at a time: a line that
          // comes in while another is still on air only shows as a subtitle.
          const clip = radioClip(data.line, data.weak)
          const length = buffers.get(clip)?.duration
          if (!length || !ctx || ctx.currentTime < radioBusyUntil) break
          const rate = rand(0.97, 1.03), lead = 0.11
          fire('squelch_open', { bus: 'effects', send: 0, rate: rand(0.97, 1.03) })
          fire(clip, { bus: 'effects', send: 0, rate, delay: lead })
          fire('squelch_close', { bus: 'effects', send: 0, rate: rand(0.97, 1.03), delay: lead + length / rate - 0.03 })
          radioBusyUntil = ctx.currentTime + lead + length / rate + 0.2
          break
        }
        case 'creature-warning':
          fire('far_groan', { bus: 'effects', gain: 1.6, pan: rand(-0.6, 0.6), send: 0.5, rate: rand(0.8, 0.9) })
          break
        case 'levelup':
          fire('ui_confirm', { bus: 'interface', gain: 0.7, rate: 1.12 })
          break
        default:
          break // unknown names are ignored
      }
    } catch { /* fail soft */ }
  }

  function creaturePosition(id) {
    const creature = scene?.creatures?.find(c => c.id === id)
    return creature ? { x: creature.x, z: creature.z } : null
  }

  function updateSteps(dt) {
    const units = scene.units || []
    const speed = clamp(scene.speed || 1, 0.5, 1.6)
    const seen = new Set()
    let near = 0
    for (const unit of units) {
      if (unit.animation === 'run' || unit.animation === 'carry') {
        if (locate(unit.x, unit.z).gain > 0.05) near++
      }
    }
    const crowd = 1 / Math.sqrt(Math.max(1, near)) // a squad running together is one sound, not six
    for (const unit of units) {
      seen.add(unit.id)
      let clock = stepClock.get(unit.id)
      if (!clock) { clock = { phase: Math.random(), work: rand(0.3, 1.2) }; stepClock.set(unit.id, clock) }
      const rate = STEP_RATE[unit.animation]
      if (rate) {
        clock.phase += dt * rate * speed
        if (clock.phase >= 1) {
          clock.phase %= 1
          const now = ctx.currentTime
          if (now - lastStepAt < 0.055) continue
          const surface = unit.surface === 'wet' ? 'step_wet' : unit.surface === 'hard' ? 'step_hard' : 'step_carpet'
          const carrying = unit.animation === 'carry'
          const played = at(surface, unit, {
            gain: crowd * rand(0.75, 1) * (carrying ? 1.1 : 1),
            rate: rand(0.94, 1.06) * (carrying ? 0.94 : 1),
            send: unit.surface === 'wet' ? 0.3 : unit.surface === 'hard' ? 0.16 : 0.06,
            step: true
          })
          if (played) {
            lastStepAt = now
            if (Math.random() < (carrying ? 0.3 : 0.12)) at('rustle', unit, { gain: crowd * rand(0.6, 1), send: 0.04, step: true })
          }
        }
      } else if (unit.animation === 'work') {
        clock.work -= dt * speed
        if (clock.work <= 0) {
          clock.work = rand(0.75, 1.5)
          at('work_hit', unit, { gain: rand(0.6, 1), rate: rand(0.94, 1.06), send: 0.2, step: true })
        }
      }
    }
    for (const id of stepClock.keys()) if (!seen.has(id)) stepClock.delete(id)
  }

  function updateCreatures(dt) {
    const creatures = scene.creatures || []
    const seen = new Set()
    for (const creature of creatures) {
      seen.add(creature.id)
      let clock = creatureClock.get(creature.id)
      if (!clock) { clock = { idle: rand(2.5, 6), hit: rand(0.4, 1.2) }; creatureClock.set(creature.id, clock) }
      clock.idle -= dt
      if (clock.idle <= 0) {
        clock.idle = rand(7, 15)
        at('creature_idle', creature, { floor: 0.06, send: 0.45, rate: rand(0.9, 1.04) })
      }
      // Optional: the caller may pass `state: 'attack'` on a creature; the simulation has no event for a hit.
      if (creature.state === 'attack') {
        clock.hit -= dt * clamp(scene.speed || 1, 0.5, 1.6)
        if (clock.hit <= 0) {
          clock.hit = rand(1.6, 2.6)
          at('creature_hit', creature, { floor: 0.2, send: 0.3, rate: rand(0.92, 1.04) })
        }
      }
    }
    for (const id of creatureClock.keys()) if (!seen.has(id)) creatureClock.delete(id)
  }

  function updateDistant(dt) {
    distantIn -= dt
    if (distantIn > 0) return
    distantIn = rand(20, 70)
    const name = DISTANT[Math.floor(Math.random() * DISTANT.length)]
    if (name === 'tink') {
      // A tube somewhere nearby ticking: the only distant sound with any top end.
      fire('tink', { pan: rand(-0.8, 0.8), gain: rand(0.6, 1), cutoff: rand(3500, 7000), send: 0.5, rate: rand(0.92, 1.05) })
    } else {
      fire(name, { pan: rand(-0.9, 0.9), gain: rand(0.45, 1), cutoff: rand(450, 1300), send: 0.9, rate: rand(0.82, 1.0) })
    }
  }

  function update(dt, nextScene) {
    try {
      scene = nextScene || scene
      if (!ctx || !nodes || !scene || ctx.state !== 'running') return
      const step = clamp(Number.isFinite(dt) ? dt : 0, 0, 0.25)
      const inMenu = !!scene.inMenu
      const paused = !!scene.paused
      const live = !inMenu && !paused
      const creatures = scene.creatures?.length || 0

      // The world fades, never cuts.
      ramp(nodes.world.gain, live ? 1 : 0, live ? 0.5 : 0.9)

      // Beds. Two takes of the tube hum drift against each other; the district under the camera tints the room.
      humDrift += step * 0.035
      const sway = 0.5 + 0.5 * Math.sin(humDrift * Math.PI * 2)
      const kind = scene.areaKind || 'common'
      const pool = kind === 'pool'
      const red = kind === 'red'
      const duck = creatures > 0 && !inMenu ? 0.62 : 1 // the building holds its breath
      const hold = paused && !inMenu ? 0.45 : 1
      const span = scene.listener?.span || 20
      const closeness = clamp(Math.pow(20 / Math.max(4, span), 0.35), 0.75, 1.15)
      let humA, humB, room, poolBed, redBed
      if (inMenu) {
        humA = 0.5; humB = 0; room = 0; poolBed = 0; redBed = 0.35
      } else {
        const hum = (pool ? 0.45 : red ? 0.6 : 1) * duck * hold * closeness
        humA = hum * (red ? 0.25 : 0.55 + 0.45 * sway)
        humB = hum * (red ? 0.9 : 0.5 * (1 - sway) + 0.12)
        room = 0.8 * duck * hold
        poolBed = pool ? 1 * hold : 0
        redBed = (red ? 0.9 : creatures > 0 ? 0.3 : 0) * hold
      }
      setBed('amb_hum_a', humA, 1.6)
      setBed('amb_hum_b', humB, 1.6)
      setBed('amb_room', room, 2)
      setBed('amb_pool', poolBed, 2.5)
      setBed('amb_red', redBed, 3)

      // Campfire and jammers sit in the world.
      const fireState = scene.fire
      if (fireState?.lit && !inMenu) setBed('fire_loop', Math.max(0.03, locate(fireState.x, fireState.z).gain), 0.8, locate(fireState.x, fireState.z))
      else setBed('fire_loop', 0, 0.8)
      let jammer = null
      for (const j of scene.jammers || []) {
        const where = locate(j.x, j.z)
        if (!jammer || where.gain > jammer.gain) jammer = where
      }
      if (jammer && !inMenu) setBed('jammer_hum', jammer.gain, 0.6, jammer)
      else setBed('jammer_hum', 0, 0.6)

      if (!live) return
      updateSteps(step)
      updateCreatures(step)
      updateDistant(step)
    } catch { /* fail soft */ }
  }

  function setVolume(next = {}) {
    try {
      for (const key of Object.keys(DEFAULT_VOLUME)) {
        if (next && Number.isFinite(next[key])) volume[key] = clamp01(next[key])
      }
      if (nodes) {
        ramp(nodes.ambience.gain, volume.ambience, 0.15)
        ramp(nodes.effects.gain, volume.effects, 0.15)
        ramp(nodes.interface.gain, volume.interface, 0.15)
        applyMaster(0.15)
      }
    } catch { /* fail soft */ }
    return { ...volume }
  }

  function toggleMute() {
    muted = !muted
    try { applyMaster(0.25) } catch { /* fail soft */ }
    return muted
  }

  function outputLevel() {
    if (!meter) return null
    try {
      const block = new Float32Array(meter.fftSize)
      meter.getFloatTimeDomainData(block)
      let peak = 0, sum = 0
      for (const v of block) { peak = Math.max(peak, Math.abs(v)); sum += v * v }
      const db = v => Number((20 * Math.log10(Math.max(v, 1e-6))).toFixed(1))
      return { peakDb: db(peak), rmsDb: db(Math.sqrt(sum / block.length)) }
    } catch {
      return null
    }
  }

  return {
    unlock,
    play,
    ui,
    update,
    setVolume,
    getVolume: () => ({ ...volume }),
    toggleMute,
    isMuted: () => muted,
    getHistory: () => history,
    // Debug only: used by the smoke test.
    _state: () => ({
      context: ctx ? ctx.state : failed ? 'unavailable' : 'none',
      sampleRate: ctx ? ctx.sampleRate : 0,
      loaded,
      loadErrors,
      expected: stems().length,
      voices,
      output: outputLevel(),
      beds: [...beds.entries()].map(([name, entry]) => ({ name, level: Number(entry.level.toFixed(3)) })),
      durations: Object.fromEntries([...buffers.entries()].map(([name, buffer]) => [name, Number(buffer.duration.toFixed(3))]))
    })
  }
}

// Kept so older imports keep working.
export const createSoundStub = createSound
