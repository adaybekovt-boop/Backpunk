// The three craftable base structures, built from parts authored in Blender (scripts/blender/props.py)
// and CC0 Poly Haven props. Same contract as the placeholder in src/game/assets.js:
//
//   await loadStructures()                       // once, loadVisuals() does it
//   const s=createStructure('wall'|'house'|'jammer')
//   scene.add(s.root); s.setProgress(progress 0..1, built, time in absolute seconds)
//
// While building, the parts drop into place one stage after another on top of a frame that is there
// from the start. Once built the parts are merged into one mesh per material.
// Fronts face +Z (toward the game camera); the shelter is open on that side.
import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {loadModels,modelSource} from './items.js'
import {lit} from '../render/lighting.js'

// extras: [stage, model id, [x,y,z], [rx,ry,rz], scale] placed with the model's base centre at x,y,z.
const DEF={
  wall:{glb:'barricade',extras:[
    [3,'cement_bag',[-.58,0,.5],[0,1.45,0],1],
    [3,'cement_bag',[.2,0,.52],[0,1.75,0],1],
    [4,'cement_bag',[-.2,.17,.5],[.05,1.5,0],1],
    [4,'old_tyre',[1.0,0,.34],[-.3,.35,0],1],
    [4,'Barrel_01',[-.98,0,-.42],[0,.6,0],.86],
  ]},
  house:{glb:'shelter',extras:[
    [3,'wooden_crate_02',[.42,0,.4],[0,.22,0],.62],
    [3,'wooden_lantern_01',[.52,.31,.4],[0,.5,0],.8],
    [3,'metal_jerrycan_green',[-.62,0,.42],[0,.7,0],1],
  ]},
  jammer:{glb:'jammer',extras:[
    [3,'Megaphone_01',[-.08,1.5,-.24],[0,-Math.PI/2,0],1.25],
  ]},
}
export const STRUCTURES=Object.keys(DEF)

export function loadStructures(){
  const ids=new Set()
  for(const d of Object.values(DEF)){ids.add(d.glb);for(const e of d.extras)ids.add(e[1])}
  return loadModels([...ids])
}

// Status light and lantern flame: one "off" and one "on" material each, shared by every structure.
const glow=(color,on)=>lit(new THREE.MeshStandardMaterial({color:on?color:'#2a0d08',emissive:color,emissiveIntensity:on?1:.04,roughness:.4,vertexColors:false}),{key:'glow'})
let status,flame
const flameGeometry=new THREE.SphereGeometry(.035,10,8).scale(1,1.5,1)

const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e3=new THREE.Euler()
// Stages for one kind: [{pivot, meshes:[{geometry,material,matrix,glow}]}], matrices in the structure's frame.
const stageCache=new Map()
function stagesFor(kind){
  if(stageCache.has(kind))return stageCache.get(kind)
  status??={off:glow('#ff4a22',false),on:glow('#ff4a22',true)}
  flame??={off:glow('#ffb25a',false),on:glow('#ffb25a',true)}
  const def=DEF[kind],src=modelSource(def.glb)
  if(!src)throw Error('loadStructures() has not finished')
  const byStage=new Map()
  const put=(stage,mesh)=>{if(!byStage.has(stage))byStage.set(stage,[]);byStage.get(stage).push(mesh)}
  for(const m of src.meshes){
    const stage=parseInt(m.node)||0
    const isStatus=m.material.name==='emissive:status'
    put(stage,{geometry:m.geometry,material:m.material,matrix:m.matrix,glow:isStatus?status:null})
  }
  for(const [stage,id,pos,rot,scale] of def.extras){
    const part=modelSource(id)
    const c=part.box.getCenter(new THREE.Vector3())
    const fit=new THREE.Matrix4().compose(new THREE.Vector3(...pos),q.setFromEuler(e3.set(...rot)),new THREE.Vector3(scale,scale,scale))
      .multiply(m4.makeTranslation(-c.x,-part.box.min.y,-c.z))
    for(const m of part.meshes)put(stage,{geometry:m.geometry,material:m.material,matrix:fit.clone().multiply(m.matrix),glow:null})
    if(id==='wooden_lantern_01'){
      const size=part.box.getSize(new THREE.Vector3())
      put(stage,{geometry:flameGeometry,material:flame.off,matrix:new THREE.Matrix4().makeTranslation(pos[0],pos[1]+size.y*scale*.42,pos[2]),glow:flame})
    }
  }
  const stages=[...byStage.keys()].sort((a,b)=>a-b).map(k=>{
    const meshes=byStage.get(k),box=new THREE.Box3()
    for(const m of meshes){
      m.geometry.boundingBox??m.geometry.computeBoundingBox()
      box.union(m.geometry.boundingBox.clone().applyMatrix4(m.matrix))
    }
    const pivot=box.getCenter(new THREE.Vector3())
    pivot.y=box.min.y
    return {pivot,meshes}
  })
  stageCache.set(kind,stages)
  return stages
}

