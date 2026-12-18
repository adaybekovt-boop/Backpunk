import * as THREE from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {sizes} from '../catalog.js'
import {model} from '../props.js'
import {lit} from '../render/lighting.js'
import {detailTexture} from '../render/textures.js'

// Catalog kind -> CC0 model placements in the kind's local frame (front faces +Z).
// [model id, x, z, yaw, w, d, h]: the model is fitted into that box. See CREDITS.md.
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
}
// Front-facing corrections for models whose front is not +Z.
const YAW={sofa_03:0,Sofa_01:0,ArmChair_01:0,dining_chair_02:0,SchoolChair_01:0,SchoolDesk_01:0,metal_office_desk:0,wooden_bookshelf_worn:0,
  drawer_cabinet:0,steel_frame_shelves_01:0,painted_wooden_bench:0,vintage_video_camera:0}

const loader=new GLTFLoader()
const sources=new Map()   // id -> promise of {meshes:[{geometry,material,matrix}], box}
const ready=new Map()     // id -> loaded source
async function load(id){
  if(sources.has(id))return sources.get(id)
  const p=loader.loadAsync('/assets/models/'+id+'/'+id+'.gltf').then(g=>{
    const root=g.scene
    root.rotation.y=YAW[id]??0
    root.updateMatrixWorld(true)
    const meshes=[]
    root.traverse(o=>{
      if(!o.isMesh)return
      const m=o.material
      m.side=THREE.FrontSide
      if(m.map)m.map.anisotropy=8
      lit(m,{key:'prop'})
      meshes.push({geometry:o.geometry,material:m,matrix:o.matrixWorld.clone()})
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

// Matrix that fits a model's bounds into a w x d x h box standing on the floor.
function fitMatrix(src,[id,x,z,yaw,w,d,h]){
  const size=src.box.getSize(new THREE.Vector3()),center=src.box.getCenter(new THREE.Vector3())
  const sx=w/size.x,sy=h/size.y,sz=d/size.z
  const g=Math.cbrt(sx*sy*sz)
  const clamp=v=>THREE.MathUtils.clamp(v,g*.78,g*1.28)
  const s=new THREE.Vector3(clamp(sx),clamp(sy),clamp(sz))
  return new THREE.Matrix4().makeTranslation(x,0,z)
    .multiply(new THREE.Matrix4().makeRotationY(yaw))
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
