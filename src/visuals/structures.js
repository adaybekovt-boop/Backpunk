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
import {claimLight} from './campfire.js'

// glb: an authored base model (optional). extras: [stage, model id, [x,y,z], [rx,ry,rz], scale] placed with the
// model's base centre at x,y,z. Ids starting with @ are small procedural parts (@pot, @led).
const P=Math.PI
const DEF={
  wall:{glb:'barricade',extras:[
    [3,'cement_bag',[-.58,0,.5],[0,1.45,0],1],
    [3,'cement_bag',[.2,0,.52],[0,1.75,0],1],
    [4,'cement_bag',[-.2,.17,.5],[.05,1.5,0],1],
    [4,'old_tyre',[1.0,0,.34],[-.3,.35,0],1],
    [4,'Barrel_01',[-.98,0,-.42],[0,.6,0],.86],
  ]},
  cratewall:{extras:[
    [0,'wooden_crate_02',[-.52,0,0],[0,P/2,0],.95],
    [0,'wooden_crate_02',[.56,0,.02],[0,P/2+.06,0],.95],
    [1,'wooden_crate_02',[0,.44,-.02],[0,P/2-.05,0],.95],
    [2,'cement_bag',[-.6,0,.46],[0,1.5,0],1],
    [2,'cement_bag',[.45,0,.48],[0,1.65,0],1],
    [3,'cement_bag',[-.05,0,.5],[0,1.6,0],1],
  ]},
  scrapwall:{extras:[
    [0,'locker',[-.5,0,0],[0,0,0],1],
    [1,'locker',[.52,0,-.02],[0,-.04,0],1],
    [2,'Barrel_01',[-.72,0,.48],[0,.4,0],.8],
    [3,'old_tyre',[.38,0,.44],[-.25,.2,0],1],
    [3,'metal_jerrycan_green',[.9,0,.5],[0,.9,0],1],
  ]},
  cot:{extras:[
    [0,'vintage_day_bed',[0,0,0],[0,0,0],.92],
    [2,'cardboard_box_01',[.75,0,.62],[0,.4,0],.9],
  ]},
  house:{glb:'shelter',extras:[
    [3,'wooden_crate_02',[.42,0,.4],[0,.22,0],.62],
    [3,'wooden_lantern_01',[.52,.31,.4],[0,.5,0],.8],
    [3,'metal_jerrycan_green',[-.62,0,.42],[0,.7,0],1],
  ]},
  bunks:{extras:[
    [0,'bunk',[0,0,0],[0,0,0],1],
    [2,'cardboard_box_01',[-1.0,0,.5],[0,.3,0],.9],
    [3,'metal_jerrycan_green',[1.05,0,.45],[0,-.6,0],1],
  ]},
  // Crate den: crates stacked into walls, a plank roof over the back, a day bed under it.
  den:{extras:[
    [0,'wooden_crate_02',[-1.0,0,-.2],[0,0,0],.95],
    [0,'wooden_crate_02',[1.0,0,-.2],[0,0,0],.95],
    [1,'vintage_day_bed',[0,0,-.42],[0,0,0],.86],
    [2,'wooden_crate_02',[-1.0,.44,-.25],[0,.06,0],.95],
    [2,'wooden_crate_02',[1.0,.44,-.22],[0,-.05,0],.95],
    [3,'board',[0,.89,-.5],[-P/2,0,.02],.62],
    [4,'cardboard_box_01',[-.55,0,.6],[0,.4,0],.9],
    [4,'wooden_lantern_01',[.62,0,.62],[0,.5,0],.9],
  ]},
  // Sofa corner: an old sofa and an armchair round a coffee table. Soft, so it lifts morale most.
  lounge:{extras:[
    [0,'Sofa_01',[-.45,0,-.5],[0,0,0],1],
    [1,'ArmChair_01',[.95,0,-.2],[0,-.7,0],.95],
    [2,'CoffeeTable_01',[-.35,0,.42],[0,0,0],.6],
    [3,'wooden_lantern_01',[-.15,.31,.42],[0,.5,0],.8],
    [3,'cardboard_box_01',[1.05,0,.65],[0,.3,0],.8],
  ]},
  // Dormitory: two bunk beds, lockers and boxes. Eight beds.
  dorm:{extras:[
    [0,'bunk',[-1.0,0,-.62],[0,0,0],.92],
    [1,'bunk',[1.0,0,-.62],[0,0,0],.92],
    [2,'locker',[-1.45,0,.72],[0,.25,0],.8],
    [2,'locker',[-.6,0,.82],[0,-.1,0],.8],
    [3,'cardboard_box_01',[.55,0,.75],[0,.3,0],.9],
    [3,'cardboard_box_01',[.62,.34,.72],[0,-.2,0],.8],
    [4,'Barrel_01',[1.45,0,.72],[0,.4,0],.75],
    [4,'wooden_lantern_01',[.6,.6,.72],[0,.5,0],.8],
  ]},
  bench:{extras:[
    [0,'metal_office_desk',[0,0,0],[0,0,0],.85],
    [1,'plastic_container',[-.42,.67,-.08],[0,.1,0],.6],
    [2,'Television_01',[.45,.67,-.12],[0,-.3,0],.55],
    [3,'Megaphone_01',[.0,.67,.12],[0,.8,0],.9],
    [3,'old_tyre',[.95,0,.35],[-.2,.6,0],.8],
  ]},
  pantry:{extras:[
    [0,'wooden_bookshelf_worn',[0,0,0],[0,0,0],.95],
    [1,'cardboard_box_01',[-.35,.05,.02],[0,.1,0],.85],
    [1,'cardboard_box_01',[.32,.05,.02],[0,-.2,0],.85],
    [2,'cardboard_box_01',[-.28,1.02,.02],[0,.3,0],.8],
    [2,'metal_jerrycan_green',[.35,1.02,.02],[0,.2,0],.9],
    [3,'Barrel_01',[.95,0,.12],[0,.4,0],.75],
  ]},
  kitchen:{extras:[
    [0,'metal_office_desk',[-.28,0,-.02],[0,0,0],.7],
    [0,'electric_stove',[.72,0,-.04],[0,0,0],1],
    [1,'plastic_container',[-.62,.55,-.06],[0,.15,0],.55],
    [2,'@pot',[.72,.86,.02],[0,0,0],1],
    [2,'cardboard_box_01',[-.05,.55,-.04],[0,-.3,0],.6],
    [3,'metal_jerrycan_green',[.25,0,.42],[0,.8,0],.85],
  ]},
  lamp:{extras:[
    [0,'tripod',[0,0,0],[0,0,0],1],
    [2,'wooden_lantern_01',[0,1.36,0],[0,.5,0],1],
  ]},
  jammer:{glb:'jammer',extras:[
    [3,'Megaphone_01',[-.08,1.5,-.24],[0,-Math.PI/2,0],1.25],
  ]},
  radio:{extras:[
    [0,'SchoolDesk_01',[-.25,0,0],[0,0,0],1.1],
    [1,'Television_01',[-.25,.97,-.05],[0,.15,0],.62],
    [2,'speaker',[.5,0,-.1],[0,-.3,0],.9],
    [2,'cylinder',[.5,1.12,-.1],[0,0,0],1.1],
    [3,'@led',[-.03,1.2,.12],[0,0,0],1],
    [3,'Megaphone_01',[-.6,.97,.1],[0,.9,0],.8],
  ]},
}
export const STRUCTURES=Object.keys(DEF)

