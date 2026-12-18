// Central configuration and clearly marked stubs for undecided mechanics.

export const ANIMATIONS = Object.freeze({
  IDLE: 'idle',
  RUN: 'run',
  CARRY: 'carry',
  WORK: 'work',
  PLANT_FLAG: 'plant-flag'
})

// Camera and view. TILT_DEG is the one value that sets the viewing angle: degrees away from
// straight down (0 = top-down map, 30-45 = side-front view of people and walls).
export const VIEW = Object.freeze({
  TILT_DEG: 40,
  YAW_DEG: 24,          // turn around the vertical axis, so both wall directions show a face
  FOV_DEG: 26,          // narrow lens: little distortion, still real perspective
  START_SPAN: 30,       // metres of floor visible top to bottom at the focus point
  MIN_SPAN: 9,
  PLAY_MAX_SPAN: 78,    // beyond this the camera flattens toward a map view
  WALL_CUT_HEIGHT: 1.45, // walls are cut to this height so rooms stay readable
  PEEK_RADIUS: 1.25     // walls in front of a person are faded inside this radius (m)
})

// Real-time clock: 1 real second at 1x = 6 in-game minutes (1 day = 4 real minutes at 1x).
export const CLOCK = Object.freeze({
  START_MINUTE: 8 * 60, // Day 1, 08:00
  GAME_MINUTES_PER_REAL_SEC: 6,
  SPEEDS: [0, 1, 2, 4]
})

export const UNIT_DEFAULTS = Object.freeze({
  BASE_WALK_SPEED: 3.1, // meters / real-sec at 1x
  CARRY_SPEED_MULT: 0.84,
  BASE_SIGHT_RADIUS: 14,
  SCAVENGE_TIME: 1.4,
  DISMANTLE_TIME: 2.0,
  RESCUE_TIME: 1.8,
  PLANT_FLAG_TIME: 1.8,
  HUNGER_PER_SEC: 0.32, // ~5 min to get very hungry
  EAT_THRESHOLD: 45,
  EAT_RESTORE: 55,
  TIRED_IDLE_PER_SEC: 0.08,
  TIRED_ACTIVE_PER_SEC: 0.42,
  REST_RECOVER_PER_SEC: 2.4,
  SHELTER_REST_MULT: 2.0
})

export const STARTING_SQUAD = [
  {
    id: 'maren',
    name: 'Maren',
    trait: 'Steady',
    traitDesc: 'Keeps calm under pressure (-20% morale loss)',
    suitColor: '#e6be32',
    moraleResist: 0.2,
    belongings: [{ kind: 'rations', amount: 1 }]
  },
  {
    id: 'tomas',
    name: 'Tomas',
    trait: 'Brisk',
    traitDesc: 'Fast runner (+15% movement speed)',
    suitColor: '#dfb126',
    speedMult: 1.15,
    belongings: [{ kind: 'wood', amount: 1 }]
  },
  {
    id: 'nadia',
    name: 'Nadia',
    trait: 'Resourceful',
    traitDesc: 'Quick hands (+20% salvage & build speed)',
    suitColor: '#ecc840',
    workMult: 1.2,
    belongings: [{ kind: 'parts', amount: 1 }]
  },
  {
    id: 'ilya',
    name: 'Ilya',
    trait: 'Stalwart',
    traitDesc: 'Endures long trips (-15% tiredness rate)',
    suitColor: '#d9a821',
    fatigueMult: 0.85,
    belongings: [{ kind: 'rations', amount: 1 }]
  },
  {
    id: 'kira',
    name: 'Kira',
    trait: 'Observant',
    traitDesc: 'Spots deeper rooms (+4m sight range)',
    suitColor: '#f0cf4e',
    sightBonus: 4,
    belongings: [{ kind: 'rations', amount: 1 }]
  }
]

export const SURVIVOR_ROSTER = [
  { name: 'Soren', trait: 'Quiet', traitDesc: 'Steady nerves (-15% morale loss)', moraleResist: 0.15 },
  { name: 'Vera', trait: 'Handy', traitDesc: 'Fast crafter (+15% work speed)', workMult: 1.15 },
  { name: 'Dante', trait: 'Scout', traitDesc: 'Light on feet (+12% speed)', speedMult: 1.12 },
  { name: 'Hana', trait: 'Resilient', traitDesc: 'Tires slowly (-15% tiredness)', fatigueMult: 0.85 },
  { name: 'Bram', trait: 'Watchful', traitDesc: 'Keen eyes (+4m sight range)', sightBonus: 4 },
  { name: 'Lina', trait: 'Practical', traitDesc: 'Quick worker (+15% work speed)', workMult: 1.15 },
  { name: 'Oleg', trait: 'Enduring', traitDesc: 'Handles long runs (-15% tiredness)', fatigueMult: 0.85 },
  { name: 'Tessa', trait: 'Nimble', traitDesc: 'Moves briskly (+12% speed)', speedMult: 1.12 },
  { name: 'Farid', trait: 'Calm', traitDesc: 'Steadies camp (-15% morale loss)', moraleResist: 0.15 },
  { name: 'Mina', trait: 'Sharp', traitDesc: 'Wide awareness (+4m sight range)', sightBonus: 4 },
  { name: 'Rolf', trait: 'Sturdy', traitDesc: 'High stamina (-15% tiredness)', fatigueMult: 0.85 },
  { name: 'Yara', trait: 'Crafty', traitDesc: 'Fast dismantle (+15% work speed)', workMult: 1.15 }
]

