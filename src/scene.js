import * as THREE from 'three'
import {model} from './props.js'
import {floorPlan} from './finish.js'
import {surface,lampGlow} from './material.js'
import {RoundedBoxGeometry} from '/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js'

// Floor, vertical wall, cut face. Flat colours stay legible without a light rig.
const palette={
  common:    ['#b99b54','#f4c53c','#473822'],
  chamber:   ['#c2a362','#f6c43c','#4a3b24'],
  household: ['#ad9263','#d9b065','#47362b'],
  residence: ['#935e3b','#c28b4a','#45352c'],
  classroom: ['#aa8b58','#dab05e','#46432e'],
  gallery:   ['#c4b798','#e7dec8','#494439'],
  playroom:  ['#c99a6c','#ffdb87','#554133'],
  pool:      ['#bdd0c5','#dbeae1','#364c49'],
  red:       ['#9c4033','#bd3926','#381712'],
  speaker:   ['#908b74','#b2b09b','#363732'],
  showroom:  ['#be925f','#e2b783','#523e2c']
}
const shade=(color,factor)=>new THREE.Color(color).multiplyScalar(factor)

function batch(scene,rounded=false,plan=null) {
  const tiles=new Map()
  const obj=new THREE.Object3D()
  function box(x,y,z,w,h,d,color,angle=0,lean=0) {
    obj.position.set(x,y+h/2,z)
    obj.scale.set(w,h,d)
    obj.rotation.set(0,angle,lean)
    obj.updateMatrix()
    const key=Math.floor(x/16)+','+Math.floor(z/16)
    if(!tiles.has(key)) tiles.set(key,[])
    tiles.get(key).push([obj.matrix.clone(),new THREE.Color(color),box.layer||0])
  }
  function finish(){
    const geo=rounded ? new RoundedBoxGeometry(1,1,1,1,.072) : new THREE.BoxGeometry()
    const normals=geo.getAttribute('normal')
    const rgb=[]
    for(let i=0;i<normals.count;i++){
      const s=.56+.44*Math.max(0,normals.getY(i))+.18*Math.max(0,normals.getZ(i))
      rgb.push(s,s,s)
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
    const mat=plan?surface(plan,rounded):new THREE.MeshBasicMaterial({vertexColors:true})
    const group=new THREE.Group()
    for(const pieces of tiles.values()){
      const shape=plan && !rounded ? geo.clone():geo
      if(shape!==geo)shape.setAttribute('layerID',new THREE.InstancedBufferAttribute(new Float32Array(pieces.map(t=>t[2])),1))
      const mesh=new THREE.InstancedMesh(shape,mat,pieces.length)
      pieces.forEach(([m,col],i)=>{mesh.setMatrixAt(i,m); mesh.setColorAt(i,col)})
      group.add(mesh)
    }
    scene.add(group)
    return group
  }
  return {box,finish}
}

function slope(scene,r,rise,floor,plan){
  const {x,z,w,d}=r
  const a=[x,0,z],b=[x+w,0,z],c=[x+w,0,z+d],e=[x,0,z+d]
  const l=w>d?[x+d/2,rise,z+d/2]:[x+w/2,rise,z+w/2]
  const h=w>d?[x+w-d/2,rise,z+d/2]:[x+w/2,rise,z+d-w/2]
  const faces=w>d?[[a,b,h],[a,h,l],[b,c,h],[c,e,l],[c,l,h],[e,a,l]]:
    [[a,b,l],[b,c,h],[b,h,l],[c,e,h],[e,a,l],[e,l,h]]
  const pos=[],rgb=[]
  for (const f of faces) for(const v of f){
    pos.push(...v)
    rgb.push(...shade(floor,v[1]?1.32:.86).toArray())
  }
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.Float32BufferAttribute(pos,3))
  geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
  geo.computeVertexNormals()
  geo.setAttribute('layerID',new THREE.InstancedBufferAttribute(new Float32Array([12]),1))
  const mat=surface(plan,false)
  mat.side=THREE.DoubleSide
  const ramp=new THREE.InstancedMesh(geo,mat,1)
  ramp.setMatrixAt(0,new THREE.Matrix4())
  ramp.setColorAt(0,new THREE.Color(0xffffff))
  scene.add(ramp)
}

