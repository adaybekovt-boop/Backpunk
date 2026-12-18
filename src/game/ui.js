// [STUB: Interface Layout — minimal functional HUD, layout undecided]
import { RECIPES } from './config.js'
import { formatClock } from './sim.js'

const STYLES = `
  * { box-sizing: border-box; user-select: none; }
  html, body { margin: 0; padding: 0; background: #141513; overflow: hidden; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #f2ead8; }
  canvas { display: block; touch-action: none; cursor: crosshair; }

  #hud { position: fixed; inset: 0; pointer-events: none; z-index: 10; font-size: 13px; }
  .panel { pointer-events: auto; background: rgba(20, 19, 16, 0.88); border: 1px solid rgba(242, 206, 114, 0.28); border-radius: 8px; backdrop-filter: blur(6px); box-shadow: 0 6px 20px rgba(0,0,0,0.45); }

  /* Top bar */
  #topbar { position: absolute; top: 12px; left: 12px; right: 12px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 12px; }
  .group { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .clock { font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: 0.3px; color: #f9db7a; min-width: 112px; }
  .pill { display: inline-flex; align-items: center; gap: 5px; padding: 3px 9px; border-radius: 999px; background: rgba(255, 255, 255, 0.06); border: 1px solid rgba(255, 255, 255, 0.09); font-variant-numeric: tabular-nums; }
  .pill strong { color: #fff6de; }
  .pill.warn { border-color: rgba(240, 120, 80, 0.6); color: #ffb394; }
  .pill.good { border-color: rgba(120, 215, 145, 0.45); color: #baf5c8; }

  button { pointer-events: auto; background: rgba(255, 240, 195, 0.09); color: #f2ead8; border: 1px solid rgba(242, 206, 114, 0.3); border-radius: 6px; padding: 5px 10px; font: inherit; cursor: pointer; transition: background 0.12s, border-color 0.12s; }
  button:hover:not(:disabled) { background: rgba(247, 214, 110, 0.22); border-color: rgba(247, 214, 110, 0.72); }
  button.active { background: #e8be43; color: #19160d; border-color: #ffe384; font-weight: 600; }
  button.primary { background: rgba(232, 190, 67, 0.24); border-color: rgba(247, 214, 110, 0.65); color: #fff2c4; }
  button.danger { background: rgba(220, 74, 58, 0.24); border-color: rgba(240, 102, 86, 0.7); color: #ffd4cc; }
  button:disabled { opacity: 0.38; cursor: not-allowed; }

  /* Objective hint */
  #hint { position: absolute; top: 62px; left: 50%; transform: translateX(-50%); padding: 6px 14px; font-size: 13px; color: #fff2c2; border-color: rgba(245, 210, 92, 0.45); white-space: nowrap; max-width: 90vw; overflow: hidden; text-overflow: ellipsis; }

  /* Event feed */
  #feed { position: absolute; top: 64px; left: 12px; width: 310px; display: flex; flex-direction: column; gap: 4px; pointer-events: none; }
  .log-line { background: rgba(18, 17, 14, 0.76); border-left: 3px solid #9c8f73; padding: 4px 8px; border-radius: 0 5px 5px 0; font-size: 12px; color: #e2dac8; line-height: 1.3; }
  .log-line.good { border-left-color: #6fd48c; }
  .log-line.accent { border-left-color: #f2c94c; }
  .log-line.warn { border-left-color: #f09c48; }
  .log-line.danger { border-left-color: #e8584a; color: #ffd2cc; }
  .log-time { opacity: 0.6; margin-right: 5px; font-variant-numeric: tabular-nums; }

  /* Bottom-left squad roster */
  #squad-panel { position: absolute; bottom: 12px; left: 12px; display: flex; gap: 8px; flex-wrap: wrap; max-width: 56vw; pointer-events: none; }
  .unit-card { pointer-events: auto; width: 148px; padding: 8px 9px; cursor: pointer; transition: transform 0.1s, border-color 0.12s; }
  .unit-card:hover { border-color: rgba(247, 214, 110, 0.65); }
  .unit-card.selected { border-color: #ffe37a; background: rgba(44, 38, 22, 0.94); box-shadow: 0 0 0 1px #ffe37a, 0 6px 20px rgba(0,0,0,0.5); }
  .unit-head { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 3px; }
  .unit-name { font-weight: 700; color: #fff5d6; font-size: 13px; }
  .unit-trait { font-size: 11px; color: #d8c286; }
  .unit-state { font-size: 11px; color: #9ecfa8; margin-bottom: 6px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .bar-row { display: flex; align-items: center; gap: 5px; font-size: 10px; color: #b9b19d; margin-top: 3px; }
  .bar-track { flex: 1; height: 5px; background: rgba(255,255,255,0.1); border-radius: 3px; overflow: hidden; }
  .bar-fill { height: 100%; border-radius: 3px; transition: width 0.2s; }

  /* Bottom-right command / base panel */
  #base-panel { position: absolute; bottom: 12px; right: 12px; width: 320px; max-height: 70vh; overflow-y: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 10px; }
  .sec-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.7px; color: #cbb98c; margin-bottom: 5px; display: flex; justify-content: space-between; }
  .cmd-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
  .list-col { display: flex; flex-direction: column; gap: 5px; }
  .item-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 7px; border-radius: 6px; background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.07); }
  .item-meta { display: flex; flex-direction: column; min-width: 0; }
  .item-title { font-weight: 600; font-size: 12px; color: #fff4d8; }
  .item-sub { font-size: 11px; color: #bcb39d; }
  .empty-note { font-size: 12px; color: #938c7c; font-style: italic; padding: 4px 0; }

  /* Floating cursor tooltip */
  #tooltip { position: fixed; pointer-events: none; z-index: 20; padding: 5px 9px; border-radius: 6px; background: rgba(16, 15, 12, 0.92); border: 1px solid rgba(245, 210, 92, 0.55); color: #fff5d6; font-size: 12px; white-space: nowrap; display: none; transform: translate(14px, -28px); }

  /* Game Over overlay */
  #gameover { position: fixed; inset: 0; background: rgba(10, 9, 8, 0.78); display: none; align-items: center; justify-content: center; pointer-events: auto; z-index: 30; }
  #gameover.visible { display: flex; }
  .modal { width: 340px; padding: 20px; text-align: center; }
  .modal h2 { margin: 0 0 8px; color: #f6c95b; }
  .modal p { margin: 6px 0 14px; color: #d8d0be; line-height: 1.45; }
`

