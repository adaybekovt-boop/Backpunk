import * as THREE from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {lit,blobShadow} from '../render/lighting.js'
import {detailTexture} from '../render/textures.js'

// A person in a yellow hazmat suit. One skinned mesh per person (rigid skinning,
// two draw calls), clips shared by every person. Original procedural model.
export const ANIMATIONS=['idle','run','carry','work','plant-flag']
const ALIAS={plantFlag:'plant-flag',plant:'plant-flag',walk:'carry'}
export const RUN_SPEED=3.4    // metres per second that matches the run cycle
export const CARRY_SPEED=1.5  // metres per second that matches the carry cycle

// Bind pose. Parent, offset from parent.
const BONES=[
  ['hips',null,[0,.98,0]],['spine','hips',[0,.1,0]],['chest','spine',[0,.2,0]],
  ['neck','chest',[0,.26,0]],['head','neck',[0,.08,0]],
  ['upperArmL','chest',[.215,.2,0]],['foreArmL','upperArmL',[0,-.29,0]],['handL','foreArmL',[0,-.26,0]],
  ['upperArmR','chest',[-.215,.2,0]],['foreArmR','upperArmR',[0,-.29,0]],['handR','foreArmR',[0,-.26,0]],
  ['thighL','hips',[.1,-.04,0]],['shinL','thighL',[0,-.44,0]],['footL','shinL',[0,-.44,0]],
  ['thighR','hips',[-.1,-.04,0]],['shinR','thighR',[0,-.44,0]],['footR','shinR',[0,-.44,0]],
]

// Suit variants: suit colour, tape colour, height, girth, kit.
export const VARIANTS=[
  {name:'standard',suit:'#e6bf12',tape:'#8a8a80',height:1,girth:1,kit:['mask','belt']},
  {name:'pack',suit:'#d9b414',tape:'#5c5f58',height:1.03,girth:1.04,kit:['mask','belt','pack']},
  {name:'tank',suit:'#efcb1c',tape:'#9b3a26',height:.97,girth:1,kit:['mask','tank']},
  {name:'lamp',suit:'#d8b928',tape:'#7d8079',height:1.05,girth:1.06,kit:['mask','belt','lamp','pouches']},
  {name:'faded',suit:'#c9b04a',tape:'#6c6a5c',height:.94,girth:.97,kit:['mask','pouches']},
  {name:'orange',suit:'#e3a514',tape:'#3e4a52',height:1.01,girth:1.02,kit:['mask','belt','pack','lamp']},
]

function part(geo,bone,color,matIndex,{at=[0,0,0],rot=[0,0,0],scale=[1,1,1]}={}){
  const m=new THREE.Matrix4().compose(new THREE.Vector3(...at),new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),new THREE.Vector3(...scale))
  geo=geo.toNonIndexed().applyMatrix4(m)
  return {geo,bone,color:new THREE.Color(color),matIndex}
}
const cap=(r,l)=>new THREE.CapsuleGeometry(r,l,4,10)
const ball=(r)=>new THREE.SphereGeometry(r,14,10)
const cyl=(r1,r2,h,s=12)=>new THREE.CylinderGeometry(r1,r2,h,s)
const box=(w,h,d)=>new THREE.BoxGeometry(w,h,d)

