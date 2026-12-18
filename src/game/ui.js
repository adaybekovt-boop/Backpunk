// Interface: top bar (time, speed, morale, food, materials), person card with skills and orders,
// camp panel (what everyone is doing, priorities, range, build), build menu and placement bar,
// building card, event feed, notifications, radio subtitles, tooltips and the main menu.
// Every word comes from i18n.js, every picture from icons.js.
import { BUILDINGS, BUILD_CATEGORIES, buildingDef, WORK_TYPES, PRIORITY_PRESETS, WORK_RANGES, SKILLS, SKILL_MAX, SKILL_EFFECT, XP_PER_LEVEL } from './config.js'
import { formatClock } from './sim.js'
import { icon, RESOURCE_ICON, traitIcon } from './icons.js'
import { t, tName, traitText, getLang, setLang, onLang, LANGS } from './i18n.js'

const STYLES = `
  :root { --panel: rgba(17,15,11,.92); --panel2: rgba(30,27,20,.92); --line: rgba(233,192,90,.2); --line2: rgba(233,192,90,.55);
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
    box-shadow: 0 8px 28px rgba(0,0,0,.5); }
  .cap { font: 600 10.5px/1 var(--cond); letter-spacing: .14em; text-transform: uppercase; color: var(--dim); }
  .num { font: 600 17px/1 var(--cond); font-variant-numeric: tabular-nums; letter-spacing: .02em; }

  /* Top bar */
  #topbar { position: absolute; top: 0; left: 0; right: 0; height: 58px; display: flex; align-items: center; justify-content: space-between;
    gap: 14px; padding: 0 14px; pointer-events: auto; border-bottom: 1px solid var(--line);
    background: linear-gradient(180deg, rgba(12,11,8,.97), rgba(17,15,11,.92)); }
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
  .stat { display: grid; grid-template-columns: 22px 78px 1fr 84px; align-items: center; gap: 8px; pointer-events: auto; }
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

  /* Round 3 */
  #food { min-width: 104px; }
  #food .sub { font: 600 10.5px/1 var(--cond); letter-spacing: .08em; color: var(--dim); white-space: nowrap; }
  #food.low .sub { color: var(--red); }
  #food .num small { font-size: 12px; color: var(--dim); }
  #toasts { position: absolute; top: 70px; right: 14px; width: 310px; display: flex; flex-direction: column; gap: 6px; align-items: stretch; }
  .toast { display: grid; grid-template-columns: 24px 1fr; gap: 2px 9px; align-items: center; padding: 8px 11px 8px 9px; border-radius: 5px;
    background: rgba(14,13,10,.94); border: 1px solid var(--line); border-left: 3px solid var(--amber); box-shadow: 0 6px 18px rgba(0,0,0,.45);
    animation: tin .28s ease-out; transition: opacity .5s, transform .5s; }
  .toast.out { opacity: 0; transform: translateX(24px); }
  .toast .ic { color: var(--amber); grid-row: span 2; }
  .toast .tl { font-size: 13px; color: var(--text); }
  .toast .tr { font: 600 10.5px/1 var(--cond); letter-spacing: .12em; text-transform: uppercase; color: var(--dim); display: flex; align-items: center; gap: 6px; }
  .toast.good { border-left-color: var(--green); } .toast.good .ic { color: var(--green); }
  .toast.warn { border-left-color: #f0a04e; } .toast.warn .ic { color: #f0a04e; }
  .toast.danger { border-left-color: var(--red); background: rgba(48,14,9,.95); } .toast.danger .ic { color: var(--red); }
  .toast.radio { border-left-color: var(--blue); background: linear-gradient(90deg, rgba(20,34,40,.96), rgba(14,13,10,.95)); }
  .toast.radio .tr { color: var(--blue); }
  .bars { display: inline-flex; gap: 2px; align-items: flex-end; height: 10px; }
  .bars i { width: 2px; background: var(--blue); animation: bar .5s infinite alternate; }
  .bars i:nth-child(1) { height: 4px; animation-delay: -.1s; } .bars i:nth-child(2) { height: 8px; animation-delay: -.3s; }
  .bars i:nth-child(3) { height: 6px; animation-delay: -.2s; } .bars i:nth-child(4) { height: 10px; }
  .weak .bars i { background: var(--faint); }
  @keyframes bar { to { transform: scaleY(.3); } }
  @keyframes tin { from { opacity: 0; transform: translateX(30px); } }
  #subtitle { position: absolute; left: 50%; bottom: 196px; transform: translateX(-50%); max-width: min(640px, 70vw); padding: 8px 16px; border-radius: 4px;
    background: rgba(8,10,11,.86); border: 1px solid rgba(138,212,255,.28); color: #dcefff; font-size: 15px; text-align: center; display: none; }
  #subtitle b { font: 600 12px var(--cond); letter-spacing: .14em; text-transform: uppercase; color: var(--blue); margin-right: 8px; }
  #subtitle.weak { color: #9fb2bd; }
  #tag { position: absolute; transform: translate(-50%, -100%); padding: 3px 8px 3px 6px; border-radius: 3px; display: none; align-items: center; gap: 5px;
    background: rgba(12,11,8,.88); border: 1px solid var(--amber); color: var(--text); font: 600 12px var(--cond); letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
  #tag .ic { color: var(--amber); }
  .kchip { position: absolute; transform: translate(-50%, -100%); padding: 2px 7px 2px 5px; border-radius: 3px; display: flex; align-items: center; gap: 5px; pointer-events: none;
    background: rgba(12,11,8,.82); border: 1px solid var(--line2); color: var(--dim); font: 600 11px var(--cond); letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
  .kchip i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
  .kchip.cooking { color: var(--green); border-color: rgba(147,214,163,.55); }
  .kchip.cooking i { animation: kpulse 1.1s ease-in-out infinite; }
  .kchip.noCook { color: var(--amber); border-color: rgba(233,192,90,.6); }
  .kchip.coming { color: var(--blue); border-color: rgba(138,212,255,.5); }
  @keyframes kpulse { 50% { opacity: .35; } }
  #bpop .ks { display: flex; align-items: center; gap: 7px; font: 600 13px var(--cond); letter-spacing: .08em; text-transform: uppercase; }
  #bpop .ks.cooking { color: var(--green); } #bpop .ks.noCook { color: var(--amber); } #bpop .ks.coming { color: var(--blue); } #bpop .ks.full { color: var(--dim); }
  #bpop .kr { font-size: 12.5px; color: var(--text); }
  #bpop .row2 .sbtn.go { margin-right: auto; display: inline-flex; align-items: center; gap: 5px; color: var(--amber); border-color: rgba(233,192,90,.5); }
  #bpop .row2 .sbtn.go:hover { background: rgba(233,192,90,.16); }
  #tag:after { content: ''; position: absolute; left: 50%; bottom: -5px; margin-left: -4px; border: 4px solid transparent; border-top-color: var(--amber); border-bottom: 0; }

  /* Card additions */
  #card .mode { display: inline-flex; align-items: center; gap: 4px; margin-left: 6px; padding: 2px 7px 2px 4px; border-radius: 3px; font: 600 11px var(--cond); letter-spacing: .08em; text-transform: uppercase; pointer-events: auto; }
  #card .mode.auto { background: rgba(147,214,163,.12); color: var(--green); }
  #card .mode.order { background: rgba(138,212,255,.14); color: var(--blue); }
  #card .lvl { grid-column: 1 / -1; display: grid; grid-template-columns: auto 1fr auto; gap: 8px; align-items: center; pointer-events: auto; }
  #card .lvl .xp { height: 4px; border-radius: 2px; background: rgba(255,255,255,.1); overflow: hidden; }
  #card .lvl .xp i { display: block; height: 100%; background: var(--amber); }
  #card .lvl .pts { font: 600 11px var(--cond); letter-spacing: .08em; text-transform: uppercase; color: var(--amber); animation: pulse2 1.4s infinite; }
  @keyframes pulse2 { 50% { opacity: .55; } }
  .skills { grid-column: 1 / -1; display: grid; grid-template-columns: 1fr 1fr; gap: 5px 10px; }
  .skill { display: grid; grid-template-columns: 18px 1fr auto 20px; align-items: center; gap: 6px; pointer-events: auto; font: 600 11.5px var(--cond); letter-spacing: .08em; text-transform: uppercase; color: var(--dim); }
  .skill .ic { color: var(--dim); }
  .skill.has { color: var(--text); } .skill.has .ic { color: var(--amber); }
  .pips { display: flex; gap: 2px; }
  .pips i { width: 7px; height: 7px; border-radius: 1px; background: rgba(255,255,255,.12); }
  .pips i.on { background: var(--amber); }
  .skill .add { width: 20px; height: 20px; padding: 0; display: grid; place-items: center; border-radius: 3px; cursor: pointer; color: #1a1508; background: var(--amber); border: 0; }
  .skill .add:hover { background: #ffe08a; }
  .orders { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 4px; }
  .ord { pointer-events: auto; position: relative; min-height: 46px; padding: 4px 2px 3px; gap: 3px; display: flex; flex-direction: column; align-items: center; justify-content: space-between; cursor: pointer;
    color: var(--text); border-radius: 4px; background: rgba(255,240,200,.05); border: 1px solid var(--line); transition: background .12s, border-color .12s; }
  .ord .ic { color: var(--amber); }
  .ord span { font: 600 9.5px/1.05 var(--cond); letter-spacing: .03em; text-transform: uppercase; text-align: center; max-width: 100%; }
  .ord kbd { position: absolute; top: 2px; right: 3px; font: 600 9px var(--cond); color: var(--faint); }
  .ord:hover { background: rgba(233,192,90,.18); border-color: var(--line2); }
  .ord.on { background: rgba(138,212,255,.16); border-color: var(--blue); }
  .ord.on .ic { color: var(--blue); }
  .ord.off { cursor: not-allowed; color: var(--faint); border-style: dashed; border-color: rgba(255,255,255,.1); background: transparent; }
  .ord.off .ic { color: var(--faint); }
  .ord.danger:not(.off) { border-color: rgba(232,112,90,.7); animation: pulse 1.2s infinite; } .ord.danger:not(.off) .ic { color: var(--red); }
  .chip .far { position: absolute; bottom: 2px; right: 2px; color: var(--blue); }
  .chip .pt { position: absolute; top: -5px; left: -5px; width: 14px; height: 14px; border-radius: 50%; background: var(--amber); color: #1a1508; font: 700 10px/14px var(--cond); text-align: center; }

  /* Camp panel */
  #camp { display: flex; align-items: stretch; gap: 12px; padding: 9px 12px; }
  #camp .col { display: flex; flex-direction: column; gap: 6px; }
  .now { display: flex; flex-wrap: wrap; gap: 4px 10px; max-width: 170px; min-width: 120px; }
  .now span { display: inline-flex; align-items: center; gap: 4px; font: 600 13px var(--cond); color: var(--text); pointer-events: auto; }
  .now .ic { color: var(--amber); }
  .now .hint { font: 12px/1.25 -apple-system, BlinkMacSystemFont, sans-serif; color: #f0a04e; }
  .prio { display: flex; gap: 4px; }
  .pw { pointer-events: auto; width: 62px; display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 5px 2px 6px; border-radius: 4px; background: rgba(255,240,200,.04); border: 1px solid var(--line); cursor: default; }
  .pw .ic { color: var(--amber); }
  .pw.off .ic, .pw.off .pl { color: var(--faint); }
  .pw .pl { font: 600 10.5px/1 var(--cond); letter-spacing: .08em; text-transform: uppercase; }
  .pw .lv { display: flex; gap: 2px; }
  .pw .lv button { width: 15px; height: 9px; padding: 0; border-radius: 2px; cursor: pointer; background: rgba(255,255,255,.12); border: 0; }
  .pw .lv button.on { background: var(--amber); }
  .pw .lv button:hover { outline: 1px solid var(--amber); }
  .pw.boost { border-color: rgba(232,112,90,.6); }
  .presets { display: flex; gap: 4px; }
  .sbtn { pointer-events: auto; padding: 5px 8px; cursor: pointer; color: var(--dim); background: rgba(255,240,200,.04); border: 1px solid var(--line); border-radius: 4px;
    font: 600 11px var(--cond); letter-spacing: .08em; text-transform: uppercase; white-space: nowrap; }
  .sbtn:hover { border-color: var(--line2); color: var(--text); }
  .sbtn.on { background: var(--amber); color: #1a1508; border-color: #ffe79a; }
  .opts.sm .opt { padding: 5px 8px; font-size: 11px; }
  .bigbtn { pointer-events: auto; width: 88px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 5px; cursor: pointer; color: var(--text); border-radius: 5px;
    background: linear-gradient(180deg, rgba(233,192,90,.22), rgba(233,192,90,.08)); border: 1px solid var(--line2); position: relative; }
  .bigbtn .ic { color: var(--amber); }
  .bigbtn span { font: 600 13px var(--cond); letter-spacing: .12em; text-transform: uppercase; }
  .bigbtn kbd { position: absolute; top: 4px; right: 6px; font: 600 10px var(--cond); color: var(--faint); }
  .bigbtn:hover, .bigbtn.on { background: var(--amber); color: #1a1508; } .bigbtn:hover .ic, .bigbtn.on .ic { color: #1a1508; }

  /* Build menu */
  #build { display: none; flex-direction: column; gap: 8px; padding: 10px 12px 12px; width: min(760px, 100%); }
  #build.open { display: flex; }
  .tabs { display: flex; gap: 4px; }
  .tab { pointer-events: auto; padding: 6px 10px; cursor: pointer; color: var(--dim); background: transparent; border: 1px solid transparent; border-radius: 4px;
    font: 600 12px var(--cond); letter-spacing: .1em; text-transform: uppercase; display: flex; align-items: center; gap: 6px; }
  .tab:hover { color: var(--text); border-color: var(--line); }
  .tab.on { color: #1a1508; background: var(--amber); }
  .tab.on .ic { color: #1a1508; }
  .bcards { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
  .bcard { pointer-events: auto; display: grid; grid-template-columns: 38px 1fr; gap: 3px 10px; padding: 9px 10px; text-align: left; cursor: pointer; color: var(--text);
    background: rgba(255,240,200,.05); border: 1px solid var(--line); border-radius: 5px; transition: background .12s, border-color .12s; }
  .bcard:hover { background: rgba(233,192,90,.16); border-color: var(--amber); }
  .bcard .ic { color: var(--amber); grid-row: span 3; align-self: start; }
  .bcard .bn { font: 600 14px/1.1 var(--cond); letter-spacing: .08em; text-transform: uppercase; display: flex; gap: 6px; align-items: center; }
  .bcard .brow { display: flex; align-items: center; gap: 10px; }
  .bcard .brow em { font: 600 10.5px var(--cond); font-style: normal; color: var(--dim); letter-spacing: .1em; text-transform: uppercase; }
  .bcard .bd { font-size: 12px; color: #cfc6ae; line-height: 1.3; }
  .bcard .cost { justify-content: flex-start; }
  .bcard.off { cursor: not-allowed; border-style: dashed; } .bcard.off .ic { color: var(--faint); } .bcard.off .bn { color: var(--dim); }
  .bcard .why { font-size: 11.5px; color: var(--red); }
  #placing { display: none; align-items: center; gap: 10px; padding: 8px 12px; }
  #placing.open { display: flex; }
  #placing .ic { color: var(--amber); }
  #placing .pn { font: 600 14px var(--cond); letter-spacing: .1em; text-transform: uppercase; }
  #placing .ph { font-size: 12px; color: var(--dim); }
  #placing .pr { font-size: 12px; color: var(--red); }
  #bpop { position: absolute; right: 14px; bottom: 14px; width: 280px; padding: 12px; display: none; flex-direction: column; gap: 8px; }
  #bpop.open { display: flex; }
  #bpop .bh { display: flex; align-items: center; gap: 9px; font: 600 17px var(--cond); letter-spacing: .08em; text-transform: uppercase; }
  #bpop .bh .ic { color: var(--amber); }
  #bpop .bs { font: 600 11.5px var(--cond); letter-spacing: .1em; text-transform: uppercase; color: var(--dim); }
  #bpop .bd { font-size: 12.5px; color: #cfc6ae; }
  #bpop .hp { height: 5px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; }
  #bpop .hp i { display: block; height: 100%; background: var(--green); }
  #bpop .row2 { display: flex; gap: 6px; justify-content: flex-end; }
  #bpop .close { position: absolute; top: 8px; right: 8px; width: 26px; height: 26px; }
  @media (max-width: 1360px) { .pw { width: 54px; } .now { max-width: 130px; } }
  @media (max-width: 1440px) { [data-res] .cap, [data-el="people"] .cap { display: none; } #topbar { gap: 8px; } .res { padding: 0 6px; } #clock { min-width: 108px; } }
`

