import {partition,roomSizes} from './partition.js'
import {passagePolicy,walkDistances,sharedHeight} from './routes.js'
import {addBlindDoors} from './placement.js'
import {dress} from './interiors.js'
import { populate } from './populate.js'

function randomSource(seed) {
  let state = 2166136261
  for (const ch of String(seed)) state = Math.imul(state ^ ch.codePointAt(0), 16777619)
  const roll = () => {
    state = (state + 0x6D2B79F5) | 0
    let n = Math.imul(state ^ state >>> 15, state | 1)
    n ^= n + Math.imul(n ^ n >>> 7, n | 61)
    return ((n ^ n >>> 14) >>> 0) / 4294967296
  }
  const int = (lo, hi) => lo + Math.floor(roll() * (hi - lo + 1))
  const pick = a => a[int(0, a.length - 1)]
  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = int(0, i)
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  return { roll, int, pick, shuffle }
}

const directions = [[1,0], [0,1], [-1,0], [0,-1]]
const key = (x,z) => x + ',' + z
const cellSize = 4
const special=Object.keys(roomSizes)

// Overlapping footprints along bent spines keep the silhouette connected.
function footprint({int, roll, pick, shuffle}, size = 'large') {
  const large = size !== 'small'
  const cells = new Map()
  function stamp(cx,cz,w,h,hall=false) {
    for (let x=cx-w; x<=cx+w; x++) for (let z=cz-h; z<=cz+h; z++) {
      const k = key(x,z)
      if (!cells.has(k)) cells.set(k, {x,z,area:hall ? 0 : -1, room:-1})
    }
  }
  stamp(0,0,int(5,7),int(4,6),true)
  stamp(0,0,10,8)
  const arms = large ? int(6,9) : int(4,7), phase = roll()*6.28
  for (let i=0; i<arms; i++) {
    let angle = phase + (i + roll()*.48)*Math.PI*2/arms
    let x=0, z=0, pw=10, ph=8
    const steps = large ? int(7,10) : int(3,6)
    for (let step=0; step<steps; step++) {
      angle += (roll()-.5)*1.3
      const sw = int(5,9), sh = int(4,7)
      let dx = Math.round(Math.cos(angle)*(large ? int(7,10) : int(6,9)))
      let dz = Math.round(Math.sin(angle)*(large ? int(6,9) : int(5,7)))
      if (large) {
        const ox = Math.max(1, pw + sw - 2), oz = Math.max(1, ph + sh - 2)
        dx = Math.max(-ox, Math.min(ox, dx))
        dz = Math.max(-oz, Math.min(oz, dz))
        if (Math.abs(dx) === ox && Math.abs(dz) === oz) dz = Math.sign(dz) * Math.max(0, oz - 2)
      }
      x += dx; z += dz; pw = sw; ph = sh
      stamp(x,z,sw,sh)
      if (roll()<(large ? .62 : .55)) {
        const bw = int(2,6), bh = int(2,5)
        let bx = int(-7,7), bz = int(-6,6)
        if (large) {
          bx = Math.max(-(sw + bw - 2), Math.min(sw + bw - 2, bx))
          bz = Math.max(-(sh + bh - 2), Math.min(sh + bh - 2, bz))
        }
        stamp(x+bx,z+bz,bw,bh)
      }
    }
  }
  const outer = [...cells.values()].filter(c=>c.area<0)
  const areas = [{id:0,kind:'chamber'}]
  // Spread anchors over the footprint. Simultaneous flood fill gives each
  // district a single connected region even around re-entrant boundaries.
  const queue = [],anchors=[]
  const kinds = shuffle(large
    ? [...special, 'household', 'household', ...Array(int(14, 21)).fill('common')]
    : [...special, ...Array(int(8, 13)).fill('common')])
  const capDist = large ? 34 : 18
  const tries = large ? 140 : 90
  for (const kind of kinds) {
    // Protect a 2x2 core before the flood. Even a coastal anchor must
    // admit one full-size room, regardless of subsequent boundary shape.
    function available(c){
      if(c.area>=0)return false
      if(kind==='common')return true
      return cells.get(key(c.x+1,c.z))?.area===-1 &&
        cells.get(key(c.x,c.z+1))?.area===-1 &&
        cells.get(key(c.x+1,c.z+1))?.area===-1
    }
    let best, score=-1
    for (let j=0; j<tries; j++) {
      const c=pick(outer)
      if (!available(c)) continue
      let d=Math.min(capDist,Math.hypot(c.x,c.z))
      for (const a of anchors) d=Math.min(d,Math.hypot(c.x-a.x,c.z-a.z))
      if (d>score) { best=c; score=d }
    }
    best??=outer.find(available)
    anchors.push(best)
    const id=areas.length
    areas.push({id,kind})
    const side=kind==='common'?1:2
    for(let i=0;i<side;i++)for(let j=0;j<side;j++){
      const cell=cells.get(key(best.x+i,best.z+j))
      cell.area=id
      queue.push(cell)
    }
  }
  for (const c of queue) for (const [dx,dz] of shuffle([...directions])) {
    const n=cells.get(key(c.x+dx,c.z+dz))
    if (n && n.area===-1) { n.area=c.area; queue.push(n) }
  }
  return {areas,cells}
}

