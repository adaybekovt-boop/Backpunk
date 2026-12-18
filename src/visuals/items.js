import * as THREE from 'three'
import {packedModels} from './model-format.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {sizes} from '../catalog.js'
import {model} from '../props.js'
import {lit} from '../render/lighting.js'
import {detailTexture} from '../render/textures.js'

// Catalog kind -> model placements in the kind's local frame (front faces +Z).
// [model id, x, z, yaw, w, d, h, y]: a CC0 model is fitted into that box, standing at height y (default 0).
// [model id, x, z, yaw] with no box: a model authored for this game (AUTHORED), used at its own size.
// Sources and licenses: CREDITS.md.
const S=sizes
export const MODEL_KINDS={
  lounge:[['sofa_03',0,0,0,...S.lounge]],
  sofa:[['Sofa_01',0,0,0,...S.sofa]],
  armchair:[['ArmChair_01',0,0,0,...S.armchair]],
  coffee:[['CoffeeTable_01',0,0,0,...S.coffee]],
  shelf:[['wooden_bookshelf_worn',0,0,0,...S.shelf]],
  rack:[['steel_frame_shelves_01',-.44,0,0,.88,.55,2.06],['steel_frame_shelves_01',.44,0,0,.88,.55,2.06]],
  teacher:[['metal_office_desk',0,0,0,...S.teacher]],
  desk:[['metal_office_desk',0,0,0,...S.desk]],
  table:[['WoodenTable_01',0,0,0,...S.table]],
  bench:[['painted_wooden_bench',0,0,0,...S.bench]],
  chair:[['SchoolChair_01',0,0,0,...S.chair]],
  rations:[['cardboard_box_01',0,0,0,...S.rations]],
  cabinet:[['drawer_cabinet',0,0,0,...S.cabinet]],
  camera:[['vintage_video_camera',0,0,0,...S.camera]],
  pupil:[['SchoolDesk_01',0,-.23,0,1.04,.57,.74],['SchoolChair_01',0,.3,Math.PI,.5,.52,.88]],
  dining:[['dining_table',0,0,0,1.61,.9,.76],
    ...[[-.44,-.79,0],[.44,-.79,0],[-.44,.79,Math.PI],[.44,.79,Math.PI]].map(([x,z,a])=>['dining_chair_02',x,z,a,.46,.5,.95])],
  television:[['vintage_wooden_drawer_01',0,0,0,1.35,.65,.9],['Television_01',.05,.03,0,.74,.56,.62,.9]],
  gearCase:[['plastic_container',0,0,0,...S.gearCase]],
  bed:[['vintage_day_bed',0,0,0,...S.bed]],
  landscape:[['fancy_picture_frame_01',0,0,0,1.75,.11,1.26,.84]],
  kitchen:[['kitchen',0,0,0],['electric_stove',1.4,-.03,0,.56,.62,.9]],
  plinth:[['plinth',0,0,0],['marble_bust_01',0,0,0,.44,.44,.62,1.12]],
  tripod:[['tripod',0,0,0],['vintage_video_camera',0,0,0,.26,.36,.24,1.369]],
  locker:[['locker',0,0,0]],
  fridge:[['fridge',0,0,0]],
  board:[['board',0,0,0]],
  bunk:[['bunk',0,0,0]],
  block:[['block',0,0,0]],
  speaker:[['speaker',0,0,0]],
  cylinder:[['cylinder',0,0,0]],
}
// Made for this game with Blender (scripts/blender/props.py): one .glb each, textures bound by material name.
export const AUTHORED=new Set(['locker','fridge','kitchen','board','bunk','tripod','plinth','block','speaker','cylinder',
  'barricade','shelter','jammer'])
// Front-facing corrections for models whose front is not +Z.
const YAW={sofa_03:0,Sofa_01:0,ArmChair_01:0,dining_chair_02:0,SchoolChair_01:0,SchoolDesk_01:0,metal_office_desk:0,wooden_bookshelf_worn:0,
  drawer_cabinet:0,steel_frame_shelves_01:0,painted_wooden_bench:0,vintage_video_camera:0}