function parts(v){
  const S=v.suit,R='#17171a',T=v.tape,K='#2d2f2c'
  const g=v.girth
  const list=[
    part(cap(.17,.08),'hips',S,0,{at:[0,.04,0],scale:[1.12*g,1,.88*g]}),
    part(cap(.165,.12),'spine',S,0,{at:[0,.1,0],scale:[1.12*g,1,.86*g]}),
    part(cap(.19,.15),'chest',S,0,{at:[0,.12,0],scale:[1.2*g,1,.84*g]}),
    part(cyl(.07,.09,.1),'neck',S,0,{at:[0,.03,0]}),
    // Hood with a dark visor and a twin-filter mask.
    part(ball(.155),'head',S,0,{at:[0,.1,-.01],scale:[1,1.12,1.05]}),
    part(new THREE.CapsuleGeometry(.075,.11,3,10),'head',R,1,{at:[0,.12,.11],rot:[0,0,Math.PI/2],scale:[1,1,.55]}),
    part(cap(.13,.22),'upperArmL',S,0,{at:[.0,-.14,0],scale:[.6*g,1,.6*g]}),
    part(cap(.11,.2),'foreArmL',S,0,{at:[0,-.12,0],scale:[.6*g,1,.6*g]}),
    part(cyl(.058,.058,.04),'foreArmL',T,0,{at:[0,-.24,0]}),
    part(cap(.05,.07),'handL',R,1,{at:[0,-.05,0],scale:[1,1,.8]}),
    part(cap(.13,.22),'upperArmR',S,0,{at:[0,-.14,0],scale:[.6*g,1,.6*g]}),
    part(cap(.11,.2),'foreArmR',S,0,{at:[0,-.12,0],scale:[.6*g,1,.6*g]}),
    part(cyl(.058,.058,.04),'foreArmR',T,0,{at:[0,-.24,0]}),
    part(cap(.05,.07),'handR',R,1,{at:[0,-.05,0],scale:[1,1,.8]}),
  ]
  for(const s of ['L','R']){
    list.push(
      part(cap(.105,.3),'thigh'+s,S,0,{at:[0,-.21,0],scale:[g,1,g]}),
      part(cap(.09,.3),'shin'+s,S,0,{at:[0,-.21,0],scale:[g,1,g]}),
      part(cyl(.09,.09,.05),'shin'+s,T,0,{at:[0,-.33,0]}),
      part(new THREE.CapsuleGeometry(.06,.14,3,8),'foot'+s,R,1,{at:[0,-.01,.05],rot:[Math.PI/2,0,0],scale:[1.05,1,1]}),
      part(cyl(.075,.085,.12),'foot'+s,R,1,{at:[0,0,-.01]}),
    )
  }
  if(v.kit.includes('mask'))list.push(
    part(cyl(.042,.046,.07),'head',K,1,{at:[.06,.04,.16],rot:[Math.PI/2.3,0,0]}),
    part(cyl(.042,.046,.07),'head',K,1,{at:[-.06,.04,.16],rot:[Math.PI/2.3,0,0]}))
  if(v.kit.includes('belt'))list.push(part(cyl(.2,.2,.06,16),'hips',K,1,{at:[0,.1,0],scale:[1.12*g,1,.9*g]}))
  if(v.kit.includes('pack'))list.push(
    part(box(.32,.4,.16),'chest',K,0,{at:[0,.1,-.2]}),
    part(box(.28,.1,.14),'chest',T,0,{at:[0,-.12,-.19]}))
  if(v.kit.includes('tank'))list.push(
    part(cyl(.085,.085,.5),'chest',T,1,{at:[0,.08,-.21]}),
    part(cyl(.03,.03,.08),'chest',K,1,{at:[0,.37,-.21]}))
  if(v.kit.includes('pouches'))list.push(
    part(box(.1,.12,.07),'hips',K,0,{at:[.17,.06,.08]}),part(box(.1,.12,.07),'hips',K,0,{at:[-.17,.06,.08]}))
  if(v.kit.includes('lamp'))list.push(part(cyl(.035,.035,.05),'head',K,1,{at:[0,.25,.12],rot:[Math.PI/2,0,0]}))
  return list
}

function buildSkeleton(height){
  const bones={},list=[]
  for(const [name,parent,at] of BONES){
    const b=new THREE.Bone()
    b.name=name
    b.position.set(at[0],at[1]*height,at[2])
    if(parent)bones[parent].add(b)
    bones[name]=b
    list.push(b)
  }
  return {bones,list}
}

const geoCache=new Map()
function bodyGeometry(v){
  if(geoCache.has(v.name))return geoCache.get(v.name)
  const {bones,list}=buildSkeleton(1)
  bones.hips.updateMatrixWorld(true)
  const byMat=[[],[]]
  for(const p of parts(v)){
    const bone=bones[p.bone]
    const g=p.geo.applyMatrix4(bone.matrixWorld)
    const n=g.getAttribute('position').count
    const idx=list.indexOf(bone)
    g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(new Array(n*4).fill(0).map((_,i)=>i%4===0?idx:0),4))
    g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(new Array(n*4).fill(0).map((_,i)=>i%4===0?1:0),4))
    const c=p.color
    g.setAttribute('color',new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(()=>[c.r,c.g,c.b]),3))
    byMat[p.matIndex].push(g)
  }
  const geo=mergeGeometries(byMat.map(l=>mergeGeometries(l)),true)
  geo.computeBoundingSphere()
  geo.boundingSphere.radius=1.4
  geoCache.set(v.name,geo)
  return geo
}

let materials
function bodyMaterials(){
  if(materials)return materials
  const fabric=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.55,metalness:0,
    normalMap:detailTexture('fabric','normal'),normalScale:new THREE.Vector2(.7,.7)})
  fabric.normalMap.repeat.set(3,3)
  const rubber=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.32,metalness:0})
  materials=[lit(fabric,{key:'suit',lift:true}),lit(rubber,{key:'rubber',lift:true})]
  return materials
}

