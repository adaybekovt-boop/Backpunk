import * as THREE from 'three'

// Floor, vertical wall, cut face. Flat colours stay legible without a light rig.
const palette={
  common:    ['#c7ac68','#e5c968','#4e4127'],
  chamber:   ['#d7bd78','#e5ce76','#54452b'],
  household: ['#b28b63','#dfbf93','#47362b'],
  residence: ['#9c7350','#e3c39c','#45352c'],
  classroom: ['#b2aa7d','#ddd5a8','#46432e'],
  gallery:   ['#c4b798','#e7dec8','#494439'],
  playroom:  ['#c99a6c','#ffdb87','#554133'],
  pool:      ['#bdd0c5','#dbeae1','#364c49'],
  red:       ['#9f4938','#ce6146','#461e1c'],
  speaker:   ['#908b74','#b2b09b','#363732'],
  showroom:  ['#be925f','#e2b783','#523e2c']
}
const shade=(color,factor)=>new THREE.Color(color).multiplyScalar(factor)

function batch(scene) {
  const transforms=[],colors=[]
  const obj=new THREE.Object3D()
  function box(x,y,z,w,h,d,color,angle=0) {
    obj.position.set(x,y+h/2,z)
    obj.scale.set(w,h,d)
    obj.rotation.y=angle
    obj.updateMatrix()
    transforms.push(obj.matrix.clone())
    colors.push(new THREE.Color(color))
  }
  function finish(){
    const geo=new THREE.BoxGeometry()
    const normals=geo.getAttribute('normal')
    const rgb=[]
    for(let i=0;i<normals.count;i++){
      const s=normals.getY(i)>0 ? 1 : normals.getX(i) ? .54:.75
      rgb.push(s,s,s)
    }
    geo.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3))
    const mesh=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true}),colors.length)
    transforms.forEach((m,i)=>{mesh.setMatrixAt(i,m); mesh.setColorAt(i,colors[i])})
    scene.add(mesh)
    return mesh
  }
  return {box,finish}
}

function slope(scene,r,rise,floor){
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
  scene.add(new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide})))
}

