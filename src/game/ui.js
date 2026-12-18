// Interface: top bar (time, speed, resources, morale), bottom command panel (orders, build, stash),
// selected-person card with the squad roster, event feed, tooltips and the main menu.
// Every picture comes from the one icon set in icons.js.
import { RECIPES } from './config.js'
import { formatClock } from './sim.js'
import { icon, RESOURCE_ICON, RESOURCE_LABEL, traitIcon } from './icons.js'

const STYLES = `
  :root { --panel: rgba(17,15,11,.88); --panel2: rgba(30,27,20,.92); --line: rgba(233,192,90,.2); --line2: rgba(233,192,90,.55);
    --amber: #e9c05a; --text: #efe6d0; --dim: #a69c84; --faint: #6f6858; --red: #e8705a; --green: #93d6a3; --blue: #8ad4ff;
    --cond: "Avenir Next Condensed","DIN Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif; }
  * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
  html, body { margin: 0; padding: 0; height: 100%; background: #0b0a08; overflow: hidden; color: var(--text);
    font: 13px/1.35 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
  canvas { display: block; touch-action: none; cursor: default; }
  .ic { display: block; flex: none; }
  button { font: inherit; } button:focus { outline: none; } button:focus-visible { outline: 2px solid var(--blue); outline-offset: 1px; }
  #hud { position: fixed; inset: 0; pointer-events: none; z-index: 10; }
  #hud.hidden > :not(#menu):not(#loading) { opacity: 0; pointer-events: none !important; }
  #hud > * { transition: opacity .35s; }
  .panel { pointer-events: auto; background: var(--panel); border: 1px solid var(--line); border-radius: 6px;
    backdrop-filter: blur(10px) saturate(1.1); -webkit-backdrop-filter: blur(10px) saturate(1.1); box-shadow: 0 8px 28px rgba(0,0,0,.5); }
  .cap { font: 600 10.5px/1 var(--cond); letter-spacing: .14em; text-transform: uppercase; color: var(--dim); }
  .num { font: 600 17px/1 var(--cond); font-variant-numeric: tabular-nums; letter-spacing: .02em; }

  /* Top bar */
  #topbar { position: absolute; top: 0; left: 0; right: 0; height: 58px; display: flex; align-items: center; justify-content: space-between;
    gap: 14px; padding: 0 14px; pointer-events: auto; border-bottom: 1px solid var(--line);
    background: linear-gradient(180deg, rgba(12,11,8,.96), rgba(17,15,11,.86)); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); }
  .cluster { display: flex; align-items: center; gap: 8px; }
  .sep { width: 1px; height: 30px; background: var(--line); margin: 0 4px; }
  .ibtn { pointer-events: auto; width: 36px; height: 36px; display: grid; place-items: center; padding: 0; color: var(--text); cursor: pointer;
    background: rgba(255,240,200,.05); border: 1px solid var(--line); border-radius: 5px; transition: background .12s, border-color .12s, color .12s; }
  .ibtn:hover { background: rgba(233,192,90,.16); border-color: var(--line2); }
  .ibtn.on { background: var(--amber); border-color: #ffe79a; color: #1a1508; }
  .seg { display: flex; }
  .seg .ibtn { border-radius: 0; margin-left: -1px; }
  .seg .ibtn:first-child { border-radius: 5px 0 0 5px; margin-left: 0; }
  .seg .ibtn:last-child { border-radius: 0 5px 5px 0; }
  .seg .ibtn.on { position: relative; z-index: 1; }
  #clock { display: flex; align-items: center; gap: 9px; min-width: 128px; color: var(--amber); }
  #clock .time { font: 600 24px/1 var(--cond); font-variant-numeric: tabular-nums; color: var(--text); letter-spacing: .02em; }
  #clock.paused .time { color: var(--amber); }
  .res { display: flex; align-items: center; gap: 7px; height: 40px; padding: 0 10px 0 8px; border-radius: 5px; border: 1px solid transparent; color: var(--text); }
  .res .ic { color: var(--amber); }
  .res .col { display: flex; flex-direction: column; gap: 3px; }
  .res.low { border-color: rgba(232,112,90,.6); background: rgba(232,112,90,.1); }
  .res.low .ic, .res.low .num { color: var(--red); }
  .res.zero .num { color: var(--faint); }
  .res.bump .num { animation: bump .6s; }
  @keyframes bump { 0% { color: var(--green); transform: scale(1.35); } 100% { transform: scale(1); } }
  #morale { min-width: 150px; }
  .meter { width: 92px; height: 6px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; }
  .meter > i { display: block; height: 100%; border-radius: 3px; background: var(--green); transition: width .3s, background .3s; }

  /* Objective and alerts */
  #objective { position: absolute; top: 70px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 9px; padding: 8px 14px 8px 10px;
    max-width: min(720px, 60vw); color: var(--text); border-color: var(--line2); font-size: 13.5px; }
  #objective .ic { color: var(--amber); }
  #objective.danger { border-color: var(--red); background: rgba(60,16,10,.9); }
  #objective.danger .ic { color: var(--red); }
  #feed { position: absolute; top: 70px; left: 14px; width: 300px; display: flex; flex-direction: column; gap: 4px; }
  .log { background: rgba(14,13,10,.7); border-left: 2px solid var(--faint); padding: 5px 9px; font-size: 12px; color: #d9d0ba; border-radius: 0 4px 4px 0; }
  .log:nth-child(2) { opacity: .72; } .log:nth-child(3) { opacity: .5; } .log:nth-child(n+4) { opacity: .32; }
  .log.good { border-left-color: var(--green); } .log.accent { border-left-color: var(--amber); }
  .log.warn { border-left-color: #f0a04e; } .log.danger { border-left-color: var(--red); color: #ffd6cd; }
  .log b { font: 600 11px var(--cond); color: var(--dim); margin-right: 6px; font-variant-numeric: tabular-nums; }
  #fps { position: absolute; top: 66px; right: 14px; font: 600 12px var(--cond); color: var(--dim); letter-spacing: .06em; text-align: right; }

  /* Bottom: person card, roster, commands */
  #left { position: absolute; left: 14px; bottom: 14px; width: 318px; display: flex; flex-direction: column; gap: 8px; }
  #roster { display: flex; flex-wrap: wrap; gap: 6px; pointer-events: none; }
  .chip { pointer-events: auto; position: relative; width: 46px; height: 52px; padding: 0; cursor: pointer; border-radius: 5px; color: var(--text);
    background: var(--panel); border: 1px solid var(--line); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; transition: border-color .12s, background .12s; }
  .chip:hover { border-color: var(--line2); }
  .chip.sel { border-color: var(--amber); background: rgba(58,47,20,.95); box-shadow: 0 0 0 1px var(--amber); }
  .chip .face { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; font: 700 12px var(--cond); color: #1b1608; }
  .chip .mini { display: flex; gap: 2px; width: 30px; }
  .chip .mini i { flex: 1; height: 3px; border-radius: 2px; background: rgba(255,255,255,.12); overflow: hidden; }
  .chip .mini i b { display: block; height: 100%; }
  .chip .flag { position: absolute; top: -6px; right: -6px; width: 18px; height: 18px; border-radius: 50%; background: #2a1410; border: 1px solid var(--red); color: var(--red); display: grid; place-items: center; }
  .chip .act { position: absolute; top: 2px; left: 2px; color: var(--dim); }
  #card { padding: 12px; display: grid; grid-template-columns: 52px 1fr; gap: 10px 12px; }
  #card .portrait { width: 52px; height: 52px; border-radius: 6px; display: grid; place-items: center; font: 700 26px var(--cond); color: #1b1608; border: 1px solid rgba(0,0,0,.4); box-shadow: inset 0 -14px 18px rgba(0,0,0,.22); }
  #card .name { font: 600 21px/1 var(--cond); letter-spacing: .03em; }
  #card .trait { display: inline-flex; align-items: center; gap: 5px; margin-top: 6px; padding: 2px 8px 2px 5px; border-radius: 3px; background: rgba(233,192,90,.12); color: var(--amber); font: 600 12px var(--cond); letter-spacing: .08em; text-transform: uppercase; pointer-events: auto; }
  #card .locate { position: absolute; top: 10px; right: 10px; width: 30px; height: 30px; }
  #card .rows { grid-column: 1 / -1; display: grid; gap: 7px; }
  .stat { display: grid; grid-template-columns: 22px 62px 1fr 64px; align-items: center; gap: 8px; pointer-events: auto; }
  .stat .ic { color: var(--dim); }
  .stat .bar { height: 7px; border-radius: 4px; background: rgba(255,255,255,.1); overflow: hidden; }
  .stat .bar i { display: block; height: 100%; border-radius: 4px; transition: width .3s; }
  .stat .word { font: 600 11.5px var(--cond); letter-spacing: .08em; text-transform: uppercase; text-align: right; }
  .stat.bad .ic, .stat.bad .word { color: var(--red); }
  .activity { grid-column: 1 / -1; display: flex; align-items: center; gap: 9px; padding: 8px 10px; border-radius: 4px; background: rgba(255,255,255,.045); color: var(--text); font-size: 13px; }
  .activity .ic { color: var(--amber); }
  #card.empty { display: flex; align-items: center; gap: 10px; color: var(--dim); }

  #dock { position: absolute; left: 346px; right: 14px; bottom: 14px; display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
  @media (min-width: 1560px) { #dock { left: 346px; right: 346px; } }
  #commands { display: flex; align-items: stretch; gap: 12px; padding: 10px 12px 10px; }
  .group { display: flex; flex-direction: column; gap: 7px; }
  .group .row { display: flex; gap: 6px; }
  .gsep { width: 1px; background: var(--line); }
  .cmd { pointer-events: auto; position: relative; width: 82px; height: 80px; padding: 8px 4px 6px; cursor: pointer; color: var(--text); border-radius: 5px;
    display: flex; flex-direction: column; align-items: center; justify-content: space-between; gap: 2px;
    background: linear-gradient(180deg, rgba(255,240,200,.08), rgba(255,240,200,.03)); border: 1px solid var(--line); transition: background .12s, border-color .12s, transform .08s; }
  .cmd .ic { color: var(--amber); }
  .cmd .lbl { font: 600 12px/1.05 var(--cond); letter-spacing: .09em; text-transform: uppercase; text-align: center; }
  .cmd .key { position: absolute; top: 4px; right: 5px; font: 600 10px var(--cond); color: var(--faint); letter-spacing: .05em; }
  .cmd:hover { background: rgba(233,192,90,.18); border-color: var(--line2); }
  .cmd:active { transform: translateY(1px); }
  .cmd.on { background: rgba(233,192,90,.26); border-color: var(--amber); box-shadow: inset 0 -3px 0 var(--amber); }
  .cmd.off { cursor: not-allowed; color: var(--faint); background: rgba(255,255,255,.02); border-style: dashed; border-color: rgba(255,255,255,.1); }
  .cmd.off .ic { color: var(--faint); }
  .cmd.off:hover { background: rgba(255,255,255,.02); border-color: rgba(255,255,255,.18); }
  .cmd.danger .ic { color: var(--red); }
  .cmd.danger:not(.off) { border-color: rgba(232,112,90,.6); animation: pulse 1.2s infinite; }
  @keyframes pulse { 50% { background: rgba(232,112,90,.22); } }
  .cmd.build { width: 104px; height: 80px; }
  .cost { display: flex; gap: 6px; justify-content: center; }
  .cost span { display: inline-flex; align-items: center; gap: 2px; font: 600 12px var(--cond); color: var(--text); }
  .cost span.miss { color: var(--red); }
  .cost .ic { color: inherit !important; opacity: .85; }
  #stash { display: flex; align-items: center; gap: 8px; padding: 7px 10px; max-width: 100%; }
  #stash .tiles { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; }
  .tile { pointer-events: auto; flex: none; display: flex; align-items: center; gap: 8px; height: 40px; padding: 0 10px 0 8px; cursor: pointer; color: var(--text); border-radius: 5px;
    background: rgba(255,240,200,.05); border: 1px solid var(--line); transition: background .12s, border-color .12s; }
  .tile:hover { background: rgba(233,192,90,.18); border-color: var(--line2); }
  .tile .ic { color: var(--amber); }
  .tile .t { font: 600 12px var(--cond); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
  .tile.busy { cursor: default; opacity: .6; border-style: dashed; }
  .tile .cost span { font-size: 11.5px; color: var(--dim); }

  /* Tooltips */
  #tip, #wtip { position: fixed; z-index: 40; pointer-events: none; display: none; max-width: 280px; padding: 9px 11px; border-radius: 5px;
    background: rgba(12,11,8,.96); border: 1px solid var(--line2); box-shadow: 0 8px 24px rgba(0,0,0,.6); }
  .tt { font: 600 14px var(--cond); letter-spacing: .08em; text-transform: uppercase; color: var(--text); display: flex; justify-content: space-between; gap: 14px; }
  .tt kbd { font: 600 11px var(--cond); color: var(--amber); border: 1px solid var(--line2); border-radius: 3px; padding: 1px 5px; }
  .tb { margin-top: 4px; color: #cfc6ae; font-size: 12.5px; }
  .tw { margin-top: 5px; color: var(--red); font-size: 12.5px; display: flex; gap: 5px; align-items: center; }
  .th { margin-top: 5px; color: var(--amber); font-size: 12px; }
  #wtip { transform: translate(16px, 18px); }
  #wtip .cost { justify-content: flex-start; margin-top: 5px; }

  /* Menu */
  #menu, #loading { position: fixed; inset: 0; z-index: 50; display: none; pointer-events: auto; }
  #menu.open { display: block; background: linear-gradient(90deg, rgba(8,7,5,.96) 0%, rgba(8,7,5,.88) 24%, rgba(8,7,5,.35) 48%, rgba(8,7,5,0) 66%), radial-gradient(ellipse at 65% 50%, rgba(8,7,5,0) 35%, rgba(8,7,5,.6) 100%); }
  #menu .side { height: 100%; width: 520px; display: flex; flex-direction: column; justify-content: center; gap: 26px; padding: 0 0 0 8vw; }
  .title { font: 700 74px/.9 var(--cond); letter-spacing: .08em; color: var(--amber); text-shadow: 0 0 34px rgba(233,192,90,.35); }
  .subtitle { margin-top: 10px; font: 600 14px var(--cond); letter-spacing: .42em; text-transform: uppercase; color: var(--dim); }
  .mlist { display: flex; flex-direction: column; gap: 8px; width: 330px; }
  .mbtn { pointer-events: auto; display: grid; grid-template-columns: 30px 1fr; align-items: center; gap: 4px 12px; padding: 13px 16px; cursor: pointer; text-align: left; color: var(--text);
    background: rgba(255,240,200,.045); border: 1px solid var(--line); border-radius: 5px; transition: background .12s, border-color .12s, padding .12s; }
  .mbtn .ic { color: var(--amber); grid-row: span 2; }
  .mbtn .ml { font: 600 19px/1 var(--cond); letter-spacing: .12em; text-transform: uppercase; }
  .mbtn .ms { font-size: 12px; color: var(--dim); }
  .mbtn:hover { background: rgba(233,192,90,.16); border-color: var(--amber); padding-left: 22px; }
  .mbtn.off { cursor: not-allowed; color: var(--faint); border-style: dashed; }
  .mbtn.off .ic { color: var(--faint); }
  .mbtn.off:hover { background: rgba(255,240,200,.045); border-color: var(--line); padding-left: 16px; }
  .mfoot { font-size: 12px; color: var(--faint); max-width: 330px; }
  #settings { display: none; flex-direction: column; gap: 14px; width: 360px; }
  #menu.settings #settings { display: flex; }
  #menu.settings .mlist, #menu.settings .mfoot { display: none; }
  .srow { display: grid; grid-template-columns: 22px 104px 1fr 38px; align-items: center; gap: 10px; color: var(--text); }
  .srow .ic { color: var(--amber); }
  .srow output { font: 600 13px var(--cond); color: var(--dim); text-align: right; }
  .srow.wide { grid-template-columns: 22px 104px 1fr; }
  input[type=range] { -webkit-appearance: none; appearance: none; height: 4px; border-radius: 2px; background: rgba(255,255,255,.16); outline: none; pointer-events: auto; cursor: pointer; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: var(--amber); border: 2px solid #1a1508; }
  .opts { display: flex; }
  .opt { pointer-events: auto; flex: 1; padding: 6px 4px; cursor: pointer; color: var(--dim); background: rgba(255,240,200,.04); border: 1px solid var(--line); margin-left: -1px;
    font: 600 12px var(--cond); letter-spacing: .1em; text-transform: uppercase; }
  .opt:first-child { border-radius: 4px 0 0 4px; margin-left: 0; } .opt:last-child { border-radius: 0 4px 4px 0; }
  .opt.on { background: var(--amber); color: #1a1508; border-color: #ffe79a; position: relative; }
  .keys { display: grid; grid-template-columns: auto 1fr; gap: 5px 12px; font-size: 12.5px; color: #cfc6ae; margin-top: 2px; }
  .keys kbd { font: 600 11px var(--cond); color: var(--amber); border: 1px solid var(--line); border-radius: 3px; padding: 1px 6px; white-space: nowrap; justify-self: start; align-self: start; }
  #loading { display: grid; place-items: center; background: #0b0a08; }
  #loading.done { display: none; }
  #loading .title { font-size: 46px; }
  #loading .bar { margin-top: 18px; width: 240px; height: 2px; background: rgba(255,255,255,.1); overflow: hidden; }
  #loading .bar i { display: block; width: 40%; height: 100%; background: var(--amber); animation: load 1.2s infinite ease-in-out; }
  @keyframes load { 0% { transform: translateX(-100%); } 100% { transform: translateX(260%); } }
  @media (max-width: 1180px) { #dock { left: 14px; } #left { bottom: 196px; } .res .cap { display: none; } }
`