// Keyframe helpers. Angles in radians, Euler XYZ.
const q=new THREE.Quaternion(),e=new THREE.Euler()
function track(bone,times,angles){
  const values=[]
  for(const a of angles){q.setFromEuler(e.set(a[0]||0,a[1]||0,a[2]||0));values.push(q.x,q.y,q.z,q.w)}
  return new THREE.QuaternionKeyframeTrack(bone+'.quaternion',times,values)
}
function sampled(name,duration,steps,pose){
  const times=[...Array(steps+1).keys()].map(i=>i/steps*duration)
  const keys={}
  for(const t of times){
    const p=pose(t/duration)
    for(const [bone,v] of Object.entries(p)){(keys[bone]??=[]).push(v)}
  }
  const tracks=[]
  for(const [bone,list] of Object.entries(keys)){
    if(bone==='hipsY')tracks.push(new THREE.VectorKeyframeTrack('hips.position',times,list.flatMap(y=>[0,y,0])))
    else tracks.push(track(bone,times,list))
  }
  return new THREE.AnimationClip(name,duration,tracks)
}
const TAU=Math.PI*2
const rest={upperArmL:[0,0,.1],upperArmR:[0,0,-.1],foreArmL:[-.12,0,0],foreArmR:[-.12,0,0]}

let clips
export function personClips(){
  if(clips)return clips
  clips={
    idle:sampled('idle',4,16,t=>{
      const b=Math.sin(t*TAU)
      return {...rest,hipsY:[.98+.004*b],chest:[.025*b,0,0],spine:[.01*b,0,0],
        head:[-.04,.35*Math.sin(t*TAU+1)*Math.max(0,Math.sin(t*TAU*.5+.4)),0],
        upperArmL:[.04*b,0,.1],upperArmR:[-.03*b,0,-.1]}
    }),
    run:sampled('run',.66,12,t=>{
      const p=t*TAU,s=Math.sin(p),c=Math.cos(p)
      const knee=x=>.25+1.15*Math.pow(Math.max(0,x),1.4)
      return {hipsY:[.93+.05*Math.abs(Math.cos(p))],hips:[0,.12*s,0],spine:[.2,-.1*s,0],chest:[.06,-.08*s,0],head:[-.18,0,0],
        thighL:[-.8*s,0,0],shinL:[knee(c),0,0],footL:[-.2+.3*s,0,0],
        thighR:[.8*s,0,0],shinR:[knee(-c),0,0],footR:[-.2-.3*s,0,0],
        upperArmL:[.75*s,0,.12],foreArmL:[-1.25,0,0],upperArmR:[-.75*s,0,-.12],foreArmR:[-1.25,0,0]}
    }),
    carry:sampled('carry',1.0,12,t=>{
      const p=t*TAU,s=Math.sin(p),c=Math.cos(p)
      return {hipsY:[.965+.015*Math.abs(Math.cos(p))],hips:[0,.05*s,0],spine:[-.06,0,0],chest:[-.03,0,0],head:[.08,0,0],
        thighL:[-.42*s,0,0],shinL:[.1+.55*Math.max(0,c),0,0],footL:[.12*s,0,0],
        thighR:[.42*s,0,0],shinR:[.1+.55*Math.max(0,-c),0,0],footR:[-.12*s,0,0],
        upperArmL:[-.55,0,.32],foreArmL:[-1.05,-.35,0],upperArmR:[-.55,0,-.32],foreArmR:[-1.05,.35,0]}
    }),
    work:sampled('work',1.3,13,t=>{
      const p=t*TAU,s=Math.sin(p),hit=Math.pow(Math.max(0,Math.sin(p)),3)
      return {hipsY:[.6+.01*s],spine:[.55,0,0],chest:[.25,0,0],head:[.15,0,0],
        thighL:[-1.45,0,-.12],shinL:[2.05,0,0],footL:[-.55,0,0],
        thighR:[-.6,0,.15],shinR:[2.3,0,0],footR:[.35,0,0],
        upperArmL:[-.95,0,.25],foreArmL:[-.55,0,0],
        upperArmR:[-1.5+.85*hit,0,-.2],foreArmR:[-.7-.6*(1-hit),0,0]}
    }),
  }
  // Plant a flag: raise the pole, drive it down, let go and step back. Plays once.
  const P=[[0,{}],[.5,{hipsY:[.98],spine:[-.12,0,0],upperArmL:[-2.6,0,.15],foreArmL:[-.35,0,0],upperArmR:[-2.6,0,-.15],foreArmR:[-.35,0,0],head:[-.3,0,0]}],
    [.95,{hipsY:[.84],spine:[.5,0,0],chest:[.15,0,0],thighL:[-.55,0,0],shinL:[.7,0,0],thighR:[-.3,0,0],shinR:[.5,0,0],
      upperArmL:[-1.25,0,.2],foreArmL:[-.4,0,0],upperArmR:[-1.25,0,-.2],foreArmR:[-.4,0,0],head:[.1,0,0]}],
    [1.55,{hipsY:[.86],spine:[.42,0,0],chest:[.12,0,0],thighL:[-.5,0,0],shinL:[.65,0,0],thighR:[-.28,0,0],shinR:[.45,0,0],
      upperArmL:[-1.15,0,.2],foreArmL:[-.45,0,0],upperArmR:[-1.15,0,-.2],foreArmR:[-.45,0,0],head:[.05,0,0]}],
    [2.6,{...rest,hipsY:[.98],head:[-.3,0,0]}]]
  const names=['hipsY','spine','chest','head','thighL','shinL','thighR','shinR','upperArmL','foreArmL','upperArmR','foreArmR']
  const times=P.map(k=>k[0])
  const tracks=names.map(n=>{
    const list=P.map(([,pose])=>pose[n]??(n==='hipsY'?[.98]:rest[n]??[0,0,0]))
    return n==='hipsY'?new THREE.VectorKeyframeTrack('hips.position',times,list.flatMap(y=>[0,y[0],0])):track(n,times,list)
  })
  clips['plant-flag']=new THREE.AnimationClip('plant-flag',2.6,tracks)
  return clips
}