export function buildScene(world) {
  const scene=new THREE.Scene()
  scene.background=new THREE.Color('#191b1a')
  const {box,finish}=batch(scene)
  const roomStyle=id=>palette[world.areas[world.rooms[id].area].kind]
  const ramps=new Map(world.anomalies.filter(a=>a.kind==='slope').map(a=>[a.room,a]))
  for (const r of world.rooms) {
    const {x,z,w,d,id}=r
    const floor=roomStyle(id)[0]
    const tone=shade(floor,.96+((id*37)%19)*.004)
    box(x+w/2,-.3,z+d/2,w,.3,d,tone)
    if(ramps.has(id)) slope(scene,r,ramps.get(id).rise,floor)
    if(world.areas[r.area].kind==='pool'){
      for(let i=1;i<w*2;i++) box(x+i/2,.001,z+d/2,.018,.003,d,'#98b3ab')
      for(let i=1;i<d*2;i++) box(x+w/2,.001,z+i/2,w,.003,.018,'#98b3ab')
    }
  }
  for (const wall of world.walls) {
    const {a,b,x,z,length,axis}=wall
    const [floor,side,cap]=roomStyle(a)
    const h=world.rooms[a].height
    const strip=(y,w,height,color,extra=0)=>box(x,y,z,axis==='x'?length+extra:w,height,axis==='x'?w:length+extra,color)
    strip(.006,.94,.003,shade(floor,.83))
    strip(.010,.66,.003,shade(floor,.66))
    strip(.014,.47,.003,shade(floor,.46))
    strip(.02,.34,.16,shade(side,.42),.29)
    strip(.17,.30,h-.17,side,.30)
    strip(h,.34,.035,b===null?'#29271f':cap,.32)
  }
  for (const p of world.passages) {
    if (p.kind!=='crawl') continue
    const h=world.rooms[p.a].height
    const horizontal=p.axis==='x'
    box(p.x,p.clearance,p.z,horizontal?.92:.31,h-p.clearance,horizontal?.31:.92,roomStyle(p.a)[1])
    for(const sign of [-1,1]) box(p.x+(horizontal?0:sign*.42),.025,p.z+(horizontal?sign*.42:0),
      horizontal?.84:.11,.015,horizontal?.11:.84,'#635338')
  }
  for (const o of world.obstacles) {
    const {x,z,w,d,h,kind,room}=o
    const [floor,side,cap]=roomStyle(room)
    if (kind==='basin') {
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
      box(x,.023,z,w+.42,.003,d+.42,shade(floor,.65))
      box(x,.028,z,w+.16,.14,d+.16,shade(side,.54))
      box(x,.16,z,w,h-.16,d,side)
      box(x,h,z,w+.035,.04,d+.035,cap)
    }
    if(kind==='cross') {pillar(w,.49);pillar(.49,d)}
    else pillar(w,d)
  }
  for (const a of world.anomalies) if(a.kind==='blindDoor'){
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
  for (const item of world.items) furniture(box,item,roomStyle(item.room)[0])
  // Survey markers represent sites only. No agents or game behaviour.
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
  const {x,z}=world.start
  box(x,.012,z,2.4,.03,2.4,'#544d37')
  box(x,.042,z,2,.03,2,'#f7da91')
  box(x,.072,z,1.4,.03,1.4,'#ab4027')
  finish()
  const lights=batch(scene)
  for (const l of world.lamps) {
    const angle=l.axis==='x'?0:Math.PI/2
    lights.box(l.x,l.y,l.z,1.32,.054,.52,'#787765',angle)
    lights.box(l.x,l.y+.055,l.z,1.18,.01,.39,l.tint==='red'?'#ff8058':'#fffbd3',angle)
  }
  const fixtures=lights.finish()
  fixtures.visible=false
  return {scene,fixtures}
}

function furniture(box,item,floor) {
  const {kind,x,z,w,d,h}=item
  const wood='#895635', metal='#343e3b', leather='#845039', trim='#462f24'
  const part=(u,v,y,a,b,c,color)=>box(x+u*w,.045+y*h,z+v*d,a*w,c*h,b*d,color)
  box(x+.045,.026,z+.07,w+.19,.012,d+.17,shade(floor,.59))
  switch(kind) {
    case 'chair': case 'desk': case 'table': case 'bench': {
      const chair=kind==='chair',top=chair?.45:.86
      for(const i of [-1,1]) for(const j of [-1,1]) part(.41*i,j*.38,0,.075,.1,top,metal)
      part(0,0,top,1,1,.13,chair?'#9c452b':'#b97b46')
      if(chair) part(0,-.43,.54,1,.16,.46,'#6e3526')
      if(kind==='desk') {
        part(.17,0,1,.34,.57,.025,'#dfd7b9')
        part(-.34,.72,0,.44,.42,.55,'#69523a')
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
      break
    case 'block': part(0,0,0,1,1,1,['#ce573c','#608987','#e2b442'][Math.abs(x+z)%3]); break
    case 'rations': part(0,0,0,1,1,1,'#a84729');part(0,0,1,.35,1,.03,'#f0d59e');break
    case 'camera': part(0,0,0,1,1,1,metal);part(0,-.62,.2,.63,.35,.6,'#121917');break
    case 'speaker':part(0,0,0,1,1,1,'#33312b');part(0,.49,.1,.82,.05,.79,'#151816');break
    case 'cylinder':part(0,0,0,1,1,.86,'#53655a');part(0,0,.86,.48,.48,.14,'#de982e');break
    default:
      part(0,0,0,1,1,1,metal)
      for(const s of [-1,1]) part(s*.32,0,.05,.075,1.04,1,'#a79258')
      part(0,0,1,.31,.37,.025,'#efd8ab')
  }
}
