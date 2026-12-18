// Keep the complete opening clear on both sides of its centreline.
// Tangential clearance covers the jamb, normal clearance reserves a landing.
export function inDoorway(doors,object){
  const {x,z,w,d}=object
  return doors.some(p=>{
    const half=p.width/2+.06
    return Math.abs(x-p.x)<w/2+(p.axis==='x'?half:1.04) &&
      Math.abs(z-p.z)<d/2+(p.axis==='z'?half:1.04)
  })
}

export function overlaps(a,b,gap=0){
  return Math.abs(a.x-b.x)<(a.w+b.w)/2+gap && Math.abs(a.z-b.z)<(a.d+b.d)/2+gap
}

export const blindDoor={height:2.17,width:1.17,reach:.70}

// Run last so the door panel, knob and mat are checked against both prop
// passes. The exclusion rectangle extends from the wall into the room.
export function addBlindDoors(world,{doors,reserved,slopes},rng){
  const {rooms,areas,walls,items,obstacles,lamps,anomalies}=world
  const occupied=rooms.map(()=>[])
  for(const o of [...items,...obstacles])occupied[o.room].push(o)
  for(const l of lamps)if(l.mount && l.y-.06<blindDoor.height+.06){
    occupied[l.room].push({...l,w:l.axis==='x'?1.36:.41,d:l.axis==='z'?1.36:.41})
  }
  const used=new Set()
  for(const [index,w] of walls.entries()){
    if(w.length<2.5)continue
    const sides=w.b===null?[w.a]:rng.shuffle([w.a,w.b])
    for(const id of sides){
      const r=rooms[id]
      if(reserved.has(id) || slopes.has(id) || used.has(id) || areas[r.area].kind==='pool' ||
         r.height<blindDoor.height+.03 || w.height<blindDoor.height+.03 || r.depth<.25 ||
         rng.roll()>.095*r.depth)continue
      const horizontal=w.axis==='x'
      const sign=horizontal?(w.z===r.z?1:-1):(w.x===r.x?1:-1)
      const half=blindDoor.reach/2
      const footprint={
        x:w.x+(horizontal?0:sign*half),z:w.z+(horizontal?sign*half:0),
        w:horizontal?blindDoor.width:blindDoor.reach,
        d:horizontal?blindDoor.reach:blindDoor.width
      }
      if(inDoorway(doors[id],footprint) || occupied[id].some(o=>overlaps(footprint,o,.09)))continue
      anomalies.push({kind:'blindDoor',room:id,wall:index,x:w.x,z:w.z,axis:w.axis,
        height:blindDoor.height,footprint})
      used.add(id)
      break
    }
  }
}
