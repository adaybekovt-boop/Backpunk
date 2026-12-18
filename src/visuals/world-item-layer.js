// World items do not move: their simulation status only changes visibility. Batch opaque meshes
// that share real geometry, material and a small spatial tile. Never instance sorted transparency
// or sheared transforms (the standard instancing normal transform assumes orthogonal axes).
import * as THREE from 'three'

const visible = item => item.status === 'world' || item.status === 'reserved'
const vX=new THREE.Vector3(),vY=new THREE.Vector3(),vZ=new THREE.Vector3()
function canInstance(piece,m){
  if (!piece.material || Array.isArray(piece.material) || piece.material.transparent || piece.material.transmission>0 || !piece.material.depthWrite) return false
  vX.setFromMatrixColumn(m,0).normalize(); vY.setFromMatrixColumn(m,1).normalize(); vZ.setFromMatrixColumn(m,2).normalize()
  return m.determinant()>0 && Math.max(Math.abs(vX.dot(vY)),Math.abs(vX.dot(vZ)),Math.abs(vY.dot(vZ)))<1e-5
}

export function buildWorldItemLayer(items,piecesForKind,tileSize=12){
  const root=new THREE.Group(), groups=new Map(), byKind=new Map()
  const refs=items.map(()=>[]), shown=new Uint8Array(items.length)
  const placement=new THREE.Matrix4(), scale=new THREE.Matrix4()
  for (const [i,it] of items.entries()){
    if (!byKind.has(it.kind)) byKind.set(it.kind,piecesForKind(it.kind))
    placement.makeRotationY((it.turn??0)*Math.PI/2)
    const s=it.scale??1
    placement.multiply(scale.makeScale(s,s,s)).setPosition(it.x,0,it.z)
    shown[i]=Number(visible(it))
    for (const p of byKind.get(it.kind)){
      const mat=placement.clone().multiply(p.matrix)
      const key=canInstance(p,mat)?[Math.floor(it.x/tileSize),Math.floor(it.z/tileSize),p.geometry.id,p.material.id].join(':'):Symbol()
      let group=groups.get(key)
      if (!group) groups.set(key,group={p,entries:[]})
      const entry={owner:i,mat,group}
      group.entries.push(entry); refs[i].push(entry)
    }
  }

  function refresh(g){
    if (!g.instanced){g.mesh.visible=!!shown[g.entries[0].owner];return}
    let count=0
    for (const e of g.entries) if (shown[e.owner]) g.mesh.setMatrixAt(count++,e.mat)
    g.mesh.count=count; g.mesh.visible=count>0
    g.mesh.instanceMatrix.needsUpdate=true
  }
  for (const g of groups.values()){
    const {geometry,material}=g.p
    g.instanced=g.entries.length>1
    if (g.instanced){
      g.mesh=new THREE.InstancedMesh(geometry,material,g.entries.length)
      g.entries.forEach((e,j)=>g.mesh.setMatrixAt(j,e.mat))
      // Conservative full-tile bounds, valid when restore makes a previously hidden item visible.
      g.mesh.computeBoundingSphere()
    }else{
      g.mesh=new THREE.Mesh(geometry,material)
      g.mesh.matrix.copy(g.entries[0].mat)
    }
    g.mesh.matrixAutoUpdate=false
    root.add(g.mesh); refresh(g)
  }
  root.updateMatrixWorld(true)
  // Even meshes without movement used to rebuild their world matrices once per drawn frame.
  root.traverse(o=>{o.matrixAutoUpdate=false;o.matrixWorldAutoUpdate=false})
  const dirty=new Set()
  function sync(next){
    for (let i=0;i<next.length;i++){
      const flag=Number(visible(next[i]))
      if(flag===shown[i])continue
      shown[i]=flag
      for(const e of refs[i])dirty.add(e.group)
    }
    for(const g of dirty)refresh(g)
    dirty.clear()
  }
  return {root,sync}
}
