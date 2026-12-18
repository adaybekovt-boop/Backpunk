// Pick frames from real generated room and object coordinates.
export function views(world){
  const result={}
  const items=world.rooms.map(()=>[])
  for(const o of world.items)items[o.room].push(o)
  const kinds=r=>world.areas[r.area].kind
  const roomOf=(k,score)=>world.rooms.filter(r=>kinds(r)===k).sort((a,b)=>score(b,items[b.id])-score(a,items[a.id]))[0]
  for(const k of ['residence','classroom','household','red','pool','gallery','showroom','chamber','playroom']){
    const r=roomOf(k,(r,list)=>new Set(list.map(i=>i.kind)).size*8+list.length+(k==='pool'?Math.min(r.w,r.d):0)
      +list.filter(i=>['kitchen','board','lounge','landscape'].includes(i.kind) && i.turn===0).length*30)
    result[k]=[r.x+r.w/2,r.z+r.d/2,Math.min(17,Math.max(8,r.w*.89,r.d*.83)),.92,.49]
  }
  result.chamber=[world.start.x,world.start.z-4,19,1.11,.32]
  for(const k of ['residence','classroom','household','red']) {
    result[k][1]-=1.1
    result[k][2]*=1.08
  }
  const basin=world.obstacles.filter(i=>i.kind==='basin').sort((a,b)=>b.w*b.d-a.w*a.d)[0]
  if(basin)result.pool=[basin.x-basin.w/2+2.5,basin.z-basin.d/2+1.6,10.4,.91,.52]
  const lit=world.lamps.filter(l=>l.turn===1)
  const r=roomOf('common',(r,list)=> (r.w===4 && r.d>=12?15:0)+
    (list.some(o=>o.kind==='chair' && lit.some(l=>l.room===r.id && Math.hypot(l.x-o.x,l.z-o.z)<1.2))?19:0)+
    (list.some(o=>o.kind==='chair') && list.some(o=>o.kind==='gearCase')?30:0)+list.length)
  const p=items[r.id].find(i=>i.kind==='chair')||items[r.id].find(i=>i.kind==='gearCase')||{x:r.x+r.w/2,z:r.z+r.d/2}
  result.yellow=[r.x+r.w/2-.42,p.z-1.21,6.5,1.047,.53]
  const a=world.anomalies.filter(a=>a.kind==='wrongScale' && kinds(world.rooms[a.room])==='common')
    .sort((a,b)=>items[b.room].length-items[a.room].length || b.scale-a.scale)[0]
  if(a)result.detail=[a.x,a.z,9.7,.88,.43]
  const slope=world.anomalies.find(a=>a.kind==='slope'&&kinds(world.rooms[a.room])==='common')
  if(slope) result.slope=[slope.x,slope.z,11,.9,.6]
  const outpost=world.bases.find(b=>items[b.room].length>=3) || world.bases[0]
  result.outpost=[outpost.x,outpost.z,11,.94,.53]
  return result
}
