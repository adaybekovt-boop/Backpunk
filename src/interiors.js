// Furniture footprints include any seats tucked against the piece. The
// outer metre of a furnished room connects all entrances to the side aisles.
const size={
  lounge:[2.36,.98,1.05],armchair:[1,.94,1.04],coffee:[1.35,.68,.49],
  television:[1.35,.65,1.53],shelf:[1.24,.45,2.04],locker:[1,.51,1.91],
  kitchen:[3.36,.72,2.1],fridge:[.83,.8,1.87],dining:[2.55,2.35,1.04],
  pupil:[1.09,1.12,.88],teacher:[1.9,.86,.86],board:[3.65,.14,2.04],
  landscape:[1.75,.11,2.13],plinth:[1.18,1.18,1.12],bench:[1.84,.53,.55],
  bunk:[2.1,.94,2],rack:[1.77,.55,2.06],tripod:[1.02,1,1.68],
  gearCase:[.89,.58,.49],chair:[.55,.58,.93],rations:[.45,.32,.32],
  bed:[2.11,1.42,.8],block:[.7,.7,.7],speaker:[.56,.56,1.27]
}
const themed=['residence','household','showroom','classroom','gallery','playroom','red','speaker']
export function dress(world,rng){
  const {rooms,areas,items,walls,passages,obstacles,anomalies,bases,survivors,lamps}=world
  const kind=r=>areas[r.area].kind
  const reserved=new Set([...bases,...survivors].map(x=>x.room))
  const slopes=new Set(anomalies.filter(x=>x.kind==='slope').map(x=>x.room))
  const wallsOf=rooms.map(()=>[]), doors=rooms.map(()=>[])
  for(const w of walls){
    wallsOf[w.a].push(w)
    if(w.b!==null) wallsOf[w.b].push(w)
  }
  for(const p of passages){
    doors[p.a].push(p); doors[p.b].push(p)
    const h=Math.min(rooms[p.a].height,rooms[p.b].height)
    if(p.kind!=='crawl' && p.width<=2.4 && h>2.28) p.clearance=Math.min(2.25,h-.18)
  }
  const furnished=new Set(rooms.filter(r=>themed.includes(kind(r)) && r.w>=8 && r.d>=8 &&
    !reserved.has(r.id) && !slopes.has(r.id)).map(r=>r.id))
  // The rooms on the nearest and farthest supply routes keep their caches.
  for(const r of rooms) if(r.depth>.94 || r.distance<40) furnished.delete(r.id)
  const originalItems=items.slice(), originalObstacles=obstacles.slice()
  world.items=items.filter(i=>!furnished.has(i.room))
  world.obstacles=obstacles.filter(o=>!furnished.has(o.room))
  world.anomalies=anomalies.filter(a=>!furnished.has(a.room))
  for(const a of world.anomalies){
    if(a.item!==undefined)a.item=world.items.indexOf(originalItems[a.item])
    if(a.obstacle!==undefined)a.obstacle=world.obstacles.indexOf(originalObstacles[a.obstacle])
  }
  const taken=rooms.map(()=>[])
  for(const obj of [...world.items,...world.obstacles]) taken[obj.room].push(obj)
  for(const a of world.anomalies)if(a.kind==='blindDoor')taken[a.room].push({...a,w:1.18,d:1.18})
  const fixtures=[]
  world.decor=[]
  for(const r of rooms){
    const k=kind(r),cx=r.x+r.w/2,cz=r.z+r.d/2
    const nearDoor=(x,z,w,d)=>doors[r.id].some(p=>Math.abs(x-p.x)<w/2+(p.axis==='x'?.57:1.04)
      && Math.abs(z-p.z)<d/2+(p.axis==='z'?.57:1.04))
    function put(name,x,z,turn=0){
      const [a,b,h]=size[name],w=turn%2?b:a,d=turn%2?a:b
      if(x-w/2<r.x+.165 || x+w/2>r.x+r.w-.165 || z-d/2<r.z+.165 || z+d/2>r.z+r.d-.165 ||
        h>r.height-.08 || nearDoor(x,z,w,d) || taken[r.id].some(o=>Math.abs(x-o.x)<(w+o.w)/2+.09 && Math.abs(z-o.z)<(d+o.d)/2+.09)) return false
      const category=name==='rations'?'food':['gearCase','tripod','speaker','television','fridge'].includes(name)?'equipment':'furniture'
      const item={room:r.id,x,z,w,d,h,kind:name,category,turn,scale:1}
      if(category==='furniture')item.salvage=['wood','metal']
      world.items.push(item)
      taken[r.id].push(item)
      return true
    }
    const surfaces=wallsOf[r.id].filter(w=>w.length>=1.65).sort((a,b)=>b.length-a.length)
    function side(w){
      return w.axis==='x' ? (w.z===r.z ? 0:2) : (w.x===r.x?1:3)
    }
    function along(w,t,inset){
      const dir=side(w)
      return [w.x+[t,inset,-t,-inset][dir],w.z+[inset,-t,-inset,t][dir],dir]
    }
    function against(name,prefer=0,offset=0){
      const [a,b]=size[name]
      for(const s of [prefer,(prefer+1)%4,(prefer+3)%4,(prefer+2)%4])
        for(const w of surfaces) if(side(w)===s && w.length>a+.45)
          for(const t of [offset,0,(w.length-a)/2-.3,(a-w.length)/2+.3])
            if(Math.abs(t)+a/2<=w.length/2-.18 && put(name,...along(w,t,.22+b/2))) return true
    }
    // Wall-mounted fluorescents are placed on solid stretches only.
    for(const w of surfaces){
      if(w.length<2.6) continue
      const count=Math.max(1,Math.round(w.length/6.6))
      for(let i=0;i<count;i++){
        const [x,z,turn]=along(w,(i+.5-count/2)*w.length/count,.35)
        if(fixtures.some(l=>Math.abs(l.x-x)<3.25 && Math.abs(l.z-z)<3.25))continue
        fixtures.push({room:r.id,x,z,turn,y:Math.min(r.height-.27,2.66),axis:w.axis,
          mount:'wall',tint:k==='red'?'red':k==='pool'?'cool':'warm'})
      }
    }
    if(slopes.has(r.id))continue
    if(reserved.has(r.id)){
      if(bases.some(b=>b.room===r.id)){
        against('bunk',1);against('rack',0);against('gearCase',3)
      }
      continue
    }
    if(k==='pool' && r.w>=8 && r.d>=8){
      against('bench');against('locker',1)
      continue
    }
    if(k==='chamber'){
      against('locker');against('lounge',1);against('rack',2);against('gearCase',3)
      continue
    }
    if(!furnished.has(r.id)){
      if(k==='common' && rng.roll()<.16){
        const w=surfaces.find(w=>w.length>4.6 && side(w)<2)
        if(w){
          const ok=put('gearCase',...along(w,-.56,.63))
          if(ok)put('chair',...along(w,.56,.63))
        }
      }
      if(k==='residence' || k==='household') against(rng.pick(['shelf','locker','fridge','lounge']),1)
      continue
    }
    switch(k){
      case 'classroom': {
        against('board',0)
        against('shelf',3)
        put('teacher',cx, r.z+1.54)
        const columns=Math.max(2,Math.floor((r.w-2.5)/1.98))
        for(let j=0;r.z+3.65+1.85*j<r.z+r.d-1.25;j++)
          for(let i=0;i<columns;i++)put('pupil',cx+(i-(columns-1)/2)*1.98,r.z+3.65+1.85*j)
        break
      }
      case 'residence':
        put('lounge',cx,cz-1.35); put('armchair',cx+1.84,cz+.12,3)
        put('coffee',cx,cz+.22);against('television',1);against('shelf',0)
        against('landscape',0);against('bed',2)
        world.decor.push({room:r.id,kind:'rug',x:cx,z:cz,w:4.9,d:3.83})
        break
      case 'household':
        against('kitchen');against('fridge',1);against('shelf',3);put('dining',cx,cz+.51)
        against('rations',0);break
      case 'showroom':
        for(let x=r.x+3;x<r.x+r.w-1.9;x+=5.4)
          for(let z=r.z+2.5;z<r.z+r.d-1.6;z+=4.6){
            const variant=Math.abs(Math.floor(x*11+z*7))%5
            if(variant!==3)put('lounge',x,z,variant===2?2:0)
            if(variant!==1)put('coffee',x,z+1.25)
            if(variant!==4)put('armchair',x+1.94,z+.38,3)
          }
        against('shelf');break
      case 'gallery':
        put('plinth',cx,cz);against('landscape');against('landscape',1);against('bench',3)
        world.decor.push({room:r.id,kind:'rug',x:cx,z:cz,w:5.35,d:4.55})
        for(const dx of [-1,1])for(const dz of [-1,1]){
          const o={room:r.id,kind:'column',x:cx+dx*(r.w/2-2.1),z:cz+dz*(r.d/2-2.1),w:.76,d:.76,h:r.height}
          if(!taken[r.id].some(p=>Math.abs(p.x-o.x)<p.w/2+.58 && Math.abs(p.z-o.z)<p.d/2+.58))world.obstacles.push(o)
        }
        break
      case 'red':case 'speaker':
        put('tripod',cx,cz);put('gearCase',cx+1.32,cz+.56)
        against('television',3);against('rack',0);against('speaker',1);against('chair',2)
        break
      case 'playroom':
        against('shelf');against('lounge',1)
        for(let j=0;j<7;j++)put('block',cx+rng.int(-2,2),cz+rng.int(-2,2))
    }
  }
  // A clipped corner fits wholly inside its bounding box, away from
  // central aisles, doorway reveals and furniture.
  for(const r of rooms){
    if(kind(r)!=='common' || reserved.has(r.id) || slopes.has(r.id) || rng.roll()>.44)continue
    const turn=rng.int(0,3),w=1.13
    const x=r.x+([0,3].includes(turn)?r.w-.76:.76)
    const z=r.z+([0,1].includes(turn)?.76:r.d-.76)
    if(doors[r.id].some(p=>Math.abs(p.x-x)<2.9 && Math.abs(p.z-z)<2.9))continue
    if(taken[r.id].some(o=>Math.abs(o.x-x)<o.w/2+.7 && Math.abs(o.z-z)<o.d/2+.7))continue
    world.obstacles.push({kind:'chamfer',room:r.id,x,z,w,d:w,h:r.height,turn})
  }
  world.lamps=lamps.filter(l=>!fixtures.some(f=>f.room===l.room && Math.hypot(f.x-l.x,f.z-l.z)<2.9))
  world.lamps.push(...fixtures)
}