// A person the game logic can place, move and animate.
//   const p=createPerson({variant:2}); scene.add(p.object)
//   p.object.position.set(x,0,z); p.face(dx,dz); p.play('run'); p.update(dt)
export class Person{
  constructor({variant=0,name}={}){
    const v=typeof variant==='string'?VARIANTS.find(x=>x.name===variant)??VARIANTS[0]:VARIANTS[((variant%VARIANTS.length)+VARIANTS.length)%VARIANTS.length]
    this.variant=v.name
    const {bones,list}=buildSkeleton(1)
    const mesh=new THREE.SkinnedMesh(bodyGeometry(v),bodyMaterials())
    mesh.add(bones.hips)
    mesh.updateMatrixWorld(true)
    mesh.bind(new THREE.Skeleton(list))
    mesh.scale.setScalar(v.height)
    mesh.frustumCulled=false
    mesh.name='body'
    this.bones=bones
    this.object=new THREE.Group()
    this.object.name=name??'person'
    this.object.userData.person=this
    this.object.add(mesh,blobShadow(.38,.6))
    // Sockets the logic can attach things to (a carried item, the flag pole, a tool).
    this.sockets={
      carry:Object.assign(new THREE.Object3D(),{name:'carrySocket'}),
      handR:Object.assign(new THREE.Object3D(),{name:'handSocketR'}),
      handL:Object.assign(new THREE.Object3D(),{name:'handSocketL'}),
      back:Object.assign(new THREE.Object3D(),{name:'backSocket'}),
    }
    bones.chest.add(this.sockets.carry);this.sockets.carry.position.set(0,-.02,.36)
    bones.handR.add(this.sockets.handR);this.sockets.handR.position.set(0,-.08,0)
    bones.handL.add(this.sockets.handL);this.sockets.handL.position.set(0,-.08,0)
    bones.chest.add(this.sockets.back);this.sockets.back.position.set(0,.1,-.3)
    this.mixer=new THREE.AnimationMixer(this.object)
    this.actions={}
    for(const [n,clip] of Object.entries(personClips())){
      const a=this.mixer.clipAction(clip)
      if(n==='plant-flag'){a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true}
      this.actions[n]=a
    }
    this.current=null
    this.mixer.timeScale=1
    // Small per-person phase offset so a squad never moves in lockstep.
    this.offset=Math.random()
    this.play('idle',{fade:0})
  }
  // Play a named animation: idle, run, carry, work, plant-flag.
  play(name,{fade=.25,speed=1}={}){
    name=ALIAS[name]??name
    const next=this.actions[name]
    if(!next)throw Error('Unknown animation '+name+'. Use one of '+ANIMATIONS.join(', '))
    next.timeScale=speed
    if(this.current===next)return this
    next.reset()
    if(name!=='plant-flag')next.time=this.offset*next.getClip().duration
    next.play()
    if(this.current&&fade>0)this.current.crossFadeTo(next,fade,false)
    else if(this.current)this.current.stop()
    this.current=next
    this.animation=name
    return this
  }
  // Turn to face a direction on the floor plan (x right, z down).
  face(dx,dz){if(dx||dz)this.object.rotation.y=Math.atan2(dx,dz);return this}
  // Attach an object to a socket: carry, handR, handL, back. Pass null to empty it.
  hold(object,socket='carry'){
    const s=this.sockets[socket]
    for(const c of [...s.children])s.remove(c)
    if(object)s.add(object)
    return this
  }
  update(dt){this.mixer.update(dt)}
  dispose(){this.mixer.stopAllAction();this.object.removeFromParent()}
}
export const createPerson=opts=>new Person(opts)