const ORDERS = [
  { id: 'scavenge', icon: 'scavenge', label: 'Scavenge', key: 'Q', tip: 'Fetch the nearest furniture or gear for the stash.' },
  { id: 'food', icon: 'food', label: 'Food run', key: 'E', tip: 'Fetch the nearest ration crate.' },
  { id: 'rescue', icon: 'rescue', label: 'Rescue', key: 'R', tip: 'Bring the nearest survivor to camp.' },
  { id: 'rest', icon: 'rest', label: 'Rest', key: 'T', tip: 'Recover by the campfire.' },
  { id: 'defend', icon: 'defend', label: 'Defend', key: 'F', tip: 'Drive the creature back.' }
]
const BUILD_KEYS = { wall: 'Z', house: 'X', jammer: 'C' }
const BUILD_TIPS = { wall: 'Takes the creature\'s attacks.', house: 'Rest twice as fast. Lifts morale.', jammer: 'Slows and wears down creatures.' }
export const ORDER_KEYS = Object.fromEntries(ORDERS.map(o => ['Key' + o.key, o.id]))
export const BUILD_KEY_CODES = Object.fromEntries(Object.entries(BUILD_KEYS).map(([k, v]) => ['Key' + v, k]))

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// "2 wood, 1 metal" as icons with numbers. have: stock to compare against (missing ones turn red).
export function costHtml(cost, have = null, size = 14) {
  return `<span class="cost">${Object.entries(cost).map(([k, v]) =>
    `<span class="${have && (have[k] ?? 0) < v ? 'miss' : ''}" title="">${icon(RESOURCE_ICON[k] ?? 'crate', size)}${v}</span>`).join('')}</span>`
}
const costWords = cost => Object.entries(cost).map(([k, v]) => `${v} ${(RESOURCE_LABEL[k] ?? k).toLowerCase()}`).join(', ')