// Authored models name their materials "set:variant". The set picks a CC0 texture set from
// assets/textures/; gain lifts the tint so the set's own average colour does not darken it.
const SETS={wood:{albedo:true,gain:2.6},planks:{albedo:true,gain:2.8},veneer:{albedo:true,gain:2.4},paintmetal:{albedo:true,gain:1.7},
  concrete:{albedo:true,gain:1.5},plaster:{albedo:true,gain:1.6},fabric:{gain:1,normal:.9}}
const authoredMaterials=new Map()
function authoredMaterial(src){
  if(authoredMaterials.has(src.name))return authoredMaterials.get(src.name)
  const [set]=src.name.split(':'),def=SETS[set]
  const m=new THREE.MeshStandardMaterial({name:src.name,color:src.color.clone(),roughness:src.roughness,metalness:src.metalness,vertexColors:true})
  if(def){
    m.color.multiplyScalar(def.gain)
    if(def.albedo)m.map=detailTexture(set,'albedo')
    m.normalMap=detailTexture(set,'normal')
    m.normalScale.setScalar(def.normal??1)
    m.roughnessMap=detailTexture(set,'rough')
  }
  if(set==='emissive'){m.emissive.copy(src.color);m.emissiveIntensity=1}
  authoredMaterials.set(src.name,lit(m,{key:'prop'}))
  return m
}

const loader=new GLTFLoader()
const sources=new Map()   // id -> promise of {meshes:[{geometry,material,matrix,node}], box}
const ready=new Map()     // id -> loaded source
async function load(id){
  if(sources.has(id))return sources.get(id)
  const made=AUTHORED.has(id)
  const p=loader.loadAsync(new URL('../../assets/models/'+id+'/'+id+(made||packedModels?'.glb':'.gltf'),import.meta.url).href).then(g=>{
    const root=g.scene
    root.rotation.y=YAW[id]??0
    root.updateMatrixWorld(true)
    const meshes=[]
    root.traverse(o=>{
      if(!o.isMesh)return
      let m=o.material
      if(made)m=authoredMaterial(m)
      else{
        m.side=THREE.FrontSide
        if(m.map)m.map.anisotropy=8
        lit(m,{key:'prop'})
      }
      let top=o
      while(top.parent&&top.parent!==root)top=top.parent
      meshes.push({geometry:o.geometry,material:m,matrix:o.matrixWorld.clone(),node:top.name})
    })
    const box=new THREE.Box3().setFromObject(root)
    ready.set(id,{meshes,box})
    return ready.get(id)
  })
  sources.set(id,p)
  return p
}
export async function loadItemModels(){
  const ids=new Set(Object.values(MODEL_KINDS).flat().map(p=>p[0]))
  await Promise.all([...ids].map(load))
}
// For other builders (structures.js): load extra models, then read their meshes synchronously.
export const loadModels=ids=>Promise.all(ids.map(load))
export const modelSource=id=>ready.get(id)

// Matrix that fits a model's bounds into a w x d x h box standing on the floor (or at height y).
// Without a box the model keeps its own size and origin.
export function fitMatrix(src,[id,x,z,yaw,w,d,h,y=0]){
  const place=new THREE.Matrix4().makeTranslation(x,y,z).multiply(new THREE.Matrix4().makeRotationY(yaw))
  if(w===undefined)return place
  const size=src.box.getSize(new THREE.Vector3()),center=src.box.getCenter(new THREE.Vector3())
  const sx=w/size.x,sy=h/size.y,sz=d/size.z
  const g=Math.cbrt(sx*sy*sz)
  const clamp=v=>THREE.MathUtils.clamp(v,g*.78,g*1.28)
  const s=new THREE.Vector3(clamp(sx),clamp(sy),clamp(sz))
  return place
    .multiply(new THREE.Matrix4().makeScale(s.x,s.y,s.z))
    .multiply(new THREE.Matrix4().makeTranslation(-center.x,-src.box.min.y,-center.z))
}

