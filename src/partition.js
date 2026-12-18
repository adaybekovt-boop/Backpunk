// Sizes are in four-metre bays. Each district is scanned in its own seeded
// orientation. A one-bay fringe can never consume the interior before packing.
export const roomSizes={
  residence:[2,2], household:[3,2], classroom:[3,3], playroom:[4,3],
  pool:[6,5], red:[4,3], gallery:[5,6], showroom:[5,4], speaker:[3,4]
}

export function partition(cells,areas,rng) {
  const groups=areas.map(()=>[])
  for (const cell of cells.values()) groups[cell.area].push(cell)
  const rooms=[]
  for (const area of areas) {
    const group=groups[area.id]
    const swap=rng.roll()<.5
    const u=swap?'z':'x',v=swap?'x':'z'
    const x0=Math.min(...group.map(c=>c[u])),z0=Math.min(...group.map(c=>c[v]))
    const cols=Math.max(...group.map(c=>c[u]))-x0+1
    const rows=Math.max(...group.map(c=>c[v]))-z0+1
    const grid=Array.from({length:rows},()=>Array(cols))
    for(const c of group) grid[c[v]-z0][c[u]-x0]=c
    const free=(x,z)=>grid[z]?.[x]?.room===-1

    function occupy(x,z,w,d) {
      const id=rooms.length
      for(let j=z;j<z+d;j++)for(let i=x;i<x+w;i++)grid[j][i].room=id
      const [left,top,width,depth]=swap?[z0+z,x0+x,d,w]:[x0+x,z0+z,w,d]
      rooms.push({id,area:area.id,x:left*4,z:top*4,w:width*4,d:depth*4})
      return id
    }
    if(area.kind==='chamber'){
      occupy(0,0,cols,rows)
      continue
    }
    if(area.kind!=='common'){
      const [maxW,maxD]=roomSizes[area.kind]
      const sizes=[]
      for(let w=2;w<=maxW;w++)for(let d=2;d<=maxD;d++)sizes.push([w,d])
      sizes.sort(([a,b],[c,d])=>c*d-a*b)
      // Largest rectangles go first. Smaller templates reclaim concavities.
      for(const [w,d] of sizes){
        for(let z=0;z<=rows-d;z++)for(let x=0;x<=cols-w;x++){
          if(!free(x,z) || !free(x+w-1,z+d-1))continue
          let fits=true
          for(let j=z;j<z+d && fits;j++) for(let i=x;i<x+w;i++){
            if(!free(i,j)){fits=false; break}
          }
          if(!fits)continue
          const id=occupy(x,z,w,d)
          area.mainRoom??=id
        }
      }
      if(area.mainRoom===undefined)throw Error('Missing district core: '+area.kind)
    }
    // Pack the remaining fringe along its longest free run. In the common
    // areas alternate long passages with wider chambers and intersections.
    for(let z=0;z<rows;z++)for(let x=0;x<cols;x++){
      if(!free(x,z))continue
      const limit=rng.int(3,7)
      let w=1,d=1
      while(w<limit && free(x+w,z))w++
      while(d<limit && free(x,z+d))d++
      if(area.kind==='common' && w>1 && d>1){
        // Do not propagate the previous corridor's long axis all the way
        // across a district. Choose a fresh direction at every junction.
        const shape=rng.roll()
        if(shape<.25){occupy(x,z,w,1);continue}
        if(shape<.5){occupy(x,z,1,d);continue}
        w=Math.min(w,rng.int(2,4))
        d=Math.min(d,rng.int(2,4))
        for(let j=1;j<d;j++){
          let n=1
          while(n<w && free(x+n,z+j))n++
          if(n<2){d=j; break}
          w=n
        }
      } else if(w>d || (w===d && rng.roll()<.5)) d=1
      else w=1
      occupy(x,z,w,d)
    }
  }
  return rooms
}
