// Visual objects for the game logic. Rendering only: no rules, no state beyond animation.
//
//   import {loadVisuals,createVisuals} from './visuals/index.js'
//   const visuals=createVisuals(window.complex)          // after loadVisuals() resolved
//   const p=visuals.person({variant:3})                  // added to the scene, ticked each frame
//   p.object.position.set(x,0,z); p.face(dx,dz); p.play('run')
//   const fire=visuals.campfire(); fire.object.position.set(x,0,z)
//   const flag=visuals.flag(); flag.object.position.set(x,0,z)
//   const box=await visuals.item('rations'); p.hold(box)
//   visuals.remove(p)
//
// See docs/visuals.md for names, sizes and speeds.
import {createPerson,loadPeople,ANIMATIONS,VARIANTS,RUN_SPEED,CARRY_SPEED,Person} from './people.js'
import {createCreature,createSurvivor,loadCreature} from './creature.js'
import {createCampfire,loadCampfire,Campfire} from './campfire.js'
import {createFlag,Flag} from './flag.js'
import {createItem,loadItemModels,MODEL_KINDS} from './items.js'
import {createStructure,loadStructures,STRUCTURES} from './structures.js'
import {surfaceTextures} from '../render/textures.js'
import {surfaceMaps} from '../material.js'

export {ANIMATIONS,VARIANTS,RUN_SPEED,CARRY_SPEED,MODEL_KINDS,Person,Campfire,Flag,createPerson,createCampfire,createFlag,createItem,createStructure,STRUCTURES,createCreature,createSurvivor}

// Await once before buildScene() or any create*(): surface textures, CC0 models, fire ring.
let bootLoading,playLoading
// Only meshes that can actually appear behind the original moving main menu.
export function loadMenuVisuals(){
  return bootLoading??=Promise.all([surfaceTextures().then(m=>{surfaceMaps.albedo.value=m.albedo;surfaceMaps.normal.value=m.normal}),
    loadItemModels(),loadCampfire(),loadPeople()])
}
// Invisible until gameplay. Keep the original complete assets available before play or restore.
export function loadPlayVisuals(){
  return playLoading??=Promise.all([loadStructures(),loadCreature()])
}
export function loadVisuals(){return Promise.all([loadMenuVisuals(),loadPlayVisuals()])}

// Binds factories to a scene and the per-frame hook set from viewer.js (window.complex).
export function createVisuals({scene,onFrame}){
  const live=new Set()
  onFrame.add((dt,elapsed)=>{for(const v of live)v.update(dt,elapsed)})
  const add=v=>{scene.add(v.object);live.add(v);return v}
  return {
    person:opts=>add(createPerson(opts)),
    campfire:opts=>add(createCampfire(opts)),
    flag:opts=>add(createFlag(opts)),
    item:(kind,opts)=>createItem(kind,opts),
    remove(v){live.delete(v);v.dispose()},
    animations:ANIMATIONS,variants:VARIANTS.map(v=>v.name),runSpeed:RUN_SPEED,carrySpeed:CARRY_SPEED,
  }
}
