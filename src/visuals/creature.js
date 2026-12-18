import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {clone as cloneSkinned} from 'three/addons/utils/SkeletonUtils.js'
import {lit,blobShadow} from '../render/lighting.js'
import {Person} from './people.js'

// The thing that walks the halls, and survivors waiting to be found. Both follow the actor
// contract in src/game/assets.js: {root, setAnimation(name, time)} with time in absolute seconds.
// The creature model comes from assets/models/creature/creature.glb, built by
// scripts/blender/creature.py (an original design, see CREDITS.md).
const MODEL=new URL('../../assets/models/creature/creature.glb',import.meta.url).href
export const CREATURE_SPEED=1.9   // metres per second that matches its run (stalk) cycle
// The creature has idle, run and work (attack swipe); the other actor names fall back to those.
const ALIAS={carry:'run','plant-flag':'idle',sit:'idle',rest:'idle',defend:'work'}
let source,loading

export function loadCreature(){
  loading??=new GLTFLoader().loadAsync(MODEL).then(gltf=>{
    const clips={}
    for(const c of gltf.animations)clips[c.name]=c
    gltf.scene.traverse(o=>{
      if(!o.isMesh)return
      o.frustumCulled=false
      o.material.side=THREE.FrontSide
      lit(o.material,{key:'creature',lift:true})
    })
    source={scene:gltf.scene,clips}
    return source
  })
  return loading
}

function clock(){
  let last
  return time=>{
    const dt=last===undefined?0:THREE.MathUtils.clamp(time-last,0,.25)
    last=time
    return dt
  }
}
function hash(s){
  let h=2166136261
  for(const c of String(s))h=Math.imul(h^c.charCodeAt(0),16777619)
  return h>>>0
}

export function createCreature({speed=1}={}){
  if(!source)throw Error('The creature is not loaded yet: await loadCreature() (or loadVisuals()) first')
  const model=cloneSkinned(source.scene)
  const root=new THREE.Group()
  root.name='creature'
  root.add(model,blobShadow(.55,.7))
  const mixer=new THREE.AnimationMixer(model)
  const actions={}
  for(const [n,clip] of Object.entries(source.clips))actions[n]=mixer.clipAction(clip)
  const step=clock()
  let current
  function play(name,fade=.2){
    const next=actions[ALIAS[name]??name]??actions.idle
    if(next===current)return
    next.reset().play()
    next.time=Math.random()*next.getClip().duration
    if(current&&fade>0)current.crossFadeTo(next,fade,false)
    else current?.stop()
    current=next
  }
  play('idle',0)
  return {
    root,
    setAnimation(name,time){
      play(name)
      mixer.timeScale=speed
      mixer.update(step(time))
    },
    dispose(){mixer.stopAllAction();mixer.uncacheRoot(model);root.removeFromParent()},
  }
}

// A chem-light on the floor: a dim stick and the pool of light it throws on the carpet.
let stickGeo,stickMat,poolGeo,poolMat
function chemLight(){
  stickGeo??=new THREE.CapsuleGeometry(.011,.13,3,8).rotateZ(Math.PI/2)
  stickMat??=new THREE.MeshBasicMaterial({color:'#a8ff9a'})
  poolGeo??=new THREE.PlaneGeometry(1,1).rotateX(-Math.PI/2)
  poolMat??=new THREE.ShaderMaterial({
    transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
    uniforms:{strength:{value:.34}},
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader:'uniform float strength;varying vec2 vUv;void main(){float r=length(vUv-.5)*2.;gl_FragColor=vec4(vec3(.35,1.,.42)*strength*pow(1.-clamp(r,0.,1.),2.2),1.);}'
  })
  const g=new THREE.Group()
  const stick=new THREE.Mesh(stickGeo,stickMat)
  stick.position.y=.016
  const pool=new THREE.Mesh(poolGeo,poolMat)
  pool.scale.set(1.5,1,1.5)
  pool.position.y=.02
  pool.renderOrder=2
  g.add(stick,pool)
  g.name='chemLight'
  return g
}

// A survivor waiting for rescue: sits on the floor hugging their knees, a chem-light beside them.
export function createSurvivor(sv={}){
  const person=new Person({variant:'faded',name:sv.name??'survivor'})
  const h=hash(sv.id??sv.name??`${sv.x},${sv.z}`)
  person.play('sit',{fade:0})
  person.object.rotation.y=(h%628)/100
  const light=chemLight()
  const a=person.object.rotation.y+2.2
  light.position.set(Math.sin(a)*.55,0,Math.cos(a)*.55)
  light.rotation.y=(h>>8)%314/100
  const root=new THREE.Group()
  root.name='survivor'
  root.add(person.object,light)
  const step=clock()
  return {
    root,person,
    setAnimation(name,time){
      person.update(step(time))
    },
    dispose(){person.dispose();root.removeFromParent()},
  }
}