// One geometry per material for the finished structure, shared by every instance of the kind.
const mergedCache=new Map()
function mergedFor(kind){
  if(mergedCache.has(kind))return mergedCache.get(kind)
  const groups=new Map()
  for(const s of stagesFor(kind))for(const m of s.meshes){
    const material=m.glow?m.glow.on:m.material
    if(!groups.has(material))groups.set(material,[])
    groups.get(material).push(m)
  }
  const out=[]
  for(const [material,list] of groups){
    const names=['position','normal','uv','color'].filter(n=>list.every(m=>m.geometry.getAttribute(n)))
    const geos=list.map(m=>{
      const g=new THREE.BufferGeometry()
      for(const n of names)g.setAttribute(n,m.geometry.getAttribute(n).clone())
      if(m.geometry.index)g.setIndex(m.geometry.index.clone())
      g.applyMatrix4(m.matrix)
      return g.index?g.toNonIndexed():g
    })
    let geometry=null
    try{geometry=mergeGeometries(geos)}catch{}
    if(geometry)out.push({geometry,material})
    else for(const [i,g] of geos.entries())out.push({geometry:g,material})
  }
  mergedCache.set(kind,out)
  return out
}

const ringGeometry=new THREE.RingGeometry(.92,1,40).rotateX(-Math.PI/2)
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t)

export function createStructure(kind){
  if(!DEF[kind])throw Error('Unknown structure kind '+kind)
  const root=new THREE.Group()
  root.name=kind
  const stages=stagesFor(kind)
  const building=new THREE.Group()
  root.add(building)
  const holders=stages.map(s=>{
    const holder=new THREE.Group()
    holder.position.copy(s.pivot)
    const back=new THREE.Matrix4().makeTranslation(-s.pivot.x,-s.pivot.y,-s.pivot.z)
    for(const m of s.meshes){
      const mesh=new THREE.Mesh(m.geometry,m.glow?m.glow.off:m.material)
      mesh.matrixAutoUpdate=false
      mesh.matrix.copy(back).multiply(m.matrix)
      holder.add(mesh)
    }
    building.add(holder)
    return holder
  })
  let finished=null

  // Footprint marker while the structure is going up, the placeholder's cue kept in a quieter tone.
  const size=new THREE.Box3().setFromObject(building).getSize(new THREE.Vector3())
  const site=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({color:'#ffe08a',transparent:true,opacity:.55,depthWrite:false}))
  site.scale.set(size.x*.56,1,Math.max(size.z*.56,.5))
  site.position.y=.03
  site.renderOrder=2
  root.add(site)

  // The jammer's reach, pulsing outward once it runs.
  let pulse=null
  if(kind==='jammer'){
    pulse=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({color:'#ff8a5c',transparent:true,opacity:.3,depthWrite:false}))
    pulse.position.y=.04
    pulse.renderOrder=2
    pulse.visible=false
    root.add(pulse)
  }

  let shown=-1
  function setProgress(progress,built,time=0){
    const p=built?1:THREE.MathUtils.clamp(progress,0,1)
    site.visible=!built
    if(!built)site.material.opacity=.4+.18*Math.sin(time*4)
    if(built){
      if(!finished){
        finished=new THREE.Group()
        for(const g of mergedFor(kind))finished.add(new THREE.Mesh(g.geometry,g.material))
        root.add(finished)
      }
      finished.visible=true
      building.visible=false
      // Shared "on" materials: a slow double blink for the status light, a soft flicker for the lantern.
      const beat=(time*.8)%1
      status.on.emissiveIntensity=.25+2.6*(Math.exp(-beat*9)+.7*Math.exp(-Math.abs(beat-.22)*14))
      flame.on.emissiveIntensity=1.5+.35*Math.sin(time*9.1)+.25*Math.sin(time*23.7)
      if(pulse){
        const k=(time*.7)%1
        pulse.visible=true
        pulse.scale.setScalar(1.2+k*5.5)
        pulse.material.opacity=(1-k)*.3
      }
      return
    }
    if(finished)finished.visible=false
    if(pulse)pulse.visible=false
    building.visible=true
    if(p===shown)return
    shown=p
    const n=holders.length
    holders.forEach((h,i)=>{
      // The frame (stage 0) is mostly up from the first moment; later stages follow in order.
      const start=i===0?-.12:i/n*.9,t=smooth((p-start)/(i===0?.3:.9/n+.1))
      h.visible=t>0
      h.position.y=stages[i].pivot.y+(1-t)*(i===0?.0:.55)
      const s=i===0?.55+.45*t:.8+.2*t
      h.scale.set(1,i===0?s:1,1).multiplyScalar(i===0?1:s)
    })
  }
  setProgress(0,false,0)
  return {root,setProgress}
}