// Pieces for one kind: [{geometry, material, matrix}] in the item's local frame (turn 0, scale 1).
// Uses the CC0 model once loadItemModels() has resolved, the procedural box layout before that.
export function itemPieces(kind){
  const placements=MODEL_KINDS[kind]
  if(placements&&placements.every(p=>ready.has(p[0]))){
    const out=[]
    for(const p of placements){
      const src=ready.get(p[0])
      const fit=fitMatrix(src,p)
      for(const m of src.meshes)out.push({geometry:m.geometry,material:m.material,matrix:fit.clone().multiply(m.matrix)})
    }
    return out
  }
  return [proceduralPiece(kind)]
}

// Procedural kinds reuse the box layouts from props.js with lit, detail-textured materials.
let propMaterial
function boxMaterial(){
  if(propMaterial)return propMaterial
  const m=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.7,metalness:0,
    normalMap:detailTexture('wood','normal'),normalScale:new THREE.Vector2(.35,.35)})
  propMaterial=lit(m,{key:'box'})
  return propMaterial
}
const procCache=new Map()
function proceduralPiece(kind){
  if(procCache.has(kind))return procCache.get(kind)
  const [w,d,h]=sizes[kind]
  const geos=[]
  const unit=new RoundedBoxGeometry(1,1,1,1,.06)
  const o=new THREE.Object3D()
  const box=(x,y,z,bw,bh,bd,color,angle=0,lean=0)=>{
    o.position.set(x,y+bh/2,z);o.scale.set(bw,bh,bd);o.rotation.set(0,angle,lean);o.updateMatrix()
    const g=unit.clone().applyMatrix4(o.matrix)
    const c=new THREE.Color(color)
    const n=g.getAttribute('position').count
    g.setAttribute('color',new THREE.Float32BufferAttribute(new Array(n).fill(0).flatMap(()=>[c.r,c.g,c.b]),3))
    geos.push(g)
  }
  model(box,{x:0,z:0,kind,turn:0,w,d,h,scale:1})
  const geometry=mergeGeometries(geos)
  const piece={geometry,material:boxMaterial(),matrix:new THREE.Matrix4()}
  procCache.set(kind,piece)
  return piece
}

// A standalone item the logic can place and move: createItem('chair'), createItem('rations',{scale:1.2}).
// The object's origin is the centre of its footprint on the floor; it faces +Z.
// Synchronous: call loadVisuals() once at startup so the CC0 models are used.
export function createItem(kind,{scale=1}={}){
  if(!sizes[kind])throw Error('Unknown item kind '+kind)
  const group=new THREE.Group()
  group.name=kind
  for(const p of itemPieces(kind)){
    const mesh=new THREE.Mesh(p.geometry,p.material)
    mesh.matrixAutoUpdate=false
    mesh.matrix.copy(p.matrix)
    group.add(mesh)
  }
  group.scale.setScalar(scale)
  group.userData.kind=kind
  return group
}

// Every world item as chunked instanced meshes: few draw calls, culled per 24 m tile.
export function itemLayer(world){
  const layer=new THREE.Group()
  layer.name='items'
  const groups=new Map()  // piece key -> {piece, tiles: Map}
  const kinds=new Set(world.items.map(i=>i.kind))
  const pieces=new Map()
  for(const k of kinds)pieces.set(k,itemPieces(k))
  const m=new THREE.Matrix4(),t=new THREE.Matrix4()
  for(const item of world.items){
    t.makeRotationY(item.turn*Math.PI/2)
    t.premultiply(new THREE.Matrix4().makeTranslation(item.x,0,item.z))
    t.multiply(new THREE.Matrix4().makeScale(item.scale,item.scale,item.scale))
    const tile=Math.floor(item.x/24)+','+Math.floor(item.z/24)
    for(const [i,p] of pieces.get(item.kind).entries()){
      const key=item.kind+'#'+i
      if(!groups.has(key))groups.set(key,{piece:p,tiles:new Map()})
      const g=groups.get(key)
      if(!g.tiles.has(tile))g.tiles.set(tile,[])
      g.tiles.get(tile).push(m.copy(t).multiply(p.matrix).clone())
    }
  }
  for(const {piece,tiles} of groups.values())for(const list of tiles.values()){
    const mesh=new THREE.InstancedMesh(piece.geometry,piece.material,list.length)
    list.forEach((mm,i)=>mesh.setMatrixAt(i,mm))
    mesh.computeBoundingSphere()
    layer.add(mesh)
  }
  return layer
}