export function buildScene(world) {
  const scene=new THREE.Scene()
  scene.background=new THREE.Color('#191b1a')
  const plan=floorPlan(world)
  const {box,finish}=batch(scene,false,plan)
  const roomStyle=id=>palette[world.areas[world.rooms[id].area].kind]
  const ramps=new Map(world.anomalies.filter(a=>a.kind==='slope').map(a=>[a.room,a]))
  for (const r of world.rooms) {
    const {x,z,w,d,id}=r
    const floor=roomStyle(id)[0]
    const tone=shade(floor,.96+((id*37)%19)*.004)
    box(x+w/2,-.3,z+d/2,w,.3,d,tone)
    if(ramps.has(id)) slope(scene,r,ramps.get(id).rise,floor,plan)
    if(world.areas[r.area].kind==='pool'){
      for(let i=1;i<w*2;i++) box(x+i/2,.001,z+d/2,.018,.003,d,'#98b3ab')
      for(let i=1;i<d*2;i++) box(x+w/2,.001,z+i/2,w,.003,.018,'#98b3ab')
    }
  }
  for (const wall of world.walls) {
    const {a,b,x,z,length,axis}=wall
    box.layer=axis==='x'?1:2
    const [floor,side,cap]=roomStyle(a)
    const h=world.rooms[a].height
    const strip=(y,w,height,color,extra=0)=>{
      const before=wall.extendStart?extra/2:0, after=wall.extendEnd?extra/2:0
      const span=length+before+after, shift=(after-before)/2
      box(x+(axis==='x'?shift:0),y,z+(axis==='z'?shift:0),
        axis==='x'?span:w,height,axis==='x'?w:span,color)
    }
    strip(.17,.355,.022,shade(side,.74),.29)
    strip(.02,.34,.16,shade(side,.42),.29)
    strip(.17,.30,h-.17,side,.30)
    strip(h,.34,.035,b===null?'#29271f':cap,.32)
  }
  for (const p of world.passages) {
    if (!p.clearance) continue
    box.layer=p.axis==='x'?3:4
    if (p.kind!=='crawl'){
      const horizontal=p.axis==='x',h=Math.max(p.clearance+.05,world.rooms[p.a].height)
      box(p.x,p.clearance,p.z,horizontal?p.width+.02:.3,h-p.clearance,horizontal?.3:p.width+.02,roomStyle(p.a)[1])
      box(p.x,h,p.z,horizontal?p.width+.02:.34,.035,horizontal?.34:p.width+.02,roomStyle(p.a)[2])
      for(const sign of [-1,1]){
        const shift=sign*(p.width/2+.043)
        box(p.x+(horizontal?shift:0),0,p.z+(horizontal?0:shift),horizontal?.09:.36,p.clearance,horizontal?.36:.09,'#7d5d2f')
      }
      continue
    }
    const h=world.rooms[p.a].height
    const horizontal=p.axis==='x'
    box(p.x,p.clearance,p.z,horizontal?.92:.31,h-p.clearance,horizontal?.31:.92,roomStyle(p.a)[1])
    for(const sign of [-1,1]) box(p.x+(horizontal?0:sign*.42),.025,p.z+(horizontal?sign*.42:0),
      horizontal?.84:.11,.015,horizontal?.11:.84,'#635338')
  }
  box.layer=0
  for (const o of world.obstacles) {
    const {x,z,w,d,h,kind,room}=o
    const [floor,side,cap]=roomStyle(room)
    if (kind==='basin') {
      for(const offset of [-.29,.29]){
        box(x+offset,.14,z-d/2,.043,.71,.045,'#adad95')
        box(x+offset,.79,z-d/2-.23,.047,.061,.51,'#dad5b9')
        box(x+offset,.024,z-d/2-.47,.045,.8,.041,'#909584')
      }
      box(x,.009,z,w+.42,.035,d+.42,'#71948d')
      box(x,.044,z,w+.30,.05,d+.30,'#e0e5d5')
      box(x,.05,z,w,.05,d,'#376f72')
      box(x,.1,z,w-.38,.01,d-.38,'#539e9d')
      box(x,.11,z,w-1.2,.01,d-1.2,'#498f91')
      for (let k=0;k<3;k++) box(x-w/2+.19+k*.29,.13,z, .29,.025,2.3,'#8fc4bc')
      for (let k=2;k<d-1;k+=2) box(x,.125,z-d/2+k,w-2,.007,.075,'#397f82')
      continue
    }
    const pillar=(w,d)=>{

      box(x,.028,z,w+.16,.14,d+.16,shade(side,.54))
      box(x,.16,z,w,h-.16,d,side)
      box(x,h,z,w+.035,.04,d+.035,cap)
    }
    if(kind==='chamfer'){
      const a=o.turn*Math.PI/2
      for(let i=0;i<6;i++){
        const t=(i+.5)/6
        const u=(t-.5)*w, v=-(1-t)*d*.5
        const px=x+u*Math.cos(a)+v*Math.sin(a),pz=z-u*Math.sin(a)+v*Math.cos(a)
        box(px,0,pz,w/6+.01,h,d*t,side,a)
        box(px,h,pz,w/6+.01,.03,d*t,cap,a)
      }
      box(x,0,z,w*1.41,h,.12,side,a-Math.PI/4)
      box(x,h,z,w*1.43,.04,.15,cap,a-Math.PI/4)
      continue
    }
    if(kind==='cross') {pillar(w,.49);pillar(.49,d)}
    else pillar(w,d)
  }
  for (const a of world.anomalies) if(a.kind==='blindDoor'){
    box.layer=a.axis==='x'?1:2
    const r=world.rooms[a.room]
    const along=a.axis==='x'
    const dir=along ? (a.z===r.z?1:-1) : (a.x===r.x?1:-1)
    function panel(s,t,y,w,d,h,color) {
      box(a.x+(along?s:t*dir),y,a.z+(along?t*dir:s),along?w:d,h,along?d:w,color)
    }
    panel(0,.185,0,1.17,.115,2.17,'#553d2d')
    panel(0,.255,0,.96,.04,2.04,'#975f37')
    panel(.33,.31,.95,.095,.1,.1,'#f8ce7a')
    panel(0,.42,.029,1.12,.51,.02,'#6a513b')
  }
  box.layer=0
  for(const rug of world.decor){
    const {x,z,w,d}=rug
    box(x,.003,z,w,.003,d,'#702f19')
    box(x,.006,z,w-.22,.002,d-.22,'#b58a48')
    box(x,.008,z,w-.35,.002,d-.35,'#803921')
  }
  const props=batch(scene,true,plan)
  for (const item of world.items) furniture(props.box,item)
  props.finish()
  // Survey markers represent sites only. No agents or game behaviour.
  box.layer=9
  for (const b of world.bases) {
    box(b.x,0,b.z,.16,2.5,.16,'#414136')
    box(b.x+.65,2.44,b.z,1.29,.09,.76,'#f4e6ba')
    box(b.x+.65,2.54,b.z,.62,.02,.49,'#467359')
  }
  for(const s of world.survivors) {
    box(s.x,.025,s.z,1.1,.07,1.1,'#71392b')
    box(s.x,.10,s.z,.23,.02,.79,'#ffecd1')
    box(s.x,.10,s.z,.79,.02,.23,'#ffecd1')
  }
  box.layer=9
  const {x,z}=world.start
  box(x,.012,z,2.4,.03,2.4,'#544d37')
  box(x,.042,z,2,.03,2,'#f7da91')
  box(x,.072,z,1.4,.03,1.4,'#ab4027')
  finish()
  const lights=batch(scene), mounted=batch(scene,false,plan)
  for (const l of world.lamps) {
    const angle=l.axis==='x'?0:Math.PI/2
    if(!l.mount && ['chamber','gallery'].includes(world.areas[world.rooms[l.room].area].kind) && (l.x+l.z)%8===0){
      mounted.box.layer=10
      mounted.box(l.x,l.y,l.z,1.36,.09,.61,'#4a3923',angle)
      mounted.box.layer=11
      mounted.box(l.x,l.y-.05,l.z,1.17,.059,.64,'#ffdd99',angle)
    }
    if(l.mount){
      mounted.box.layer=l.axis==='x'?5:6
      mounted.box(l.x,l.y+.05,l.z,1.36,.065,.28,'#52412a',angle)
      mounted.box.layer=l.axis==='x'?7:8
      mounted.box(l.x,l.y-.053,l.z,1.195,.115,.402,l.tint==='cool'?'#ddf6ff':'#ffe1a4',angle)
      continue
    }
    lights.box(l.x,l.y,l.z,1.32,.054,.52,'#787765',angle)
    lights.box(l.x,l.y+.055,l.z,1.18,.01,.39,l.tint==='red'?'#ff8058':'#fffbd3',angle)
  }
  const fixtures=lights.finish()
  fixtures.visible=false
  const wallLights=mounted.finish()
  wallLights.add(lampGlow(world.lamps))
  return {scene,fixtures,mounted:wallLights}
}

