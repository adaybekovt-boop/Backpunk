// Adapter for the game renderer on the game-logic branch (src/game/render.js).
// It implements the contract written at the top of src/game/assets.js with the visuals from this
// folder, and hands every kind it does not cover (survivors, creatures, base site
// markers) to the placeholder set passed in:
//
//   await loadVisuals()
//   const assets=createGameAssets(createPlaceholderAssets())
//   createGameRenderer(world,sim,camCtrl,{canvas,assets})
//
// Times are the absolute seconds render.js passes in; frame steps are derived from them, so a
// paused simulation freezes the animation and a faster one speeds it up.
import * as THREE from 'three'
import {Person,VARIANTS,RUN_SPEED,CARRY_SPEED} from './people.js'
import {Campfire} from './campfire.js'
import {Flag} from './flag.js'
import {createItem} from './items.js'
import {createStructure} from './structures.js'

// Clip speeds that match the logic's movement (src/game/config.js) so feet do not slide.
const GAME={runSpeed:3.1,carrySpeed:3.1*.84,plantTime:1.8,plantClip:2.6}
const SPEED={run:GAME.runSpeed/RUN_SPEED,carry:GAME.carrySpeed/CARRY_SPEED,'plant-flag':GAME.plantClip/GAME.plantTime}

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
const ringGeometry=new THREE.RingGeometry(.5,.66,40).rotateX(-Math.PI/2)

// A carried item shrunk to fit in the arms: about 0.55 m across.
function carried(kind){
  const o=createItem(kind)
  const size=new THREE.Box3().setFromObject(o).getSize(new THREE.Vector3())
  const s=Math.min(1,.55/Math.max(size.x,size.z,size.y*.8))
  o.scale.setScalar(s)
  o.position.set(0,-size.y*s*.5,0)
  return o
}

export function createGameAssets(fallback={}){
  function createUnit({id,name}={}){
    const person=new Person({variant:hash(id??name??Math.random())%VARIANTS.length,name})
    const root=person.object
    const ring=new THREE.Mesh(ringGeometry,new THREE.MeshBasicMaterial({color:'#fff3a8',transparent:true,opacity:.9,depthWrite:false}))
    ring.position.y=.03
    ring.visible=false
    ring.renderOrder=2
    root.add(ring)
    const step=clock()
    let carryKind=null
    return {
      root,person,
      setAnimation(animation,time){
        person.play(animation,{speed:SPEED[animation]??1})
        person.update(step(time))
      },
      setCarryItem(item){
        const kind=item?.kind??null
        if(kind===carryKind)return
        carryKind=kind
        person.hold(kind?carried(kind):null)
      },
      setSelected(selected){ring.visible=selected},
    }
  }

  function createFlag(){
    const flag=new Flag()
    const step=clock()
    return {
      root:flag.object,flag,
      setAnimation(animation,time,progress=1){
        const t=animation==='plant-flag'?THREE.MathUtils.clamp(progress,0,1):1
        flag.setRaised(1-Math.pow(1-t,3))
        flag.update(step(time),time)
      },
    }
  }

  function createCampfire(){
    const fire=new Campfire()
    const step=clock()
    return {
      root:fire.object,fire,
      setLit(lit,time){
        if(fire.lit!==lit)fire.setLit(lit)
        fire.intensity=fire.object.visible?1:0
        fire.update(step(time),time)
      },
    }
  }

  // Readability badge kept from the placeholder: food and equipment read at a glance from above.
  const badge={food:'#70c462',equipment:'#6cb4e8'}
  const badgeGeometry=new THREE.RingGeometry(.32,.44,20).rotateX(-Math.PI/2)
  function createGameItem(item){
    const root=new THREE.Group()
    const model=createItem(item.kind,{scale:item.scale??1})
    model.rotation.y=(item.turn??0)*Math.PI/2
    root.add(model)
    root.position.set(item.x,0,item.z)
    if(badge[item.category]){
      const b=new THREE.Mesh(badgeGeometry,new THREE.MeshBasicMaterial({color:badge[item.category],transparent:true,opacity:.65,depthWrite:false}))
      b.position.y=.035
      root.add(b)
    }
    return {root}
  }

  return {
    ...fallback,
    animations:fallback.animations,
    createUnit,
    createFlag,
    createCampfire,
    createItem:createGameItem,
    createStructure,
  }
}
