// Interface, laid out like a calm desktop app:
//   toolbar (time, speed, stock, Auto-work switch, Build, Camp, Help) along the top,
//   the squad in a sidebar on the left (each person with what they do and whether it is your order),
//   one inspector on the right for whatever is selected (a person or a building),
//   sheets that open on demand (build palette, camp, help) and a context menu on right-click.
// Over every person floats a small status label. Every word comes from i18n.js, every picture from icons.js.
import { BUILDINGS, BUILD_CATEGORIES, buildingDef, WORK_TYPES, PRIORITY_PRESETS, WORK_RANGES, ROLES, ROLE_NONE, SKILLS, SKILL_MAX, SKILL_EFFECT, XP_PER_LEVEL } from './config.js'
import { formatClock } from './sim.js'
import { icon, RESOURCE_ICON, traitIcon } from './icons.js'
import { t, tName, traitText, getLang, setLang, onLang, LANGS } from './i18n.js'

const STYLES = `
  :root { --glass: rgba(26,24,20,.82); --glass2: rgba(255,255,255,.06); --hair: rgba(255,255,255,.09); --hair2: rgba(255,255,255,.16);
    --amber: #e9c05a; --text: #f1ead8; --dim: #a59c86; --faint: #6f6858; --red: #ef7a62; --green: #8fd6a0; --blue: #86c8ff;
    --r: 12px; --font: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    --cond: "Avenir Next Condensed","DIN Condensed","Roboto Condensed","Arial Narrow",system-ui,sans-serif; }
  * { box-sizing: border-box; user-select: none; -webkit-user-select: none; }
  html, body { margin: 0; padding: 0; height: 100%; background: #0b0a08; overflow: hidden; color: var(--text); font: 13px/1.35 var(--font); }
  canvas { display: block; touch-action: none; cursor: default; }
  .ic { display: block; flex: none; }
  button { font: inherit; color: inherit; } button:focus { outline: none; } button:focus-visible { outline: 2px solid var(--blue); outline-offset: 1px; }
  kbd { font: 500 10.5px var(--font); color: var(--dim); background: rgba(255,255,255,.07); border: 1px solid var(--hair); border-radius: 4px; padding: 0 4px; line-height: 15px; }
  #hud { position: fixed; inset: 0; pointer-events: none; z-index: 10; }
  #hud.hidden > :not(#menu):not(#loading) { opacity: 0; pointer-events: none !important; }
  #hud > * { transition: opacity .3s; }
  .glass { pointer-events: auto; background: var(--glass); border: 1px solid var(--hair); border-radius: var(--r);
    box-shadow: 0 10px 30px rgba(0,0,0,.45), inset 0 1px 0 rgba(255,255,255,.05); -webkit-backdrop-filter: blur(18px) saturate(150%); backdrop-filter: blur(18px) saturate(150%); }
  .sec { font-size: 11px; font-weight: 600; color: var(--dim); margin: 2px 0 6px; display: flex; justify-content: space-between; align-items: center; }
  .sec b { color: var(--amber); font-weight: 600; }

  /* Buttons, switches, segmented controls */
  .btn { pointer-events: auto; display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 28px; padding: 0 10px; cursor: pointer;
    border-radius: 7px; background: rgba(255,255,255,.08); border: 1px solid var(--hair); font-size: 12.5px; font-weight: 500; white-space: nowrap; transition: background .12s, border-color .12s; }
  .btn:hover { background: rgba(255,255,255,.14); }
  .btn .ic { color: var(--amber); }
  .btn.primary { background: var(--amber); color: #1d1707; border-color: #f6d98a; } .btn.primary .ic { color: #1d1707; } .btn.primary:hover { background: #f3cf72; }
  .btn.on { background: rgba(233,192,90,.24); border-color: rgba(233,192,90,.6); }
  .btn.danger .ic { color: var(--red); }
  .btn.off { opacity: .42; cursor: default; } .btn.off:hover { background: rgba(255,255,255,.08); }
  .btn kbd { margin-left: 2px; }
  .ib { pointer-events: auto; width: 30px; height: 30px; display: grid; place-items: center; padding: 0; cursor: pointer; border-radius: 7px; background: transparent; border: 1px solid transparent; color: var(--text); }
  .ib:hover { background: rgba(255,255,255,.1); }
  .ib.on { background: rgba(233,192,90,.24); color: var(--amber); }
  .switch { position: relative; flex: none; width: 34px; height: 20px; border-radius: 10px; background: rgba(255,255,255,.18); transition: background .15s; }
  .switch::after { content: ''; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.4); transition: left .15s; }
  .switch.on { background: var(--green); } .switch.on::after { left: 16px; }
  .switch.mixed { background: rgba(143,214,160,.45); } .switch.mixed::after { left: 9px; }
  .segc { pointer-events: auto; display: inline-flex; padding: 2px; gap: 2px; border-radius: 8px; background: rgba(255,255,255,.07); border: 1px solid var(--hair); }
  .segc button { pointer-events: auto; height: 24px; min-width: 28px; padding: 0 9px; border: 0; border-radius: 6px; background: transparent; cursor: pointer; font-size: 12px; font-weight: 500; color: var(--dim); display: grid; place-items: center; }
  .segc button:hover { color: var(--text); }
  .segc button.on { background: rgba(255,255,255,.16); color: var(--text); box-shadow: 0 1px 2px rgba(0,0,0,.3); }
  .segc button.on .ic { color: var(--amber); }

  /* Toolbar */
  #toolbar { position: absolute; top: 0; left: 0; right: 0; height: 52px; display: flex; align-items: center; gap: 10px; padding: 0 12px; pointer-events: auto;
    background: rgba(20,18,15,.86); border-bottom: 1px solid var(--hair); -webkit-backdrop-filter: blur(18px) saturate(150%); backdrop-filter: blur(18px) saturate(150%); }
  #toolbar .grow { flex: 1; display: flex; justify-content: center; align-items: center; gap: 4px; min-width: 0; }
  #clock { display: flex; flex-direction: column; justify-content: center; min-width: 74px; line-height: 1.05; }
  #clock .d { font-size: 11px; color: var(--dim); }
  #clock .tm { font-size: 17px; font-weight: 600; font-variant-numeric: tabular-nums; }
  #clock.paused .tm { color: var(--amber); }
  .stock { display: flex; align-items: center; gap: 6px; height: 34px; padding: 0 9px; border-radius: 8px; font-variant-numeric: tabular-nums; }
  .stock .ic { color: var(--amber); }
  .stock .v { font-size: 14px; font-weight: 600; }
  .stock .v small { font-size: 11px; color: var(--dim); font-weight: 500; }
  .stock .s { font-size: 10.5px; color: var(--dim); }
  .stock.low { background: rgba(239,122,98,.14); } .stock.low .ic, .stock.low .v { color: var(--red); }
  .stock.zero .v { color: var(--faint); }
  .stock.bump .v { animation: bump .6s; }
  @keyframes bump { 0% { color: var(--green); } }
  .meter { width: 56px; height: 5px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; }
  .meter > i { display: block; height: 100%; border-radius: 3px; background: var(--green); transition: width .3s, background .3s; }
  .tsep { width: 1px; height: 24px; background: var(--hair); margin: 0 2px; }
  #autoAll { pointer-events: auto; display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px; border-radius: 8px; cursor: pointer; border: 1px solid var(--hair); background: rgba(255,255,255,.05); }
  #autoAll:hover { background: rgba(255,255,255,.1); }
  #autoAll span { font-size: 12.5px; font-weight: 500; white-space: nowrap; }

  /* Sidebar: the squad */
  #sidebar { position: absolute; top: 62px; left: 12px; width: 240px; max-height: calc(100vh - 74px); overflow-y: auto; padding: 10px 8px 8px; scrollbar-width: none; }
  #sidebar .sec { padding: 0 6px; }
  .prow { pointer-events: auto; position: relative; display: grid; grid-template-columns: 28px 1fr auto; grid-template-rows: auto auto; gap: 1px 9px; align-items: center; width: 100%;
    padding: 6px 6px; border: 0; border-radius: 8px; background: transparent; text-align: left; cursor: pointer; }
  .prow:hover { background: rgba(255,255,255,.07); }
  .prow.sel { background: rgba(233,192,90,.2); }
  .av { grid-row: span 2; width: 28px; height: 28px; border-radius: 50%; display: grid; place-items: center; font: 700 13px var(--font); color: #1b1608; box-shadow: inset 0 -6px 8px rgba(0,0,0,.18); }
  .prow .pn { font-size: 13px; font-weight: 600; display: flex; align-items: center; gap: 6px; min-width: 0; }
  .prow .ps { grid-column: 2 / 4; font-size: 11.5px; color: var(--dim); display: flex; align-items: center; gap: 5px; min-width: 0; }
  .prow .ps span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .prow .ps .ic { color: var(--dim); }
  .prow .fl { display: flex; gap: 3px; color: var(--red); }
  .prow .fl .far { color: var(--blue); } .prow .fl .pt { color: var(--amber); }
  .badge { flex: none; font-size: 10px; font-weight: 600; padding: 1px 6px; border-radius: 5px; letter-spacing: .02em; }
  .badge.auto { color: var(--green); background: rgba(143,214,160,.13); }
  .badge.order { color: var(--blue); background: rgba(134,200,255,.16); }
  .badge.manual { color: var(--dim); background: rgba(255,255,255,.08); }
  .badge.role { color: var(--rc, #7fd4e6); background: color-mix(in srgb, var(--rc, #7fd4e6) 16%, transparent); display: inline-flex; align-items: center; gap: 3px; }
  .badge.role .ic { color: inherit; }

  /* Inspector */
  #inspector { position: absolute; right: 12px; bottom: 12px; width: 316px; max-height: calc(100vh - 76px); overflow-y: auto; padding: 14px; display: none; flex-direction: column; gap: 11px; scrollbar-width: thin; }
  #inspector.open { display: flex; }
  .ih { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; }
  .av.lg { width: 40px; height: 40px; font-size: 18px; }
  .bic { width: 40px; height: 40px; border-radius: 10px; display: grid; place-items: center; background: rgba(233,192,90,.14); color: var(--amber); }
  .iname { font-size: 16px; font-weight: 600; }
  .isub { font-size: 12px; color: var(--dim); display: flex; gap: 6px; align-items: center; flex-wrap: wrap; margin-top: 1px; pointer-events: auto; }
  .trait { color: var(--amber); }
  .status { border-radius: 9px; padding: 9px 11px; background: rgba(255,255,255,.05); border-left: 3px solid var(--faint); }
  .status .s1 { display: flex; align-items: center; gap: 8px; font-size: 14px; font-weight: 500; }
  .status .s2 { margin-top: 3px; font-size: 12px; color: var(--dim); padding-left: 26px; }
  .status .s1 .ic { color: var(--amber); }
  .tone-order { border-left-color: var(--blue); } .tone-order .s2 { color: var(--blue); }
  .tone-auto { border-left-color: var(--green); } .tone-auto .s2 { color: var(--green); }
  .tone-role { border-left-color: #70d8c0; } .tone-role .s2 { color: #70d8c0; }
  .tone-need { border-left-color: var(--amber); } .tone-need .s2 { color: var(--amber); }
  .tone-danger { border-left-color: var(--red); } .tone-danger .s2 { color: var(--red); }
  .tone-off .s2 { color: var(--dim); }
  .rolebox { display: flex; flex-direction: column; gap: 5px; }
  .rolerow { pointer-events: auto; display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; padding: 7px 10px; border-radius: 8px; cursor: pointer;
    background: rgba(255,255,255,.06); border: 1px solid var(--hair2); text-align: left; }
  .rolerow:hover { background: rgba(255,255,255,.11); }
  .rolerow .rl { display: flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 600; color: var(--rc, var(--text)); }
  .rolerow .rl .ic { color: var(--rc, var(--amber)); }
  .rolerow .rc { font-size: 11.5px; color: var(--dim); display: inline-flex; align-items: center; gap: 4px; }
  .rolepick { display: grid; grid-template-columns: 1fr 1fr; gap: 4px; padding: 6px; border-radius: 9px; background: rgba(14,13,10,.78); border: 1px solid var(--hair2); }
  .rchoice { pointer-events: auto; display: flex; align-items: center; gap: 7px; padding: 6px 8px; border-radius: 7px; border: 1px solid transparent; background: rgba(255,255,255,.05); cursor: pointer; text-align: left; font-size: 12px; font-weight: 500; }
  .rchoice .ic { color: var(--rc, var(--dim)); flex: none; }
  .rchoice:hover { background: rgba(255,255,255,.12); }
  .rchoice.on { background: color-mix(in srgb, var(--rc, #70d8c0) 18%, transparent); border-color: color-mix(in srgb, var(--rc, #70d8c0) 58%, transparent); color: var(--text); }
  .rchoice.wide { grid-column: 1 / -1; }
  .brow { display: flex; gap: 6px; flex-wrap: wrap; }
  .brow .btn { flex: 1; }
  .swrow { pointer-events: auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; cursor: pointer; padding: 2px 0; }
  .swrow b { display: block; font-size: 13px; font-weight: 500; }
  .swrow small { display: block; font-size: 11.5px; color: var(--dim); }
  .need { display: grid; grid-template-columns: 18px 70px 1fr auto; gap: 8px; align-items: center; font-size: 12px; pointer-events: auto; }
  .need .ic { color: var(--dim); }
  .need .bar { height: 5px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; }
  .need .bar i { display: block; height: 100%; border-radius: 3px; transition: width .3s; }
  .need .w { color: var(--dim); font-size: 11.5px; min-width: 64px; text-align: right; }
  .need.bad .ic, .need.bad .w { color: var(--red); }
  .needs { display: grid; gap: 5px; }
  .skills { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 12px; }
  .skill { display: grid; grid-template-columns: 16px 1fr auto 18px; align-items: center; gap: 6px; font-size: 12px; color: var(--dim); pointer-events: auto; }
  .skill .ic { color: var(--dim); } .skill.has { color: var(--text); } .skill.has .ic { color: var(--amber); }
  .pips { display: flex; gap: 2px; } .pips i { width: 6px; height: 6px; border-radius: 2px; background: rgba(255,255,255,.14); } .pips i.on { background: var(--amber); }
  .skill .add { width: 18px; height: 18px; padding: 0; display: grid; place-items: center; border-radius: 5px; cursor: pointer; color: #1a1508; background: var(--amber); border: 0; pointer-events: auto; }
  .orders { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; }
  .ord { pointer-events: auto; display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 6px 2px 5px; cursor: pointer; border-radius: 8px; background: rgba(255,255,255,.06); border: 1px solid var(--hair); font-size: 11px; }
  .ord .ic { color: var(--amber); }
  .ord span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ord:hover { background: rgba(255,255,255,.12); }
  .ord.on { background: rgba(134,200,255,.18); border-color: rgba(134,200,255,.6); } .ord.on .ic { color: var(--blue); }
  .ord.off { opacity: .4; cursor: default; } .ord.off:hover { background: rgba(255,255,255,.06); }
  .ord.danger:not(.off) { border-color: rgba(239,122,98,.7); } .ord.danger:not(.off) .ic { color: var(--red); }
  .hint { font-size: 11.5px; color: var(--faint); }
  .desc { font-size: 12.5px; color: #d3cab4; }
  .facts { display: flex; gap: 12px; font-size: 12px; color: var(--dim); flex-wrap: wrap; }
  .facts span { display: inline-flex; gap: 5px; align-items: center; }
  .hp { height: 5px; border-radius: 3px; background: rgba(255,255,255,.1); overflow: hidden; } .hp i { display: block; height: 100%; background: var(--green); }
  .cost { display: inline-flex; gap: 7px; align-items: center; }
  .cost span { display: inline-flex; align-items: center; gap: 2px; font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .cost span.miss { color: var(--red); }
  .cost .ic { color: inherit !important; opacity: .8; }
  .refund { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--dim); }
  .ks { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 500; }
  .ks.cooking { color: var(--green); } .ks.noCook { color: var(--amber); } .ks.coming { color: var(--blue); } .ks.full { color: var(--dim); }

  /* Centre column: subtitle, palette, action bar, command panel */
  #center { position: absolute; left: 264px; right: 340px; bottom: 12px; display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
  #cmdbar { display: none; align-items: center; gap: 5px; padding: 6px; max-width: 100%; width: min(670px, 100%); }
  #cmdbar.open { display: flex; }
  .cmdhead { display: flex; flex-direction: column; justify-content: center; padding: 0 8px 0 6px; border-right: 1px solid var(--hair); min-width: 72px; max-width: 96px; flex: none; }
  .cmdhead .cn { font-size: 12px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cmdhead .cl { font-size: 10px; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cmdbtns { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)) auto; gap: 4px; flex: 1; min-width: 0; }
  .cmdbtn { pointer-events: auto; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; height: 46px; padding: 4px 5px;
    border-radius: 8px; background: rgba(255,255,255,.05); border: 1px solid var(--hair); cursor: pointer; min-width: 0; font-size: 11px; font-weight: 500; transition: background .12s, border-color .12s; }
  .cmdbtn .ic { color: var(--rc, var(--amber)); }
  .cmdbtn span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .cmdbtn:hover { background: rgba(255,255,255,.12); border-color: color-mix(in srgb, var(--rc, var(--amber)) 50%, transparent); }
  .cmdbtn.on { background: color-mix(in srgb, var(--rc, var(--green)) 20%, transparent); border-color: color-mix(in srgb, var(--rc, var(--green)) 75%, transparent); color: #fff; box-shadow: inset 0 1px 0 rgba(255,255,255,.12); }
  .cmdbtn.auto { padding: 4px 8px; }
  .cmdbtn.off { opacity: .4; cursor: default; } .cmdbtn.off:hover { background: rgba(255,255,255,.05); border-color: var(--hair); }
  #palette { display: none; width: min(780px, 100%); padding: 0; overflow: hidden; }
  #palette.open { display: grid; grid-template-columns: 150px 1fr; }
  .pcats { display: flex; flex-direction: column; gap: 2px; padding: 10px 8px; background: rgba(0,0,0,.18); border-right: 1px solid var(--hair); }
  .pcat { pointer-events: auto; display: flex; align-items: center; gap: 8px; height: 30px; padding: 0 9px; border: 0; border-radius: 7px; background: transparent; cursor: pointer; font-size: 13px; text-align: left; }
  .pcat .ic { color: var(--dim); }
  .pcat:hover { background: rgba(255,255,255,.07); }
  .pcat.on { background: rgba(233,192,90,.22); } .pcat.on .ic { color: var(--amber); }
  .pcat.rm { margin-top: auto; } .pcat.rm .ic { color: var(--red); }
  .pcat.rm.on { background: rgba(239,122,98,.22); }
  .pmain { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .phead { display: flex; align-items: center; justify-content: space-between; font-size: 13px; font-weight: 600; }
  .tiles { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
  .tile { pointer-events: auto; display: grid; grid-template-columns: 34px 1fr; gap: 2px 9px; padding: 9px; text-align: left; cursor: pointer; border-radius: 9px; background: rgba(255,255,255,.05); border: 1px solid var(--hair); min-width: 0; }
  .tile:hover { background: rgba(233,192,90,.14); border-color: rgba(233,192,90,.5); }
  .tile > .ic { grid-row: span 3; color: var(--amber); }
  .tile .tn { font-size: 13px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tile .tf { font-size: 11.5px; color: var(--dim); }
  .tile .cost span { font-size: 11.5px; }
  .tile.off { opacity: .45; cursor: default; } .tile.off:hover { background: rgba(255,255,255,.05); border-color: var(--hair); }
  #abar { display: none; align-items: center; gap: 10px; padding: 7px 8px 7px 12px; max-width: 100%; }
  #abar.open { display: flex; }
  #abar .ic { color: var(--amber); }
  #abar .an { font-size: 13px; font-weight: 600; white-space: nowrap; }
  #abar .ah { font-size: 12px; color: var(--dim); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  #abar .ar { font-size: 12px; color: var(--red); white-space: nowrap; }
  #abar.rm .ic { color: var(--red); }
  #subtitle { max-width: min(640px, 100%); padding: 7px 14px; border-radius: 9px; background: rgba(8,10,12,.84); border: 1px solid rgba(134,200,255,.25); color: #dcefff; font-size: 14px; text-align: center; display: none; }
  #subtitle b { font-size: 11.5px; font-weight: 600; color: var(--blue); margin-right: 8px; }
  #subtitle.weak { color: #9fb2bd; }

  /* Sheets: camp and help */
  #campSheet { position: absolute; top: 60px; right: 12px; width: 372px; max-height: calc(100vh - 72px); overflow-y: auto; padding: 14px; display: none; flex-direction: column; gap: 14px; z-index: 3; }
  #campSheet.open { display: flex; }
  .rolesgrid { display: grid; gap: 5px; }
  .rgrow { display: grid; grid-template-columns: 18px 98px 1fr; gap: 7px; align-items: center; font-size: 12px; padding: 4px 6px; border-radius: 7px; background: rgba(255,255,255,.04); }
  .rgrow .ic { color: var(--rc, var(--dim)); }
  .rgrow .rgn { font-weight: 600; color: var(--rc, var(--dim)); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rgrow .rgp { display: flex; flex-wrap: wrap; gap: 4px; }
  .rgchip { pointer-events: auto; padding: 1px 7px; border-radius: 5px; border: 1px solid var(--hair); background: rgba(255,255,255,.08); font-size: 11.5px; cursor: pointer; }
  .rgchip:hover { border-color: var(--amber); background: rgba(233,192,90,.16); }
  .rgempty { color: var(--faint); font-size: 11.5px; }
  .shead { display: flex; align-items: center; justify-content: space-between; font-size: 15px; font-weight: 600; }
  .prow2 { display: grid; grid-template-columns: 18px 1fr auto; gap: 8px; align-items: center; font-size: 12.5px; pointer-events: auto; }
  .prow2 .ic { color: var(--amber); } .prow2.off .ic, .prow2.off > span { color: var(--faint); }
  .prow2.boost > span::after { content: ' •'; color: var(--red); }
  .plist { display: grid; gap: 5px; }
  .nowl { display: flex; flex-wrap: wrap; gap: 4px 12px; font-size: 12.5px; }
  .nowl span { display: inline-flex; gap: 4px; align-items: center; pointer-events: auto; } .nowl .ic { color: var(--amber); }
  .nowl .hint { color: #f0a04e; font-size: 12px; }
  .logl { display: grid; gap: 3px; font-size: 12px; color: #d3cab4; }
  .logl div { display: grid; grid-template-columns: 40px 1fr; gap: 6px; } .logl b { font-weight: 500; color: var(--faint); font-variant-numeric: tabular-nums; }
  .logl .good { color: var(--green); } .logl .danger { color: var(--red); } .logl .warn { color: #f0a04e; }
  #helpSheet { position: absolute; inset: 0; display: none; place-items: center; background: rgba(0,0,0,.35); pointer-events: auto; z-index: 4; }
  #helpSheet.open { display: grid; }
  #helpSheet .glass { width: min(680px, 92vw); padding: 18px 20px; display: grid; grid-template-columns: 1fr 1fr; gap: 10px 28px; }
  #helpSheet .shead { grid-column: 1 / -1; }
  #helpSheet p { margin: 0 0 8px; font-size: 13px; color: #d3cab4; }
  .klist { display: grid; grid-template-columns: auto 1fr; gap: 5px 10px; font-size: 12.5px; align-items: center; }
  .klist kbd { justify-self: start; }

  /* Context menu */
  #ctx { position: fixed; z-index: 45; display: none; min-width: 230px; padding: 5px; border-radius: 10px; }
  #ctx.open { display: block; }
  #ctx .ch { padding: 4px 9px 5px; font-size: 11.5px; font-weight: 600; color: var(--dim); }
  #ctx .ci { pointer-events: auto; display: grid; grid-template-columns: 18px 1fr auto; gap: 8px; align-items: center; width: 100%; height: 26px; padding: 0 9px; border: 0; border-radius: 6px; background: transparent; cursor: pointer; text-align: left; font-size: 13px; }
  #ctx .ci .ic { color: var(--dim); }
  #ctx .ci:hover { background: var(--amber); color: #1d1707; } #ctx .ci:hover .ic, #ctx .ci:hover kbd { color: #1d1707; }
  #ctx .ci.off { opacity: .4; cursor: default; } #ctx .ci.off:hover { background: transparent; color: inherit; }
  #ctx .ci kbd { background: none; border: 0; color: var(--faint); }
  #ctx .ci .chk { color: var(--green); }
  #ctx hr { border: 0; height: 1px; background: var(--hair); margin: 4px 6px; }

  /* World labels */
  #labels, #bchips { position: absolute; inset: 0; pointer-events: none; }
  .ulab { position: absolute; transform: translate(-50%, -100%); display: none; align-items: center; gap: 5px; height: 20px; padding: 0 7px 0 5px; border-radius: 10px; max-width: 245px;
    background: rgba(16,15,12,.82); border: 1px solid var(--hair2); font-size: 11.5px; font-weight: 500; color: var(--text); white-space: nowrap; }
  .ulab span { overflow: hidden; text-overflow: ellipsis; }
  .ulab .ric { color: var(--rc, var(--amber)); flex: none; }
  .ulab i { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--faint); }
  .ulab.order i { background: var(--blue); } .ulab.auto i { background: var(--green); } .ulab.role i { background: var(--rc, #70d8c0); } .ulab.need i { background: var(--amber); } .ulab.danger i { background: var(--red); }
  .ulab.order { border-color: rgba(134,200,255,.45); }
  .ulab.role { border-color: color-mix(in srgb, var(--rc, #70d8c0) 55%, transparent); }
  .ulab.sel { border-color: var(--amber); background: rgba(40,33,16,.9); }
  .ulab b { font-weight: 600; color: var(--amber); }
  .bchip { position: absolute; transform: translate(-50%, -100%); padding: 1px 8px 1px 6px; border-radius: 9px; display: flex; align-items: center; gap: 5px;
    background: rgba(16,15,12,.82); border: 1px solid var(--hair2); color: var(--dim); font-size: 11px; font-weight: 500; white-space: nowrap; }
  .bchip i { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
  .bchip.cooking { color: var(--green); } .bchip.cooking i { animation: kpulse 1.1s ease-in-out infinite; }
  .bchip.noCook { color: var(--amber); } .bchip.coming { color: var(--blue); }
  .bchip.removing { color: var(--red); border-color: rgba(239,122,98,.5); }
  @keyframes kpulse { 50% { opacity: .35; } }

  /* Objective, toasts, tooltips */
  #objective { position: absolute; top: 62px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 9px; padding: 7px 14px 7px 10px; max-width: min(640px, 50vw); font-size: 13px; }
  #objective .ic { color: var(--amber); }
  #objective.danger { border-color: rgba(239,122,98,.6); background: rgba(56,18,12,.88); } #objective.danger .ic { color: var(--red); }
  #toasts { position: absolute; top: 62px; right: 12px; width: 300px; display: flex; flex-direction: column; gap: 6px; }
  .toast { display: grid; grid-template-columns: 22px 1fr; gap: 1px 9px; align-items: center; padding: 8px 11px 8px 9px; border-radius: 10px;
    background: rgba(24,22,18,.92); border: 1px solid var(--hair); box-shadow: 0 6px 18px rgba(0,0,0,.4); animation: tin .28s ease-out; transition: opacity .5s, transform .5s; }
  .toast.out { opacity: 0; transform: translateX(24px); }
  .toast .ic { color: var(--amber); grid-row: span 2; }
  .toast .tl { font-size: 12.5px; }
  .toast .tr { font-size: 10.5px; font-weight: 600; color: var(--blue); display: flex; align-items: center; gap: 6px; }
  .toast.good .ic { color: var(--green); } .toast.warn .ic { color: #f0a04e; } .toast.danger .ic { color: var(--red); } .toast.danger { background: rgba(52,16,10,.94); }
  .toast.radio { background: linear-gradient(90deg, rgba(20,34,40,.95), rgba(24,22,18,.92)); } .toast.radio .ic { color: var(--blue); }
  .bars { display: inline-flex; gap: 2px; align-items: flex-end; height: 10px; }
  .bars i { width: 2px; background: var(--blue); animation: bar .5s infinite alternate; }
  .bars i:nth-child(1) { height: 4px; animation-delay: -.1s; } .bars i:nth-child(2) { height: 8px; animation-delay: -.3s; } .bars i:nth-child(3) { height: 6px; animation-delay: -.2s; } .bars i:nth-child(4) { height: 10px; }
  .weak .bars i { background: var(--faint); }
  @keyframes bar { to { transform: scaleY(.3); } }
  @keyframes tin { from { opacity: 0; transform: translateX(30px); } }
  #fps { position: absolute; left: 12px; bottom: 10px; font-size: 11px; color: var(--dim); font-variant-numeric: tabular-nums; }
  #tip, #wtip { position: fixed; z-index: 40; pointer-events: none; display: none; max-width: 280px; padding: 8px 10px; border-radius: 9px;
    background: rgba(22,20,17,.96); border: 1px solid var(--hair2); box-shadow: 0 8px 24px rgba(0,0,0,.5); }
  .tt { font-size: 13px; font-weight: 600; display: flex; justify-content: space-between; gap: 14px; align-items: center; }
  .tb { margin-top: 3px; color: #d3cab4; font-size: 12px; }
  .tw { margin-top: 5px; color: var(--red); font-size: 12px; display: flex; gap: 5px; align-items: center; }
  .th { margin-top: 5px; color: var(--amber); font-size: 11.5px; }
  #wtip { transform: translate(16px, 18px); } #wtip .cost { margin-top: 5px; }
  #wtip .tt .ic { color: var(--amber); }

  /* Main menu (unchanged look: it is the title screen) */
  #menu, #loading { position: fixed; inset: 0; z-index: 50; display: none; pointer-events: auto; }
  #menu.open { display: block; background: linear-gradient(90deg, rgba(8,7,5,.96) 0%, rgba(8,7,5,.88) 24%, rgba(8,7,5,.35) 48%, rgba(8,7,5,0) 66%), radial-gradient(ellipse at 65% 50%, rgba(8,7,5,0) 35%, rgba(8,7,5,.6) 100%); }
  #menu .side { height: 100%; width: 540px; display: flex; flex-direction: column; justify-content: center; gap: 24px; padding: 0 0 0 8vw; }
  .title { font: 700 74px/.9 var(--cond); letter-spacing: .08em; color: var(--amber); text-shadow: 0 0 34px rgba(233,192,90,.35); }
  .subtitle { margin-top: 10px; font: 600 14px var(--cond); letter-spacing: .42em; text-transform: uppercase; color: var(--dim); }
  .mlist { display: flex; flex-direction: column; gap: 8px; width: 330px; }
  .mbtn { pointer-events: auto; display: grid; grid-template-columns: 30px 1fr; align-items: center; gap: 2px 12px; padding: 12px 16px; cursor: pointer; text-align: left;
    background: rgba(255,240,200,.045); border: 1px solid var(--hair); border-radius: 10px; transition: background .12s, border-color .12s; }
  .mbtn .ic { color: var(--amber); grid-row: span 2; }
  .mbtn .ml { font-size: 16px; font-weight: 600; }
  .mbtn .ms { font-size: 12px; color: var(--dim); }
  .mbtn:hover { background: rgba(233,192,90,.14); border-color: rgba(233,192,90,.6); }
  .mbtn.off { cursor: default; opacity: .45; } .mbtn.off:hover { background: rgba(255,240,200,.045); border-color: var(--hair); }
  .mfoot { font-size: 12px; color: var(--faint); max-width: 330px; }
  #settings { display: none; flex-direction: column; gap: 12px; width: 380px; }
  #menu.settings #settings { display: flex; }
  #menu.settings .mlist, #menu.settings .mfoot { display: none; }
  .srow { display: grid; grid-template-columns: 22px 110px 1fr 38px; align-items: center; gap: 10px; }
  .srow .ic { color: var(--amber); }
  .srow output { font-size: 12px; color: var(--dim); text-align: right; }
  .srow.wide { grid-template-columns: 22px 110px 1fr; }
  input[type=range] { -webkit-appearance: none; appearance: none; height: 4px; border-radius: 2px; background: rgba(255,255,255,.16); outline: none; pointer-events: auto; cursor: pointer; }
  input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; border-radius: 50%; background: var(--amber); border: 2px solid #1a1508; }
  .opts { display: flex; } .opts .segc { width: 100%; } .opts .segc button { flex: 1; }
  .scap { font-size: 11px; font-weight: 600; color: var(--dim); margin-top: 6px; }
  #loading { display: grid; place-items: center; background: #0b0a08; }
  #loading.done { display: none; }
  #loading .title { font-size: 46px; }
  #loading .bar { margin-top: 18px; width: 240px; height: 2px; background: rgba(255,255,255,.1); overflow: hidden; }
  #loading .bar i { display: block; width: 40%; height: 100%; background: var(--amber); animation: load 1.2s infinite ease-in-out; }
  @keyframes load { 0% { transform: translateX(-100%); } 100% { transform: translateX(260%); } }
  @media (max-width: 1360px) { .stock .s { display: none; } #toolbar .tlabel { display: none; } }
  @media (max-width: 1200px) { #sidebar { width: 200px; } #center { left: 222px; } }
`

