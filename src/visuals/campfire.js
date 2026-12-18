import * as THREE from 'three'
import {packedModels} from './model-format.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {env,lit,MAX_FIRES,fireShadows} from '../render/lighting.js'
import {detailTexture} from '../render/textures.js'

// Campfire: CC0 stone ring (Poly Haven stone_fire_pit), procedural logs, shader flames,
// embers and smoke, and one of the four wall-aware fire lights.
let ring
const slots=new Array(MAX_FIRES).fill(null)
const time={value:0}

const flameVS=`
varying vec2 vUv;
void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
// Camera-facing flame for the straight-down game camera, where the crossed planes are edge-on.
const billboardVS=`
varying vec2 vUv;
void main(){
  vUv=uv;
  vec4 c=modelViewMatrix*vec4(0.,.12,0.,1.);
  c.xy+=position.xy;
  gl_Position=projectionMatrix*c;
}`
const flameFS=`
uniform float time,seed,power;
uniform vec3 toCam;
uniform float facing;
varying vec2 vUv;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 p=vUv;
  float t=time*2.2+seed*7.;
  float turb=n(vec2(p.x*5.,p.y*4.-t*1.6))*.6+n(vec2(p.x*11.,p.y*9.-t*2.7))*.4;
  float width=(1.-p.y)*.42+.04;
  float body=1.-smoothstep(width*.55,width,abs(p.x-.5+(turb-.5)*.22*p.y));
  float fade=smoothstep(0.,.08,p.y)*(1.-smoothstep(.35,.98,p.y+turb*.25));
  float a=body*fade;
  vec3 hot=vec3(1.,.82,.45),mid=vec3(1.,.42,.08),cool=vec3(.55,.08,.01);
  vec3 c=mix(hot,mid,smoothstep(.1,.45,p.y+turb*.2));
  c=mix(c,cool,smoothstep(.45,.85,p.y+turb*.3));
  float view=smoothstep(.8,.97,toCam.y);
  gl_FragColor=vec4(c*a*power*mix(1.-view,view,facing),1.);
}`
const emberVS=`
attribute float seed;
uniform float time;
varying float vA;
void main(){
  float life=fract(time*.35+seed*13.7);
  vec3 p=position;
  p.y+=life*1.8;
  p.x+=sin(time*1.3+seed*40.)*.25*life;
  p.z+=cos(time*1.1+seed*23.)*.25*life;
  vA=(1.-life)*step(.2,fract(seed*91.));
  vec4 mv=modelViewMatrix*vec4(p,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=3.;
}`
const emberFS=`varying float vA;void main(){vec2 d=gl_PointCoord-.5;float r=dot(d,d);gl_FragColor=vec4(vec3(1.,.55,.15)*vA*6.*(1.-smoothstep(.0,.25,r)),1.);}`
const smokeFS=`
uniform float time,seed;
varying vec2 vUv;
float h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
void main(){
  vec2 p=vUv;
  float s=n(vec2(p.x*3.+seed,p.y*2.5-time*.45))*.65+n(vec2(p.x*7.,p.y*6.-time*.8))*.35;
  float shape=smoothstep(.5,.1,abs(p.x-.5+(s-.5)*.3))*smoothstep(0.,.25,p.y)*(1.-smoothstep(.5,1.,p.y));
  gl_FragColor=vec4(vec3(.05,.045,.04),shape*s*.38);
}`

function logs(){
  const group=new THREE.Group()
  const wood=lit(new THREE.MeshStandardMaterial({color:'#4a3322',roughness:.9,map:detailTexture('wood','albedo'),
    normalMap:detailTexture('wood','normal')}),{key:'log'})
  const charred=lit(new THREE.MeshStandardMaterial({color:'#1a1512',roughness:.95,emissive:new THREE.Color('#ff4a10'),emissiveIntensity:.0,
    normalMap:detailTexture('wood','normal')}),{key:'char'})
  charred.userData.glow=true
  const geo=new THREE.CylinderGeometry(.06,.07,.72,8)
  for(let i=0;i<5;i++){
    const a=i/5*Math.PI*2
    const m=new THREE.Mesh(geo,i%2?wood:charred)
    m.position.set(Math.cos(a)*.13,.17,Math.sin(a)*.13)
    m.rotation.set(0,-a,Math.PI/2-.55)
    m.rotateOnAxis(new THREE.Vector3(0,0,1),0)
    group.add(m)
  }
  // Glowing coals in the middle.
  const coals=new THREE.Mesh(new THREE.CircleGeometry(.2,16).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({color:new THREE.Color(1.2,.3,.05)}))
  coals.position.y=.06
  group.add(coals)
  return {group,charred}
}

export async function loadCampfire(){
  if(ring)return
  const g=await new GLTFLoader().loadAsync(new URL('../../assets/models/stone_fire_pit/stone_fire_pit.'+(packedModels?'glb':'gltf'),import.meta.url).href)
  ring=g.scene
  const box=new THREE.Box3().setFromObject(ring)
  const size=box.getSize(new THREE.Vector3())
  const s=1.05/Math.max(size.x,size.z)
  ring.scale.setScalar(s)
  ring.position.y=-box.min.y*s
  ring.traverse(o=>{if(o.isMesh)lit(o.material,{key:'prop'})})
}

export class Campfire{
  constructor({intensity=1}={}){
    if(!ring)throw Error('Call loadVisuals() before creating a campfire')
    this.object=new THREE.Group()
    this.object.name='campfire'
    this.object.userData.campfire=this
    this.object.add(ring.clone())
    const {group,charred}=logs()
    this.charred=charred
    this.object.add(group)
    this.flames=[]
    for(let i=0;i<3;i++){
      const m=new THREE.ShaderMaterial({uniforms:{time,seed:{value:i*.37},power:{value:1.5},toCam:env.toCam,facing:{value:0}},vertexShader:flameVS,fragmentShader:flameFS,
        transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,side:THREE.DoubleSide})
      const f=new THREE.Mesh(new THREE.PlaneGeometry(.8,1.35),m)
      f.position.y=.06+.675
      f.rotation.y=i*Math.PI/3
      f.renderOrder=3
      this.flames.push(f)
      this.object.add(f)
    }
    {
      const m=new THREE.ShaderMaterial({uniforms:{time,seed:{value:.71},power:{value:1.6},toCam:env.toCam,facing:{value:1}},
        vertexShader:billboardVS,fragmentShader:flameFS,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false})
      const f=new THREE.Mesh(new THREE.PlaneGeometry(.7,1.1).translate(0,.5,0),m)
      f.frustumCulled=false
      f.renderOrder=4
      this.flames.push(f)
      this.object.add(f)
    }
    const n=48,pos=new Float32Array(n*3),seed=new Float32Array(n)
    for(let i=0;i<n;i++){pos.set([(Math.random()-.5)*.35,.2,(Math.random()-.5)*.35],i*3);seed[i]=Math.random()}
    const eg=new THREE.BufferGeometry()
    eg.setAttribute('position',new THREE.BufferAttribute(pos,3))
    eg.setAttribute('seed',new THREE.BufferAttribute(seed,1))
    this.embers=new THREE.Points(eg,new THREE.ShaderMaterial({uniforms:{time},vertexShader:emberVS,fragmentShader:emberFS,
      transparent:true,blending:THREE.AdditiveBlending,depthWrite:false}))
    this.embers.frustumCulled=false
    this.object.add(this.embers)
    for(let i=0;i<2;i++){
      const s=new THREE.Mesh(new THREE.PlaneGeometry(1.1,2.6),new THREE.ShaderMaterial({uniforms:{time,seed:{value:i*3.1}},
        vertexShader:flameVS,fragmentShader:smokeFS,transparent:true,depthWrite:false,side:THREE.DoubleSide}))
      s.position.y=1.2+.2*i
      s.rotation.y=i*Math.PI/2
      s.renderOrder=2
      this.object.add(s)
    }
    this.intensity=intensity
    this.lit=true
    this.slot=slots.indexOf(null)
    if(this.slot<0)console.warn('More than '+MAX_FIRES+' fires: this one gives no light')
    else slots[this.slot]=this
    this._p=new THREE.Vector3()
  }
  setLit(on){
    this.lit=on
    for(const f of this.flames)f.visible=on
    this.embers.visible=on
    return this
  }
  // Call every frame (createVisuals registers this automatically).
  update(dt,elapsed){
    time.value=elapsed
    const flick=.82+.12*Math.sin(elapsed*13.1)+.07*Math.sin(elapsed*23.7+1.3)+.05*Math.sin(elapsed*5.3)
    this.charred.emissiveIntensity=this.lit?1.6*flick:0
    if(this.slot<0)return
    this.object.getWorldPosition(this._p)
    fireShadows(this.slot,this._p.x,this._p.z)
    env.fireP.value[this.slot].set(this._p.x,this._p.y+.55,this._p.z,9)
    env.fireC.value[this.slot].set(1,.48,.16).multiplyScalar(this.lit?16*this.intensity*flick:0)
  }
  dispose(){
    if(this.slot>=0){slots[this.slot]=null;env.fireC.value[this.slot].set(0,0,0)}
    this.object.removeFromParent()
  }
}
export const createCampfire=opts=>new Campfire(opts)

// A lamp's light: one of the fire slots the campfire leaves free, with the same wall-aware falloff.
// Returns null when every slot is taken (the lamp still glows, it just lights no floor).
export function claimLight(){
  const slot=slots.indexOf(null)
  if(slot<0)return null
  const self={}
  slots[slot]=self
  self.set=(x,y,z,reach,r,g,b)=>{
    fireShadows(slot,x,z)
    env.fireP.value[slot].set(x,y,z,reach)
    env.fireC.value[slot].set(r,g,b)
  }
  self.release=()=>{slots[slot]=null;env.fireC.value[slot].set(0,0,0)}
  return self
}
