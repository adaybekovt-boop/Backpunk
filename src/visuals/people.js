import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js'
import {lit,blobShadow} from '../render/lighting.js'

// A person in a yellow hazmat suit. The model, its baked textures and its clips come from
// assets/models/hazmat/hazmat.glb, built by scripts/blender/hazmat.py (original work, see CREDITS.md).
// One skeleton per person; the body is four draw calls (suit, rubber, visor, gear) plus the kit shown.
export const ANIMATIONS=['idle','run','carry','work','plant-flag']
// Extra clips in the same file: waiting for rescue, resting by a fire, holding the line.
export const EXTRA_ANIMATIONS=['sit','rest','defend']
const ALIAS={plantFlag:'plant-flag',plant:'plant-flag',walk:'carry'}
const ONCE=new Set(['plant-flag'])
export const RUN_SPEED=3.4    // metres per second that matches the run cycle
export const CARRY_SPEED=1.5  // metres per second that matches the carry cycle

// Suit variants: suit tint, height, girth, and which kit meshes are shown (kit_pack, kit_tank,
// kit_lamp, kit_pouches). The mask and belt are part of the body. `tape` is kept for older callers.
export const VARIANTS=[
  {name:'standard',suit:'#e6bf12',tape:'#8a8a80',height:1,girth:1,kit:['mask','belt']},
  {name:'pack',suit:'#d9b414',tape:'#5c5f58',height:1.03,girth:1.04,kit:['mask','belt','pack']},
  {name:'tank',suit:'#efcb1c',tape:'#9b3a26',height:.97,girth:1,kit:['mask','tank']},
  {name:'lamp',suit:'#d8b928',tape:'#7d8079',height:1.05,girth:1.06,kit:['mask','belt','lamp','pouches']},
  {name:'faded',suit:'#c9b04a',tape:'#6c6a5c',height:.94,girth:.97,kit:['mask','pouches']},
  {name:'orange',suit:'#e3a514',tape:'#3e4a52',height:1.01,girth:1.02,kit:['mask','belt','pack','lamp']},
]
const KITS=['pack','tank','lamp','pouches']
const ARM_ANGLE=40*Math.PI/180   // the arms are bound 40 degrees out from the body

const MODEL=new URL('../../assets/models/hazmat/hazmat.glb',import.meta.url).href
let source,loading
const suits=new Map()

// Await once (loadVisuals() does) before creating people.
export function loadPeople(){
  loading??=new GLTFLoader().loadAsync(MODEL).then(gltf=>{
    const clips={}
    for(const c of gltf.animations)clips[c.name]=c
    const materials={}
    gltf.scene.traverse(o=>{
      if(!o.isMesh)return
      o.frustumCulled=false
      const m=o.material
      for(const t of [m.map,m.normalMap,m.roughnessMap])if(t)t.anisotropy=4
      m.side=THREE.FrontSide
      materials[m.name]??=m
      o.material=materials[m.name]
    })
    // The suit stays unlit-wrapped here: each variant gets its own tinted copy (see suitMaterial).
    for(const [name,m] of Object.entries(materials))if(name!=='suit')lit(m,{key:'person',lift:true})
    source={scene:gltf.scene,clips,materials}
    return source
  })
  return loading
}

function suitMaterial(v){
  if(!suits.has(v.name)){
    const m=source.materials.suit.clone()
    m.name='suit'
    m.color.set(v.suit)
    suits.set(v.name,lit(m,{key:'person',lift:true}))
  }
  return suits.get(v.name)
}

// The clips of the loaded model, by name. Empty until loadPeople() has resolved.
export function personClips(){return source?.clips??{}}

// A person the game logic can place, move and animate.
//   const p=createPerson({variant:2}); scene.add(p.object)
//   p.object.position.set(x,0,z); p.face(dx,dz); p.play('run'); p.update(dt)
export class Person{
  constructor({variant=0,name}={}){
    if(!source)throw Error('People are not loaded yet: await loadPeople() (or loadVisuals()) first')
    const v=typeof variant==='string'?VARIANTS.find(x=>x.name===variant)??VARIANTS[0]:VARIANTS[((variant%VARIANTS.length)+VARIANTS.length)%VARIANTS.length]
    this.variant=v.name
    const model=cloneSkinned(source.scene)
    model.name='body'
    model.scale.set(v.height*v.girth,v.height,v.height*v.girth)
    const bones={}
    const suit=suitMaterial(v)
    model.traverse(o=>{
      if(o.isBone)bones[o.name]=o
      if(o.isMesh&&o.material.name==='suit')o.material=suit
      const kit=o.name.startsWith('kit_')&&o.name.slice(4)
      if(kit&&KITS.includes(kit))o.visible=v.kit.includes(kit)
    })
    this.bones=bones
    this.model=model
    this.object=new THREE.Group()
    this.object.name=name??'person'
    this.object.userData.person=this
    this.object.add(model,blobShadow(.38,.6))
    // Sockets the logic can attach things to (a carried item, the flag pole, a tool).
    // Hand sockets point along the hand: -Y runs out through the fingers.
    this.sockets={
      carry:Object.assign(new THREE.Object3D(),{name:'carrySocket'}),
      handR:Object.assign(new THREE.Object3D(),{name:'handSocketR'}),
      handL:Object.assign(new THREE.Object3D(),{name:'handSocketL'}),
      back:Object.assign(new THREE.Object3D(),{name:'backSocket'}),
    }
    bones.chest.add(this.sockets.carry);this.sockets.carry.position.set(0,-.07,.39)
    for(const [s,sign] of [['L',1],['R',-1]]){
      const h=this.sockets['hand'+s]
      bones['hand'+s].add(h)
      h.rotation.z=sign*ARM_ANGLE
      h.position.set(sign*Math.sin(ARM_ANGLE)*.08,-Math.cos(ARM_ANGLE)*.08,0)
    }
    bones.chest.add(this.sockets.back);this.sockets.back.position.set(0,.1,-.3)
    this.mixer=new THREE.AnimationMixer(model)
    this.actions={}
    for(const [n,clip] of Object.entries(source.clips)){
      const a=this.mixer.clipAction(clip)
      if(ONCE.has(n)){a.setLoop(THREE.LoopOnce,1);a.clampWhenFinished=true}
      this.actions[n]=a
    }
    this.current=null
    // Small per-person phase offset so a squad never moves in lockstep.
    this.offset=Math.random()
    this.play('idle',{fade:0})
  }
  // Play a named animation: idle, run, carry, work, plant-flag, sit, rest, defend.
  play(name,{fade=.25,speed=1}={}){
    name=ALIAS[name]??name
    const next=this.actions[name]
    if(!next)throw Error('Unknown animation '+name+'. Use one of '+[...ANIMATIONS,...EXTRA_ANIMATIONS].join(', '))
    next.timeScale=speed
    if(this.current===next)return this
    next.reset()
    next.timeScale=speed
    if(!ONCE.has(name))next.time=this.offset*next.getClip().duration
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
  dispose(){this.mixer.stopAllAction();this.mixer.uncacheRoot(this.model);this.object.removeFromParent()}
}
export const createPerson=opts=>new Person(opts)