const ORDERS = [
  { id: 'food', icon: 'food', key: 'E' },
  { id: 'search', icon: 'search', key: 'Q' },
  { id: 'rescue', icon: 'rescue', key: 'R' },
  { id: 'rest', icon: 'rest', key: 'T' },
  { id: 'defend', icon: 'defend', key: 'F' },
  { id: 'auto', icon: 'camp', key: 'G' }
]
export const ORDER_KEYS = Object.fromEntries(ORDERS.map(o => ['Key' + o.key, o.id]))
const WORK_ICON = { food: 'food', build: 'build', salvage: 'dismantle', haul: 'carry', explore: 'map' }
const SKILL_ICON = { work: 'traitWork', carry: 'carry', dark: 'eye', nerve: 'traitMorale' }
const CAT_ICON = { defense: 'wall', rest: 'house', work: 'bench', food: 'kitchen', light: 'radio' }
const ACT_ICON = { idle: 'idle', hide: 'warn', setup: 'campfire', haul: 'carry', food: 'food', salvage: 'dismantle', build: 'build', explore: 'map', cook: 'kitchen',
  search: 'search', rescue: 'rescue', rest: 'rest', eat: 'rations', defend: 'defend', move: 'move' }
export const buildingIcon = kind => kind

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// "2 wood, 1 metal" as icons with numbers. have: stock to compare against (missing ones turn red).
export function costHtml(cost, have = null, size = 14) {
  return `<span class="cost">${Object.entries(cost).map(([k, v]) =>
    `<span class="${have && (have[k] ?? 0) < v ? 'miss' : ''}">${icon(RESOURCE_ICON[k] ?? 'crate', size)}${v}</span>`).join('')}</span>`
}
const costWords = cost => Object.entries(cost).map(([k, v]) => `${v} ${t('res.' + k).toLowerCase()}`).join(', ')

