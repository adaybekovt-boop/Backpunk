import * as THREE from 'three'
import {lit,blobShadow,env} from '../render/lighting.js'
import {detailTexture} from '../render/textures.js'

// Base flag: steel pole on a weighted foot, cloth that waves in the vent draft.
// The emblem is drawn here (original design), tinted by the base colour.
const time={value:0}
function emblem(color){
  const c=document.createElement('canvas');c.width=256;c.height=160
  const g=c.getContext('2d')
  g.fillStyle=color;g.fillRect(0,0,256,160)
  g.fillStyle='rgba(0,0,0,.18)';for(let i=0;i<256;i+=4)g.fillRect(i,0,1,160)
  g.strokeStyle='#1b1a16';g.lineWidth=12
  g.beginPath();g.arc(128,80,46,0,Math.PI*2);g.stroke()
  g.fillStyle='#1b1a16';g.fillRect(112,52,32,56)      // a doorway in a ring: the way home
  g.fillStyle=color;g.fillRect(120,62,16,46)
  g.fillStyle='#1b1a16';g.fillRect(0,0,256,10);g.fillRect(0,150,256,10)
  const t=new THREE.CanvasTexture(c)
  t.colorSpace=THREE.SRGBColorSpace
  t.anisotropy=8
  return t
}

export class Flag{
  constructor({color='#d8b21e',height=2.6}={}){
    this.object=new THREE.Group()
    this.object.name='flag'
    this.object.userData.flag=this
    const steel=lit(new THREE.MeshStandardMaterial({color:'#8b8d86',roughness:.38,metalness:.85,
      normalMap:detailTexture('metal','normal')}),{key:'steel'})
    const foot=lit(new THREE.MeshStandardMaterial({color:'#3b3a35',roughness:.8,normalMap:detailTexture('metal','normal')}),{key:'foot'})
    const pole=new THREE.Mesh(new THREE.CylinderGeometry(.022,.026,height,10),steel)
    pole.position.y=height/2
    const base=new THREE.Mesh(new THREE.CylinderGeometry(.22,.26,.08,16),foot)
    base.position.y=.04
    const cap=new THREE.Mesh(new THREE.SphereGeometry(.04,10,8),steel)
    cap.position.y=height+.02
    const geo=new THREE.PlaneGeometry(1.05,.66,24,12).translate(.525,0,0)
    const map=emblem(color)
    const cloth=new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:new THREE.Color(1,1,1),emissiveIntensity:0,roughness:.85,side:THREE.DoubleSide,
      normalMap:detailTexture('fabric','normal'),normalScale:new THREE.Vector2(.5,.5)})
    cloth.onBeforeCompile=s=>{
      s.uniforms.flagTime=time
      s.vertexShader='uniform float flagTime;\n'+s.vertexShader
        .replace('#include <beginnormal_vertex>',`
          float fu=position.x/1.05;
          float wave=sin(position.x*5.-flagTime*3.2)*.09*fu+sin(position.x*9.+position.y*4.-flagTime*5.)*.025*fu;
          float slope=cos(position.x*5.-flagTime*3.2)*.45*fu;
          vec3 objectNormal=normalize(vec3(-slope,0.,1.));`)
        .replace('#include <begin_vertex>','vec3 transformed=vec3(position.x,position.y-fu*fu*.05,position.z+wave);')
    }
    lit(cloth,{key:'cloth',lift:true})
    this.cloth=new THREE.Mesh(geo,cloth)
    this.cloth.position.set(.03,height-.38,0)
    this.top=height-.38
    this.object.add(pole,base,cap,this.cloth,blobShadow(.3,.4))
  }
  // 0 = cloth at the foot of the pole, 1 = fully raised. Use while planting.
  setRaised(t){
    t=THREE.MathUtils.clamp(t,0,1)
    this.cloth.position.y=.5+(this.top-.5)*t
    this.cloth.scale.y=.35+.65*t
    return this
  }
  update(dt,elapsed){
    time.value=elapsed
    // Seen from straight above a real flag is a line: lean the cloth toward the camera instead.
    const top=THREE.MathUtils.smoothstep(env.toCam.value.y,.85,.99)
    this.cloth.rotation.x=-top*1.1
    // Leaned flat, the cloth sits above the wall lamps' height and above the fire: keep it legible.
    this.cloth.material.emissiveIntensity=top*.22
  }
  dispose(){this.object.removeFromParent()}
}
export const createFlag=opts=>new Flag(opts)