export const ITEM_LABELS = {
  chair: 'Chair',
  table: 'Table',
  desk: 'Desk',
  bench: 'Bench',
  sofa: 'Sofa',
  lounge: 'Lounge Sofa',
  armchair: 'Armchair',
  coffee: 'Coffee Table',
  bed: 'Bed',
  bunk: 'Bunk Bed',
  cabinet: 'Cabinet',
  shelf: 'Shelf',
  locker: 'Locker',
  rack: 'Storage Rack',
  kitchen: 'Kitchen Counter',
  dining: 'Dining Set',
  pupil: 'School Desk',
  teacher: 'Teacher Desk',
  board: 'Chalkboard',
  landscape: 'Framed Print',
  plinth: 'Display Plinth',
  block: 'Plastic Block',
  rations: 'Rations Crate',
  gearCase: 'Gear Case',
  camera: 'Camera Rig',
  cylinder: 'Metal Cylinder',
  speaker: 'Speaker Stack',
  tripod: 'Tripod Lamp',
  television: 'CRT Monitor',
  fridge: 'Mini Fridge'
}

export function itemLabel(kind) {
  return ITEM_LABELS[kind] ?? kind
}

// Yields when an item is broken down at the base.
export function salvageYield(item) {
  if (item.category === 'food' || item.kind === 'rations') {
    return { rations: 2 }
  }
  if (item.kind === 'block') return { plastic: 2 }
  if (item.category === 'equipment') {
    if (item.kind === 'gearCase' || item.kind === 'fridge' || item.kind === 'television') {
      return { metal: 2, parts: 2 }
    }
    return { metal: 1, parts: 2 }
  }
  // Furniture
  if (['chair', 'coffee', 'bench', 'pupil', 'landscape', 'plinth'].includes(item.kind)) {
    return { wood: 2, metal: 1 }
  }
  if (['locker', 'cabinet', 'rack', 'shelf', 'kitchen'].includes(item.kind)) {
    return { wood: 2, metal: 2 }
  }
  return { wood: 3, metal: 1 }
}

// [STUB: Crafting Recipes — undecided, kept minimal with 3 core structures]
export const RECIPES = Object.freeze([
  {
    kind: 'wall',
    label: 'Barricade Wall',
    shortDesc: 'Blocks & absorbs creature attacks',
    cost: { wood: 2, metal: 1 },
    buildTime: 2.2,
    maxHp: 100
  },
  {
    kind: 'house',
    label: 'Camp Shelter',
    shortDesc: '2x faster rest & boosts morale',
    cost: { wood: 3, metal: 2 },
    buildTime: 3.0,
    maxHp: 120
  },
  {
    kind: 'jammer',
    label: 'Noise Jammer',
    shortDesc: 'Hums to deter nearby creatures',
    cost: { metal: 2, parts: 2 },
    buildTime: 2.6,
    maxHp: 80
  }
])

// [STUB: Morale — undecided details, kept as a single 0-100 camp gauge]
export const MORALE_STUB = Object.freeze({
  START: 72,
  MIN: 0,
  MAX: 100,
  CAMPFIRE_GAIN_PER_SEC: 0.14,
  SHELTER_GAIN_PER_SEC: 0.16,
  HUNGRY_LOSS_PER_SEC: 0.28,
  TIRED_LOSS_PER_SEC: 0.2,
  CREATURE_LOSS_PER_SEC: 0.9,
  RESCUE_BONUS: 10,
  CRAFT_BONUS: 4
})

// [STUB: Creature Behavior — undecided, single minimal prowler wave]
export const CREATURE_STUB = Object.freeze({
  FIRST_WAVE_MINUTES: 450, // ~7.5 in-game hours after founding (around 15:30 Day 1)
  WAVE_INTERVAL_MINUTES: 420,
  WALK_SPEED: 1.9,
  JAMMED_SPEED_MULT: 0.55,
  MAX_HP: 48,
  ATTACK_RANGE: 2.2,
  ATTACK_COOLDOWN: 1.5,
  WALL_DAMAGE: 16,
  JAMMER_DAMAGE_PER_SEC: 6,
  DEFEND_DPS: 16
})

// [STUB: Map Visibility / Fog of War — undecided, simple dim veil per unexplored room]
export const FOG_STUB = Object.freeze({
  MODE: 'dim-silhouette',
  UNEXPLORED_OPACITY: 0.55
})