export function describeActivity(u, state) {
  if (u.state === 'plant-flag') return { icon: 'flag', text: 'Planting the flag' }
  if (u.task?.type === 'setup-camp') return { icon: 'campfire', text: u.task.arrived ? 'Lighting the campfire' : 'Running to camp' }
  if (u.state === 'return-item' && u.carryItem) return { icon: 'carry', text: `Carrying ${u.carryItem.label} to camp` }
  if (u.state === 'scavenge') {
    const it = state.items[u.task?.itemIndex]
    const food = u.task?.expedition === 'food'
    return { icon: food ? 'food' : 'scavenge', text: u.task?.phase === 'picking' ? `Packing up ${it?.label ?? 'item'}` : `Going for ${it?.label ?? 'item'}` }
  }
  if (u.state === 'dismantle') return { icon: 'dismantle', text: 'Breaking down an item' }
  if (u.state === 'build') {
    const st = state.structures.find(s => s.id === u.task?.structureId)
    return { icon: 'build', text: `Building ${st?.label ?? 'structure'}` }
  }
  if (u.state === 'rescue') return { icon: 'rescue', text: `Rescuing ${state.survivors[u.task?.survivorIndex]?.name ?? 'survivor'}` }
  if (u.state === 'rest') return { icon: 'rest', text: u.path?.length ? 'Heading to the campfire' : 'Resting by the campfire' }
  if (u.state === 'defend') return { icon: 'defend', text: 'Fighting off the creature' }
  if (u.state === 'move') return { icon: 'move', text: 'Moving' }
  return { icon: 'idle', text: 'Idle' }
}
function activeOrder(u) {
  if (!u) return null
  if (u.state === 'scavenge' || u.state === 'return-item') return u.task?.expedition === 'food' || u.carryItem?.category === 'food' ? 'food' : 'scavenge'
  if (['rescue', 'rest', 'defend'].includes(u.state)) return u.state
  return null
}
const hungerWord = h => h > 85 ? 'Starving' : h > 70 ? 'Hungry' : h > 45 ? 'Peckish' : 'Fed'
const tiredWord = t => t > 85 ? 'Exhausted' : t > 75 ? 'Tired' : t > 45 ? 'Weary' : 'Rested'
const hungerColor = h => h > 70 ? '#e8705a' : h > 45 ? '#e3b25a' : '#93d6a3'
const tiredColor = t => t > 75 ? '#e8705a' : t > 45 ? '#e3b25a' : '#8ad4ff'

