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

// Yields when an item is broken down at the base. Fridges and kitchen counters still hold some food.
export function salvageYield(item) {
  if (item.category === 'food' || item.kind === 'rations') return { rations: 2 }
  if (item.kind === 'block') return { plastic: 2 }
  if (item.kind === 'fridge') return { rations: 2, metal: 1, parts: 1 }
  if (item.kind === 'kitchen') return { rations: 1, wood: 1, metal: 1 }
  if (item.category === 'equipment') {
    if (item.kind === 'gearCase' || item.kind === 'television') return { metal: 1, parts: 2, plastic: 1 }
    if (item.kind === 'camera' || item.kind === 'speaker') return { metal: 1, parts: 1, plastic: 1 }
    return { metal: 1, parts: 2 }
  }
  if (['chair', 'pupil'].includes(item.kind)) return { wood: 1, metal: 1, plastic: 1 }
  if (['coffee', 'bench', 'landscape', 'plinth'].includes(item.kind)) return { wood: 2, metal: 1 }
  if (['locker', 'cabinet', 'rack', 'shelf'].includes(item.kind)) return { wood: 2, metal: 2 }
  return { wood: 3, metal: 1 }
}

// Buildings. Everything a person can build around the fire. cost: materials; time: work seconds at 1x;
// size: footprint in metres before rotation; effects are read by the simulation (sim.js).
//   defense: hit points the creature has to tear through
//   beds: people who can sleep in it; rest: how much faster they recover there
//   foodCap: extra rations the stock can hold; meal: hunger a meal takes away (kitchen)
//   bench: dismantling speed and one extra material per item; light: lamp radius (m)
//   jam: jammer radius (m); radio: a radio post (contact at any distance, survivor calls)
// Taking a building down is squad work (half its build time) and gives every material back. Moving one
// costs nothing: it goes up again at the new spot in half its build time.
//   cook: rations a kitchen makes per in-game day while one person works in it (Hands skill adds to it)
export const BUILDINGS = Object.freeze([
  { kind: 'wall', cat: 'defense', cost: { wood: 2 }, time: 2.2, size: [1.9, 0.9], hp: 90, defense: true },
  { kind: 'cratewall', cat: 'defense', cost: { wood: 3, metal: 1 }, time: 3.2, size: [2.1, 0.9], hp: 160, defense: true },
  { kind: 'scrapwall', cat: 'defense', cost: { metal: 3, parts: 1 }, time: 4.0, size: [2.2, 1.0], hp: 260, defense: true },
  // Houses: from a single cot to a dormitory. More beds cost more; comfier ones lift morale.
  { kind: 'cot', cat: 'rest', cost: { wood: 2, plastic: 1 }, time: 2.0, size: [2.0, 1.0], hp: 60, beds: 1, rest: 1.6 },
  { kind: 'den', cat: 'rest', cost: { wood: 4 }, time: 2.8, size: [2.5, 1.9], hp: 110, beds: 2, rest: 1.7, morale: 0.03 },
  { kind: 'lounge', cat: 'rest', cost: { wood: 2, plastic: 4 }, time: 3.0, size: [2.8, 2.0], hp: 80, beds: 2, rest: 1.8, morale: 0.14 },
  { kind: 'house', cat: 'rest', cost: { wood: 3, metal: 2 }, time: 3.4, size: [2.2, 1.9], hp: 120, beds: 2, rest: 2.0, morale: 0.08 },
  { kind: 'bunks', cat: 'rest', cost: { wood: 5, metal: 2, plastic: 1 }, time: 4.6, size: [2.4, 1.2], hp: 140, beds: 4, rest: 2.2, morale: 0.1 },
  { kind: 'dorm', cat: 'rest', cost: { wood: 8, metal: 5, plastic: 2 }, time: 7.0, size: [3.8, 2.6], hp: 200, beds: 8, rest: 2.2, morale: 0.12 },
  { kind: 'bench', cat: 'work', cost: { wood: 3, metal: 1 }, time: 2.8, size: [1.8, 1.0], hp: 90, bench: true },
  { kind: 'pantry', cat: 'food', cost: { wood: 2, plastic: 2 }, time: 2.6, size: [1.6, 0.8], hp: 80, foodCap: 15 },
  { kind: 'kitchen', cat: 'food', cost: { wood: 3, metal: 2, parts: 1 }, time: 3.4, size: [2.0, 1.0], hp: 100, cook: 6, meal: 80, morale: 0.04 },
  { kind: 'lamp', cat: 'light', cost: { metal: 1, parts: 1 }, time: 1.6, size: [0.8, 0.8], hp: 50, light: 5 },
  { kind: 'jammer', cat: 'light', cost: { metal: 2, parts: 2 }, time: 2.6, size: [1.0, 1.0], hp: 80, jam: 9.5 },
  { kind: 'radio', cat: 'light', cost: { metal: 2, parts: 3 }, time: 3.6, size: [1.6, 1.0], hp: 90, radio: true, unique: true }
])
export const BUILD_CATEGORIES = ['defense', 'rest', 'work', 'food', 'light']
export const buildingDef = kind => BUILDINGS.find(b => b.kind === kind) ?? null
// Kept for old callers: the first three buildings under their old name.
export const RECIPES = BUILDINGS

