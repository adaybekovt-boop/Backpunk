import {makeItem,sizes} from './catalog.js'
import {inDoorway} from './placement.js'

const tables={
  residence:['sofa','chair','cabinet','bed','rations'],
  household:['cabinet','rations','chair','table','rations'],
  showroom:['sofa','chair','table','bed'],
  playroom:['block','block','chair','block','table'],
  classroom:['desk','desk','chair','desk'],
  red:['cabinet','gearCase','chair','camera'],
  gallery:['chair','bench','gearCase'], speaker:['speaker','camera','gearCase'],
  common:['gearCase','camera','chair','rations','cylinder','table']
}
const density={common:.064,red:.15,showroom:.53,playroom:.5,classroom:.82,
  residence:.48,household:.42,speaker:.23,gallery:.09}

function reserveSites(world,eligible,{int}){
  const reserved=new Set()
  function reserve(r,list){
    reserved.add(r.id)
    list.push({room:r.id,x:r.x+r.w/2,z:r.z+r.d/2,...(list===world.bases?{radius:2.5}:{})})
  }
  const flat=eligible.filter(r=>r.w>=8 && r.d>=8)
  const count=Math.min(8,flat.length)
  for(let i=0;i<count;i++)reserve(flat[Math.floor(i*(flat.length-1)/Math.max(1,count-1))],world.bases)
  const rescue=eligible.filter(r=>!reserved.has(r.id))
  // Disjoint integer intervals avoid rounding two adjacent draws to one room.
  for(let i=0;i<12;i++){
    const lo=Math.floor(i*rescue.length/12),hi=Math.floor((i+1)*rescue.length/12)
    reserve(rescue[int(lo,hi-1)],world.survivors)
  }
  return reserved
}

// Pick cache rooms only after finding a clear corner in their first bay.
function supplies(candidates,doors){
  const required=new Map()
  for(const route of [candidates,[...candidates].reverse()]){
    let next=0
    for(const name of ['gearCase','rations','chair']){
      while(next<route.length){
        const r=route[next++]
        if(required.has(r.id))continue
        const item=[[-1,-1],[1,1],[1,-1],[-1,1]]
          .map(([dx,dz])=>makeItem(name,r.id,r.x+2+dx,r.z+2+dz))
          .find(o=>!inDoorway(doors[r.id],o))
        if(item){required.set(r.id,item);break}
      }
    }
  }
  return required
}

export function populate(world,rng) {
  const {pick,roll}=rng
  const {areas,rooms,items,obstacles,anomalies,lamps}=world
  const kindOf=r=>areas[r.area].kind
  const main=r=>areas[r.area].mainRoom===r.id
  const doors=rooms.map(()=>[])
  for(const p of world.passages){doors[p.a].push(p);doors[p.b].push(p)}
  const eligible=rooms.filter(r=>r.area!==0 && kindOf(r)!=='pool' && !main(r))
    .sort((a,b)=>a.distance-b.distance)
  const reserved=reserveSites(world,eligible,rng)
  const required=supplies(eligible.filter(r=>!reserved.has(r.id)),doors)
  const furnished=new Set(),slopes=new Set()
  for (const r of rooms) {
    const kind=kindOf(r)
    const point=(x,z)=>({room:r.id,x,z})
    const cols=r.w/4,rows=r.d/4
    const pool=kind==='pool' && cols>=2 && rows>=2
    if(pool)obstacles.push({...point(r.x+r.w/2,r.z+r.d/2),kind:'basin',w:r.w-3.6,d:r.d-3.6,h:0})
    const available=!reserved.has(r.id) && !required.has(r.id)
    const slope=kind!=='pool' && !main(r) && available && r.depth>.25 &&
      roll()<.14*r.depth && Math.max(cols,rows)>=2
    if(slope){
      slopes.add(r.id)
      anomalies.push({...point(r.x+r.w/2,r.z+r.d/2),kind:'slope',rise:+(.16+.58*r.depth).toFixed(2)})
    }
    // Assign a single placement pass to each room. No deleting or reindexing
    // items, obstacles or their anomaly references later in the pipeline.
    if(available && !slope && cols>=2 && rows>=2 && !['common','chamber','pool'].includes(kind))
      furnished.add(r.id)
    const stretched=r.depth>.36 && roll()<.19*r.depth
    const occupied=new Set()
    for(let i=0;i<cols;i++)for(let j=0;j<rows;j++){
      const p=point(r.x+i*4+2,r.z+j*4+2)
      if(kind==='chamber' && i%2===1 && j%2===1 &&
         (p.x!==world.start.x || p.z!==world.start.z)){
        obstacles.push({...p,kind:'cross',w:1.34,d:1.34,h:r.height})
        continue
      }
      if(roll()>.035+r.depth*.12)lamps.push({...p,y:r.height-.08,axis:cols>=rows?'x':'z',
        tint:kind==='red'?'red':'fluorescent'})
      if(kind==='pool' || kind==='chamber' || slope || reserved.has(r.id) ||
        furnished.has(r.id) || occupied.has(i*rows+j))continue
      if(i+j===0 && required.has(r.id)){items.push(required.get(r.id));continue}
      const sx=kind==='classroom'?-1:pick([-1,1])
      const sz=kind==='classroom'?-1:pick([-1,1])
      const anomaly=stretched && !i && !j
      if(!anomaly && roll()<.048+r.depth**2*.17){
        const width=+(roll()*.45+.5+r.depth*.3).toFixed(2)
        const o={...point(p.x+sx,p.z+sz),kind:'column',w:width,d:width,h:r.height}
        if(inDoorway(doors[r.id],o))continue
        obstacles.push(o)
        if(r.depth>.4)anomalies.push({...o,kind:'extraColumn',obstacle:obstacles.length-1})
        continue
      }
      if(!anomaly && roll()>density[kind])continue
      let name=anomaly?['chair','gearCase','camera','rations','cylinder'][r.id%5]:pick(tables[kind])
      if(sizes[name][0]>1.4 && (i%2 || i===cols-1))name=pick(['cabinet','table','gearCase','rations','chair'])
      const scale=anomaly?+Math.min(1.15+.97*r.depth,1.34/sizes[name][0],(r.height-.22)/sizes[name][2]).toFixed(2):1
      const long=sizes[name][0]*scale>1.4
      const pos=point(p.x+(long?1.79:sx),p.z+sz)
      const item=makeItem(name,r.id,pos.x,pos.z,0,scale)
      if(inDoorway(doors[r.id],item))continue
      if(long)occupied.add((i+1)*rows+j)
      items.push(item)
      if(anomaly)anomalies.push({...pos,kind:'wrongScale',item:items.length-1,scale})
    }
  }
  return {doors,reserved,slopes,furnished}
}