// What a building does, in one line.
export function buildingDesc(def) {
  const n = def.rest ?? def.foodCap ?? def.cook ?? def.light ?? def.jam ?? ''
  return t('b.' + def.kind + '.desc', { n })
}

// One line for what a person is doing, with an icon.
export function describeActivity(u, sim, world) {
  const s = sim.state, tk = u.task, k = sim.activityKind(u)
  const out = (key, params, ic = ACT_ICON[k] ?? 'idle') => ({ icon: ic, text: t(key, params), kind: k })
  if (u.state === 'plant-flag' || tk?.type === 'plant-flag') return out('act.d.flag', {}, 'flag')
  if (tk?.type === 'setup-camp') return out(tk.arrived ? 'act.d.fire' : 'act.d.toCamp', {}, 'campfire')
  switch (tk?.type) {
    case 'haul':
      if (u.carryItem) return out('act.d.carry', { item: u.carryItem.kind }, u.carryItem.food ? 'food' : 'carry')
      return out('act.d.haul', { item: s.items[tk.itemIndex]?.kind ?? 'crate' })
    case 'cook': return out(tk.phase === 'go' ? 'act.d.toKitchen' : 'act.d.cook')
    case 'dismantle': return out('act.d.salvage', { item: s.stockpile.items.find(i => i.id === tk.stashedId)?.kind ?? 'crate' })
    case 'build': return out('act.d.build', { kind: s.structures.find(st => st.id === tk.structureId)?.kind ?? 'wall' })
    case 'explore': return out('act.d.explore', { area: world.areas[world.rooms[tk.room]?.area]?.kind ?? 'common' })
    case 'search': return out('act.d.search')
    case 'rescue': return out(tk.phase === 'home' ? 'act.d.rescueBack' : 'act.d.rescue', { name: s.survivors[tk.survivorIndex]?.name ?? '' })
    case 'rest': return out(tk.bedId != null ? 'act.d.restBed' : 'act.d.rest')
    case 'eat': return out('act.d.eat')
    case 'defend': return out('act.d.defend')
    case 'move': return out('act.d.move')
  }
  return out(u.panic ? 'act.d.hide' : 'act.d.idle')
}
const level4 = (v, a, b, c) => v > c ? 3 : v > b ? 2 : v > a ? 1 : 0
const hungerColor = h => h > 70 ? '#e8705a' : h > 45 ? '#e3b25a' : '#93d6a3'
const tiredColor = v => v > 75 ? '#e8705a' : v > 45 ? '#e3b25a' : '#8ad4ff'

// Garbled radio: a weak signal loses letters to static.
function garble(text, amount, seed = 1) {
  let r = seed * 9301 + 49297
  return [...text].map(c => {
    r = (r * 9301 + 49297) % 233280
    return /\S/.test(c) && r / 233280 < amount ? (r % 3 ? '·' : '~') : c
  }).join('')
}

export const DEFAULT_SETTINGS = Object.freeze({ master: 0.8, ambience: 0.8, effects: 0.8, interface: 0.6, resolution: 'full', bloom: true, grain: true, showFps: false, fpsCap: 60 })

