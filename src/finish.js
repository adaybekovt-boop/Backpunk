import * as THREE from 'three'

// Bake a compact floor plan once. R=contact shade, G=light footprint, B=finish.
// One lookup per fragment keeps cost independent of how many lamps are visible.
export function floorPlan(world){
  const x0=Math.min(...world.rooms.map(r=>r.x))-4
  const z0=Math.min(...world.rooms.map(r=>r.z))-4
  const w=Math.max(...world.rooms.map(r=>r.x+r.w))-x0+4
  const d=Math.max(...world.rooms.map(r=>r.z+r.d))-z0+4
  const k=Math.min(8,Math.floor(4000/Math.max(w,d)))
  const width=w*k,height=d*k
  const data=new Uint8Array(width*height*4)
  for(const r of world.rooms){
    const type=world.areas[r.area].kind
    const finish=type==='household'?69:type==='pool'?160:['residence','red'].includes(type)?240:0
    for(let j=0;j<r.d*k;j++){
      let p=4*((j+(r.z-z0)*k)*width+(r.x-x0)*k)
      for(let i=0;i<r.w*k;i++,p+=4) data[p+2]=finish
    }
  }
  function stamp(x,z,a,b,reach,strength,channel){
    const fx=(x-x0)*k-.5,fz=(z-z0)*k-.5
    const rx=(a/2+reach)*k,rz=(b/2+reach)*k
    for(let j=Math.ceil(fz-rz);j<=fz+rz;j++){
      const dz=Math.max(0,Math.abs(j-fz)/k-b/2)
      for(let i=Math.ceil(fx-rx);i<=fx+rx;i++){
        const dx=Math.max(0,Math.abs(i-fx)/k-a/2)
        const t=Math.max(0,1-Math.sqrt(dx*dx+dz*dz)/reach)
        const p=4*(j*width+i)+channel
        const v=channel!==0 ? t*t*(3-2*t) : t*t*t
        data[p]=Math.max(data[p],v*strength)
      }
    }
  }
  for(const l of world.lamps){
    const a=l.axis==='x'?1:0,b=1-a
    stamp(l.x,l.z,a,b,3.9,l.mount?194:250,1)
    if(l.mount)stamp(l.x,l.z,a,b,2.25,249,3)
  }
  for(const v of world.walls) stamp(v.x,v.z,v.axis==='x'?v.length:.3,v.axis==='z'?v.length:.3,1.45,215,0)
  for(const v of world.obstacles) stamp(v.x,v.z,v.w,v.d,.94,196,0)
  for(const v of world.items) stamp(v.x+.05,v.z+.06,v.w*.91,v.d*.91,.57,175,0)
  const map=new THREE.DataTexture(data,width,height)
  map.magFilter=map.minFilter=THREE.LinearFilter
  map.needsUpdate=true
  return {map,frame:new THREE.Vector4(x0,z0,w,d)}
}