export function loadStructures(){
  const ids=new Set()
  for(const d of Object.values(DEF)){if(d.glb)ids.add(d.glb);for(const e of d.extras)if(e[1][0]!=='@')ids.add(e[1])}
  return loadModels([...ids])
}

// Status light and lantern flame: one "off" and one "on" material each, shared by every structure.
const glow=(color,on)=>lit(new THREE.MeshStandardMaterial({color:on?color:'#2a0d08',emissive:color,emissiveIntensity:on?1:.04,roughness:.4,vertexColors:false}),{key:'glow'})
let status,flame
const flameGeometry=new THREE.SphereGeometry(.035,10,8).scale(1,1.5,1)

const m4=new THREE.Matrix4(),q=new THREE.Quaternion(),e3=new THREE.Euler()

// The kitchen's cooking pot, and the radio's signal light.
let potParts=null,ledParts=null
function procedural(id){
  if(id==='@led'){
    ledParts??=[{geometry:new THREE.SphereGeometry(.03,10,8),material:status.off,matrix:new THREE.Matrix4(),glow:status}]
    return ledParts
  }
  if(!potParts){
    const metal=lit(new THREE.MeshStandardMaterial({color:'#4a4640',metalness:.6,roughness:.45}),{key:'pot'})
    potParts=[
      {geometry:new THREE.CylinderGeometry(.12,.11,.13,20).translate(0,.065,0),material:metal,matrix:new THREE.Matrix4()},
      {geometry:mergeGeometries([new THREE.CylinderGeometry(.125,.125,.012,20).translate(0,.136,0),new THREE.SphereGeometry(.02,8,6).translate(0,.15,0),
        new THREE.BoxGeometry(.06,.015,.02).translate(.15,.1,0),new THREE.BoxGeometry(.06,.015,.02).translate(-.15,.1,0)]),material:metal,matrix:new THREE.Matrix4()},
    ]
  }
  return potParts
}
// Stages for one kind: [{pivot, meshes:[{geometry,material,matrix,glow}]}], matrices in the structure's frame.
const stageCache=new Map()
function stagesFor(kind){
  if(stageCache.has(kind))return stageCache.get(kind)
  status??={off:glow('#ff4a22',false),on:glow('#ff4a22',true)}
  flame??={off:glow('#ffb25a',false),on:glow('#ffb25a',true)}
  const def=DEF[kind],src=def.glb?modelSource(def.glb):{meshes:[]}
  if(!src)throw Error('loadStructures() has not finished')
  const byStage=new Map()
  const put=(stage,mesh)=>{if(!byStage.has(stage))byStage.set(stage,[]);byStage.get(stage).push(mesh)}
  for(const m of src.meshes){
    const stage=parseInt(m.node)||0
    const isStatus=m.material.name==='emissive:status'
    put(stage,{geometry:m.geometry,material:m.material,matrix:m.matrix,glow:isStatus?status:null})
  }
  for(const [stage,id,pos,rot,scale] of def.extras){
    if(id[0]==='@'){
      const at=new THREE.Matrix4().compose(new THREE.Vector3(...pos),q.setFromEuler(e3.set(...rot)),new THREE.Vector3(scale,scale,scale))
      for(const p of procedural(id))put(stage,{geometry:p.geometry,material:p.material,matrix:at.clone().multiply(p.matrix),glow:p.glow??null})
      continue
    }
    const part=modelSource(id)
    if(!part)throw Error('loadStructures() has not finished: '+id)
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

export function createStructure(kind,{ghost=false}={}){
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

  // The kitchen's burner glows under the pot while someone cooks.
  let burner=null
  if(kind==='kitchen'&&!ghost){
    burner=new THREE.Mesh(new THREE.RingGeometry(.09,.17,24).rotateX(-Math.PI/2),new THREE.MeshBasicMaterial({color:'#ff7a2e',transparent:true,opacity:.9,depthWrite:false,toneMapped:false}))
    burner.position.set(.72,.868,.02)
    burner.visible=false
    root.add(burner)
  }

  // A built lamp lights the floor around it.
  let light=null
  const wp=new THREE.Vector3()
  function dispose(){light?.release();light=null}

  let shown=-1
  function setProgress(progress,built,time=0,active=false){
    if(burner){
      burner.visible=built&&active
      if(burner.visible)burner.material.opacity=.75+.15*Math.sin(time*11.3)+.1*Math.sin(time*27.1)
    }
    if(kind==='lamp'&&built&&!ghost){
      light??=claimLight()
      if(light){
        root.updateWorldMatrix(true,false)
        wp.set(0,1.5,0).applyMatrix4(root.matrixWorld)
        const f=.92+.05*Math.sin(time*7.3)+.03*Math.sin(time*17.1)
        light.set(wp.x,wp.y,wp.z,7,7*f,5.2*f,3*f)
      }
    }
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
  return {root,setProgress,dispose}
}