export function createUI(sim, handlers, { settings = { ...DEFAULT_SETTINGS }, sound = null, world = sim.state.world, project = null } = {}) {
  const styleEl = document.createElement('style')
  styleEl.textContent = STYLES
  document.head.append(styleEl)

  const root = document.createElement('div')
  root.id = 'hud'
  root.className = 'hidden'
  document.body.append(root)
  const tipAttr = (title, body, key = '') => `data-tip="${esc(title)}|${esc(body)}|${esc(key)}"`
  let els = null
  const sig = {}
  const changed = (key, value) => { if (sig[key] === value) return false; sig[key] = value; return true }

  function buildDom() {
    root.innerHTML = `
    <div id="topbar">
      <div class="cluster">
        <button class="ibtn" data-act="menu" ${tipAttr(t('ui.menu'), t('ui.menu.tip'), 'Esc')}>${icon('menu')}</button>
        <div class="sep"></div>
        <div id="clock" ${tipAttr(t('ui.time'), t('ui.time.tip'))}>${icon('day', 22)}<div><div class="cap" data-el="day"></div><div class="time" data-el="time">08:00</div></div></div>
        <div class="seg">
          <button class="ibtn" data-speed="0" ${tipAttr(t('ui.pause'), t('ui.pause.tip'), 'Space')}>${icon('pause')}</button>
          <button class="ibtn" data-speed="1" ${tipAttr(t('ui.speed1'), '', '1')}>${icon('speed1')}</button>
          <button class="ibtn" data-speed="2" ${tipAttr(t('ui.speed2'), t('ui.speed2.tip'), '2')}>${icon('speed2')}</button>
          <button class="ibtn" data-speed="4" ${tipAttr(t('ui.speed4'), t('ui.speed4.tip'), '3')}>${icon('speed4')}</button>
        </div>
      </div>
      <div class="cluster" data-el="resources">
        <div class="res" id="morale" data-el="morale" ${tipAttr(t('ui.morale'), t('ui.morale.tip'))}>${icon('morale', 24)}<div class="col"><span class="cap">${t('ui.morale')} <b data-el="morale-num" style="color:var(--text)">72</b></span><div class="meter"><i data-el="morale-bar"></i></div></div></div>
        <div class="res" data-el="people" ${tipAttr(t('ui.people'), t('ui.people.tip'))}>${icon('people', 24)}<div class="col"><span class="num" data-el="people-num">5</span><span class="cap">${t('ui.people')}</span></div></div>
        <div class="sep"></div>
        <div class="res" id="food" data-el="food" ${tipAttr(t('res.rations'), t('res.rations.tip') + ' ' + t('ui.food.tip'))}>${icon('rations', 26)}<div class="col"><span class="num" data-el="food-num">0</span><span class="sub" data-el="food-days"></span></div></div>
        ${['wood', 'metal', 'plastic', 'parts'].map(k =>
          `<div class="res" data-res="${k}" ${tipAttr(t('res.' + k), t('res.' + k + '.tip'))}>${icon(RESOURCE_ICON[k], 24)}<div class="col"><span class="num">0</span><span class="cap">${t('res.' + k)}</span></div></div>`).join('')}
      </div>
      <div class="cluster">
        <button class="ibtn" data-act="center-base" ${tipAttr(t('ui.home'), t('ui.home.tip'), 'H')}>${icon('camp')}</button>
        <button class="ibtn" data-act="overview" ${tipAttr(t('ui.map'), t('ui.map.tip'), 'M')}>${icon('map')}</button>
        <div class="seg">
          <button class="ibtn" data-act="zoom-out" ${tipAttr(t('ui.zoomOut'), t('ui.zoom.tip'), '−')}>${icon('zoomOut')}</button>
          <button class="ibtn" data-act="zoom-in" ${tipAttr(t('ui.zoomIn'), t('ui.zoom.tip'), '+')}>${icon('zoomIn')}</button>
        </div>
        <button class="ibtn" data-act="mute" data-el="mute" ${tipAttr(t('ui.sound'), t('ui.sound.tip'))}>${icon('sound')}</button>
      </div>
    </div>

    <div id="objective" class="panel" data-el="objective"></div>
    <div id="feed" data-el="feed"></div>
    <div id="fps" data-el="fps"></div>
    <div id="toasts" data-el="toasts"></div>
    <div id="subtitle" data-el="subtitle"></div>
    <div id="kchips" data-el="kchips"></div>
    <div id="tag" data-el="tag"></div>

    <div id="left">
      <div id="roster" data-el="roster"></div>
      <div id="card" class="panel" data-el="card" style="position:relative"></div>
    </div>

    <div id="dock">
      <div id="build" class="panel" data-el="build"></div>
      <div id="placing" class="panel" data-el="placing"></div>
      <div id="camp" class="panel" data-el="camp" style="display:none">
        <div class="col"><span class="cap">${t('camp.now')}</span><div class="now" data-el="now"></div><span class="cap" data-el="stash" ${tipAttr(t('camp.stash', { n: '' }).replace(/[:\s]+$/, ''), t('camp.stash.tip'))}></span></div>
        <div class="gsep"></div>
        <div class="col"><span class="cap" ${tipAttr(t('camp.priorities'), t('camp.priorities.tip'))}>${t('camp.priorities')}</span><div class="prio" data-el="prio"></div></div>
        <div class="col" style="justify-content:space-between">
          <div class="presets" data-el="presets">${['balanced', 'food', 'build'].map(p => `<button class="sbtn" data-preset="${p}" ${tipAttr(t('preset.' + p), t('preset.' + p + '.tip'))}>${t('preset.' + p)}</button>`).join('')}</div>
          <div><span class="cap" ${tipAttr(t('camp.range'), t('camp.range.tip'))}>${t('camp.range')}</span>
            <div class="opts sm" data-el="range" style="margin-top:5px">${Object.entries(WORK_RANGES).map(([k, v]) => `<button class="opt" data-range="${k}" ${tipAttr(t('range.' + k), t('range.' + k + '.tip', { n: v }))}>${t('range.' + k)}</button>`).join('')}</div></div>
        </div>
        <div class="gsep"></div>
        <button class="bigbtn" data-act="build" data-el="buildbtn" ${tipAttr(t('build.open'), t('build.open.tip'), 'B')}>${icon('build', 30)}<span>${t('build.open')}</span><kbd>B</kbd></button>
      </div>
    </div>
    <div id="bpop" class="panel" data-el="bpop"></div>

    <div id="tip"></div>
    <div id="wtip"></div>

    <div id="menu">
      <div class="side">
        <div><div class="title">BACKPUNK</div><div class="subtitle" data-el="menu-sub"></div></div>
        <div class="mlist" data-el="menu-list"></div>
        <div id="settings" data-el="settings"></div>
        <div class="mfoot" data-el="menu-foot"></div>
      </div>
    </div>
    <div id="loading" class="${loadedOnce ? 'done' : ''}"><div style="text-align:center"><div class="title">BACKPUNK</div><div class="bar"><i></i></div></div></div>
  `
    const q = name => root.querySelector(`[data-el="${name}"]`)
    els = {
      clock: root.querySelector('#clock'), day: q('day'), time: q('time'), moraleNum: q('morale-num'), moraleBar: q('morale-bar'), morale: q('morale'),
      peopleNum: q('people-num'), food: q('food'), foodNum: q('food-num'), foodDays: q('food-days'),
      objective: q('objective'), feed: q('feed'), fps: q('fps'), toasts: q('toasts'), subtitle: q('subtitle'), tag: q('tag'), kchips: q('kchips'),
      roster: q('roster'), card: q('card'), camp: q('camp'), now: q('now'), stash: q('stash'), prio: q('prio'), presets: q('presets'), range: q('range'),
      build: q('build'), placing: q('placing'), bpop: q('bpop'), buildBtn: q('buildbtn'),
      tip: root.querySelector('#tip'), wtip: root.querySelector('#wtip'),
      menu: root.querySelector('#menu'), menuList: q('menu-list'), menuSub: q('menu-sub'), menuFoot: q('menu-foot'), settings: q('settings'),
      loading: root.querySelector('#loading'), mute: q('mute'),
      speedBtns: [...root.querySelectorAll('[data-speed]')],
      res: Object.fromEntries([...root.querySelectorAll('[data-res]')].map(el => [el.dataset.res, el]))
    }
    for (const k of Object.keys(sig)) delete sig[k]
    for (const k of Object.keys(lastRes)) delete lastRes[k]
    toastList.length = 0
  }
  let loadedOnce = false
  const lastRes = {}
  const toastList = []
  buildDom()

  // ---- Tooltips for interface elements -------------------------------------------------------
  let tipTarget = null
  function showTip(el) {
    tipTarget = el
    const [title, body, key] = el.dataset.tip.split('|')
    const why = el.dataset.why
    els.tip.innerHTML = `<div class="tt"><span>${title}</span>${key ? `<kbd>${key}</kbd>` : ''}</div>${body ? `<div class="tb">${body}</div>` : ''}` +
      (why ? `<div class="tw">${icon('warn', 14)}${why}</div>` : '')
    els.tip.style.display = 'block'
    const r = el.getBoundingClientRect(), tr = els.tip.getBoundingClientRect()
    const below = r.top < innerHeight / 2
    els.tip.style.left = Math.round(Math.min(innerWidth - tr.width - 8, Math.max(8, r.left + r.width / 2 - tr.width / 2))) + 'px'
    els.tip.style.top = Math.round(below ? r.bottom + 8 : r.top - tr.height - 8) + 'px'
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
    const d = b.dataset
    if (b.classList.contains('off')) { sound?.ui('deny'); return }
    if (d.speed !== undefined) { const v = Number(d.speed); sound?.ui(v === 0 ? 'pause' : 'speed'); sim.setSpeed(v); return }
    if (d.act) { sound?.ui('click'); handlers.onAction(d.act, d); return }
    if (d.order) { handlers.onOrder(d.order); return }
    if (d.skill) { sound?.ui('confirm'); handlers.onSkill(d.skill); return }
    if (d.prio) { sound?.ui('click'); const cur = sim.state.priorities[d.prio], lv = Number(d.lv); sim.setPriority(d.prio, cur === lv ? lv - 1 : lv); return }
    if (d.preset) { sound?.ui('click'); sim.setPreset(d.preset); return }
    if (d.range) { sound?.ui('click'); sim.setRange(d.range); return }
    if (d.cat) { sound?.ui('click'); buildCat = d.cat; sig.build = null; return }
    if (d.place) { sound?.ui('confirm'); handlers.onPlace(d.place); return }
    if (d.cook) { sound?.ui('confirm'); handlers.onCook?.(Number(d.cook)); return }
    if (d.remove) { sound?.ui('confirm'); handlers.onRemoveBuilding(Number(d.remove)); return }
    if (d.unitId) { sound?.ui('select'); handlers.onSelectUnit(d.unitId, false); return }
    if (d.menu) { sound?.ui(d.menu === 'settings' || d.menu === 'back' ? 'open' : 'start'); onMenu(d.menu); return }
    if (d.opt) { sound?.ui('click'); setSetting(d.opt, JSON.parse(d.val)); return }
    if (d.lang) { sound?.ui('click'); setLang(d.lang); return }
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

  // Language: rebuild everything, keep the menu where it was.
  onLang(() => {
    const m = menuState, inSettings = els.menu.classList.contains('settings')
    buildDom()
    document.title = t('title.doc')
    if (m) { showMenu(m); if (inSettings) els.menu.classList.add('settings') }
    else root.classList.remove('hidden')
  })
  document.title = t('title.doc')

  // ---- Menu and settings ----------------------------------------------------------------------
  let menuState = null // {mode:'boot'|'pause'|'over', save, summary}
  function menuButton(id, ic, label, sub, off = false) {
    return `<button class="mbtn ${off ? 'off' : ''}" data-menu="${id}">${icon(ic, 28)}<span class="ml">${label}</span><span class="ms">${sub}</span></button>`
  }
  function renderMenu() {
    const m = menuState
    const saveLine = m.save ? t('menu.save', { day: m.save.day, time: m.save.time, n: m.save.people }) : t('menu.noSave')
    let list = ''
    if (m.mode === 'pause') list += menuButton('resume', 'resume', t('menu.resume'), t('menu.resume.sub'))
    if (m.mode === 'boot') list += menuButton('continue', 'resume', t('menu.continue'), saveLine, !m.save)
    list += menuButton('new', 'newGame', t('menu.new'), m.mode === 'pause' ? t('menu.new.subPause') : t('menu.new.sub'))
    list += menuButton('settings', 'settings', t('menu.settings'), t('menu.settings.sub'))
    els.menuList.innerHTML = list
    els.menuSub.textContent = t('menu.sub.' + m.mode)
    els.menuFoot.textContent = m.mode === 'over' ? (m.summaryParams ? t('menu.over', m.summaryParams) : m.summary) : t('menu.foot.' + (m.mode === 'pause' ? 'pause' : 'boot'))
    renderSettings()
  }
  function renderSettings() {
    const s = settings
    const slider = (key, ic, label) => `<label class="srow">${icon(ic, 20)}<span>${label}</span><input type="range" min="0" max="100" value="${Math.round(s[key] * 100)}" data-set="${key}"><output>${Math.round(s[key] * 100)}</output></label>`
    const opts = (key, ic, label, choices) => `<div class="srow wide">${icon(ic, 20)}<span>${label}</span><div class="opts">${choices.map(([v, l]) =>
      `<button class="opt ${s[key] === v ? 'on' : ''}" data-opt="${key}" data-val='${JSON.stringify(v)}'>${l}</button>`).join('')}</div></div>`
    els.settings.innerHTML = `
      <div class="srow wide">${icon('globe', 20)}<span>${t('set.language')}</span><div class="opts">${LANGS.map(l =>
        `<button class="opt ${getLang() === l ? 'on' : ''}" data-lang="${l}">${l === 'en' ? 'English' : 'Русский'}</button>`).join('')}</div></div>
      <span class="cap" style="margin-top:6px">${t('set.sound')}</span>
      ${slider('master', 'sound', t('set.overall'))}${slider('ambience', 'traitSight', t('set.ambience'))}${slider('effects', 'move', t('set.effects'))}${slider('interface', 'mouse', t('set.interface'))}
      <span class="cap" style="margin-top:6px">${t('set.graphics')}</span>
      ${opts('resolution', 'zoomIn', t('set.resolution'), [['low', t('set.low')], ['balanced', t('set.medium')], ['full', t('set.full')]])}
      ${opts('bloom', 'day', t('set.bloom'), [[false, t('set.off')], [true, t('set.on')]])}
      ${opts('grain', 'idle', t('set.grain'), [[false, t('set.off')], [true, t('set.on')]])}
      ${opts('fpsCap', 'speed1', t('set.fpsCap'), [[30, '30'], [60, '60']])}
      ${opts('showFps', 'clock', t('set.fps'), [[false, t('set.off')], [true, t('set.on')]])}
      <span class="cap" style="margin-top:6px">${t('set.controls')}</span>
      <div class="keys">
        <kbd>${t('kbd.click')}</kbd><span>${t('keys.click')}</span>
        <kbd>${t('kbd.pan')}</kbd><span>${t('keys.pan')}</span>
        <kbd>${t('kbd.zoom')}</kbd><span>${t('keys.zoom')}</span>
        <kbd>B</kbd><span>${t('keys.build')}</span>
        <kbd>Q E F T G</kbd><span>${t('keys.orders')}</span>
        <kbd>H</kbd><span>${t('keys.home')}</span>
        <kbd>Tab</kbd><span>${t('keys.tab')}</span>
        <kbd>Space</kbd><span>${t('keys.space')}</span>
      </div>
      <button class="mbtn" data-menu="back" style="grid-template-columns:30px 1fr;margin-top:6px">${icon('check', 24)}<span class="ml" style="grid-row:span 2">${t('set.done')}</span></button>`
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

  // ---- Notifications and radio --------------------------------------------------------------
  function notify(n) {
    const radio = Boolean(n.radioFrom)
    const el = document.createElement('div')
    el.className = `toast ${n.tone ?? ''} ${radio ? 'radio' : ''} ${n.weak ? 'weak' : ''}`
    const head = radio ? `<span class="tr">${icon('signal', 12)}${esc(t('note.radio', { who: n.radioFrom }))}${n.weak ? ' · ' + esc(t('note.weak')) : ''}<span class="bars"><i></i><i></i><i></i><i></i></span></span>` : ''
    el.innerHTML = `${icon(radio ? 'radio' : (n.icon ?? 'info'), 22)}${head}<span class="tl">${esc(t(n.key, n.params))}</span>`
    if (!radio) el.style.gridTemplateRows = 'auto'
    els.toasts.prepend(el)
    toastList.unshift({ el, life: radio ? 7.5 : 6 })
    while (toastList.length > 4) toastList.pop().el.remove()
  }
  let sub = null
  function radio(r) {
    const text = t('radio.' + r.line, r.params)
    sub = { who: r.name, text, weak: r.weak, shown: 0, life: 2.2 + text.length * 0.055, seed: Math.floor(Math.random() * 1000) }
  }

  // ---- Per-frame update -----------------------------------------------------------------------
  let slowTimer = 0
  let buildCat = 'defense'
  const avail = { search: true, rescue: false }

  function objectiveFor(s) {
    if (s.phase === 'choose-base') return ['site', t('obj.choose')]
    if (s.phase === 'founding') return ['flag', t('obj.founding')]
    if (s.creatures.some(c => c.state === 'attack')) return ['creature', t('obj.creature'), true]
    if (s.threat.warned && !s.creatures.length) return ['creature', t('obj.warning'), true]
    if (s.creatures.length) return ['creature', t('obj.warning'), true]
    if (s.phase === 'active' && s.stockpile.rations < s.squad.length && sim.daysOfFood() < 1) {
      const kitchens = s.structures.filter(st => st.built && buildingDef(st.kind).cook)
      const key = !kitchens.length ? 'obj.food' : kitchens.some(k => sim.kitchenStatus(k) === 'noCook') ? 'obj.foodNoCook' : 'obj.foodKitchen'
      return ['food', t(key), true]
    }
    if (s.phase === 'active' && s.structures.length === 0 && s.gameTime > 9 * 60 + 30) return ['build', t('obj.build')]
    return null
  }

  function setBtn(el, { on = false, off = false, why = '', title, body, key = '' }) {
    el.classList.toggle('on', on && !off)
    el.classList.toggle('off', off)
    const tip = `${esc(title)}|${esc(body)}|${key}`
    if (el.dataset.tip !== tip) el.dataset.tip = tip
    if ((el.dataset.why ?? '') !== (off ? why : '')) { if (off && why) el.dataset.why = why; else delete el.dataset.why }
    if (tipTarget === el && changed('tip:' + (el.dataset.order ?? el.dataset.place), tip + off + why)) showTip(el)
  }

  function orderState(o, unit, s) {
    if (!unit) return { why: t('order.why.select') }
    const task = unit.task?.type
    const ordered = unit.mode === 'order'
    let why = '', on = false
    if (o.id === 'food') { on = ordered && task === 'haul' && (s.items[unit.task.itemIndex]?.food || unit.carryItem?.food); if (s.stockpile.rations >= sim.foodCap()) why = t('order.why.noFood') }
    if (o.id === 'search') { on = ordered && task === 'search'; if (!avail.search) why = t('order.why.noRooms') }
    if (o.id === 'rescue') { on = ordered && task === 'rescue'; if (!avail.rescue) why = t('order.why.noSurvivor') }
    if (o.id === 'rest') on = ordered && task === 'rest'
    if (o.id === 'defend') { on = task === 'defend'; if (!s.creatures.length) why = t('order.why.noCreature') }
    if (o.id === 'auto' && !ordered) why = t('order.why.auto')
    if (!why && unit.carryItem && ['food', 'search', 'rescue'].includes(o.id)) why = t('order.why.carrying', { who: unit.name })
    return { why, on }
  }

  function renderCard(unit, s) {
    const act = describeActivity(unit, sim, world)
    const h = Math.round(unit.hunger), tr = Math.round(unit.tiredness)
    const need = XP_PER_LEVEL(unit.level)
    const cardSig = [getLang(), unit.id, h, tr, act.text, unit.mode, unit.level, unit.points, Math.round(unit.xp / need * 20), JSON.stringify(unit.skills), unit.far].join('|')
    if (!changed('card', cardSig)) return
    els.card.className = 'panel'
    els.card.innerHTML = `
      <div class="portrait" style="background:${unit.suitColor ?? '#e6be32'}">${esc(tName(unit.name)[0])}</div>
      <div><div class="name">${esc(tName(unit.name))}</div>
        <span class="trait" ${tipAttr(t('trait.' + unit.trait), traitText(unit))}>${icon(traitIcon(unit), 15)}${esc(t('trait.' + unit.trait))}</span><span class="mode ${unit.mode}" ${tipAttr(t('card.' + unit.mode), t('card.' + unit.mode + '.tip'))}>${icon(unit.mode === 'auto' ? 'camp' : 'flag', 13)}${t('card.' + unit.mode)}</span></div>
      <button class="ibtn locate" data-act="locate-unit" ${tipAttr(t('card.find'), t('card.find.tip', { who: unit.name }))}>${icon('locate', 18)}</button>
      <div class="lvl" ${tipAttr(t('card.level', { n: unit.level }), t('card.xp.tip'))}><span class="cap">${t('card.level', { n: unit.level })}</span><div class="xp"><i style="width:${Math.min(100, unit.xp / need * 100).toFixed(0)}%"></i></div>${unit.points ? `<span class="pts">${t('card.points', { n: unit.points })}</span>` : '<span></span>'}</div>
      <div class="rows">
        <div class="stat ${h > 70 ? 'bad' : ''}" ${tipAttr(t('card.hunger'), t('card.hunger.tip'))}>${icon('hunger', 20)}<span class="cap">${t('card.hunger')}</span><div class="bar"><i style="width:${Math.max(3, h)}%;background:${hungerColor(h)}"></i></div><span class="word">${t('hunger.' + level4(h, 45, 70, 85))}</span></div>
        <div class="stat ${tr > 75 ? 'bad' : ''}" ${tipAttr(t('card.tired'), t('card.tired.tip'))}>${icon('tired', 20)}<span class="cap">${t('card.tired')}</span><div class="bar"><i style="width:${Math.max(3, tr)}%;background:${tiredColor(tr)}"></i></div><span class="word">${t('tired.' + level4(tr, 45, 75, 85))}</span></div>
      </div>
      <div class="skills">${SKILLS.map(k => {
        const v = unit.skills[k] ?? 0
        const tipN = Math.round(SKILL_EFFECT[k] * 100 * Math.max(1, v))
        return `<div class="skill ${v ? 'has' : ''}" ${tipAttr(t('skill.' + k), t('skill.' + k + '.tip', { n: tipN }))}>${icon(SKILL_ICON[k], 16)}<span>${t('skill.' + k)}</span><span class="pips">${[1, 2, 3].map(i => `<i class="${v >= i ? 'on' : ''}"></i>`).join('')}</span>${unit.points > 0 && v < SKILL_MAX ? `<button class="add" data-skill="${k}" ${tipAttr(t('skill.add', { skill: k }), t('skill.' + k + '.tip', { n: Math.round(SKILL_EFFECT[k] * 100 * (v + 1)) }))}>${icon('plus', 14)}</button>` : '<span></span>'}</div>`
      }).join('')}</div>
      <div class="activity">${icon(act.icon, 20)}<span>${esc(act.text)}</span>${unit.far ? `<span class="cap" style="margin-left:auto;color:var(--blue)">${t('act.far')}</span>` : ''}</div>
      <div class="orders">${ORDERS.map(o => `<button class="ord ${o.id === 'defend' ? 'danger' : ''}" data-order="${o.id}">${icon(o.icon, 20)}<span>${t('order.' + o.id)}</span><kbd>${o.key}</kbd></button>`).join('')}</div>`
    els.orderBtns = Object.fromEntries([...els.card.querySelectorAll('[data-order]')].map(b => [b.dataset.order, b]))
    if (tipTarget && !root.contains(tipTarget)) hideTip()
  }

  function renderBuildMenu(s, stock) {
    const sigB = [getLang(), buildCat, Object.values(stock).join(','), s.structures.filter(x => buildingDef(x.kind).unique).map(x => x.kind).join(',')].join('|')
    if (!changed('build', sigB)) return
    const list = BUILDINGS.filter(b => b.cat === buildCat)
    els.build.innerHTML = `<div class="tabs">${BUILD_CATEGORIES.map(c => `<button class="tab ${c === buildCat ? 'on' : ''}" data-cat="${c}">${icon(CAT_ICON[c], 16)}${t('cat.' + c)}</button>`).join('')}
      <span style="margin-left:auto" class="cap">${t('build.title')}</span><button class="ibtn" style="width:28px;height:28px" data-act="build">${icon('close', 16)}</button></div>
      <div class="bcards">${list.map(b => {
        const taken = b.unique && s.structures.some(x => x.kind === b.kind)
        const why = taken ? t('reason.unique') : !sim.canAfford(b.cost) ? t('reason.cost') : ''
        const tag = b.unique ? t('build.unique') : b.defense ? t('build.hp', { n: b.hp }) : ''
        return `<button class="bcard ${why ? 'off' : ''}" data-place="${b.kind}">${icon(b.kind, 34)}<span class="bn">${t('b.' + b.kind)}</span>
          <span class="brow">${costHtml(b.cost, stock, 13)}${tag ? `<em>${tag}</em>` : ''}</span><span class="bd">${esc(buildingDesc(b))}</span>${taken ? `<span class="why">${why}</span>` : ''}</button>`
      }).join('')}</div>`
  }

  function update(uiState, { dt = 0.016, stats = null, muted = false } = {}) {
    const s = sim.state
    const clock = formatClock(s.gameTime)
    if (changed('day', clock.day)) els.day.textContent = t('ui.day', { n: clock.day })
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

    // Food: stock / room, and how many days it lasts.
    const cap = sim.foodCap(), days = sim.daysOfFood()
    const foodSig = `${s.stockpile.rations}/${cap}/${days.toFixed(1)}`
    if (changed('food', foodSig)) {
      els.foodNum.innerHTML = `${s.stockpile.rations}<small>/${cap}</small>`
      els.foodDays.textContent = s.phase !== 'active' ? '' : days < 1 ? t('food.less') : t('food.days', { n: Math.floor(days) })
      const low = s.phase === 'active' && days < 1.5
      els.food.classList.toggle('low', low)
      if (lastRes.rations !== undefined && s.stockpile.rations > lastRes.rations) { els.food.classList.remove('bump'); void els.food.offsetWidth; els.food.classList.add('bump') }
      lastRes.rations = s.stockpile.rations
    }
    const stock = { rations: s.stockpile.rations, ...s.stockpile.materials }
    for (const [k, el] of Object.entries(els.res)) {
      const v = stock[k] ?? 0
      if (lastRes[k] === v) continue
      el.querySelector('.num').textContent = v
      el.classList.toggle('zero', v === 0)
      if (lastRes[k] !== undefined && v > lastRes[k]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
      lastRes[k] = v
    }

    const unit = s.squad.find(u => u.id === uiState.selectedUnitId) ?? null
    const obj = objectiveFor(s)
    if (changed('obj', obj ? obj.join('|') : '')) {
      els.objective.style.display = obj ? 'flex' : 'none'
      if (obj) { els.objective.innerHTML = icon(obj[0], 22) + `<span>${esc(obj[1])}</span>`; els.objective.classList.toggle('danger', Boolean(obj[2])) }
    }

    const feed = s.log.slice(0, 4)
    if (changed('feed', feed.map(l => l.id).join(','))) {
      els.feed.innerHTML = feed.map(l => `<div class="log ${l.tone}"><b>${esc(formatClock(l.at).hh + ':' + formatClock(l.at).mm)}</b>${esc(t(l.key, l.params))}</div>`).join('')
    }

    if (stats && settings.showFps) {
      if (changed('fps', Math.round(stats.fps) + ':' + stats.calls)) els.fps.textContent = `${Math.round(stats.fps)} FPS · ${stats.calls} draws · ${(stats.triangles / 1e6).toFixed(2)} M tris`
    } else if (changed('fps', '')) els.fps.textContent = ''
    els.toasts.style.top = (settings.showFps ? 88 : 70) + 'px'

    // Toasts fade on real time; radio subtitles type out and fade.
    for (let i = toastList.length - 1; i >= 0; i--) {
      const n = toastList[i]
      n.life -= dt
      if (n.life < 0.5 && !n.el.classList.contains('out')) n.el.classList.add('out')
      if (n.life <= 0) { n.el.remove(); toastList.splice(i, 1) }
    }
    if (sub) {
      sub.shown += dt * 38
      sub.life -= dt
      const shown = sub.text.slice(0, Math.floor(sub.shown))
      const text = sub.weak ? garble(shown, 0.3, sub.seed) : shown
      if (changed('sub', sub.who + text)) {
        const dockTop = root.querySelector('#dock').getBoundingClientRect().top
        els.subtitle.style.bottom = Math.round(innerHeight - dockTop + 12) + 'px'
        els.subtitle.style.display = 'block'
        els.subtitle.classList.toggle('weak', Boolean(sub.weak))
        els.subtitle.innerHTML = `<b>${icon('signal', 12).replace('class="ic ', 'style="display:inline;vertical-align:-1px;margin-right:4px" class="ic ')}${esc(tName(sub.who))}</b>${esc(text)}`
      }
      els.subtitle.style.opacity = Math.min(1, sub.life * 2)
      if (sub.life <= 0) { sub = null; els.subtitle.style.display = 'none'; sig.sub = null }
    }

    // Roster chips
    const rosterSig = getLang() + s.squad.map(u => [u.id, u.id === uiState.selectedUnitId, Math.round(u.hunger / 5), Math.round(u.tiredness / 5), sim.activityKind(u), u.far, u.points].join(':')).join('|')
    if (changed('roster', rosterSig)) {
      els.roster.innerHTML = s.squad.map(u => {
        const act = describeActivity(u, sim, world)
        const bad = u.hunger > 70 ? 'hunger' : u.tiredness > 75 ? 'tired' : null
        return `<button class="chip ${u.id === uiState.selectedUnitId ? 'sel' : ''}" data-unit-id="${u.id}" ${tipAttr(tName(u.name), `${t('trait.' + u.trait)} · ${act.text}`)}>
          <span class="act">${icon(act.icon, 12)}</span>
          <span class="face" style="background:${u.suitColor ?? '#e6be32'}">${esc(tName(u.name)[0])}</span>
          <span class="mini"><i><b style="width:${100 - Math.round(u.hunger)}%;background:${hungerColor(u.hunger)}"></b></i><i><b style="width:${100 - Math.round(u.tiredness)}%;background:${tiredColor(u.tiredness)}"></b></i></span>
          ${bad ? `<span class="flag">${icon(bad, 12)}</span>` : ''}${u.far ? `<span class="far">${icon('signal', 11)}</span>` : ''}${u.points ? `<span class="pt">+</span>` : ''}</button>`
      }).join('')
    }

    // Selected person card with orders
    const active = s.phase === 'active'
    if (!unit) {
      if (changed('card', 'none' + getLang())) { els.card.className = 'panel empty'; els.card.innerHTML = icon('people', 24) + `<span>${t('card.empty')}</span>`; els.orderBtns = null }
    } else renderCard(unit, s)
    if (active) {
      slowTimer -= dt
      if (slowTimer <= 0) {
        slowTimer = 0.4
        avail.search = world.passages.some(p => p.kind !== 'crawl' && (s.exploredRooms.has(p.a) !== s.exploredRooms.has(p.b)))
        avail.rescue = s.survivors.some(v => v.status === 'waiting' && (s.knownSurvivors.includes(v.index) || s.exploredRooms.has(v.room)))
      }
    }
    if (els.orderBtns) for (const o of ORDERS) {
      const st = active ? orderState(o, unit, s) : { why: t('reason.notYet') }
      setBtn(els.orderBtns[o.id], { on: st.on, off: Boolean(st.why), why: st.why, title: t('order.' + o.id), body: t('order.' + o.id + '.tip'), key: o.key })
    }

    // Camp panel: what people are doing, priorities, range, build
    if (changed('camp', active)) els.camp.style.display = active ? 'flex' : 'none'
    if (active) {
      const summary = sim.campSummary()
      const nothing = (summary.idle ?? 0) >= Math.max(2, s.squad.length - 1) && !s.creatures.length && s.range !== 'any'
      const nowSig = getLang() + JSON.stringify(summary) + nothing
      if (changed('now', nowSig)) {
        const order = ['build', 'salvage', 'haul', 'cook', 'food', 'explore', 'search', 'rescue', 'defend', 'eat', 'rest', 'move', 'hide', 'idle', 'setup']
        els.now.innerHTML = order.filter(k => summary[k]).map(k => `<span ${tipAttr(t('act.' + k), '')}>${icon(ACT_ICON[k] ?? 'idle', 16)}${summary[k]}</span>`).join('') +
          (nothing ? `<span class="hint">${t('camp.nothing')}</span>` : '')
      }
      const stashN = s.stockpile.items.length
      if (changed('stash', getLang() + stashN)) els.stash.textContent = stashN ? t('camp.stash', { n: stashN }) : ''
      const foodBoost = s.stockpile.rations < 2 * s.squad.length
      const prioSig = getLang() + JSON.stringify(s.priorities) + foodBoost
      if (changed('prio', prioSig)) {
        els.prio.innerHTML = WORK_TYPES.map(w => {
          const lv = s.priorities[w]
          const boost = foodBoost && (w === 'food' || w === 'explore')
          return `<div class="pw ${lv ? '' : 'off'} ${boost ? 'boost' : ''}" ${tipAttr(t('work.' + w) + ' · ' + t('level.' + lv), t('work.' + w + '.tip'))}>${icon(WORK_ICON[w], 20)}<span class="pl">${t('work.' + w)}</span>
            <span class="lv">${[1, 2, 3].map(i => `<button class="${lv >= i ? 'on' : ''}" data-prio="${w}" data-lv="${i}" aria-label="${t('level.' + i)}"></button>`).join('')}</span></div>`
        }).join('')
        const preset = Object.entries(PRIORITY_PRESETS).find(([, p]) => WORK_TYPES.every(w => p[w] === s.priorities[w]))?.[0]
        for (const b of els.presets.children) b.classList.toggle('on', b.dataset.preset === preset)
      }
      if (changed('range', s.range)) for (const b of els.range.children) b.classList.toggle('on', b.dataset.range === s.range)
      els.buildBtn.classList.toggle('on', Boolean(uiState.buildMenu || uiState.placing))
    }

    // Build menu, placement bar, building card
    const showBuild = active && uiState.buildMenu && !uiState.placing
    if (changed('buildOpen', showBuild)) els.build.classList.toggle('open', showBuild)
    if (showBuild) renderBuildMenu(s, stock)
    const pl = active ? uiState.placing : null
    const g = uiState.ghost
    const plSig = pl ? [getLang(), pl.kind, g?.ok, g?.reason, Object.values(stock).join(',')].join('|') : ''
    if (changed('placing', plSig)) {
      els.placing.classList.toggle('open', Boolean(pl))
      if (pl) {
        const def = buildingDef(pl.kind)
        els.placing.innerHTML = `${icon(pl.kind, 28)}<span class="pn">${t('b.' + pl.kind)}</span>${costHtml(def.cost, stock, 13)}<span class="ph">${t('build.place')}</span>` +
          (g && !g.ok && g.reason ? `<span class="pr">${t('reason.' + g.reason)}</span>` : '') +
          `<button class="ibtn" style="margin-left:auto;width:30px;height:30px" data-act="rotate" ${tipAttr('R', '')}>${icon('rotate', 18)}</button><button class="ibtn" style="width:30px;height:30px" data-act="cancel-place" ${tipAttr('Esc', '')}>${icon('close', 18)}</button>`
      }
    }
    const bsel = active && uiState.selectedBuildingId != null ? s.structures.find(x => x.id === uiState.selectedBuildingId) : null
    const kst = bsel && buildingDef(bsel.kind).cook ? sim.kitchenStatus(bsel) : null
    const cookUnit = kst && bsel.cookId ? s.squad.find(u => u.id === bsel.cookId) : null
    const bSig = bsel ? [getLang(), bsel.id, bsel.built, Math.round(bsel.progress * 20), Math.round(bsel.hp / bsel.maxHp * 20), kst, cookUnit?.id, cookUnit?.mode, unit?.id, s.stockpile.rations].join('|') : ''
    if (changed('bpop', bSig)) {
      els.bpop.classList.toggle('open', Boolean(bsel))
      if (bsel) {
        const def = buildingDef(bsel.kind)
        const status = bsel.built ? t('build.done') : bsel.builderId ? t('build.progress', { n: Math.round(bsel.progress * 100) }) : bsel.progress > 0 ? t('build.progress', { n: Math.round(bsel.progress * 100) }) : t('build.waiting')
        let kitchen = '', send = ''
        if (kst && bsel.built) {
          const who = cookUnit?.name ?? ''
          kitchen = `<div class="ks ${kst}">${icon('kitchen', 18)}${t('kitchen.' + kst, { who })}</div>` +
            `<div class="kr">${t('kitchen.rate', { n: Math.round(sim.kitchenRate(bsel, cookUnit ?? unit)) })}${kst === 'noCook' && !unit ? ' · ' + t('kitchen.hint') : ''}</div>`
          const blocked = cookUnit && cookUnit.mode === 'order' && cookUnit !== unit
          if (unit && cookUnit !== unit && !blocked) {
            const body = t('kitchen.send.tip') + (cookUnit ? ' ' + t('kitchen.take', { who: cookUnit.name }) : '')
            send = `<button class="sbtn go" data-cook="${bsel.id}" ${tipAttr(t('kitchen.send', { who: unit.name }), body)}>${icon('kitchen', 15)}${t('kitchen.send', { who: unit.name })}</button>`
          }
        }
        els.bpop.innerHTML = `<button class="ibtn close" data-act="close-building">${icon('close', 16)}</button>
          <div class="bh">${icon(bsel.kind, 26)}${t('b.' + bsel.kind)}</div>${kitchen || `<div class="bs">${status}</div>`}
          ${bsel.built ? `<div class="hp" ${tipAttr(t('build.hp', { n: Math.round(bsel.hp) }), '')}><i style="width:${Math.round(bsel.hp / bsel.maxHp * 100)}%"></i></div>` : ''}
          <div class="bd">${esc(buildingDesc(def))}</div>
          <div class="row2">${send}<button class="sbtn" data-remove="${bsel.id}" ${tipAttr(t('build.remove'), t('build.remove.tip'))}>${t('build.remove')}</button></div>`
      }
    }

    // The building panel sits above the camp panel when they would overlap.
    if (bsel) {
      const dock = root.querySelector('#dock').getBoundingClientRect()
      const shared = dock.right > innerWidth - 14 - 280 - 8
      els.bpop.style.bottom = (shared ? Math.round(innerHeight - dock.top + 8) : 14) + 'px'
    }

    // Status chip over every kitchen: cooking, cook on the way, no cook, stock full.
    const kitchens = active && project && !menuState ? s.structures.filter(st => st.built && buildingDef(st.kind).cook) : []
    while (els.kchips.children.length < kitchens.length) els.kchips.append(Object.assign(document.createElement('div'), { className: 'kchip' }))
    ;[...els.kchips.children].forEach((el, i) => {
      const st = kitchens[i]
      if (!st) { el.style.display = 'none'; return }
      const p = project(st.x, st.z, 1.2)
      if (!p.visible) { el.style.display = 'none'; return }
      const ks = sim.kitchenStatus(st), cook = st.cookId ? s.squad.find(u => u.id === st.cookId) : null
      const key = getLang() + ks + (cook?.id ?? '')
      if (el.dataset.key !== key) {
        el.dataset.key = key
        el.className = 'kchip ' + ks
        el.innerHTML = `<i></i>${esc(t('kitchen.' + ks, { who: cook?.name ?? '' }))}`
      }
      el.style.display = 'flex'
      el.style.left = Math.round(p.x) + 'px'
      el.style.top = Math.round(p.y) + 'px'
    })

    // Name tag over the selected person
    if (unit && project && !menuState) {
      const p = project(unit.x, unit.z, 2.15)
      if (p.visible) {
        const act = describeActivity(unit, sim, world)
        if (changed('tag', getLang() + unit.id + act.icon)) els.tag.innerHTML = `${icon(act.icon, 13)}${esc(tName(unit.name))}`
        els.tag.style.display = 'flex'
        els.tag.style.left = Math.round(p.x) + 'px'
        els.tag.style.top = Math.round(p.y) + 'px'
      } else els.tag.style.display = 'none'
    } else els.tag.style.display = 'none'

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
    update, showMenu, hideMenu, notify, radio,
    isMenuOpen: () => Boolean(menuState),
    loaded() { loadedOnce = true; els.loading.classList.add('done') },
    setLoading(on) { els.loading.classList.toggle('done',!on) },
    showLoadError() { els.menuFoot.textContent=getLang()==='ru'?'Не удалось загрузить ресурсы. Обновите страницу.':'Could not load the game assets. Reload the page.' },
    get root() { return root }
  }
}