function furniture(box,item) {
  if(model(box,item))return
  const {kind,x,z,w,d,h}=item
  const wood='#895635', metal='#343e3b', leather='#845039', trim='#462f24'
  const part=(u,v,y,a,b,c,color)=>box(x+u*w,.045+y*h,z+v*d,a*w,c*h,b*d,color)

  switch(kind) {
    case 'chair': case 'desk': case 'table': case 'bench': {
      const chair=kind==='chair',top=chair?.45:.86
      for(const i of [-1,1]) for(const j of [-1,1]) part(.41*i,j*.38,0,.075,.1,top,metal)
      part(0,0,top,1,1,.13,chair?'#9c452b':'#b97b46')
      if(chair) {
        part(0,-.43,.54,1,.16,.46,'#6e3526')
        part(0,-.34,.65,.83,.06,.29,'#ab5436')
        part(0,.02,.58,.91,.81,.044,'#bb593b')
      } else if(kind!=='bench') {
        part(.18,-.08,1,.34,.57,.025,'#e2d9bb')
        part(.14,-.09,1.03,.19,.018,.01,metal)
        part(-.27,.14,1,.08,.38,.04,'#d8ad53')
      }
      if(kind==='desk') {
        part(.17,0,1,.34,.57,.025,'#dfd7b9')
        part(-.24,.32,0,.44,.34,.55,'#69523a')
      }
      break
    }
    case 'bed': case 'sofa': {
      const bed=kind==='bed'
      part(0,0,0,1,1,.46,trim)
      part(0,.06,.46,.95,.85,.23,bed?'#d7c499':leather)
      if(bed) part(-.32,0,.69,.21,.72,.18,'#e9debb')
      else {
        part(0,-.38,.45,1,.24,.55,'#68432e')
        for(const s of [-1,1]) part(.44*s,0,.4,.12,1,.44,'#a7704d')
        part(0,0,.69,.023,.76,.02,trim)
      }
      break
    }
    case 'cabinet':
      part(0,0,0,1,1,1,wood)
      for(let i=0;i<4;i++) part(0,.5,.12+.23*i,.85,.04,.035,trim)
      part(0,0,1,.9,.84,.02,'#a97148')
      for(const s of [-1,1]) {
        part(.24*s,.525,.5,.43,.06,.44,'#b77d49')
        part(.08*s,.57,.63,.04,.05,.17,'#e6c685')
      }
      break
    case 'block': part(0,0,0,1,1,1,['#ce573c','#608987','#e2b442'][Math.abs(x+z)%3]); break
    case 'rations': part(0,0,0,1,1,1,'#a84729');part(0,0,1,.35,1,.03,'#f0d59e');break
    case 'camera': part(0,0,0,1,1,1,metal);part(0,-.62,.2,.63,.35,.6,'#121917');break
    case 'speaker':part(0,0,0,1,1,1,'#33312b');part(0,.49,.1,.82,.05,.79,'#151816');break
    case 'cylinder':
      for(let i=0;i<8;i++) box(x,.04,z,w*.39,h*.82,d*.94,'#476c66',i*Math.PI/8)
      part(0,0,.82,.65,.65,.08,'#ced0ac')
      part(0,0,.9,.23,.23,.08,'#ab8051')
      part(0,0,.98,.59,.12,.05,'#c13d24');break
    default:
      part(0,0,0,1,1,1,metal)
      for(const side of [-1,1]){
        part(0,side*.472,.68,.98,.075,.047,'#b09667')
        part(side*.46,0,.69,.06,.99,.053,'#917f59')
        part(side*.462,0,1,.07,.99,.027,'#aa996b')
      }
      for(const s of [-1,1]) part(s*.32,0,.05,.075,1.04,1,'#a79258')
      part(0,0,1,.31,.37,.025,'#efd8ab')
      part(0,.53,.38,.37,.1,.16,'#141c1b')
      for(const s of [-1,1]) part(.35*s,.53,.43,.12,.06,.27,'#cbc6a3')
  }
}