const ORDERS = [
  { id: 'food', icon: 'food' },
  { id: 'search', icon: 'search' },
  { id: 'rescue', icon: 'rescue' },
  { id: 'rest', icon: 'rest' },
  { id: 'defend', icon: 'defend' }
]
const WORK_ICON = { food: 'food', build: 'build', salvage: 'dismantle', haul: 'carry', explore: 'map' }
const ROLE_ICON = { none: 'people', resources: 'crate', food: 'food', builder: 'build', scout: 'search', guard: 'defend', rest: 'rest' }
const ROLE_COLOR = { none: '#a59c86', resources: '#e9c05a', food: '#8fd6a0', builder: '#f0a04e', scout: '#7fd4e6', guard: '#ef7a62', rest: '#b8a4e8' }
const SKILL_ICON = { work: 'traitWork', carry: 'carry', dark: 'eye', nerve: 'traitMorale' }
const CAT_ICON = { defense: 'wall', rest: 'house', work: 'bench', food: 'kitchen', light: 'radio' }
const ACT_ICON = { idle: 'idle', hide: 'warn', setup: 'campfire', haul: 'carry', food: 'food', salvage: 'dismantle', build: 'build', explore: 'map', cook: 'kitchen',
  search: 'search', rescue: 'rescue', rest: 'rest', eat: 'rations', defend: 'defend', guard: 'defend', move: 'move', hold: 'pin', demolish: 'dismantle' }
