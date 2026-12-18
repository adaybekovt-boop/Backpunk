import assert from 'node:assert/strict'
import {views} from '../src/views.js'
import {sizes} from '../src/catalog.js'

const signatures={
  pool:'basin',classroom:'pupil',gallery:'plinth',red:'tripod',speaker:'speaker',
  residence:'lounge',household:'kitchen',showroom:'lounge',playroom:'block'
}

// Independent checks on the serialised data. Do not call placement helpers
// here, because they are the code being tested.
export function verifyWorld(w){
  const {rooms,areas,passages,obstacles,items,lamps,walls,start}=w
  function check(condition,description,obj){
    if(!condition)assert.fail(JSON.stringify({seed:w.seed,description,obj}))
  }
  const solids=rooms.map(()=>[]),doors=rooms.map(()=>[]),fixtures=rooms.map(()=>[])
  const intervals=rooms.map(()=>[[],[],[],[]])
  const tight=new Set([start.room])
  const far=Math.max(...rooms.map(r=>r.distance))
  check(rooms[start.room].distance===0,'start distance',start)
  check(Number.isFinite(far)&&far>0,'finite walking distance',far)
  check(w.survivors.length===12 && new Set(w.survivors.map(s=>s.room)).size===12,'12 different survivors')
  check(w.bases.length===8 && new Set(w.bases.map(s=>s.room)).size===8,'eight different bases')
  check(new Set(items.map(o=>o.category)).size===3,'all supply categories')
  check(Object.values(views(w)).every(v=>v.every(Number.isFinite)),'valid camera positions')
  for(const p of passages){
    doors[p.a].push(p); doors[p.b].push(p)
    const a=rooms[p.a],b=rooms[p.b]
    check(p.height===Math.max(a.height,b.height),'shared lintel height',p)
    if(p.clearance!==undefined)check(p.clearance<=Math.min(a.height,b.height),'door headroom',p)
    if(p.kind==='crawl'){check(p.loop && p.clearance===1.05,'crawl is optional',p);continue}
    const length=r=>Math.abs(r.x+r.w/2-p.x)+Math.abs(r.z+r.d/2-p.z)
    const cost=length(a)+length(b)
    // Shortest-path certificate. All distances obey the triangle inequality,
    // and each non-start room has a strictly closer, tight predecessor.
    check(Math.abs(a.distance-b.distance)<=cost+1e-6,'shorter walk exists',p)
    if(Math.abs(a.distance+cost-b.distance)<1e-6)tight.add(b.id)
    if(Math.abs(b.distance+cost-a.distance)<1e-6)tight.add(a.id)
  }
  check(tight.size===rooms.length,'room missing shortest non-crawl predecessor')
  for(const e of [...walls,...passages]){
    const length=e.length??e.width
    for(const id of [e.a,e.b]){
      if(id===null)continue
      const r=rooms[id],axis=e.axis,normal=axis==='x'?'z':'x'
      const delta=e[normal]-r[normal],end=axis==='x'?r.d:r.w
      check(delta===0||delta===end,'edge outside perimeter',e)
      const side=(axis==='x'?0:2)+(delta===0?0:1)
      intervals[id][side].push([e[axis]-r[axis]-length/2,e[axis]-r[axis]+length/2])
    }
  }
  for(const r of rooms){
    check(Math.abs(r.depth-r.distance/far)<.000051,'normalised depth',r)
    for(const [side,parts] of intervals[r.id].entries()){
      let cursor=0
      for(const [a,b] of parts.sort((a,b)=>a[0]-b[0])){
        check(Math.abs(cursor-a)<1e-6 && b>a,'overlap or gap in perimeter',r)
        cursor=b
      }
      check(Math.abs(cursor-(side<2?r.w:r.d))<1e-6,'incomplete perimeter',r)
    }
  }
  for(const wall of walls)check(wall.height===Math.max(rooms[wall.a].height,rooms[wall.b]?.height??0),'shared wall height',wall)
  for(const l of lamps){
    check(l.y<=rooms[l.room].height,'lamp above ceiling',l)
    if(!l.mount)continue
    const wall=walls[l.wall]
    check((wall.a===l.room || wall.b===l.room) && wall.height>=l.y+.115,'unsupported lamp',l)
    check(Math.abs(l[wall.axis]-wall[wall.axis])+.68<=wall.length/2+.0001,'lamp past end of wall',l)
    check(!fixtures[l.room].some(f=>Math.abs(l.x-f.x)<3.25&&Math.abs(l.z-f.z)<3.25),'lamp spacing',l)
    fixtures[l.room].push(l)
  }
  for(const item of items){
    const [a,b,h]=sizes[item.kind]
    const expected=item.turn%2?[b,a,h]:[a,b,h]
    check([item.w,item.d,item.h].every((n,i)=>Math.abs(n-expected[i]*item.scale)<.00051),'catalog size',item)
    if(item.kind==='block')check(item.salvage.join()==='plastic','plastic block',item)
  }
  for(const o of [...items,...obstacles]){
    const r=rooms[o.room]
    check(o.x-o.w/2>=r.x+.14 && o.x+o.w/2<=r.x+r.w-.14 &&
      o.z-o.d/2>=r.z+.14 && o.z+o.d/2<=r.z+r.d-.14 && o.h<=r.height,'outside room',o)
    for(const p of solids[o.room])check(Math.abs(p.x-o.x)>=(p.w+o.w)/2 ||
      Math.abs(p.z-o.z)>=(p.d+o.d)/2,'objects overlap',[p,o])
    for(const p of doors[o.room]){
      const along=p.axis,across=along==='x'?'z':'x'
      const half=along==='x'?o.w/2:o.d/2,reach=along==='x'?o.d/2:o.w/2
      check(Math.abs(p[along]-o[along])>=p.width/2+half ||
        Math.abs(p[across]-o[across])>=1.04+reach,'blocked opening',[o,p])
    }
    solids[o.room].push(o)
  }
  for(const b of [...w.bases,...w.survivors])for(const o of solids[b.room]){
    const dist=Math.hypot(Math.max(0,Math.abs(b.x-o.x)-o.w/2),Math.max(0,Math.abs(b.z-o.z)-o.d/2))
    check(dist>=(b.radius??.26),'occupied site',[b,o])
  }
  const slopes=new Set(w.anomalies.filter(a=>a.kind==='slope').map(a=>a.room))
  for(const a of w.anomalies){
    if(a.item!==undefined)check(items[a.item]?.room===a.room,'item reference',a)
    if(a.obstacle!==undefined)check(obstacles[a.obstacle]?.room===a.room,'obstacle reference',a)
    if(a.kind!=='blindDoor')continue
    const r=rooms[a.room],wall=walls[a.wall]
    check(areas[r.area].kind!=='pool'&&!slopes.has(a.room),'blind door on invalid floor',a)
    check(a.height===2.17 && wall.height>=a.height && r.height>=a.height,'blind door too tall',a)
    check((wall.a===a.room||wall.b===a.room)&&wall.x===a.x&&wall.z===a.z,'door missing wall',a)
    const u=a.axis,v=u==='x'?'z':'x'
    for(const o of solids[a.room]){
      const along=u==='x'?o.w:o.d,across=u==='x'?o.d:o.w
      check(Math.abs(o[u]-a[u])>=.585+along/2 || Math.abs(o[v]-a[v])>=.675+across/2,
        'blind door or mat overlaps a prop',[a,o])
    }
  }
  for(const [kind,sig] of Object.entries(signatures)){
    const area=areas.find(a=>a.kind===kind),r=rooms[area.mainRoom]
    check(r.area===area.id&&r.w>=8&&r.d>=8,'no main room',area)
    check(solids[r.id].some(o=>o.kind===sig),'missing district feature',[area,r,sig])
  }
  const pillars=solids[start.room].filter(o=>o.kind==='cross')
  const points=new Set(pillars.map(o=>[o.x,o.z].join()))
  check(!points.has([start.x,start.z].join())&&pillars.length>0,'blocked or empty hall')
  for(const p of pillars)check(points.has([2*start.x-p.x,p.z].join())&&
    points.has([p.x,2*start.z-p.z].join()),'asymmetric hall',p)
  return {solids,doors}
}

