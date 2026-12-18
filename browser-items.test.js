import {test} from 'node:test'
import assert from 'node:assert/strict'
import * as THREE from 'three'
import {buildWorldItemLayer} from './src/visuals/world-item-layer.js'
function matrices(root){
  const all=[]
  root.traverse(o=>{
    if(!o.isMesh||!o.visible)return
    if(o.isInstancedMesh){for(let i=0;i<o.count;i++){const m=new THREE.Matrix4();o.getMatrixAt(i,m);all.push(m)}}
    else all.push(o.matrix)
  })
  return all.map(m=>m.elements.map(x=>Math.round(x*1e5)/1e5).join(',')).sort()
}
test('tile batching preserves original transforms and reversible pickup / save visibility',()=>{
  const pts=[[-6,-1,0],[-5,-1,1],[-5,-2,2],[25,2,3]],src=pts.map(([x,z,turn])=>({x,z,turn,scale:1.125,kind:'chair',status:'world'}))
  const g=new THREE.BoxGeometry(),mat=new THREE.MeshStandardMaterial(),part=new THREE.Matrix4().makeTranslation(.2,.5,0)
  const {root,sync}=buildWorldItemLayer(src,()=>[{geometry:g,material:mat,matrix:part}])
  const expected=()=>src.filter(i=>['world','reserved'].includes(i.status)).map(it=>new THREE.Matrix4().makeRotationY(it.turn*Math.PI/2).multiply(new THREE.Matrix4().makeScale(it.scale,it.scale,it.scale)).setPosition(it.x,0,it.z).multiply(part).elements.map(x=>Math.round(x*1e5)/1e5).join(',')).sort()
  assert.ok(root.children.some(m=>m.isInstancedMesh));assert.deepEqual(matrices(root),expected())
  src[0].status='carried';src[1].status='reserved';src[3].status='stashed';sync(src);assert.deepEqual(matrices(root),expected())
  src.forEach(i=>i.status='dismantled');sync(src);assert.deepEqual(matrices(root),[])
  src.forEach(i=>i.status='world');sync(src);assert.deepEqual(matrices(root),expected())
})
test('transparent sorted and sheared items stay ordinary meshes',()=>{
 const items=[0,1].map(x=>({x,z:0,kind:'x',status:'world'}))
 const g=new THREE.BoxGeometry(),p1={geometry:g,material:new THREE.MeshStandardMaterial({transparent:true}),matrix:new THREE.Matrix4()},p2={geometry:g,material:new THREE.MeshStandardMaterial(),matrix:new THREE.Matrix4().makeShear(.25,0,0,0,0,0)}
 const {root}=buildWorldItemLayer(items,()=>[p1,p2])
 assert.equal(root.children.length,4);assert.ok(root.children.every(m=>!m.isInstancedMesh))
})
