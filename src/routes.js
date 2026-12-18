const openKinds=new Set(['chamber','common','gallery','pool'])

export function passagePolicy(a,b) {
  // The more enclosed district determines a shared threshold's width.
  const common=Number(a==='common')+Number(b==='common')
  return {wide:openKinds.has(a) && openKinds.has(b),loopChance:.2+.085*common}
}

// Distances are measured via room centres and passage midpoints. Compute a
// provisional field for selecting optional crawls, then the final walking field.
export function walkDistances(rooms,passages,start){
  const links=rooms.map(()=>[])
  const cost=(r,p)=>Math.abs(r.x+r.w/2-p.x)+Math.abs(r.z+r.d/2-p.z)
  for(const p of passages){
    if(p.kind==='crawl')continue
    const length=cost(rooms[p.a],p)+cost(rooms[p.b],p)
    links[p.a].push([p.b,length])
    links[p.b].push([p.a,length])
  }
  const distance=rooms.map(()=>Infinity)
  distance[start]=0
  const queue=[start]
  for(const id of queue)for(const [next,length] of links[id]){
    const candidate=distance[id]+length
    if(candidate>=distance[next])continue
    distance[next]=candidate
    queue.push(next)
  }
  const far=Math.max(...distance)
  if(!Number.isFinite(far))throw Error('Disconnected footprint')
  for(const r of rooms){
    r.distance=distance[r.id]
    r.depth=+(r.distance/far).toFixed(4)
  }
}

export function sharedHeight(rooms,a,b){
  return Math.max(rooms[a].height,b===null?0:rooms[b].height)
}
