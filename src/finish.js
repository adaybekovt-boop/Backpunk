import * as THREE from 'three'
import {layer} from './render/textures.js'

// Floor and wall finish per district, as texture-array layers.
export const finishes={
  common:['carpet','wallpaper'], chamber:['carpet','wallpaper'], showroom:['carpet','wallpaper'],
  household:['checker','oldpaper'], residence:['woodfloor','oldpaper'],
  classroom:['linoleum','plaster'], gallery:['stone','plaster'], playroom:['carpet','plaster'],
  pool:['pooltile','pooltile'], red:['concrete','redplaster'], speaker:['carpet','plaster'],
}
const code=name=>layer[name]*20+10

// Bake a compact floor plan once. R=contact shade, G=wall finish, B=floor finish.
// One lookup per fragment keeps cost independent of how many objects are visible.
export function floorPlan(world){
  const x0=Math.min(...world.rooms.map(r=>r.x))-4
  const z0=Math.min(...world.rooms.map(r=>r.z))-4
  const w=Math.max(...world.rooms.map(r=>r.x+r.w))-x0+4
  const d=Math.max(...world.rooms.map(r=>r.z+r.d))-z0+4
  const k=Math.max(2,Math.min(8,Math.floor(3072/Math.max(w,d))))
  const width=w*k,height=d*k
  const data=new Uint8Array(width*height*4)
  for(const r of world.rooms){
    const [floor,wall]=finishes[world.areas[r.area].kind]||finishes.common
    for(let j=0;j<r.d*k;j++){
      let p=4*((j+(r.z-z0)*k)*width+(r.x-x0)*k)
      for(let i=0;i<r.w*k;i++,p+=4){data[p+1]=code(wall);data[p+2]=code(floor);data[p+3]=255}
    }
  }
  function stamp(x,z,a,b,reach,strength){
    const fx=(x-x0)*k-.5,fz=(z-z0)*k-.5
    const rx=(a/2+reach)*k,rz=(b/2+reach)*k
    for(let j=Math.ceil(fz-rz);j<=fz+rz;j++){
      if(j<0||j>=height)continue
      const dz=Math.max(0,Math.abs(j-fz)/k-b/2)
      for(let i=Math.ceil(fx-rx);i<=fx+rx;i++){
        if(i<0||i>=width)continue
        const dx=Math.max(0,Math.abs(i-fx)/k-a/2)
        const t=Math.max(0,1-Math.sqrt(dx*dx+dz*dz)/reach)
        const p=4*(j*width+i)
        data[p]=Math.max(data[p],t*t*t*strength)
      }
    }
  }
  for(const v of world.walls) stamp(v.x,v.z,v.axis==='x'?v.length:.3,v.axis==='z'?v.length:.3,.9,170)
  for(const v of world.obstacles) if(v.kind!=='basin')stamp(v.x,v.z,v.w,v.d,.7,170)
  for(const v of world.items) stamp(v.x+.04,v.z+.05,v.w*.92,v.d*.92,.45,200)
  const map=new THREE.DataTexture(data,width,height)
  map.magFilter=THREE.LinearFilter
  map.minFilter=THREE.LinearFilter
  map.needsUpdate=true
  return {map,frame:new THREE.Vector4(x0,z0,w,d)}
}