export const DEFAULT_SETTINGS = Object.freeze({ master: 0.8, ambience: 0.8, effects: 0.8, interface: 0.6, resolution: 'full', bloom: true, grain: true, showFps: false })

export function createUI(sim, handlers, { settings = { ...DEFAULT_SETTINGS }, sound = null } = {}) {
  const styleEl = document.createElement('style')
  styleEl.textContent = STYLES
  document.head.append(styleEl)

  const root = document.createElement('div')
  root.id = 'hud'
  root.className = 'hidden'
  const tipAttr = (title, body, key = '') => `data-tip="${esc(title)}|${esc(body)}|${esc(key)}"`
  root.innerHTML = `
    <div id="topbar">
      <div class="cluster">
        <button class="ibtn" data-act="menu" ${tipAttr('Menu', 'Pause and open the menu.', 'Esc')}>${icon('menu')}</button>
        <div class="sep"></div>
        <div id="clock" ${tipAttr('Time', 'One day lasts four minutes at normal speed.')}>${icon('day', 22)}<div><div class="cap" data-el="day">Day 1</div><div class="time" data-el="time">08:00</div></div></div>
        <div class="seg">
          <button class="ibtn" data-speed="0" ${tipAttr('Pause', 'Stop time. You can still look around.', 'Space')}>${icon('pause')}</button>
          <button class="ibtn" data-speed="1" ${tipAttr('Normal speed', '', '1')}>${icon('speed1')}</button>
          <button class="ibtn" data-speed="2" ${tipAttr('Fast', 'Twice as fast.', '2')}>${icon('speed2')}</button>
          <button class="ibtn" data-speed="4" ${tipAttr('Very fast', 'Four times as fast.', '3')}>${icon('speed4')}</button>
        </div>
      </div>
      <div class="cluster" data-el="resources">
        <div class="res" id="morale" data-el="morale" ${tipAttr('Morale', 'Rises by the fire and in shelters. Falls with hunger, tiredness and creatures. At zero the expedition is lost.')}>${icon('morale', 24)}<div class="col"><span class="cap">Morale <b data-el="morale-num" style="color:var(--text)">72</b></span><div class="meter"><i data-el="morale-bar"></i></div></div></div>
        <div class="res" data-el="people" ${tipAttr('People', 'Everyone in the squad. Rescue survivors to grow it.')}>${icon('people', 24)}<div class="col"><span class="num" data-el="people-num">5</span><span class="cap">People</span></div></div>
        <div class="sep"></div>
        ${[['rations', 'Eaten when someone gets hungry. Found in ration crates.'], ['wood', 'From furniture. For barricades and shelters.'], ['metal', 'From furniture and equipment. Used in every structure.'],
          ['plastic', 'From plastic blocks.'], ['parts', 'From equipment. For the noise jammer.']].map(([k, body]) =>
          `<div class="res" data-res="${k}" ${tipAttr(RESOURCE_LABEL[k], body)}>${icon(RESOURCE_ICON[k], 24)}<div class="col"><span class="num">0</span><span class="cap">${RESOURCE_LABEL[k]}</span></div></div>`).join('')}
      </div>
      <div class="cluster">
        <button class="ibtn" data-act="center-base" ${tipAttr('Back to the squad', 'Centre the view on the camp, or on the squad before there is one.', 'H')}>${icon('camp')}</button>
        <button class="ibtn" data-act="overview" ${tipAttr('Map', 'See the whole Complex from above.', 'M')}>${icon('map')}</button>
        <div class="seg">
          <button class="ibtn" data-act="zoom-out" ${tipAttr('Zoom out', 'Or pinch on the trackpad.', '−')}>${icon('zoomOut')}</button>
          <button class="ibtn" data-act="zoom-in" ${tipAttr('Zoom in', 'Or pinch on the trackpad.', '+')}>${icon('zoomIn')}</button>
        </div>
        <button class="ibtn" data-act="mute" data-el="mute" ${tipAttr('Sound', 'Turn all sound on or off.')}>${icon('sound')}</button>
      </div>
    </div>

    <div id="objective" class="panel" data-el="objective"></div>
    <div id="feed" data-el="feed"></div>
    <div id="fps" data-el="fps"></div>

    <div id="left">
      <div id="roster" data-el="roster"></div>
      <div id="card" class="panel" data-el="card" style="position:relative"></div>
    </div>

    <div id="dock">
      <div id="stash" class="panel" data-el="stash" style="display:none"></div>
      <div id="commands" class="panel" data-el="commands" style="display:none">
        <div class="group"><span class="cap" data-el="orders-cap">Orders</span><div class="row">
          ${ORDERS.map(o => `<button class="cmd ${o.id === 'defend' ? 'danger' : ''}" data-cmd="${o.id}">${icon(o.icon, 34)}<span class="lbl">${o.label}</span><span class="key">${o.key}</span></button>`).join('')}
        </div></div>
        <div class="gsep"></div>
        <div class="group"><span class="cap">Build</span><div class="row">
          ${RECIPES.map(r => `<button class="cmd build" data-craft="${r.kind}">${icon(r.kind, 30)}<span class="lbl">${esc(r.label.replace('Camp ', '').replace('Barricade Wall', 'Barricade').replace('Noise ', ''))}</span><span data-cost="${r.kind}"></span><span class="key">${BUILD_KEYS[r.kind] ?? ''}</span></button>`).join('')}
        </div></div>
      </div>
    </div>

    <div id="tip"></div>
    <div id="wtip"></div>

    <div id="menu">
      <div class="side">
        <div><div class="title">BACKPUNK</div><div class="subtitle" data-el="menu-sub">The Complex</div></div>
        <div class="mlist" data-el="menu-list"></div>
        <div id="settings" data-el="settings"></div>
        <div class="mfoot" data-el="menu-foot"></div>
      </div>
    </div>
    <div id="loading"><div style="text-align:center"><div class="title">BACKPUNK</div><div class="bar"><i></i></div></div></div>
  `
  document.body.append(root)

  const q = name => root.querySelector(`[data-el="${name}"]`)
  const els = {
    clock: root.querySelector('#clock'), day: q('day'), time: q('time'), moraleNum: q('morale-num'), moraleBar: q('morale-bar'), morale: q('morale'),
    peopleNum: q('people-num'), objective: q('objective'), feed: q('feed'), fps: q('fps'), roster: q('roster'), card: q('card'),
    stash: q('stash'), commands: q('commands'), ordersCap: q('orders-cap'), tip: root.querySelector('#tip'), wtip: root.querySelector('#wtip'),
    menu: root.querySelector('#menu'), menuList: q('menu-list'), menuSub: q('menu-sub'), menuFoot: q('menu-foot'), settings: q('settings'),
    loading: root.querySelector('#loading'), mute: q('mute'),
    speedBtns: [...root.querySelectorAll('[data-speed]')],
    res: Object.fromEntries([...root.querySelectorAll('[data-res]')].map(el => [el.dataset.res, el])),
    cmd: Object.fromEntries([...root.querySelectorAll('[data-cmd]')].map(el => [el.dataset.cmd, el])),
    craft: Object.fromEntries([...root.querySelectorAll('[data-craft]')].map(el => [el.dataset.craft, el])),
    cost: Object.fromEntries([...root.querySelectorAll('[data-cost]')].map(el => [el.dataset.cost, el]))
  }

  // ---- Tooltips for interface elements -------------------------------------------------------
  let tipTarget = null
  function showTip(el) {
    tipTarget = el
    const [title, body, key] = el.dataset.tip.split('|')
    const why = el.dataset.why
    els.tip.innerHTML = `<div class="tt"><span>${title}</span>${key ? `<kbd>${key}</kbd>` : ''}</div>${body ? `<div class="tb">${body}</div>` : ''}` +
      (el.dataset.costHtml ? `<div class="tb">${el.dataset.costHtml}</div>` : '') + (why ? `<div class="tw">${icon('warn', 14)}${why}</div>` : '')
    els.tip.style.display = 'block'
    const r = el.getBoundingClientRect(), t = els.tip.getBoundingClientRect()
    const below = r.top < innerHeight / 2
    els.tip.style.left = Math.round(Math.min(innerWidth - t.width - 8, Math.max(8, r.left + r.width / 2 - t.width / 2))) + 'px'
    els.tip.style.top = Math.round(below ? r.bottom + 8 : r.top - t.height - 8) + 'px'
  }
  function hideTip() { tipTarget = null; els.tip.style.display = 'none' }
  root.addEventListener('pointerover', e => {
    const el = e.target.closest('[data-tip]')
    if (el === tipTarget) return
    if (el) { showTip(el); if (el.matches('button')) sound?.ui('hover') } else hideTip()
  })
  root.addEventListener('pointerleave', hideTip)

  // ---- Clicks ---------------------------------------------------------------------------------
  root.addEventListener('click', e => {
    const b = e.target.closest('button, [data-unit-id]')
    if (!b) return
    if (b.classList.contains('off') || b.classList.contains('busy')) { sound?.ui('deny'); return }
    if (b.dataset.speed !== undefined) { const v = Number(b.dataset.speed); sound?.ui(v === 0 ? 'pause' : 'speed'); sim.setSpeed(v); return }
    if (b.dataset.act) { sound?.ui('click'); handlers.onAction(b.dataset.act); return }
    if (b.dataset.cmd) { sound?.ui('confirm'); handlers.onCommand(b.dataset.cmd); return }
    if (b.dataset.dismantle) { sound?.ui('confirm'); handlers.onDismantle(Number(b.dataset.dismantle)); return }
    if (b.dataset.craft) { sound?.ui('confirm'); handlers.onCraft(b.dataset.craft); return }
    if (b.dataset.unitId) { sound?.ui('select'); handlers.onSelectUnit(b.dataset.unitId, false); return }
    if (b.dataset.menu) { sound?.ui(b.dataset.menu === 'settings' || b.dataset.menu === 'back' ? 'open' : 'start'); onMenu(b.dataset.menu); return }
    if (b.dataset.opt) { sound?.ui('click'); setSetting(b.dataset.opt, JSON.parse(b.dataset.val)); return }
  })
  root.addEventListener('dblclick', e => {
    const chip = e.target.closest('[data-unit-id]')
    if (chip) handlers.onSelectUnit(chip.dataset.unitId, true)
  })
  root.addEventListener('input', e => {
    const s = e.target.closest('input[data-set]')
    if (s) setSetting(s.dataset.set, Number(s.value) / 100, false)
  })
  root.addEventListener('change', e => { if (e.target.closest('input[data-set]')) sound?.ui('click') })

  // ---- Menu and settings ----------------------------------------------------------------------
  let menuState = null // {mode:'boot'|'pause'|'over', save, summary}
  function menuButton(id, ic, label, sub, off = false) {
    return `<button class="mbtn ${off ? 'off' : ''}" data-menu="${id}">${icon(ic, 28)}<span class="ml">${label}</span><span class="ms">${sub}</span></button>`
  }
  function renderMenu() {
    const m = menuState
    const saveLine = m.save ? `Day ${m.save.day} · ${m.save.time} · ${m.save.people} people` : 'No saved expedition yet'
    let list = ''
    if (m.mode === 'pause') list += menuButton('resume', 'resume', 'Resume', 'Back to the expedition')
    if (m.mode === 'boot') list += menuButton('continue', 'resume', 'Continue', saveLine, !m.save)
    list += menuButton('new', 'newGame', 'New game', m.mode === 'pause' ? 'Abandon this expedition and enter a new Complex' : 'Enter a new part of the Complex')
    list += menuButton('settings', 'settings', 'Settings', 'Sound, graphics, controls')
    els.menuList.innerHTML = list
    els.menuSub.textContent = m.mode === 'over' ? 'Expedition lost' : m.mode === 'pause' ? 'Paused' : 'The Complex'
    els.menuFoot.textContent = m.mode === 'over' ? m.summary : m.mode === 'pause' ? 'Progress is saved automatically.' : 'Lead five people in hazmat suits. Find a room, light a fire, keep them fed, rested and together.'
    renderSettings()
  }
  function renderSettings() {
    const s = settings
    const slider = (key, ic, label) => `<label class="srow">${icon(ic, 20)}<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(s[key] * 100)}" data-set="${key}"><output>${Math.round(s[key] * 100)}</output></label>`
    const opts = (key, ic, label, choices) => `<div class="srow wide">${icon(ic, 20)}<span>${label}</span><div class="opts">${choices.map(([v, l]) =>
      `<button class="opt ${s[key] === v ? 'on' : ''}" data-opt="${key}" data-val='${JSON.stringify(v)}'>${l}</button>`).join('')}</div></div>`
    els.settings.innerHTML = `
      <span class="cap">Sound</span>
      ${slider('master', 'sound', 'Overall')}${slider('ambience', 'traitSight', 'Ambience')}${slider('effects', 'move', 'Effects')}${slider('interface', 'mouse', 'Interface')}
      <span class="cap" style="margin-top:6px">Graphics</span>
      ${opts('resolution', 'zoomIn', 'Resolution', [['low', 'Low'], ['balanced', 'Medium'], ['full', 'Full']])}
      ${opts('bloom', 'day', 'Light glow', [[false, 'Off'], [true, 'On']])}
      ${opts('grain', 'idle', 'Film grain', [[false, 'Off'], [true, 'On']])}
      ${opts('showFps', 'clock', 'FPS counter', [[false, 'Off'], [true, 'On']])}
      <span class="cap" style="margin-top:6px">Controls</span>
      <div class="keys">
        <kbd>Click</kbd><span>Select a person, or send them to a spot, item, survivor or creature</span>
        <kbd>Two fingers</kbd><span>Move the view (or W A S D, or right-drag)</span>
        <kbd>Pinch</kbd><span>Zoom (or + and −, or the mouse wheel)</span>
        <kbd>H</kbd><span>Back to the squad</span>
        <kbd>Tab</kbd><span>Next person</span>
        <kbd>Space</kbd><span>Pause · <b>1 2 3</b> speed · <b>M</b> map</span>
      </div>
      <button class="mbtn" data-menu="back" style="grid-template-columns:30px 1fr;margin-top:6px">${icon('check', 24)}<span class="ml" style="grid-row:span 2">Done</span></button>`
  }
  function setSetting(key, value, rerender = true) {
    settings[key] = value
    handlers.onSettings?.(settings)
    if (rerender) renderSettings()
    else { const out = els.settings.querySelector(`input[data-set="${key}"]`)?.nextElementSibling; if (out) out.textContent = Math.round(value * 100) }
  }
  function onMenu(id) {
    if (id === 'settings') { els.menu.classList.add('settings'); return }
    if (id === 'back') { els.menu.classList.remove('settings'); return }
    handlers.onMenu(id)
  }
  function showMenu(state) {
    menuState = state
    els.menu.classList.remove('settings')
    els.menu.classList.add('open')
    root.classList.add('hidden')
    hideTip()
    renderMenu()
  }
  function hideMenu() {
    menuState = null
    els.menu.classList.remove('open', 'settings')
    root.classList.remove('hidden')
  }

  // ---- Per-frame update -----------------------------------------------------------------------
  const sig = {}
  const changed = (key, value) => { if (sig[key] === value) return false; sig[key] = value; return true }
  const lastRes = {}
  let slowTimer = 0
  const avail = { scavenge: true, food: true, rescue: true }

  function objectiveFor(s, unit) {
    if (s.phase === 'choose-base') return ['site', 'Choose a room for the camp: click one of the marked sites.']
    if (s.phase === 'founding') return ['flag', 'The squad is running to the site to plant the flag and light a fire.']
    if (s.creatures.length > 0) return ['creature', 'A creature is coming for the camp. Send people to defend, or let barricades take the hits.', true]
    if (s.stats.itemsCollected === 0) return ['scavenge', unit ? `Send ${unit.name} to scavenge: use the button below or click any item in the Complex.` : 'Select a person, then send them to scavenge.']
    if (s.stockpile.items.length > 0 && s.stats.itemsDismantled === 0) return ['dismantle', 'Something is in the stash. Click it above the orders to break it down into materials.']
    if (s.stats.structuresBuilt === 0) return ['build', 'Gather enough materials, then build a barricade, a shelter or a jammer.']
    if (s.stockpile.rations <= 1) return ['food', 'Rations are almost gone. Send someone on a food run.', true]
    return null
  }

  function setCmd(el, { on = false, off = false, why = '', title, body, key, costHtml: ch = '' }) {
    el.classList.toggle('on', on && !off)
    el.classList.toggle('off', off)
    const tip = `${title}|${body}|${key}`
    if (el.dataset.tip !== tip) el.dataset.tip = tip
    if ((el.dataset.why ?? '') !== (off ? why : '')) { if (off && why) el.dataset.why = why; else delete el.dataset.why }
    if ((el.dataset.costHtml ?? '') !== ch) { if (ch) el.dataset.costHtml = ch; else delete el.dataset.costHtml }
    if (tipTarget === el && changed('tip:' + el.dataset.cmd + el.dataset.craft, tip + off + why)) showTip(el)
  }

  function update(uiState, { dt = 0.016, stats = null, muted = false } = {}) {
    const s = sim.state
    const clock = formatClock(s.gameTime)
    if (changed('day', clock.day)) els.day.textContent = 'Day ' + clock.day
    if (changed('time', clock.hh + clock.mm)) els.time.textContent = `${clock.hh}:${clock.mm}`
    if (changed('paused', s.paused)) els.clock.classList.toggle('paused', s.paused)
    for (const btn of els.speedBtns) {
      const sp = Number(btn.dataset.speed)
      btn.classList.toggle('on', (s.paused && sp === 0) || (!s.paused && s.speed === sp))
    }
    if (changed('mute', muted)) els.mute.innerHTML = icon(muted ? 'mute' : 'sound')

    const morale = Math.round(s.morale)
    if (changed('morale', morale)) {
      els.moraleNum.textContent = morale
      els.moraleBar.style.width = morale + '%'
      els.moraleBar.style.background = morale < 35 ? 'var(--red)' : morale < 60 ? '#e3b25a' : 'var(--green)'
      els.morale.classList.toggle('low', morale < 35)
    }
    if (changed('people', s.squad.length)) els.peopleNum.textContent = s.squad.length
    const stock = { rations: s.stockpile.rations, ...s.stockpile.materials }
    for (const [k, el] of Object.entries(els.res)) {
      const v = stock[k] ?? 0
      if (lastRes[k] === v) continue
      el.querySelector('.num').textContent = v
      el.classList.toggle('zero', v === 0)
      if (lastRes[k] !== undefined && v > lastRes[k]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
      lastRes[k] = v
    }
    els.res.rations.classList.toggle('low', s.phase === 'active' && s.stockpile.rations <= 1)

    const unit = s.squad.find(u => u.id === uiState.selectedUnitId) ?? null
    const obj = objectiveFor(s, unit)
    if (changed('obj', obj ? obj.join('|') : '')) {
      els.objective.style.display = obj ? 'flex' : 'none'
      if (obj) { els.objective.innerHTML = icon(obj[0], 22) + `<span>${esc(obj[1])}</span>`; els.objective.classList.toggle('danger', Boolean(obj[2])) }
    }

    const feed = s.log.slice(0, 4)
    if (changed('feed', feed.map(l => l.id).join(','))) {
      els.feed.innerHTML = feed.map(l => `<div class="log ${l.tone}"><b>${esc(l.time.split('·')[1]?.trim() ?? '')}</b>${esc(l.text)}</div>`).join('')
      els.feed.style.top = (obj ? 70 : 70) + 'px'
    }

    if (stats && settings.showFps) {
      if (changed('fps', Math.round(stats.fps) + ':' + stats.calls)) els.fps.textContent = `${Math.round(stats.fps)} FPS · ${stats.calls} draws · ${(stats.triangles / 1e6).toFixed(2)} M tris`
    } else if (changed('fps', '')) els.fps.textContent = ''

    // Roster chips
    const rosterSig = s.squad.map(u => [u.id, u.id === uiState.selectedUnitId, Math.round(u.hunger / 5), Math.round(u.tiredness / 5), describeActivity(u, s).icon].join(':')).join('|')
    if (changed('roster', rosterSig)) {
      els.roster.innerHTML = s.squad.map(u => {
        const act = describeActivity(u, s)
        const bad = u.hunger > 70 ? 'hunger' : u.tiredness > 75 ? 'tired' : null
        return `<button class="chip ${u.id === uiState.selectedUnitId ? 'sel' : ''}" data-unit-id="${u.id}" ${tipAttr(u.name, `${u.trait} · ${act.text}. Double-click to find.`)}>
          <span class="act">${icon(act.icon, 12)}</span>
          <span class="face" style="background:${u.suitColor ?? '#e6be32'}">${esc(u.name[0])}</span>
          <span class="mini"><i><b style="width:${100 - Math.round(u.hunger)}%;background:${hungerColor(u.hunger)}"></b></i><i><b style="width:${100 - Math.round(u.tiredness)}%;background:${tiredColor(u.tiredness)}"></b></i></span>
          ${bad ? `<span class="flag">${icon(bad, 12)}</span>` : ''}</button>`
      }).join('')
    }

    // Selected person card
    if (!unit) {
      if (changed('card', 'none')) { els.card.className = 'panel empty'; els.card.innerHTML = icon('people', 24) + '<span>Click a person to select them.</span>' }
    } else {
      const act = describeActivity(unit, s)
      const cardSig = [unit.id, Math.round(unit.hunger), Math.round(unit.tiredness), act.text, unit.carryItem?.label].join('|')
      if (changed('card', cardSig)) {
        els.card.className = 'panel'
        const h = Math.round(unit.hunger), t = Math.round(unit.tiredness)
        els.card.innerHTML = `
          <div class="portrait" style="background:${unit.suitColor ?? '#e6be32'}">${esc(unit.name[0])}</div>
          <div><div class="name">${esc(unit.name)}</div>
            <span class="trait" ${tipAttr(unit.trait, unit.traitDesc ?? '')}>${icon(traitIcon(unit), 15)}${esc(unit.trait)}</span></div>
          <button class="ibtn locate" data-act="locate-unit" ${tipAttr('Find', `Centre the view on ${unit.name}.`)}>${icon('locate', 18)}</button>
          <div class="rows">
            <div class="stat ${h > 70 ? 'bad' : ''}" ${tipAttr('Hunger', 'People eat one ration from the stash when hungry. Without food, morale drops.')}>${icon('hunger', 20)}<span class="cap">Hunger</span><div class="bar"><i style="width:${Math.max(3, h)}%;background:${hungerColor(h)}"></i></div><span class="word">${hungerWord(h)}</span></div>
            <div class="stat ${t > 75 ? 'bad' : ''}" ${tipAttr('Tiredness', 'Grows while working and running. Resting by the fire or in a shelter brings it down.')}>${icon('tired', 20)}<span class="cap">Tiredness</span><div class="bar"><i style="width:${Math.max(3, t)}%;background:${tiredColor(t)}"></i></div><span class="word">${tiredWord(t)}</span></div>
          </div>
          <div class="activity">${icon(act.icon, 20)}<span>${esc(act.text)}</span></div>`
      }
    }

    // Commands
    const active = s.phase === 'active'
    if (changed('dock', active)) els.commands.style.display = active ? 'flex' : 'none'
    if (active) {
      slowTimer -= dt
      if (slowTimer <= 0) {
        slowTimer = 0.4
        avail.scavenge = s.items.some(i => i.status === 'world')
        avail.food = s.items.some(i => i.status === 'world' && i.category === 'food')
        avail.rescue = s.survivors.some(v => v.status !== 'rescued')
      }
      if (changed('ocap', unit?.name ?? '')) els.ordersCap.textContent = unit ? `Orders for ${unit.name}` : 'Orders'
      const cur = activeOrder(unit)
      const busyHands = Boolean(unit?.carryItem)
      for (const o of ORDERS) {
        let why = ''
        if (!unit) why = 'Select a person first.'
        else if (busyHands) why = `${unit.name} is carrying something. Wait until it is in the stash.`
        else if (o.id === 'scavenge' && !avail.scavenge) why = 'Nothing left to take.'
        else if (o.id === 'food' && !avail.food) why = 'No ration crates left.'
        else if (o.id === 'rescue' && !avail.rescue) why = 'Everyone has been found.'
        else if (o.id === 'defend' && s.creatures.length === 0) why = 'No creature near the camp.'
        setCmd(els.cmd[o.id], { on: cur === o.id, off: Boolean(why), why, title: o.label, body: o.tip, key: o.key })
      }
      const building = unit?.state === 'build' ? s.structures.find(st => st.id === unit.task?.structureId)?.kind : null
      const freeSlot = s.base?.slots.some(sl => sl.occupiedBy === null)
      for (const r of RECIPES) {
        const ok = sim.canAfford(r.cost)
        const why = !ok ? 'Not enough materials.' : !freeSlot ? 'No free building spot around the camp.' : ''
        const costSig = Object.keys(r.cost).map(k => stock[k]).join(',')
        if (changed('cost:' + r.kind, costSig)) els.cost[r.kind].innerHTML = costHtml(r.cost, stock, 13)
        setCmd(els.craft[r.kind], { on: building === r.kind, off: Boolean(why), why, title: r.label, body: BUILD_TIPS[r.kind] ?? r.shortDesc, key: BUILD_KEYS[r.kind] ?? '', costHtml: 'Costs ' + costWords(r.cost) + '.' })
      }
    }

    // Stash
    const stashSig = active ? s.stockpile.items.map(i => `${i.id}:${i.dismantlingBy ?? ''}`).join(',') : 'x'
    if (changed('stash', stashSig)) {
      const items = active ? s.stockpile.items : []
      els.stash.style.display = items.length ? 'flex' : 'none'
      els.stash.innerHTML = `<span class="cap" style="display:flex;align-items:center;gap:6px">${icon('dismantle', 18)}Stash</span><div class="tiles">` + items.map(it => `
        <button class="tile ${it.dismantlingBy ? 'busy' : ''}" data-dismantle="${it.id}" ${tipAttr(it.dismantlingBy ? 'Being broken down' : 'Break down', `${it.label} gives ${costWords(it.yields)}.`)}>
          ${icon(it.dismantlingBy ? 'hourglass' : 'crate', 20)}<span class="t">${esc(it.label)}</span>${costHtml(it.yields, null, 13)}</button>`).join('') + '</div>'
    }

    // World tooltip (follows the cursor over the 3D view)
    const tip = uiState.tooltip
    if (tip && uiState.pointerScreen && !menuState) {
      if (changed('wtip', JSON.stringify(tip))) {
        els.wtip.innerHTML = `<div class="tt"><span style="display:flex;gap:7px;align-items:center">${tip.icon ? icon(tip.icon, 18) : ''}${esc(tip.title)}</span></div>` +
          (tip.body ? `<div class="tb">${esc(tip.body)}</div>` : '') + (tip.yields ? costHtml(tip.yields, null, 14) : '') + (tip.hint ? `<div class="th">${esc(tip.hint)}</div>` : '')
      }
      els.wtip.style.display = 'block'
      const w = els.wtip.offsetWidth, h = els.wtip.offsetHeight
      els.wtip.style.left = Math.min(uiState.pointerScreen.x, innerWidth - w - 30) + 'px'
      els.wtip.style.top = Math.min(uiState.pointerScreen.y, innerHeight - h - 30) + 'px'
    } else els.wtip.style.display = 'none'
  }

  return {
    update, showMenu, hideMenu,
    isMenuOpen: () => Boolean(menuState),
    loaded() { els.loading.classList.add('done') },
    root
  }
}