function describeUnitState(u, state) {
  if (u.state === 'plant-flag') return 'Planting flag...'
  if (u.task?.type === 'setup-camp') return u.task.arrived ? 'Lighting campfire...' : 'Running to camp'
  if (u.state === 'return-item' && u.carryItem) return `Carrying ${u.carryItem.label}`
  if (u.state === 'scavenge') {
    const it = state.items[u.task?.itemIndex]
    return u.task?.phase === 'picking' ? `Packing ${it?.label ?? 'item'}...` : `Fetching ${it?.label ?? 'item'}`
  }
  if (u.state === 'dismantle') return 'Breaking down item...'
  if (u.state === 'build') {
    const st = state.structures.find(s => s.id === u.task?.structureId)
    return `Building ${st?.label ?? 'structure'}...`
  }
  if (u.state === 'rescue') {
    const sv = state.survivors[u.task?.survivorIndex]
    return `Rescuing ${sv?.name ?? 'survivor'}`
  }
  if (u.state === 'rest') return 'Resting at camp'
  if (u.state === 'defend') return 'Defending camp!'
  if (u.state === 'move') return 'Moving...'
  return 'Idle'
}

function formatYields(obj) {
  return Object.entries(obj).map(([k, v]) => `${v} ${k}`).join(', ')
}