// Merge adjacent unit edges into wall runs, keeping shared walls only once.
function boundaries(cells) {
  const runs=new Map()
  for (const c of cells.values()) for (const [dx,dz] of directions) {
    const other=cells.get(key(c.x+dx,c.z+dz))
    if (other && c.room>=other.room) continue
    const axis=dx ? 'z':'x'
    const line=(dx ? c.x+(dx>0) : c.z+(dz>0))*cellSize
    const t=(dx ? c.z : c.x)*cellSize
    const id=[c.room,other?.room,axis,line].join('/')
    if (!runs.has(id)) runs.set(id,{a:c.room,b:other?.room,axis,line,parts:[]})
    runs.get(id).parts.push(t)
  }
  const edges=[]
  for (const {parts,...edge} of runs.values()) {
    let run
    for (const t of parts.sort((a,b)=>a-b)) {
      if (!run || run.end!==t) { run={...edge,start:t,end:t}; edges.push(run) }
      run.end+=cellSize
    }
  }
  return edges
}

function connect(world,edges,{roll,int,pick}) {
  const {rooms,areas,passages,walls}=world
  const root=rooms.map(r=>r.id)
  const find=i=>root[i]===i ? i : root[i]=find(root[i])
  const inside=edges.filter(e=>e.b!==undefined)
  for (const e of inside) e.cost=roll()+(rooms[e.a].area===rooms[e.b].area ? 0 : .35)
  // Randomized spanning tree plus optional shortcuts. Crawls only on loops.
  for (const e of inside.sort((a,b)=>a.cost-b.cost)) {
    const a=find(e.a), b=find(e.b)
    const policy=passagePolicy(areas[rooms[e.a].area].kind,areas[rooms[e.b].area].kind)
    const loop=a===b
    if (loop && roll()>policy.loopChance) continue
    root[a]=b
    const span=e.end-e.start
    const t=e.start+2+cellSize*int(0,span/cellSize-1)
    const width=policy.wide ? pick([1.8,2.4,3.5,3.8]) : pick([1.1,1.4,2.1])
    const [x,z]=e.axis==='x' ? [t,e.line] : [e.line,t]
    e.door={id:passages.length,a:e.a,b:e.b,x,z,axis:e.axis,width,kind:'opening',loop}
    passages.push(e.door)
  }
  const start=rooms.find(r=>r.area===0)
  world.start={room:start.id,x:start.x+start.w/2,z:start.z+start.d/2}
  walkDistances(rooms,passages,start.id)
  for(const p of passages){
    const depth=Math.max(rooms[p.a].depth,rooms[p.b].depth)
    if(p.loop && depth>.32 && roll()<depth*.58){
      p.kind='crawl'; p.width=.9; p.clearance=1.05
    }
  }
  walkDistances(rooms,passages,start.id)
  for(const r of rooms){
    const min=areas[r.area].mainRoom===r.id?2.55:1.85
    r.height=r.area===0?4.2:Math.max(min,+(2.85+(roll()-.5)*r.depth*2).toFixed(2))
  }
  for(const p of passages){
    const lower=Math.min(rooms[p.a].height,rooms[p.b].height)
    if(p.kind==='opening' && p.width<=2.4 && lower>2.28)p.clearance=Math.min(2.25,lower-.18)
    p.height=sharedHeight(rooms,p.a,p.b)
  }
  for (const e of edges) {
    const p=e.door
    function wall(lo,hi) {
      if (hi<=lo) return
      const mid=(lo+hi)/2
      walls.push({id:walls.length,a:e.a,b:e.b??null,height:sharedHeight(rooms,e.a,e.b??null),axis:e.axis,x:e.axis==='x'?mid:e.line,
        z:e.axis==='z'?mid:e.line,length:+(hi-lo).toFixed(3),
        extendStart:lo===e.start,extendEnd:hi===e.end})
    }
    if (!p) { wall(e.start,e.end); continue }
    const t=p[p.axis]
    wall(e.start,t-p.width/2)
    wall(t+p.width/2,e.end)
  }
}

export function generate(seed, { size = 'large' } = {}) {
  const rng=randomSource(seed)
  const {areas,cells}=footprint(rng, size)
  const rooms=partition(cells,areas,rng)
  const world={version:2,seed:String(seed),areas,rooms,passages:[],walls:[],
    obstacles:[],items:[],bases:[],survivors:[],lamps:[],anomalies:[]}
  connect(world,boundaries(cells),rng)
  const layout=populate(world,rng)
  dress(world,rng,layout)
  addBlindDoors(world,layout,rng)
  return world
}