const WHY_TONE = { order: 'order', finish: 'order', meal: 'need', hungry: 'need', tired: 'need', role: 'role', work: 'auto', nothing: 'auto', off: 'off',
  threat: 'danger', fear: 'danger', setup: 'auto', joining: 'auto' }
const roleOf = u => u.role && u.role !== ROLE_NONE ? u.role : ROLE_NONE
export const buildingIcon = kind => kind

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))

// "2 wood, 1 metal" as icons with numbers. have: stock to compare against (missing ones turn red).
export function costHtml(cost, have = null, size = 14) {
  return `<span class="cost">${Object.entries(cost).map(([k, v]) =>
    `<span class="${have && (have[k] ?? 0) < v ? 'miss' : ''}">${icon(RESOURCE_ICON[k] ?? 'crate', size)}${v}</span>`).join('')}</span>`
}

// What a building does, in one line.
export function buildingDesc(def) {
  const n = def.rest ?? def.foodCap ?? def.cook ?? def.light ?? def.jam ?? ''
  return t('b.' + def.kind + '.desc', { n })
}
// The one number that matters most for a building: beds, strength, cooking…
function buildingFact(def) {
  if (def.beds) return t('bi.beds', { n: def.beds })
  if (def.defense) return t('build.hp', { n: def.hp })
  if (def.unique) return t('build.unique')
  return t('pal.size', { w: def.size[0], d: def.size[1] })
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
    case 'demolish': return out('act.d.demolish', { kind: s.structures.find(st => st.id === tk.structureId)?.kind ?? 'wall' })
    case 'hold': return out(tk.phase === 'go' ? 'act.d.holdGo' : 'act.d.hold')
    case 'guard': return out(tk.phase === 'go' ? 'act.d.guardGo' : 'act.d.guard', {}, 'defend')
    case 'explore': return out('act.d.explore', { area: world.areas[world.rooms[tk.room]?.area]?.kind ?? 'common' })
    case 'search': return out('act.d.search')
    case 'rescue': return out(tk.phase === 'home' ? 'act.d.rescueBack' : 'act.d.rescue', { name: s.survivors[tk.survivorIndex]?.name ?? '' })
    case 'rest': return out(tk.bedId != null ? 'act.d.restBed' : 'act.d.rest')
    case 'eat': return out('act.d.eat')
    case 'defend': return out('act.d.defend')
    case 'move': return out('act.d.move')
    case 'idle': if (u.path?.length) return out('act.d.toFire', {}, 'campfire'); break
  }
  if (u.panic) return out('act.d.hide')
  if (u.idleReason && roleOf(u) !== ROLE_NONE) return out('act.d.roleIdle.' + u.idleReason, {}, ROLE_ICON[roleOf(u)])
  return out('act.d.idle')
}
// Why they are doing it: your order, a role, Auto-work, or a need. {tone, text}
export function describeWhy(u, sim) {
  const why = sim.whyOf(u)
  let text = t('why.' + why)
  if (why === 'role') {
    text = t('why.role', { role: t('role.' + roleOf(u)) })
  } else if (why === 'work') {
    const wt = u.task?.workType
    text = t('why.work', { work: wt ? t('work.' + wt) : t('act.' + sim.activityKind(u)) })
  }
  return { why, tone: WHY_TONE[why] ?? 'off', text }
}
const badgeOf = u => u.mode === 'order' ? 'order' : !u.auto ? 'manual' : roleOf(u) !== ROLE_NONE ? 'role' : 'auto'
const level4 = (v, a, b, c) => v > c ? 3 : v > b ? 2 : v > a ? 1 : 0
const hungerColor = h => h > 70 ? '#ef7a62' : h > 45 ? '#e3b25a' : '#8fd6a0'
const tiredColor = v => v > 75 ? '#ef7a62' : v > 45 ? '#e3b25a' : '#86c8ff'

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
    <div id="toolbar">
      <button class="ib" data-act="menu" ${tipAttr(t('ui.menu'), t('ui.menu.tip'), 'Esc')}>${icon('menu')}</button>
      <div id="clock" ${tipAttr(t('ui.time'), t('ui.time.tip'))}><span class="d" data-el="day"></span><span class="tm" data-el="time">08:00</span></div>
      <div class="segc" data-el="speed">
        <button data-speed="0" ${tipAttr(t('ui.pause'), t('ui.pause.tip'), 'Space')}>${icon('pause', 16)}</button>
        <button data-speed="1" ${tipAttr(t('ui.speed1'), '', '1')}>${icon('speed1', 16)}</button>
        <button data-speed="2" ${tipAttr(t('ui.speed2'), t('ui.speed2.tip'), '2')}>${icon('speed2', 16)}</button>
        <button data-speed="4" ${tipAttr(t('ui.speed4'), t('ui.speed4.tip'), '3')}>${icon('speed4', 16)}</button>
      </div>
      <div class="grow">
        <div class="stock" data-el="morale" ${tipAttr(t('ui.morale'), t('ui.morale.tip'))}>${icon('morale', 18)}<span class="v" data-el="morale-num">72</span><div class="meter"><i data-el="morale-bar"></i></div></div>
        <div class="stock" ${tipAttr(t('ui.people'), t('ui.people.tip'))}>${icon('people', 18)}<span class="v" data-el="people-num">5</span></div>
        <div class="tsep"></div>
        <div class="stock" data-el="food" ${tipAttr(t('res.rations'), t('res.rations.tip') + ' ' + t('ui.food.tip'))}>${icon('rations', 18)}<span class="v" data-el="food-num">0</span><span class="s" data-el="food-days"></span></div>
        ${['wood', 'metal', 'plastic', 'parts'].map(k =>
          `<div class="stock" data-res="${k}" ${tipAttr(t('res.' + k), t('res.' + k + '.tip'))}>${icon(RESOURCE_ICON[k], 18)}<span class="v">0</span></div>`).join('')}
      </div>
      <div id="autoAll" data-act="auto-all" data-el="autoall" ${tipAttr(t('auto.title'), t('auto.all.tip'))}><span>${t('auto.title')}</span><small data-el="autoall-n" style="color:var(--dim);font-size:11.5px"></small><span class="switch" data-el="autoall-sw"></span></div>
      <button class="btn" data-act="build" data-el="buildbtn" ${tipAttr(t('tb.build'), t('tb.build.tip'), 'B')}>${icon('build', 16)}<span class="tlabel">${t('tb.build')}</span></button>
      <button class="btn" data-act="camp" data-el="campbtn" ${tipAttr(t('tb.camp'), t('tb.camp.tip'), 'C')}>${icon('camp', 16)}<span class="tlabel">${t('tb.camp')}</span></button>
      <div class="tsep"></div>
      <button class="ib" data-act="center-base" ${tipAttr(t('ui.home'), t('ui.home.tip'), 'Home')}>${icon('locate', 18)}</button>
      <button class="ib" data-act="overview" ${tipAttr(t('ui.map'), t('ui.map.tip'), 'M')}>${icon('map', 18)}</button>
      <button class="ib" data-act="mute" data-el="mute" ${tipAttr(t('ui.sound'), t('ui.sound.tip'))}>${icon('sound', 18)}</button>
      <button class="ib" data-act="help" data-el="helpbtn" ${tipAttr(t('tb.help'), t('tb.help.tip'), '?')}>${icon('help', 18)}</button>
    </div>

    <div id="labels" data-el="labels"></div>
    <div id="bchips" data-el="bchips"></div>
    <div id="objective" class="glass" data-el="objective"></div>
    <div id="toasts" data-el="toasts"></div>
    <div id="fps" data-el="fps"></div>
    <div id="sidebar" class="glass" data-el="sidebar"></div>
    <div id="inspector" class="glass" data-el="inspector"></div>
    <div id="center">
      <div id="subtitle" data-el="subtitle"></div>
      <div id="palette" class="glass" data-el="palette"></div>
      <div id="abar" class="glass" data-el="abar"></div>
      <div id="cmdbar" class="glass" data-el="cmdbar"></div>
    </div>
    <div id="campSheet" class="glass" data-el="camp"></div>
    <div id="helpSheet" data-el="help"></div>
    <div id="ctx" class="glass" data-el="ctx"></div>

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
      autoAll: q('autoall'), autoAllSw: q('autoall-sw'), autoAllN: q('autoall-n'), buildBtn: q('buildbtn'), campBtn: q('campbtn'), helpBtn: q('helpbtn'), mute: q('mute'),
      labels: q('labels'), bchips: q('bchips'), objective: q('objective'), toasts: q('toasts'), fps: q('fps'),
      sidebar: q('sidebar'), inspector: q('inspector'), subtitle: q('subtitle'), palette: q('palette'), abar: q('abar'), cmdbar: q('cmdbar'),
      camp: q('camp'), help: q('help'), ctx: q('ctx'),
      tip: root.querySelector('#tip'), wtip: root.querySelector('#wtip'),
      menu: root.querySelector('#menu'), menuList: q('menu-list'), menuSub: q('menu-sub'), menuFoot: q('menu-foot'), settings: q('settings'),
      loading: root.querySelector('#loading'),
      speedBtns: [...root.querySelectorAll('[data-speed]')],
      res: Object.fromEntries([...root.querySelectorAll('[data-res]')].map(el => [el.dataset.res, el]))
    }
    for (const k of Object.keys(sig)) delete sig[k]
    for (const k of Object.keys(lastRes)) delete lastRes[k]
    toastList.length = 0
    ctx = null
    rolePickerFor = null
  }
  let loadedOnce = false
  const lastRes = {}
  const toastList = []
  let ctx = null // the open context menu: {items}
  let rolePickerFor = null // unit id whose 2-click role picker is open in the inspector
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
    if (el && !el.closest('#ctx')) { showTip(el); if (el.matches('button')) sound?.ui('hover') } else hideTip()
  })
  root.addEventListener('pointerleave', hideTip)

  // ---- Clicks ---------------------------------------------------------------------------------
  root.addEventListener('click', e => {
    const b = e.target.closest('button, [data-unit-id], [data-act], [data-ctx]')
    if (!b) { if (e.target.id === 'helpSheet') handlers.onAction('help'); return }
    const d = b.dataset
    if (d.ctx !== undefined) {
      const item = ctx?.items[Number(d.ctx)]
      if (!item || item.off) { sound?.ui('deny'); return }
      closeContext()
      sound?.ui('confirm')
      item.run()
      return
    }
    if (b.classList.contains('off')) { sound?.ui('deny'); return }
    if (d.speed !== undefined) { const v = Number(d.speed); sound?.ui(v === 0 ? 'pause' : 'speed'); sim.setSpeed(v); return }
    if (d.rolePick !== undefined) {
      sound?.ui('click')
      rolePickerFor = rolePickerFor === d.rolePick ? null : d.rolePick
      return
    }
    if (d.setRole !== undefined) {
      rolePickerFor = null
      sound?.ui(handlers.onSetRole?.(d.forUnit, d.setRole) === false ? 'deny' : 'confirm')
      return
    }
    if (d.roleCmd !== undefined) {
      rolePickerFor = null
      sound?.ui(handlers.onRoleCommand?.(d.roleCmd) === false ? 'deny' : 'confirm')
      return
    }
    if (d.jumpUnit) { sound?.ui('select'); handlers.onSelectUnit(d.jumpUnit, true); return }
    if (d.act) { sound?.ui('click'); handlers.onAction(d.act, d); return }
    if (d.order) { handlers.onOrder(d.order); return }
    if (d.skill) { sound?.ui('confirm'); handlers.onSkill(d.skill); return }
    if (d.prio) { sound?.ui('click'); sim.setPriority(d.prio, Number(d.lv)); return }
    if (d.preset) { sound?.ui('click'); sim.setPreset(d.preset); return }
    if (d.range) { sound?.ui('click'); sim.setRange(d.range); return }
    if (d.cat) { sound?.ui('click'); handlers.onAction('category', d); return }
    if (d.place) { sound?.ui('confirm'); handlers.onPlace(d.place); return }
    if (d.bop) { sound?.ui('confirm'); handlers.onBuilding(d.bop, Number(d.id)); return }
    if (d.unitId) { rolePickerFor = null; sound?.ui('select'); handlers.onSelectUnit(d.unitId, false); return }
    if (d.menu) { sound?.ui(d.menu === 'settings' || d.menu === 'back' ? 'open' : 'start'); onMenu(d.menu); return }
    if (d.opt) { sound?.ui('click'); setSetting(d.opt, JSON.parse(d.val)); return }
    if (d.lang) { sound?.ui('click'); setLang(d.lang); return }
  })
  root.addEventListener('dblclick', e => {
    const row = e.target.closest('[data-unit-id]')
    if (row) handlers.onSelectUnit(row.dataset.unitId, true)
  })
  root.addEventListener('contextmenu', e => {
    e.preventDefault()
    const row = e.target.closest('[data-unit-id]')
    if (row) handlers.onRowContext?.(row.dataset.unitId, e.clientX, e.clientY)
  })
  root.addEventListener('input', e => {
    const s = e.target.closest('input[data-set]')
    if (s) setSetting(s.dataset.set, Number(s.value) / 100, false)
  })
  root.addEventListener('change', e => { if (e.target.closest('input[data-set]')) sound?.ui('click') })
  addEventListener('pointerdown', e => { if (ctx && !e.target.closest?.('#ctx')) closeContext() }, { capture: true })

  // Language: rebuild everything, keep the menu where it was.
  onLang(() => {
    const m = menuState, inSettings = els.menu.classList.contains('settings')
    buildDom()
    document.title = t('title.doc')
    if (m) { showMenu(m); if (inSettings) els.menu.classList.add('settings') }
    else root.classList.remove('hidden')
  })
  document.title = t('title.doc')

  // ---- Context menu ---------------------------------------------------------------------------
  // items: [{label, icon, key, off, why, check, run} | 'sep']
  function openContext(x, y, title, items) {
    ctx = { items }
    hideTip()
    els.ctx.innerHTML = (title ? `<div class="ch">${esc(title)}</div>` : '') + items.map((it, i) => it === 'sep' ? '<hr>' :
      `<button class="ci ${it.off ? 'off' : ''}" data-ctx="${i}" ${it.off && it.why ? `title="${esc(it.why)}"` : ''}>${it.check !== undefined ? (it.check ? `<span class="chk">${icon('check', 16)}</span>` : '<span></span>') : icon(it.icon ?? 'info', 16)}<span>${esc(it.label)}</span>${it.key ? `<kbd>${it.key}</kbd>` : '<span></span>'}</button>`).join('')
    els.ctx.classList.add('open')
    const w = els.ctx.offsetWidth, h = els.ctx.offsetHeight
    els.ctx.style.left = Math.round(Math.min(x, innerWidth - w - 6)) + 'px'
    els.ctx.style.top = Math.round(Math.min(y, innerHeight - h - 6)) + 'px'
    sound?.ui('open')
  }
  function closeContext() { ctx = null; els.ctx.classList.remove('open') }

  // ---- Menu and settings ----------------------------------------------------------------------
  let menuState = null // {mode:'boot'|'pause'|'over', save, summary}
  function menuButton(id, ic, label, sub, off = false) {
    return `<button class="mbtn ${off ? 'off' : ''}" data-menu="${id}">${icon(ic, 26)}<span class="ml">${label}</span><span class="ms">${sub}</span></button>`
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
    const opts = (key, ic, label, choices) => `<div class="srow wide">${icon(ic, 20)}<span>${label}</span><div class="opts"><div class="segc">${choices.map(([v, l]) =>
      `<button class="${s[key] === v ? 'on' : ''}" data-opt="${key}" data-val='${JSON.stringify(v)}'>${l}</button>`).join('')}</div></div></div>`
    els.settings.innerHTML = `
      <div class="srow wide">${icon('globe', 20)}<span>${t('set.language')}</span><div class="opts"><div class="segc">${LANGS.map(l =>
        `<button class="${getLang() === l ? 'on' : ''}" data-lang="${l}">${l === 'en' ? 'English' : 'Русский'}</button>`).join('')}</div></div></div>
      <span class="scap">${t('set.sound')}</span>
      ${slider('master', 'sound', t('set.overall'))}${slider('ambience', 'traitSight', t('set.ambience'))}${slider('effects', 'move', t('set.effects'))}${slider('interface', 'mouse', t('set.interface'))}
      <span class="scap">${t('set.graphics')}</span>
      ${opts('resolution', 'zoomIn', t('set.resolution'), [['low', t('set.low')], ['balanced', t('set.medium')], ['full', t('set.full')]])}
      ${opts('bloom', 'day', t('set.bloom'), [[false, t('set.off')], [true, t('set.on')]])}
      ${opts('grain', 'idle', t('set.grain'), [[false, t('set.off')], [true, t('set.on')]])}
      ${opts('fpsCap', 'speed1', t('set.fpsCap'), [[30, '30'], [60, '60']])}
      ${opts('showFps', 'clock', t('set.fps'), [[false, t('set.off')], [true, t('set.on')]])}
      <span class="scap">${t('set.controls')}</span>
      <div class="klist">${keyRows()}</div>
      <button class="mbtn" data-menu="back" style="grid-template-columns:30px 1fr;margin-top:6px">${icon('check', 22)}<span class="ml" style="grid-row:span 2">${t('set.done')}</span></button>`
  }
  const keyRows = () => [
    [t('kbd.click'), t('keys.click')], [t('kbd.right'), t('k.right')], ['Space', t('k.pause')], ['1 2 3', t('k.speed')],
    ['B', t('k.build')], ['C', t('k.camp')], ['H', t('k.stay')], ['X', t('k.cancel')], [t('kbd.del'), t('k.delete')],
    ['R', t('k.rotate')], ['Tab', t('k.tab')], ['M', t('k.map')], ['Home', t('k.home')], ['W A S D', t('k.pan')], ['Esc', t('k.esc')], ['?', t('k.help')]
  ].map(([k, v]) => `<kbd>${esc(k)}</kbd><span>${esc(v)}</span>`).join('')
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
    closeContext()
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
    el.innerHTML = `${icon(radio ? 'radio' : (n.icon ?? 'info'), 20)}${head}<span class="tl">${esc(t(n.key, n.params))}</span>`
    if (!radio) el.style.gridTemplateRows = 'auto'
    els.toasts.prepend(el)
    toastList.unshift({ el, life: radio ? 7.5 : 6 })
    while (toastList.length > 3) toastList.pop().el.remove()
  }
  let sub = null
  function radio(r) {
    const text = t('radio.' + r.line, r.params)
    sub = { who: r.name, text, weak: r.weak, shown: 0, life: 2.2 + text.length * 0.055, seed: Math.floor(Math.random() * 1000) }
  }

  // ---- Per-frame update -----------------------------------------------------------------------
  let slowTimer = 0
  const avail = { search: true, rescue: false }

  function objectiveFor(s) {
    if (s.phase === 'choose-base') return ['site', t('obj.choose')]
    if (s.phase === 'founding') return ['flag', t('obj.founding')]
    if (s.creatures.some(c => c.state === 'attack')) return ['creature', t('obj.creature'), true]
    if (s.creatures.length || (s.threat.warned && !s.creatures.length)) return ['creature', t('obj.warning'), true]
    if (s.phase === 'active' && s.stockpile.rations < s.squad.length && sim.daysOfFood() < 1) {
      const kitchens = s.structures.filter(st => st.built && buildingDef(st.kind).cook)
      const key = !kitchens.length ? 'obj.food' : kitchens.some(k => sim.kitchenStatus(k) === 'noCook') ? 'obj.foodNoCook' : 'obj.foodKitchen'
      return ['food', t(key), true]
    }
    if (s.phase === 'active' && s.structures.length === 0 && s.gameTime > 9 * 60 + 30) return ['build', t('obj.build')]
    return null
  }

  function orderState(id, unit, s) {
    const task = unit.task?.type
    const ordered = unit.mode === 'order'
    let why = '', on = false
    if (id === 'food') { on = ordered && task === 'haul' && Boolean(s.items[unit.task.itemIndex]?.food || unit.carryItem?.food); if (s.stockpile.rations >= sim.foodCap()) why = t('order.why.noFood') }
    if (id === 'search') { on = ordered && task === 'search'; if (!avail.search) why = t('order.why.noRooms') }
    if (id === 'rescue') { on = ordered && task === 'rescue'; if (!avail.rescue) why = t('order.why.noSurvivor') }
    if (id === 'rest') on = ordered && task === 'rest'
    if (id === 'defend') { on = task === 'defend'; if (!s.creatures.length) why = t('order.why.noCreature') }
    if (!why && unit.carryItem && ['food', 'search', 'rescue'].includes(id)) why = t('order.why.carrying', { who: unit.name })
    if (s.phase !== 'active') why = t('reason.notYet')
    return { why, on }
  }

  // ---- Sidebar ------------------------------------------------------------------------------
  function renderSidebar(s, selId) {
    const rows = s.squad.map(u => {
      const act = describeActivity(u, sim, world), why = describeWhy(u, sim), r = roleOf(u)
      return { u, act, why, r, key: [u.id, u.id === selId, act.text, why.text, badgeOf(u), r, u.hunger > 70, u.tiredness > 75, u.far, u.points].join(':') }
    })
    if (!changed('side', getLang() + rows.map(r => r.key).join('|'))) return
    els.sidebar.innerHTML = `<div class="sec"><span>${t('side.squad')}</span><span>${s.squad.length}</span></div>` + rows.map(({ u, act, why, r }) => {
      const b = badgeOf(u)
      const rc = ROLE_COLOR[r]
      const badgeHtml = r !== ROLE_NONE && b !== 'order' && b !== 'manual'
        ? `<span class="badge role" style="--rc:${rc}">${icon(ROLE_ICON[r], 10)}${t('role.short.' + r)}</span>`
        : `<span class="badge ${b}">${t('badge.' + b)}</span>`
      const roleSub = r !== ROLE_NONE && (b === 'order' || b === 'manual') ? ` · ${t('role.short.' + r)}` : ''
      const flags = (u.hunger > 70 ? icon('hunger', 13) : '') + (u.tiredness > 75 ? icon('tired', 13) : '') + (u.far ? `<span class="far">${icon('signal', 13)}</span>` : '') + (u.points ? `<span class="pt">${icon('plus', 13)}</span>` : '')
      return `<button class="prow ${u.id === selId ? 'sel' : ''}" data-unit-id="${u.id}" ${tipAttr(tName(u.name), `${act.text}. ${why.text}.${r !== ROLE_NONE ? ' ' + t('role.title') + ': ' + t('role.' + r) + '.' : ''}`)}>
        <span class="av" style="background:${u.suitColor ?? '#e6be32'}">${esc(tName(u.name)[0])}</span>
        <span class="pn"><span>${esc(tName(u.name))}</span>${badgeHtml}</span>
        <span class="fl">${flags}</span>
        <span class="ps">${icon(act.icon, 13)}<span>${esc(act.text + roleSub)}</span></span></button>`
    }).join('')
  }

  // ---- Inspector: person --------------------------------------------------------------------
  function renderPerson(unit, s) {
    const act = describeActivity(unit, sim, world), why = describeWhy(unit, sim), role = roleOf(unit)
    const pickerOpen = rolePickerFor === unit.id
    const h = Math.round(unit.hunger), tr = Math.round(unit.tiredness)
    const need = XP_PER_LEVEL(unit.level)
    const ords = ORDERS.map(o => ({ o, st: orderState(o.id, unit, s) }))
    const pSig = ['p', getLang(), unit.id, role, pickerOpen, Math.round(h / 4), Math.round(tr / 4), act.text, why.text, unit.mode, unit.auto, unit.level, unit.points, Math.round(unit.xp / need * 20),
      JSON.stringify(unit.skills), unit.far, ords.map(x => x.st.why + x.st.on).join(',')].join('|')
    if (!changed('insp', pSig)) return
    const ordered = unit.mode === 'order'
    const name = tName(unit.name)
    const rc = ROLE_COLOR[role]
    const pickerHtml = pickerOpen ? `<div class="rolepick">${ROLES.map(r =>
      `<button class="rchoice ${role === r ? 'on' : ''}" style="--rc:${ROLE_COLOR[r]}" data-set-role="${r}" data-for-unit="${unit.id}" ${tipAttr(t('role.' + r), t('role.tip.' + r))}>${icon(ROLE_ICON[r], 15)}<span>${t('role.' + r)}</span></button>`
    ).join('')}<button class="rchoice wide ${role === ROLE_NONE ? 'on' : ''}" style="--rc:${ROLE_COLOR.none}" data-set-role="${ROLE_NONE}" data-for-unit="${unit.id}" ${tipAttr(t('role.none'), t('role.tip.none'))}>${icon(ROLE_ICON.none, 15)}<span>${t('camp.roles.auto')}</span></button></div>` : ''
    els.inspector.innerHTML = `
      <div class="ih"><span class="av lg" style="background:${unit.suitColor ?? '#e6be32'}">${esc(name[0])}</span>
        <div><div class="iname">${esc(name)}</div><div class="isub"><span class="trait" ${tipAttr(t('trait.' + unit.trait), traitText(unit))}>${esc(t('trait.' + unit.trait))}</span>·<span ${tipAttr(t('card.level', { n: unit.level }), t('card.xp.tip'))}>${t('card.level', { n: unit.level })}</span></div></div>
        <button class="ib" data-act="locate-unit" ${tipAttr(t('card.find'), t('card.find.tip', { who: unit.name }))}>${icon('locate', 18)}</button></div>
      <div class="status tone-${why.tone}"><div class="s1">${icon(act.icon, 18)}<span>${esc(act.text)}</span></div><div class="s2">${esc(why.text)}${unit.far ? ' · ' + t('act.far') : ''}</div></div>
      <div class="rolebox">
        <div class="sec"><span>${t('role.title')}</span></div>
        <button class="rolerow" style="--rc:${rc}" data-role-pick="${unit.id}" ${tipAttr(t('role.title'), t('role.pick.tip', { who: unit.name }))}>
          <span class="rl">${icon(ROLE_ICON[role], 17)}<span>${t('role.' + role)}</span></span>
          <span class="rc">${pickerOpen ? icon('close', 13) : t('role.change') + ' ▾'}</span>
        </button>
        ${pickerHtml}
      </div>
      <div class="brow">
        <button class="btn ${unit.task?.type === 'hold' ? 'on' : ''}" data-act="stay" ${tipAttr(t('insp.stay'), t('insp.stay.tip', { who: unit.name }), 'H')}>${icon('pin', 15)}${t('insp.stay')}</button>
        <button class="btn ${ordered ? '' : 'off'}" data-act="cancel" ${ordered ? '' : `data-why="${esc(t('insp.cancel.none'))}"`} ${tipAttr(t('insp.cancel'), t('insp.cancel.tip', { who: unit.name }), 'X')}>${icon('close', 15)}${t('insp.cancel')}</button>
      </div>
      <div class="swrow" data-act="toggle-auto" ${tipAttr(t('auto.title'), t('auto.person.tip', { who: unit.name }))}><span><b>${t('auto.title')}</b><small>${t('insp.auto.sub')}</small></span><span class="switch ${unit.auto ? 'on' : ''}"></span></div>
      <div><div class="sec">${t('insp.needs')}</div><div class="needs">
        <div class="need ${h > 70 ? 'bad' : ''}" ${tipAttr(t('card.hunger'), t('card.hunger.tip'))}>${icon('hunger', 16)}<span>${t('card.hunger')}</span><div class="bar"><i style="width:${Math.max(3, h)}%;background:${hungerColor(h)}"></i></div><span class="w">${t('hunger.' + level4(h, 45, 70, 85))}</span></div>
        <div class="need ${tr > 75 ? 'bad' : ''}" ${tipAttr(t('card.tired'), t('card.tired.tip'))}>${icon('tired', 16)}<span>${t('card.tired')}</span><div class="bar"><i style="width:${Math.max(3, tr)}%;background:${tiredColor(tr)}"></i></div><span class="w">${t('tired.' + level4(tr, 45, 75, 85))}</span></div>
      </div></div>
      <div><div class="sec"><span>${t('insp.skills')}</span>${unit.points ? `<b>${t('card.points', { n: unit.points })}</b>` : ''}</div><div class="skills">${SKILLS.map(k => {
        const v = unit.skills[k] ?? 0
        const tipN = Math.round(SKILL_EFFECT[k] * 100 * Math.max(1, v))
        return `<div class="skill ${v ? 'has' : ''}" ${tipAttr(t('skill.' + k), t('skill.' + k + '.tip', { n: tipN }))}>${icon(SKILL_ICON[k], 15)}<span>${t('skill.' + k)}</span><span class="pips">${[1, 2, 3].map(i => `<i class="${v >= i ? 'on' : ''}"></i>`).join('')}</span>${unit.points > 0 && v < SKILL_MAX ? `<button class="add" data-skill="${k}" ${tipAttr(t('skill.add', { skill: k }), t('skill.' + k + '.tip', { n: Math.round(SKILL_EFFECT[k] * 100 * (v + 1)) }))}>${icon('plus', 13)}</button>` : '<span></span>'}</div>`
      }).join('')}</div></div>
      <div><div class="sec">${t('insp.orders')}</div><div class="orders">${ords.map(({ o, st }) =>
        `<button class="ord ${o.id === 'defend' ? 'danger' : ''} ${st.on ? 'on' : ''} ${st.why ? 'off' : ''}" data-order="${o.id}" ${st.why ? `data-why="${esc(st.why)}"` : ''} ${tipAttr(t('order.' + o.id), t('order.' + o.id + '.tip'))}>${icon(o.icon, 18)}<span>${t('order.' + o.id)}</span></button>`).join('')}</div>
        <div class="hint" style="margin-top:6px">${t('insp.click')}</div></div>`
    if (tipTarget && !root.contains(tipTarget)) hideTip()
  }

  // ---- Inspector: building ------------------------------------------------------------------
  function renderBuilding(bsel, unit, s) {
    const def = buildingDef(bsel.kind)
    const kst = def.cook && bsel.built ? sim.kitchenStatus(bsel) : null
    const cookUnit = kst && bsel.cookId ? s.squad.find(u => u.id === bsel.cookId) : null
    const worker = bsel.builderId ? s.squad.find(u => u.id === bsel.builderId) : null
    const bSig = ['b', getLang(), bsel.id, bsel.built, bsel.removing, bsel.moving, Math.round(bsel.progress * 20), Math.round(bsel.hp / bsel.maxHp * 20), kst, cookUnit?.id, cookUnit?.mode, worker?.id, worker?.mode, unit?.id, unit?.mode].join('|')
    if (!changed('insp', bSig)) return
    const pct = Math.round(bsel.progress * 100)
    const status = bsel.removing ? (worker ? t('bi.removingAt', { n: 100 - pct }) : t('bi.removing'))
      : bsel.built ? t('build.done') : worker || bsel.progress > 0 ? t('build.progress', { n: pct }) : t('build.waiting')
    let kitchen = ''
    if (kst) {
      kitchen = `<div><div class="ks ${kst}">${icon('kitchen', 17)}${t('kitchen.' + kst, { who: cookUnit?.name ?? '' })}</div>` +
        `<div class="hint" style="margin-top:3px">${t('kitchen.rate', { n: Math.round(sim.kitchenRate(bsel, cookUnit ?? unit ?? { workMult: 1, skills: { work: 0 } })) })}</div></div>`
    }
    const who = unit?.name
    const busy = other => other && other.mode === 'order' && other !== unit
    const sends = []
    if (unit && kst && cookUnit !== unit && !busy(cookUnit)) sends.push(`<button class="btn" data-bop="cook" data-id="${bsel.id}" ${tipAttr(t('kitchen.send', { who }), t('kitchen.send.tip'))}>${icon('kitchen', 15)}${t('kitchen.send', { who })}</button>`)
    if (unit && !bsel.built && worker !== unit && !busy(worker)) sends.push(`<button class="btn" data-bop="work" data-id="${bsel.id}">${icon('build', 15)}${t('bi.buildNow', { who })}</button>`)
    if (unit && bsel.removing && worker !== unit && !busy(worker)) sends.push(`<button class="btn" data-bop="work" data-id="${bsel.id}">${icon('dismantle', 15)}${t('bi.downNow', { who })}</button>`)
    const main = !bsel.built
      ? `<button class="btn" data-bop="remove" data-id="${bsel.id}" ${tipAttr(t('bi.cancel'), t('bi.cancel.tip'), t('kbd.del'))}>${icon('close', 15)}${t('bi.cancel')}</button>`
      : bsel.removing
        ? `<button class="btn" data-bop="remove" data-id="${bsel.id}" ${tipAttr(t('bi.keep'), t('bi.keep.tip'), t('kbd.del'))}>${icon('check', 15)}${t('bi.keep')}</button>`
        : `<button class="btn danger" data-bop="remove" data-id="${bsel.id}" ${tipAttr(t('bi.down'), t('bi.down.tip'), t('kbd.del'))}>${icon('dismantle', 15)}${t('bi.down')}</button>`
    els.inspector.innerHTML = `
      <div class="ih"><span class="bic">${icon(bsel.kind, 26)}</span><div><div class="iname">${t('b.' + bsel.kind)}</div><div class="isub">${status}</div></div>
        <button class="ib" data-act="close-building">${icon('close', 16)}</button></div>
      ${bsel.built ? `<div class="hp" ${tipAttr(t('build.hp', { n: Math.round(bsel.hp) }), '')}><i style="width:${Math.round(bsel.hp / bsel.maxHp * 100)}%"></i></div>` : ''}
      ${kitchen}
      <div class="desc">${esc(buildingDesc(def))}</div>
      <div class="facts"><span>${buildingFact(def)}</span><span>${t('pal.size', { w: def.size[0], d: def.size[1] })}</span></div>
      <div class="refund">${t('bi.refund')} ${costHtml(def.cost, null, 14)}</div>
      <div class="brow"><button class="btn" data-bop="move" data-id="${bsel.id}" ${tipAttr(t('bi.move'), t('bi.move.tip'))}>${icon('move', 15)}${t('bi.move')}</button>${main}</div>
      ${sends.length ? `<div class="brow">${sends.join('')}</div>` : ''}`
    if (tipTarget && !root.contains(tipTarget)) hideTip()
  }

  // ---- Build palette ------------------------------------------------------------------------
  function renderPalette(s, stock, uiState) {
    const cat = uiState.buildCat
    const pSig = [getLang(), cat, Object.values(stock).join(','), s.structures.filter(x => buildingDef(x.kind).unique).map(x => x.kind).join(',')].join('|')
    if (!changed('palette', pSig)) return
    const list = BUILDINGS.filter(b => b.cat === cat)
    els.palette.innerHTML = `<div class="pcats">${BUILD_CATEGORIES.map(c => `<button class="pcat ${c === cat ? 'on' : ''}" data-cat="${c}">${icon(CAT_ICON[c], 17)}${t('cat.' + c)}</button>`).join('')}
        <button class="pcat rm" data-act="remove-tool" ${tipAttr(t('pal.remove'), t('pal.remove.tip'))}>${icon('dismantle', 17)}${t('pal.remove')}</button></div>
      <div class="pmain"><div class="phead"><span>${t('cat.' + cat)}</span><button class="ib" data-act="build" style="width:26px;height:26px">${icon('close', 15)}</button></div>
      <div class="tiles">${list.map(b => {
        const taken = b.unique && s.structures.some(x => x.kind === b.kind)
        const why = taken ? t('reason.unique') : !sim.canAfford(b.cost) ? t('reason.cost') : ''
        return `<button class="tile ${why ? 'off' : ''}" data-place="${b.kind}" ${why ? `data-why="${esc(why)}"` : ''} ${tipAttr(t('b.' + b.kind), buildingDesc(b))}>${icon(b.kind, 30)}<span class="tn">${t('b.' + b.kind)}</span><span class="tf">${buildingFact(b)}</span>${costHtml(b.cost, stock, 13)}</button>`
      }).join('')}</div></div>`
  }

  // ---- Camp sheet ---------------------------------------------------------------------------
  function renderCamp(s) {
    const summary = sim.campSummary()
    const nothing = (summary.idle ?? 0) >= Math.max(2, s.squad.length - 1) && !s.creatures.length && s.range !== 'any'
    const autoOn = s.squad.filter(u => u.auto).length
    const foodBoost = s.stockpile.rations < 2 * s.squad.length
    const log = s.log.slice(0, 8)
    const rolesSig = s.squad.map(u => u.id + ':' + roleOf(u)).join(',')
    const cSig = [getLang(), rolesSig, JSON.stringify(summary), nothing, autoOn, s.squad.length, JSON.stringify(s.priorities), foodBoost, s.range, log.map(l => l.id).join(','), s.stockpile.items.length].join('|')
    if (!changed('camp', cSig)) return
    const preset = Object.entries(PRIORITY_PRESETS).find(([, p]) => WORK_TYPES.every(w => p[w] === s.priorities[w]))?.[0]
    const order = ['build', 'demolish', 'salvage', 'haul', 'cook', 'food', 'explore', 'search', 'rescue', 'guard', 'defend', 'eat', 'rest', 'hold', 'move', 'hide', 'idle', 'setup']
    const roleRows = [...ROLES, ROLE_NONE].map(r => {
      const members = s.squad.filter(u => roleOf(u) === r)
      const chips = members.length
        ? members.map(u => `<button class="rgchip" data-jump-unit="${u.id}">${esc(tName(u.name))}</button>`).join('')
        : `<span class="rgempty">${t('camp.roles.none')}</span>`
      return `<div class="rgrow" style="--rc:${ROLE_COLOR[r]}">${icon(ROLE_ICON[r], 15)}<span class="rgn">${t(r === ROLE_NONE ? 'camp.roles.auto' : 'role.' + r)}</span><div class="rgp">${chips}</div></div>`
    }).join('')
    els.camp.innerHTML = `
      <div class="shead"><span>${t('camp.title')}</span><button class="ib" data-act="camp" style="width:26px;height:26px">${icon('close', 15)}</button></div>
      <div><div class="sec">${t('camp.roles')}</div><div class="rolesgrid">${roleRows}</div></div>
      <div><div class="swrow" data-act="auto-all"><span><b>${t('sheet.autoAll')}</b><small>${t('auto.count', { n: autoOn, m: s.squad.length })}</small></span><span class="switch ${autoOn === s.squad.length ? 'on' : autoOn ? 'mixed' : ''}"></span></div>
        <div class="hint" style="margin-top:4px">${t('sheet.autoAll.sub')}</div></div>
      <div><div class="sec">${t('sheet.now')}</div><div class="nowl">${order.filter(k => summary[k]).map(k => `<span ${tipAttr(t('act.' + k), '')}>${icon(ACT_ICON[k] ?? 'idle', 15)}${summary[k]}</span>`).join('')}${s.stockpile.items.length ? `<span ${tipAttr(t('camp.stash', { n: s.stockpile.items.length }), t('camp.stash.tip'))}>${icon('crate', 15)}${s.stockpile.items.length}</span>` : ''}</div>
        ${nothing ? `<div class="nowl" style="margin-top:4px"><span class="hint">${t('camp.nothing')}</span></div>` : ''}</div>
      <div><div class="sec" ${tipAttr(t('camp.priorities'), t('camp.priorities.tip'))}>${t('camp.priorities')}</div><div class="plist">${WORK_TYPES.map(w => {
        const lv = s.priorities[w]
        const boost = foodBoost && (w === 'food' || w === 'explore')
        return `<div class="prow2 ${lv ? '' : 'off'} ${boost ? 'boost' : ''}" ${tipAttr(t('work.' + w), t('work.' + w + '.tip'))}>${icon(WORK_ICON[w], 17)}<span>${t('work.' + w)}</span>
          <div class="segc">${[0, 1, 2, 3].map(i => `<button class="${lv === i ? 'on' : ''}" data-prio="${w}" data-lv="${i}">${t('level.' + i)}</button>`).join('')}</div></div>`
      }).join('')}</div></div>
      <div><div class="sec">${t('sheet.presets')}</div><div class="segc">${['balanced', 'food', 'build'].map(p => `<button class="${preset === p ? 'on' : ''}" data-preset="${p}" ${tipAttr(t('preset.' + p), t('preset.' + p + '.tip'))}>${t('preset.' + p)}</button>`).join('')}</div></div>
      <div><div class="sec" ${tipAttr(t('camp.range'), t('camp.range.tip'))}>${t('camp.range')}</div><div class="segc">${Object.entries(WORK_RANGES).map(([k, v]) => `<button class="${s.range === k ? 'on' : ''}" data-range="${k}" ${tipAttr(t('range.' + k), t('range.' + k + '.tip', { n: v }))}>${t('range.' + k)}</button>`).join('')}</div></div>
      <div><div class="sec">${t('sheet.log')}</div><div class="logl">${log.map(l => `<div class="${l.tone}"><b>${formatClock(l.at).hh}:${formatClock(l.at).mm}</b><span>${esc(t(l.key, l.params))}</span></div>`).join('')}</div></div>`
  }

  function renderHelp() {
    if (!changed('help', getLang())) return
    els.help.innerHTML = `<div class="glass">
      <div class="shead"><span>${t('help.title')}</span><button class="ib" data-act="help" style="width:26px;height:26px">${icon('close', 15)}</button></div>
      <div><div class="sec">${t('help.basics')}</div>${['b1', 'b2', 'b3', 'b4'].map(k => `<p>${esc(t('help.' + k))}</p>`).join('')}</div>
      <div><div class="sec">${t('help.keys')}</div><div class="klist">${keyRows()}</div></div></div>`
  }

  // ---- Bottom command panel: assign Resources or any other role in one click -----------------
  function renderCmdBar(unit, active, showPalette, uiState) {
    const show = active && !showPalette && !uiState.placing && uiState.tool !== 'remove'
    const role = unit ? roleOf(unit) : ROLE_NONE
    const sigVal = show ? [getLang(), unit?.id ?? '', unit?.name ?? '', role].join('|') : ''
    if (!changed('cmdbar', sigVal)) return
    els.cmdbar.classList.toggle('open', show)
    if (!show) return
    const who = unit ? tName(unit.name) : ''
    const roleLabel = unit ? t('role.short.' + role) : t('role.cmd.select')
    const offCls = unit ? '' : 'off'
    const whyAttr = unit ? '' : `data-why="${esc(t('role.cmd.select'))}"`
    els.cmdbar.innerHTML = `
      <div class="cmdhead"><span class="cn">${esc(who || t('role.title'))}</span><span class="cl">${esc(roleLabel)}</span></div>
      <div class="cmdbtns">${ROLES.map(r => {
        const on = unit && role === r
        const tip = unit ? t('role.tip.' + r) : t('role.cmd.select')
        return `<button class="cmdbtn ${on ? 'on' : ''} ${offCls}" style="--rc:${ROLE_COLOR[r]}" data-role-cmd="${r}" ${whyAttr} ${tipAttr(t('role.' + r), tip)}>${icon(ROLE_ICON[r], 18)}<span>${t('role.short.' + r)}</span></button>`
      }).join('')}
        <button class="cmdbtn auto ${unit && role === ROLE_NONE ? 'on' : ''} ${offCls}" style="--rc:${ROLE_COLOR.none}" data-role-cmd="${ROLE_NONE}" ${whyAttr} ${tipAttr(t('role.none'), unit ? t('role.tip.none') : t('role.cmd.select'))}>${icon(ROLE_ICON.none, 16)}<span>${t('role.short.none')}</span></button>
      </div>`
  }

  // ---- Bottom action bar: placing, moving, taking down --------------------------------------
  function renderBar(uiState, stock, active) {
    const pl = active ? uiState.placing : null
    const g = uiState.ghost
    const rm = active && uiState.tool === 'remove'
    const aSig = pl ? [getLang(), pl.kind, pl.moveId, g?.ok, g?.reason, Object.values(stock).join(',')].join('|') : rm ? 'rm' + getLang() : ''
    if (!changed('abar', aSig)) return
    els.abar.classList.toggle('open', Boolean(pl || rm))
    els.abar.classList.toggle('rm', rm)
    if (rm) {
      els.abar.innerHTML = `${icon('dismantle', 22)}<span class="ah" style="color:var(--text)">${t('pal.removeBar')}</span><kbd>Esc</kbd><button class="btn primary" data-act="remove-tool">${t('pal.done')}</button>`
    } else if (pl) {
      const def = buildingDef(pl.kind)
      const moving = pl.moveId != null
      els.abar.innerHTML = `${icon(pl.kind, 24)}<span class="an">${t('b.' + pl.kind)}</span>${moving ? '' : costHtml(def.cost, stock, 13)}<span class="ah">${moving ? t('pal.moveBar') : t('build.place')}</span>` +
        (g && !g.ok && g.reason ? `<span class="ar">${t('reason.' + g.reason)}</span>` : '') +
        `<button class="ib" data-act="rotate" ${tipAttr(t('k.rotate'), '', 'R')}>${icon('rotate', 17)}</button><button class="ib" data-act="cancel-place" ${tipAttr(t('k.esc'), '', 'Esc')}>${icon('close', 17)}</button>`
    }
  }

  // ---- World labels: a status over every person, chips over buildings ------------------------
  function placeLabels(s, uiState) {
    const show = project && !menuState && s.phase !== 'choose-base'
    const people = show ? s.squad : []
    while (els.labels.children.length < people.length) els.labels.append(Object.assign(document.createElement('div'), { className: 'ulab' }))
    const placed = []
    const items = []
    ;[...els.labels.children].forEach((el, i) => {
      const u = people[i]
      if (!u) { el.style.display = 'none'; return }
      const p = project(u.x, u.z, 2.0)
      if (!p.visible || p.x < 0 || p.y < 60 || p.x > innerWidth || p.y > innerHeight) { el.style.display = 'none'; return }
      const sel = u.id === uiState.selectedUnitId
      const act = describeActivity(u, sim, world), why = describeWhy(u, sim), r = roleOf(u)
      const compact = uiState.far && !sel
      const key = [getLang(), act.text, why.tone, r, sel, compact, u.name].join('|')
      if (el.dataset.key !== key) {
        el.dataset.key = key
        el.className = `ulab ${why.tone} ${sel ? 'sel' : ''}`
        el.style.setProperty('--rc', ROLE_COLOR[r])
        const rIcon = r !== ROLE_NONE ? `<span class="ric">${icon(ROLE_ICON[r], 12)}</span>` : ''
        el.innerHTML = compact ? `<i></i>${rIcon || icon(act.icon, 12)}` : `<i></i>${rIcon}${sel ? `<b>${esc(tName(u.name))}</b>` : ''}<span>${esc(act.text)}</span>`
        el.dataset.w = ''
      }
      el.style.display = 'flex'
      if (!el.dataset.w) el.dataset.w = el.offsetWidth
      items.push({ el, x: p.x, y: p.y, w: Number(el.dataset.w), sel })
    })
    // Keep labels from sitting on top of each other: push the later one up.
    items.sort((a, b) => (b.sel - a.sel) || (b.y - a.y))
    for (const it of items) {
      let y = it.y
      for (let k = 0; k < 6; k++) {
        const hit = placed.find(o => Math.abs(o.x - it.x) < (o.w + it.w) / 2 + 2 && Math.abs(o.y - y) < 22)
        if (!hit) break
        y = hit.y - 23
      }
      placed.push({ x: it.x, y, w: it.w })
      it.el.style.left = Math.round(it.x) + 'px'
      it.el.style.top = Math.round(y) + 'px'
      it.el.style.zIndex = it.sel ? 2 : 1
    }

    // Chips over kitchens and over buildings marked to come down.
    const active = s.phase === 'active'
    const chips = show && active ? s.structures.filter(st => st.removing || (st.built && buildingDef(st.kind).cook)) : []
    while (els.bchips.children.length < chips.length) els.bchips.append(Object.assign(document.createElement('div'), { className: 'bchip' }))
    ;[...els.bchips.children].forEach((el, i) => {
      const st = chips[i]
      if (!st) { el.style.display = 'none'; return }
      const p = project(st.x, st.z, 1.2)
      if (!p.visible) { el.style.display = 'none'; return }
      let cls, text
      if (st.removing) { cls = 'removing'; text = st.builderId ? t('bi.removingAt', { n: Math.round((1 - st.progress) * 100) }) : t('bchip.removing') }
      else { const ks = sim.kitchenStatus(st), cook = st.cookId ? s.squad.find(u => u.id === st.cookId) : null; cls = ks; text = t('kitchen.' + ks, { who: cook?.name ?? '' }) }
      const key = getLang() + cls + text
      if (el.dataset.key !== key) { el.dataset.key = key; el.className = 'bchip ' + cls; el.innerHTML = `<i></i>${esc(text)}` }
      el.style.display = 'flex'
      el.style.left = Math.round(p.x) + 'px'
      el.style.top = Math.round(p.y) + 'px'
    })
  }

  function update(uiState, { dt = 0.016, stats = null, muted = false } = {}) {
    const s = sim.state
    const active = s.phase === 'active'
    const clock = formatClock(s.gameTime)
    if (changed('day', getLang() + clock.day)) els.day.textContent = t('ui.day', { n: clock.day })
    if (changed('time', clock.hh + clock.mm)) els.time.textContent = `${clock.hh}:${clock.mm}`
    if (changed('paused', s.paused)) els.clock.classList.toggle('paused', s.paused)
    for (const btn of els.speedBtns) {
      const sp = Number(btn.dataset.speed)
      btn.classList.toggle('on', (s.paused && sp === 0) || (!s.paused && s.speed === sp))
    }
    if (changed('mute', muted)) els.mute.innerHTML = icon(muted ? 'mute' : 'sound', 18)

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
    if (changed('food', getLang() + `${s.stockpile.rations}/${cap}/${days.toFixed(1)}/${s.phase}`)) {
      els.foodNum.innerHTML = `${s.stockpile.rations}<small>/${cap}</small>`
      els.foodDays.textContent = s.phase !== 'active' ? '' : days < 1 ? t('food.less') : t('food.days', { n: Math.floor(days) })
      els.food.classList.toggle('low', s.phase === 'active' && days < 1.5)
      if (lastRes.rations !== undefined && s.stockpile.rations > lastRes.rations) { els.food.classList.remove('bump'); void els.food.offsetWidth; els.food.classList.add('bump') }
      lastRes.rations = s.stockpile.rations
    }
    const stock = { rations: s.stockpile.rations, ...s.stockpile.materials }
    for (const [k, el] of Object.entries(els.res)) {
      const v = stock[k] ?? 0
      if (lastRes[k] === v) continue
      el.querySelector('.v').textContent = v
      el.classList.toggle('zero', v === 0)
      if (lastRes[k] !== undefined && v > lastRes[k]) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump') }
      lastRes[k] = v
    }

    // Toolbar: Auto-work for everyone, and which sheet is open.
    const autoOn = s.squad.filter(u => u.auto).length
    const autoState = autoOn === s.squad.length ? 'on' : autoOn ? 'mixed' : ''
    if (changed('autoall', autoState + autoOn + '/' + s.squad.length)) {
      els.autoAllSw.className = 'switch ' + autoState
      els.autoAllN.textContent = autoState === 'mixed' ? `${autoOn}/${s.squad.length}` : ''
    }
    els.buildBtn.classList.toggle('on', Boolean(uiState.buildMenu || uiState.placing || uiState.tool))
    els.campBtn.classList.toggle('on', Boolean(uiState.camp))
    els.helpBtn.classList.toggle('on', Boolean(uiState.help))
    els.buildBtn.classList.toggle('off', !active)

    const unit = s.squad.find(u => u.id === uiState.selectedUnitId) ?? null
    const obj = objectiveFor(s)
    if (changed('obj', obj ? obj.join('|') : '')) {
      els.objective.style.display = obj ? 'flex' : 'none'
      if (obj) { els.objective.innerHTML = icon(obj[0], 20) + `<span>${esc(obj[1])}</span>`; els.objective.classList.toggle('danger', Boolean(obj[2])) }
    }

    if (stats && settings.showFps) {
      if (changed('fps', Math.round(stats.fps) + ':' + stats.calls)) els.fps.textContent = `${Math.round(stats.fps)} FPS · ${stats.calls} draws · ${(stats.triangles / 1e6).toFixed(2)} M tris`
    } else if (changed('fps', '')) els.fps.textContent = ''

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
        els.subtitle.style.display = 'block'
        els.subtitle.classList.toggle('weak', Boolean(sub.weak))
        els.subtitle.innerHTML = `<b>${esc(tName(sub.who))}</b>${esc(text)}`
      }
      els.subtitle.style.opacity = Math.min(1, sub.life * 2)
      if (sub.life <= 0) { sub = null; els.subtitle.style.display = 'none'; sig.sub = null }
    }

    if (active) {
      slowTimer -= dt
      if (slowTimer <= 0) {
        slowTimer = 0.4
        avail.search = world.passages.some(p => p.kind !== 'crawl' && (s.exploredRooms.has(p.a) !== s.exploredRooms.has(p.b)))
        avail.rescue = s.survivors.some(v => v.status === 'waiting' && (s.knownSurvivors.includes(v.index) || s.exploredRooms.has(v.room)))
      }
    }

    renderSidebar(s, uiState.selectedUnitId)

    // One inspector: the selected building, else the selected person.
    const bsel = active && uiState.selectedBuildingId != null ? s.structures.find(x => x.id === uiState.selectedBuildingId) : null
    const showInsp = Boolean(bsel || unit) && !uiState.help
    if (changed('inspOpen', showInsp)) els.inspector.classList.toggle('open', showInsp)
    if (bsel) renderBuilding(bsel, unit, s)
    else if (unit) renderPerson(unit, s)

    const showPalette = active && uiState.buildMenu && !uiState.placing && !uiState.tool
    if (changed('paletteOpen', showPalette)) els.palette.classList.toggle('open', showPalette)
    if (showPalette) renderPalette(s, stock, uiState)
    renderBar(uiState, stock, active)
    renderCmdBar(unit, active, showPalette, uiState)

    const showCamp = Boolean(uiState.camp) && active
    if (changed('campOpen', showCamp)) els.camp.classList.toggle('open', showCamp)
    if (showCamp) renderCamp(s)
    if (changed('helpOpen', Boolean(uiState.help))) els.help.classList.toggle('open', Boolean(uiState.help))
    if (uiState.help) renderHelp()

    placeLabels(s, uiState)

    // World tooltip (follows the cursor over the 3D view)
    const tip = uiState.tooltip
    if (tip && uiState.pointerScreen && !menuState && !ctx) {
      if (changed('wtip', JSON.stringify(tip))) {
        els.wtip.innerHTML = `<div class="tt"><span style="display:flex;gap:7px;align-items:center">${tip.icon ? icon(tip.icon, 17) : ''}${esc(tip.title)}</span></div>` +
          (tip.body ? `<div class="tb">${esc(tip.body)}</div>` : '') + (tip.yields ? costHtml(tip.yields, null, 14) : '') + (tip.hint ? `<div class="th">${esc(tip.hint)}</div>` : '')
      }
      els.wtip.style.display = 'block'
      const w = els.wtip.offsetWidth, h = els.wtip.offsetHeight
      els.wtip.style.left = Math.min(uiState.pointerScreen.x, innerWidth - w - 30) + 'px'
      els.wtip.style.top = Math.min(uiState.pointerScreen.y, innerHeight - h - 30) + 'px'
    } else els.wtip.style.display = 'none'
  }

  return {
    update, showMenu, hideMenu, notify, radio, openContext, closeContext,
    isMenuOpen: () => Boolean(menuState),
    isContextOpen: () => Boolean(ctx),
    isRolePickerOpen: () => Boolean(rolePickerFor),
    closeRolePicker() { rolePickerFor = null },
    loaded() { loadedOnce = true; els.loading.classList.add('done') },
    get root() { return root }
  }
}
