import {makeItem,sizes} from './catalog.js'
import {inDoorway,overlaps} from './placement.js'

export function dress(world,rng,{doors,reserved,slopes,furnished}){
  const {rooms,areas,walls,bases,lamps}=world
  const kind=r=>areas[r.area].kind
  const wallsOf=rooms.map(()=>[]),fixtures=rooms.map(()=>[])
  for(const w of walls){
    wallsOf[w.a].push(w)
    if(w.b!==null)wallsOf[w.b].push(w)
  }
  const taken=rooms.map(()=>[])
  for(const o of [...world.items,...world.obstacles])taken[o.room].push(o)
  world.decor=[]
  for(const r of rooms){
    const k=kind(r),cx=r.x+r.w/2,cz=r.z+r.d/2
    function put(name,x,z,turn=0){
      const item=makeItem(name,r.id,x,z,turn)
      const {w,d,h}=item
      if(x-w/2<r.x+.165 || x+w/2>r.x+r.w-.165 || z-d/2<r.z+.165 || z+d/2>r.z+r.d-.165 ||
        h>r.height-.08 || inDoorway(doors[r.id],item) || taken[r.id].some(o=>overlaps(item,o,.09)))return false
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
      const [a,b]=sizes[name]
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
        if(fixtures[r.id].some(l=>Math.abs(l.x-x)<3.25 && Math.abs(l.z-z)<3.25))continue
        fixtures[r.id].push({room:r.id,wall:w.id,x,z,turn,y:Math.min(r.height-.27,w.height-.27,2.66),axis:w.axis,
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
        // An island fits even when openings divide all four walls.
        if(!against('kitchen'))put('kitchen',cx,cz-1.85)
        against('fridge',1);against('shelf',3);put('dining',cx,cz+.51)
        against('rations',0);break
      case 'showroom':
        for(let x=r.x+3;x<r.x+r.w-1.9;x+=5.4)
          for(let z=r.z+2.5;z<r.z+r.d-1.6;z+=4.6){
            const variant=Math.abs(Math.floor(x*11+z*7))%5
            if(variant!==3 || (x===r.x+3 && z===r.z+2.5))put('lounge',x,z,variant===2?2:0)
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
        if(k==='speaker')put('speaker',cx-1.55,cz+.5)
        against('television',3);against('rack',0);against('speaker',1);against('chair',2)
        break
      case 'playroom':
        against('shelf');against('lounge',1)
        for(let j=0;j<7;j++)put('block',cx+rng.int(-2,2),cz+rng.int(-2,2))
        if(!taken[r.id].some(o=>o.kind==='block'))put('block',cx,cz)
    }
  }
  // A clipped corner fits wholly inside its bounding box, away from
  // central aisles, doorway reveals and furniture.
  for(const r of rooms){
    if(kind(r)!=='common' || reserved.has(r.id) || slopes.has(r.id) || rng.roll()>.44)continue
    const turn=rng.int(0,3),w=1.13
    const x=r.x+([0,3].includes(turn)?r.w-.76:.76)
    const z=r.z+([0,1].includes(turn)?.76:r.d-.76)
    if(inDoorway(doors[r.id],{x,z,w,d:w}))continue
    if(taken[r.id].some(o=>Math.abs(o.x-x)<o.w/2+.7 && Math.abs(o.z-z)<o.d/2+.7))continue
    world.obstacles.push({kind:'chamfer',room:r.id,x,z,w,d:w,h:r.height,turn})
  }
  // Cull fixtures intersecting tall furniture on this side of the wall only.
  for(const [room,list] of fixtures.entries()){
    fixtures[room]=list.filter(l=>!taken[room].some(o=>o.h>=l.y-.1 &&
      overlaps(o,{x:l.x,z:l.z,w:l.axis==='x'?1.36:.41,d:l.axis==='z'?1.36:.41})))
  }
  world.lamps=lamps.filter(l=>!fixtures[l.room].some(f=>Math.hypot(f.x-l.x,f.z-l.z)<2.9))
  world.lamps.push(...fixtures.flat())
}