export function createUI(sim, handlers) {
  const styleEl = document.createElement('style')
  styleEl.textContent = STYLES
  document.head.append(styleEl)

  const root = document.createElement('div')
  root.id = 'hud'
  root.innerHTML = `
    <div id="topbar" class="panel">
      <div class="group">
        <span class="clock" data-el="clock">Day 1 · 08:00</span>
        <button data-speed="0" title="Pause (Space)">⏸</button>
        <button data-speed="1" title="Normal speed (1)">1×</button>
        <button data-speed="2" title="Fast speed (2)">2×</button>
        <button data-speed="4" title="Faster speed (3)">4×</button>
      </div>
      <div class="group" data-el="resources">
        <span class="pill" data-el="morale">Morale <strong>72%</strong></span>
        <span class="pill" data-el="rations">Rations <strong>0</strong></span>
        <span class="pill" data-el="wood">Wood <strong>0</strong></span>
        <span class="pill" data-el="metal">Metal <strong>0</strong></span>
        <span class="pill" data-el="plastic">Plastic <strong>0</strong></span>
        <span class="pill" data-el="parts">Parts <strong>0</strong></span>
      </div>
      <div class="group">
        <button data-act="center-base" title="Center camera on base/squad (H)">Camp</button>
        <button data-act="zoom-in" title="Zoom in (+)">+</button>
        <button data-act="zoom-out" title="Zoom out (-)">−</button>
        <button data-act="overview" title="Full map (0)">Map</button>
        <button data-act="new-seed" title="Generate a fresh Backrooms map (N)">New Map</button>
      </div>
    </div>

    <div id="hint" class="panel" data-el="hint"></div>
    <div id="feed" data-el="feed"></div>
    <div id="squad-panel" data-el="squad"></div>

    <div id="base-panel" class="panel" data-el="base-panel" style="display:none">
      <div>
        <div class="sec-title">
          <span>Commands</span>
          <span data-el="selected-name"></span>
        </div>
        <div class="cmd-grid">
          <button class="primary" data-cmd="scavenge">Go for Resources</button>
          <button data-cmd="food">Food Run</button>
          <button data-cmd="rescue">Rescue Survivor</button>
          <button data-cmd="rest">Rest at Camp</button>
          <button class="danger" data-cmd="defend" style="grid-column:span 2;display:none">Defend Against Creature</button>
        </div>
      </div>

      <div>
        <div class="sec-title">
          <span>Base Stash (Break Down)</span>
          <span data-el="stash-count">0</span>
        </div>
        <div class="list-col" data-el="stash-list"></div>
      </div>

      <div>
        <div class="sec-title">
          <span>Craft Structures</span>
          <span data-el="struct-count">0 built</span>
        </div>
        <div class="list-col" data-el="craft-list"></div>
      </div>
    </div>

    <div id="tooltip" data-el="tooltip"></div>

    <div id="gameover" data-el="gameover">
      <div class="panel modal">
        <h2>Expedition Lost</h2>
        <p data-el="gameover-summary"></p>
        <button class="active" data-act="new-seed">Start New Map</button>
      </div>
    </div>
  `
  document.body.append(root)

  const q = name => root.querySelector(`[data-el="${name}"]`)
  const els = {
    clock: q('clock'),
    morale: q('morale'),
    rations: q('rations'),
    wood: q('wood'),
    metal: q('metal'),
    plastic: q('plastic'),
    parts: q('parts'),
    hint: q('hint'),
    feed: q('feed'),
    squad: q('squad'),
    basePanel: q('base-panel'),
    selectedName: q('selected-name'),
    stashCount: q('stash-count'),
    stashList: q('stash-list'),
    craftList: q('craft-list'),
    structCount: q('struct-count'),
    tooltip: q('tooltip'),
    gameover: q('gameover'),
    gameoverSummary: q('gameover-summary'),
    defendBtn: root.querySelector('[data-cmd="defend"]'),
    speedBtns: [...root.querySelectorAll('[data-speed]')]
  }

  // Event delegation for buttons & cards
  root.addEventListener('click', e => {
    const speedBtn = e.target.closest('[data-speed]')
    if (speedBtn) {
      sim.setSpeed(Number(speedBtn.dataset.speed))
      return
    }
    const actBtn = e.target.closest('[data-act]')
    if (actBtn) {
      handlers.onAction(actBtn.dataset.act)
      return
    }
    const cmdBtn = e.target.closest('[data-cmd]')
    if (cmdBtn) {
      handlers.onCommand(cmdBtn.dataset.cmd)
      return
    }
    const dismantleBtn = e.target.closest('[data-dismantle]')
    if (dismantleBtn) {
      handlers.onDismantle(Number(dismantleBtn.dataset.dismantle))
      return
    }
    const craftBtn = e.target.closest('[data-craft]')
    if (craftBtn) {
      handlers.onCraft(craftBtn.dataset.craft)
      return
    }
    const card = e.target.closest('[data-unit-id]')
    if (card) {
      handlers.onSelectUnit(card.dataset.unitId, false)
    }
  })

  root.addEventListener('dblclick', e => {
    const card = e.target.closest('[data-unit-id]')
    if (card) {
      handlers.onSelectUnit(card.dataset.unitId, true)
    }
  })

  let lastStashSig = ''
  let lastCraftSig = ''
  let lastFeedSig = ''
  let lastSquadSig = ''

  function getHintText(state, selectedUnit) {
    if (state.phase === 'choose-base') {
      return 'Move cursor over a highlighted Base Site and click to establish camp · Two-finger scroll to pan'
    }
    if (state.phase === 'founding') {
      return 'Squad heading to camp — planting flag, lighting campfire, and unloading belongings...'
    }
    if (state.creatures.length > 0) {
      return 'Warning: A Backrooms creature approaches camp! Idle colonists defend near the campfire.'
    }
    if (state.stats.itemsCollected === 0) {
      return selectedUnit
        ? `${selectedUnit.name} selected — click "Go for Resources" or click any item on the map`
        : 'Select a yellow-suit squad member below and send them for resources'
    }
    if (state.stockpile.items.length > 0 && state.stats.itemsDismantled === 0) {
      return 'Item brought back! Click "Break Down" in Base Stash to salvage materials'
    }
    if (state.stats.structuresBuilt === 0) {
      return 'Materials ready — click "Build" on a structure in Craft Structures (or fetch one more item)'
    }
    return `Surviving Day ${formatClock(state.gameTime).day} · Explored ${state.exploredRooms.size}/${state.world.rooms.length} rooms · Space to pause`
  }

  function update(uiState) {
    const s = sim.state
    const clock = formatClock(s.gameTime)
    els.clock.textContent = s.paused ? `${clock.text} (Paused)` : clock.text

    for (const btn of els.speedBtns) {
      const sp = Number(btn.dataset.speed)
      const active = (s.paused && sp === 0) || (!s.paused && s.speed === sp)
      btn.classList.toggle('active', active)
    }

    const moraleVal = Math.round(s.morale)
    els.morale.innerHTML = `Morale <strong>${moraleVal}%</strong>`
    els.morale.className = 'pill ' + (moraleVal < 35 ? 'warn' : moraleVal >= 70 ? 'good' : '')
    els.rations.innerHTML = `Rations <strong>${s.stockpile.rations}</strong>`
    els.rations.className = 'pill ' + (s.stockpile.rations <= 1 && s.phase === 'active' ? 'warn' : '')
    els.wood.innerHTML = `Wood <strong>${s.stockpile.materials.wood}</strong>`
    els.metal.innerHTML = `Metal <strong>${s.stockpile.materials.metal}</strong>`
    els.plastic.innerHTML = `Plastic <strong>${s.stockpile.materials.plastic}</strong>`
    els.parts.innerHTML = `Parts <strong>${s.stockpile.materials.parts}</strong>`

    const selectedUnit = s.squad.find(u => u.id === uiState.selectedUnitId) ?? null
    els.hint.textContent = getHintText(s, selectedUnit)

    // Event feed (top 4)
    const feedItems = s.log.slice(0, 4)
    const feedSig = feedItems.map(l => l.id).join(',')
    if (feedSig !== lastFeedSig) {
      lastFeedSig = feedSig
      els.feed.innerHTML = feedItems.map(l =>
        `<div class="log-line ${l.tone}"><span class="log-time">${l.time.split('·')[1]?.trim() ?? ''}</span>${l.text}</div>`
      ).join('')
    }

    // Squad roster
    const squadSig = s.squad.map(u => [
      u.id, u.state, u.task?.phase, u.carryItem?.kind, Math.round(u.hunger / 4), Math.round(u.tiredness / 4), uiState.selectedUnitId === u.id
    ].join(':')).join('|')
    if (squadSig !== lastSquadSig) {
      lastSquadSig = squadSig
      els.squad.innerHTML = s.squad.map(u => {
        const sel = uiState.selectedUnitId === u.id ? 'selected' : ''
        const hCol = u.hunger > 70 ? '#e86858' : '#7ec97a'
        const tCol = u.tiredness > 75 ? '#e8a358' : '#74b8e6'
        return `
          <div class="panel unit-card ${sel}" data-unit-id="${u.id}" title="${u.traitDesc}">
            <div class="unit-head">
              <span class="unit-name">${u.name}</span>
              <span class="unit-trait">${u.trait}</span>
            </div>
            <div class="unit-state">${describeUnitState(u, s)}</div>
            <div class="bar-row"><span>Food</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, 100 - Math.round(u.hunger))}%;background:${hCol}"></div></div></div>
            <div class="bar-row"><span>Rest</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(4, 100 - Math.round(u.tiredness))}%;background:${tCol}"></div></div></div>
          </div>
        `
      }).join('')
    }

    // Base & Commands panel (visible once base is active)
    const showBasePanel = s.phase === 'active'
    els.basePanel.style.display = showBasePanel ? 'flex' : 'none'
    if (showBasePanel) {
      els.selectedName.textContent = selectedUnit ? selectedUnit.name : 'Select a person'
      els.defendBtn.style.display = s.creatures.length > 0 ? 'block' : 'none'
      const cmdDisabled = !selectedUnit || Boolean(selectedUnit.carryItem)
      for (const b of els.basePanel.querySelectorAll('[data-cmd]')) {
        b.disabled = cmdDisabled
      }

      // Base stash items
      els.stashCount.textContent = `${s.stockpile.items.length} item${s.stockpile.items.length === 1 ? '' : 's'}`
      const stashSig = s.stockpile.items.map(i => `${i.id}:${i.dismantlingBy ?? ''}`).join(',')
      if (stashSig !== lastStashSig) {
        lastStashSig = stashSig
        if (s.stockpile.items.length === 0) {
          els.stashList.innerHTML = `<div class="empty-note">Send someone for resources to bring items here.</div>`
        } else {
          els.stashList.innerHTML = s.stockpile.items.map(it => `
            <div class="item-row">
              <div class="item-meta">
                <span class="item-title">${it.label}</span>
                <span class="item-sub">→ ${formatYields(it.yields)}</span>
              </div>
              <button class="primary" data-dismantle="${it.id}" ${it.dismantlingBy ? 'disabled' : ''}>
                ${it.dismantlingBy ? 'Working...' : 'Break Down'}
              </button>
            </div>
          `).join('')
        }
      }

      // Craft recipes
      const builtCount = s.structures.filter(st => st.built).length
      els.structCount.textContent = `${builtCount} built`
      const craftSig = `${s.stockpile.materials.wood},${s.stockpile.materials.metal},${s.stockpile.materials.parts},${s.structures.length},${builtCount}`
      if (craftSig !== lastCraftSig) {
        lastCraftSig = craftSig
        els.craftList.innerHTML = RECIPES.map(r => {
          const ok = sim.canAfford(r.cost)
          return `
            <div class="item-row">
              <div class="item-meta">
                <span class="item-title">${r.label}</span>
                <span class="item-sub">${formatYields(r.cost)} · ${r.shortDesc}</span>
              </div>
              <button class="${ok ? 'active' : ''}" data-craft="${r.kind}" ${ok ? '' : 'disabled'}>Build</button>
            </div>
          `
        }).join('')
      }
    }

    // Cursor tooltip
    if (uiState.tooltipText && uiState.pointerScreen) {
      els.tooltip.style.display = 'block'
      els.tooltip.textContent = uiState.tooltipText
      els.tooltip.style.left = `${uiState.pointerScreen.x}px`
      els.tooltip.style.top = `${uiState.pointerScreen.y}px`
    } else {
      els.tooltip.style.display = 'none'
    }

    // Game Over modal
    if (s.phase === 'gameover') {
      els.gameover.classList.add('visible')
      els.gameoverSummary.textContent = `Survived to Day ${clock.day} · Collected ${s.stats.itemsCollected} items · Built ${s.stats.structuresBuilt} structures · Rescued ${s.stats.survivorsRescued} survivors.`
    }
  }

  return { update }
}