// Camp work the squad does on its own, highest priority first. Levels: 0 off, 1 low, 2 normal, 3 high.
export const WORK_TYPES = ['food', 'build', 'salvage', 'haul', 'explore']
export const DEFAULT_PRIORITIES = Object.freeze({ food: 2, build: 2, salvage: 2, haul: 2, explore: 1 })
export const PRIORITY_PRESETS = Object.freeze({
  balanced: { food: 2, build: 2, salvage: 2, haul: 2, explore: 1 },
  food: { food: 3, build: 1, salvage: 1, haul: 1, explore: 1 },
  build: { food: 1, build: 3, salvage: 3, haul: 2, explore: 0 }
})
// How far (route metres from the fire) people go on their own. Further trips are orders.
export const WORK_RANGES = Object.freeze({ near: 30, wide: 60, any: Infinity })
export const CAMP_RADIUS = 11 // metres from the fire where buildings can go

// Persistent roles a person keeps doing on their own until reassigned (or overridden by a direct order).
export const ROLE_NONE = 'none'
export const ROLES = Object.freeze(['resources', 'food', 'builder', 'scout', 'guard', 'rest'])
export const GUARD = Object.freeze({ PATROL_RADIUS: 3.8, WATCH_SECONDS: 12, INTERCEPT_RANGE: 22 })

// Food: two meals a day at fixed hours; everyone at camp eats one ration. People away eat when back.
export const FOOD = Object.freeze({
  MEALS: [7 * 60, 19 * 60],   // minutes of the day
  BASE_CAP: 10,               // rations the stock holds without a pantry
  MEAL: 70,                   // hunger one ration takes away (a kitchen makes it more)
  MEAL_FROM: 35,              // at a meal, people this hungry eat: about one ration a person a day
  SNACK_AT: 75,               // between meals someone this hungry eats anyway
  HUNGER_PER_SEC: 0.26,       // at 1x: a full day (240 s) without food reaches ~62
  STARVING: 85,
  COOK_SHIFT: 60              // seconds at 1x an auto cook works before looking at the camp's needs again
})

// Skills: one point per level, spent on the person card. XP comes from work, carrying and trips.
export const SKILLS = Object.freeze(['work', 'carry', 'dark', 'nerve'])
export const SKILL_MAX = 3
export const SKILL_EFFECT = Object.freeze({
  work: 0.15,   // +15 % work speed per level
  carry: 0.12,  // +12 % speed while carrying per level
  dark: 1 / 3,  // a third less of the darkness penalty per level, +2 m sight
  nerve: 0.25   // a quarter less morale loss per level; level 1 keeps working near a creature
})
export const XP_PER_LEVEL = lvl => 90 + lvl * 60
export const DARK_SLOW = 0.25 // work and walk 25 % slower away from the fire and lamps
export const FIRE_LIGHT = 7   // metres the campfire lights

// Radio: past this route distance from the fire people report by radio.
export const RADIO = Object.freeze({ RANGE: 28, HANDHELD: 80 }) // handheld reach without a radio post

// [STUB: Morale — undecided details, kept as a single 0-100 camp gauge]
export const MORALE_STUB = Object.freeze({
  START: 72,
  MIN: 0,
  MAX: 100,
  CAMPFIRE_GAIN_PER_SEC: 0.14,
  SHELTER_GAIN_PER_SEC: 0.16,
  HUNGRY_LOSS_PER_SEC: 0.12,
  TIRED_LOSS_PER_SEC: 0.2,
  CREATURE_LOSS_PER_SEC: 0.35,
  RESCUE_BONUS: 10,
  CRAFT_BONUS: 4
})

// Creature: rare attacks with long quiet stretches. The first comes 2.5-3.5 days after founding, then one
// every 3.5 to 5 days. Signs (sounds, a radio warning) come about an in-game hour and a half before.
export const CREATURE = Object.freeze({
  FIRST_ATTACK_DAYS: [2.5, 3.5],   // days after the camp is founded
  INTERVAL_DAYS: [3.5, 5.0],
  WARNING_MINUTES: 90,
  WALK_SPEED: 1.9,
  JAMMED_SPEED_MULT: 0.55,
  LIT_SPEED_MULT: 0.7,
  MAX_HP: 48,
  HP_PER_ATTACK: 14,               // each later attack is tougher
  ATTACK_RANGE: 2.2,
  ATTACK_COOLDOWN: 1.5,
  WALL_DAMAGE: 16,
  CAMP_DAMAGE: 10,
  JAMMER_DAMAGE_PER_SEC: 6,
  DEFEND_DPS: 16,
  GIVE_UP_SECONDS: 75              // it leaves on its own if it cannot reach the fire by then
})
export const CREATURE_STUB = CREATURE

// [STUB: Map Visibility / Fog of War — undecided, simple dim veil per unexplored room]
export const FOG_STUB = Object.freeze({
  MODE: 'dim-silhouette',
  UNEXPLORED_OPACITY: 0.55
})