// A separate 20 cm occupancy grid checks actual routes within each room.
export function verifyWalkability(w,{solids,doors}){
  const seed=w.seed
  for(const r of w.rooms){
    if(!solids[r.id].length) continue
    const width=r.w*5+1,depth=r.d*5+1,grid=new Uint8Array(width*depth)
    for(const obj of solids[r.id]){
      const lo=Math.ceil((obj.x-r.x-obj.w/2-.259)*5),hi=Math.floor((obj.x-r.x+obj.w/2+.259)*5)
      for(let z=Math.ceil((obj.z-r.z-obj.d/2-.259)*5);z<=(obj.z-r.z+obj.d/2+.259)*5;z++)
        grid.fill(1,Math.max(0,lo)+z*width,Math.min(width,hi+1)+z*width)
    }
    const index=({x,z})=>Math.max(3,Math.min(width-4,(x-r.x)*5))+width*Math.max(3,Math.min(depth-4,(z-r.z)*5))
    const q=[index(doors[r.id][0])]
    const diagnostic=()=>JSON.stringify([seed,r,solids[r.id],doors[r.id]])
    if(grid[q[0]])assert.fail(diagnostic())
    grid[q[0]]=2
    for(const pos of q){
      const x=pos%width,z=Math.floor(pos/width)
      function visit(j){if(!grid[j]){q.push(j);grid[j]=2}}
      if(x>3)visit(pos-1)
      if(x<width-4)visit(pos+1)
      if(z>3)visit(pos-width)
      if(z<depth-4)visit(pos+width)
    }
    for(const d of doors[r.id])if(grid[index(d)]!==2)assert.fail(diagnostic())
  }
}
