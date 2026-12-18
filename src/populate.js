// All solid props leave a cross-shaped aisle through each four-metre bay.
// Larger basins instead have a continuous walkable deck around every side.
export function populate(world,{pick,roll,shuffle,int}) {
  const {areas,rooms,walls,items,obstacles,anomalies,bases,survivors,lamps}=world
  const kindOf=r=>areas[r.area].kind
  const byDistance=rooms.filter(r=>r.area!==0).sort((a,b)=>a.distance-b.distance)
  const flat=byDistance.filter(r=>r.w>=8 && r.d>=8 && kindOf(r)!=='pool')
  const reserved=new Set()
  function reserve(r,list) {
    if (!r || reserved.has(r.id)) return
    reserved.add(r.id)
    list.push({room:r.id,x:r.x+r.w/2,z:r.z+r.d/2,...(list===bases?{radius:2.5}:{})})
  }
  // Reserve empty rooms at multiple walking distances for camps and rescues.
  reserve(flat[0],bases)
  reserve(flat.at(-1),bases)
  for (let i=1;i<7;i++) reserve(flat[Math.floor(i*flat.length/7)],bases)
  const rescue=byDistance.filter(r=>!reserved.has(r.id) && kindOf(r)!=='pool')
  for (let i=0;i<12;i++) reserve(rescue[Math.floor((i+roll())*rescue.length/12)],survivors)
  const supply=byDistance.filter(r=>!reserved.has(r.id) && kindOf(r)!=='pool')
  const guaranteed=new Map()
  for (const [i,name] of ['gearCase','rations','chair'].entries()) {
    guaranteed.set(supply[i].id,name)
    guaranteed.set(supply.at(-1-i).id,name)
  }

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
  const sizes={chair:[.58,.61,.89],desk:[1.17,.67,.78],sofa:[1.93,.84,.86],
    table:[1.34,.86,.72],cabinet:[1.16,.57,1.65],bed:[2.04,1.12,.63],
    gearCase:[.87,.56,.4],camera:[.36,.49,.32],rations:[.47,.33,.29],
    cylinder:[.38,.38,1.25],block:[.72,.72,.72],speaker:[.55,.55,1.44],bench:[1.9,.54,.48]}
  for (const r of rooms) {
    const kind=kindOf(r)
    const point=(x,z)=>({room:r.id,x,z})
    const bay=(i,j)=>point(r.x+i*4+2,r.z+j*4+2)
    const cols=r.w/4,rows=r.d/4
    const pool=kind==='pool' && cols>=2 && rows>=2
    if (pool) obstacles.push({...point(r.x+r.w/2,r.z+r.d/2),kind:'basin',w:r.w-3.6,d:r.d-3.6,h:0})
    const slope=!pool && !reserved.has(r.id) && !guaranteed.has(r.id) &&
      r.depth>.25 && roll()<.14*r.depth && Math.max(cols,rows)>=2
    if (slope) {
      anomalies.push({...point(r.x+r.w/2,r.z+r.d/2),kind:'slope',rise:+(.16+.58*r.depth).toFixed(2)})
    }
    const stretched=r.depth>.36 && roll()<.19*r.depth
    const occupied=new Set()
    for (let i=0;i<cols;i++) for (let j=0;j<rows;j++) {
      const p=bay(i,j)
      if (roll()>.035+r.depth*.12) lamps.push({...p,y:r.height-.08,axis:cols>=rows?'x':'z',
        tint:kind==='red'?'red':'fluorescent'})
      if (pool || slope || reserved.has(r.id)) continue
      const required=i+j===0 && guaranteed.get(r.id)
      if (!required && (kind==='chamber' || (kind==='gallery' && cols>=3 && rows>=3))) {
        if (i%2===1 && j%2===1 && (p.x!==world.start.x || p.z!==world.start.z))
          obstacles.push({...point(p.x-1.6,p.z-1.6),kind:kind==='chamber'?'cross':'column',w:1.34,d:1.34,h:r.height})
        continue
      }
      if (kind==='pool' || occupied.has(i+','+j)) continue
      // Repeated furniture has a common orientation within a classroom.
      const sx=kind==='classroom' ? -1 : pick([-1,1])
      const sz=kind==='classroom' ? -1 : pick([-1,1])
      const anomaly=stretched && !i && !j && !required
      if (!required && !anomaly && roll()<.048+r.depth**2*.17) {
        const width=+(roll()*.45+.5+r.depth*.3).toFixed(2)
        const o={...point(p.x+sx,p.z+sz),kind:'column',w:width,d:width,h:r.height}
        obstacles.push(o)
        if (r.depth>.4) anomalies.push({...o,kind:'extraColumn',obstacle:obstacles.length-1})
        continue
      }
      if (!required && !anomaly && roll()>density[kind]) continue
      let name=required || (anomaly?['chair','gearCase','camera','rations','cylinder'][r.id%5]:pick(tables[kind]))
      if (sizes[name][0]>1.4 && (i%2 || i===cols-1)) name=['cabinet','table','gearCase','rations','chair'][Math.abs(r.id+i+2*j)%5]
      const scale=anomaly ? +Math.min(1.15+.97*r.depth,1.34/sizes[name][0],(r.height-.22)/sizes[name][2]).toFixed(2) : 1
      const [w,d,h]=sizes[name].map(v=>+(v*scale).toFixed(3))
      // Long pieces sit between two aisles on alternating bays.
      const long=w>1.4
      if (long) occupied.add((i+1)+','+j)
      const pos=point(p.x+(long ? 1.79:sx),p.z+sz)
      const category=name==='rations'?'food':['gearCase','camera','cylinder','speaker'].includes(name)?'equipment':'furniture'
      const item={...pos,kind:name,category,w,d,h,scale}
      if (category==='furniture') item.salvage=name==='block'?['plastic']:['wood','metal']
      items.push(item)
      if (anomaly) anomalies.push({...pos,kind:'wrongScale',item:items.length-1,scale})
    }
  }
  const used=new Set()
  for (const [index,w] of walls.entries()) {
    const r=rooms[w.a]
    if (reserved.has(w.a) || r.depth<.25 || w.length<2.5 || used.has(w.a) || roll()>.13*r.depth) continue
    used.add(w.a)
    anomalies.push({kind:'blindDoor',room:w.a,wall:index,x:w.x,z:w.z,axis:w.axis})
  }
}
