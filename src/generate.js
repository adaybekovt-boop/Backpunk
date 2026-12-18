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
const special = ['residence','household','classroom','playroom','pool','red','gallery','showroom','speaker']

// Overlapping footprints along bent spines keep the silhouette connected.
function footprint({int, roll, pick, shuffle}) {
  const cells = new Map()
  function stamp(cx,cz,w,h,hall=false) {
    for (let x=cx-w; x<=cx+w; x++) for (let z=cz-h; z<=cz+h; z++) {
      const k = key(x,z)
      if (!cells.has(k)) cells.set(k, {x,z,area:hall ? 0 : -1, room:-1})
    }
  }
  stamp(0,0,int(5,7),int(4,6),true)
  stamp(0,0,10,8)
  const arms = int(4,7), phase = roll()*6.28
  for (let i=0; i<arms; i++) {
    let angle = phase + (i + roll()*.48)*Math.PI*2/arms
    let x=0, z=0
    const steps=int(3,6)
    for (let step=0; step<steps; step++) {
      angle += (roll()-.5)*1.3
      x += Math.round(Math.cos(angle)*int(6,9))
      z += Math.round(Math.sin(angle)*int(5,7))
      stamp(x,z,int(5,9),int(4,7))
      if (roll()<.55) stamp(x+int(-7,7),z+int(-6,6),int(2,6),int(2,5))
    }
  }
  const outer = [...cells.values()].filter(c=>c.area<0)
  const areas = [{id:0,kind:'chamber'}]
  // Spread anchors over the footprint. Simultaneous flood fill gives each
  // district a single connected region even around re-entrant boundaries.
  const queue = []
  const kinds = shuffle([...special,...Array(int(8,13)).fill('common')])
  for (const kind of kinds) {
    let best, score=-1
    for (let j=0; j<90; j++) {
      const c=pick(outer)
      if (c.area>=0) continue
      let d=Math.min(18,Math.hypot(c.x,c.z))
      for (const a of queue) d=Math.min(d,Math.hypot(c.x-a.x,c.z-a.z))
      if (d>score) { best=c; score=d }
    }
    best.area=areas.length
    areas.push({id:best.area,kind})
    queue.push(best)
  }
  for (const c of queue) for (const [dx,dz] of shuffle([...directions])) {
    const n=cells.get(key(c.x+dx,c.z+dz))
    if (n && n.area===-1) { n.area=c.area; queue.push(n) }
  }
  return {areas,cells}
}

function partition(cells,areas,{int,roll,pick}) {
  const rooms=[]
  for (const c of [...cells.values()].sort((a,b)=>a.z-b.z || a.x-b.x)) {
    if (c.room>=0) continue
    const kind=areas[c.area].kind
    const free=(x,z)=>{
      const n=cells.get(key(x,z))
      return n?.area===c.area && n.room===-1
    }
    const sizes = {
      chamber:[99,99], common:pick([[1,int(3,7)],[int(3,7),1],[int(2,4),int(2,4)]]),
      classroom:[3,3], playroom:[4,3], pool:[6,5], showroom:[5,4],
      gallery:[5,6], residence:[2,2], household:[int(2,3),2],
      speaker:[3,4], red:pick([[1,6],[5,2],[3,3]])
    }
    let [maxW,maxD]=sizes[kind]
    if (roll()<.5) [maxW,maxD]=[maxD,maxW]
    let w=1,d=1
    while (w<maxW && free(c.x+w,c.z)) w++
    if (w===1 && kind!=='chamber') maxD=Math.max(maxD,4)
    rows: while (d<maxD) {
      for (let i=0;i<w;i++) if (!free(c.x+i,c.z+d)) break rows
      d++
    }
    const id=rooms.length
    for (let x=c.x;x<c.x+w;x++) for (let z=c.z;z<c.z+d;z++) cells.get(key(x,z)).room=id
    rooms.push({id, area:c.area, x:c.x*cellSize,z:c.z*cellSize,w:w*cellSize,d:d*cellSize})
  }
  return rooms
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
    const kind=areas[rooms[e.a].area].kind
    const loop=a===b
    if (loop && roll()>(kind==='common' ? .37 : .2)) continue
    root[a]=b
    const span=e.end-e.start
    const t=e.start+2+cellSize*int(0,span/cellSize-1)
    const open=['chamber','common','gallery','pool'].includes(kind)
    const width=open ? pick([1.8,2.4,3.5,3.8]) : pick([1.1,1.4,2.1])
    const [x,z]=e.axis==='x' ? [t,e.line] : [e.line,t]
    e.door={id:passages.length,a:e.a,b:e.b,x,z,axis:e.axis,width,kind:'opening',loop}
    passages.push(e.door)
  }
  const links=rooms.map(()=>[])
  for (const p of passages) {
    links[p.a].push(p)
    links[p.b].push(p)
  }
  const centerCost=(r,p)=>Math.abs(r.x+r.w/2-p.x)+Math.abs(r.z+r.d/2-p.z)
  const start=rooms.find(r=>r.area===0)
  world.start={room:start.id,x:start.x+start.w/2,z:start.z+start.d/2}
  const dist=rooms.map(()=>Infinity)
  dist[start.id]=0
  const queue=[start.id]
  for (const id of queue) for (const p of links[id]) {
    const j=p.a===id ? p.b:p.a
    const d=dist[id]+centerCost(rooms[id],p)+centerCost(rooms[j],p)
    if (d<dist[j]) { dist[j]=d; queue.push(j) }
  }
  const far=Math.max(...dist)
  if (!Number.isFinite(far)) throw Error('Disconnected footprint')
  for (const r of rooms) {
    r.distance=dist[r.id]
    r.depth=+(r.distance/far).toFixed(4)
    r.height= r.area===0 ? 4.2 : +(2.85+(roll()-.5)*r.depth*2).toFixed(2)
  }
  for (const e of edges) {
    const p=e.door
    function wall(lo,hi) {
      if (hi<=lo) return
      const mid=(lo+hi)/2
      walls.push({a:e.a,b:e.b??null,axis:e.axis,x:e.axis==='x'?mid:e.line,
        z:e.axis==='z'?mid:e.line,length:+(hi-lo).toFixed(3),
        extendStart:lo===e.start,extendEnd:hi===e.end})
    }
    if (!p) { wall(e.start,e.end); continue }
    const depth=Math.max(rooms[p.a].depth,rooms[p.b].depth)
    if (p.loop && depth>.32 && roll()<depth*.58) {
      p.kind='crawl'; p.width=.9; p.clearance=1.05
    }
    const t=p[p.axis]
    wall(e.start,t-p.width/2)
    wall(t+p.width/2,e.end)
  }
}

export function generate(seed) {
  const rng=randomSource(seed)
  const {areas,cells}=footprint(rng)
  const rooms=partition(cells,areas,rng)
  const world={version:1,seed:String(seed),areas,rooms,passages:[],walls:[],
    obstacles:[],items:[],bases:[],survivors:[],lamps:[],anomalies:[]}
  connect(world,boundaries(cells),rng)
  populate(world,rng)
  dress(world,rng)
  return world
}
