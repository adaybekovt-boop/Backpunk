import * as THREE from 'three'
import {atmosphere} from './atmosphere.js'
import {views} from './views.js'
import {generate} from './generate.js'
import {buildScene} from './scene.js'
import {env} from './render/lighting.js'
import {quality} from './atmosphere.js'
import {loadVisuals,createVisuals} from './visuals/index.js'

const query=new URLSearchParams(location.search)
const seed=query.get('seed')??crypto.randomUUID()
const world=generate(seed)
document.title='The Complex · '+seed
const renderer=new THREE.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
renderer.info.autoReset=false
document.body.append(renderer.domElement)
await loadVisuals()
const {scene,fixtures,mounted,bake}=buildScene(world,{renderer})
const frames=views(world)
const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2000)
const left=Math.min(...world.rooms.map(r=>r.x)),right=Math.max(...world.rooms.map(r=>r.x+r.w))
const topZ=Math.min(...world.rooms.map(r=>r.z)),bottom=Math.max(...world.rooms.map(r=>r.z+r.d))
const render=atmosphere(renderer,scene,camera,mounted)
let x,z,span,angle,rotation=.5
const yaw=()=>angle ? +(query.get('yaw')??rotation) : 0
function draw() {
  const w=span*innerWidth/innerHeight
  Object.assign(camera,{left:-w/2,right:w/2,top:span/2,bottom:-span/2})
  const a=yaw(),s=Math.sin(a),c=Math.cos(a)
  camera.position.set(x+700*Math.sin(angle)*s,700*Math.cos(angle),z+700*Math.sin(angle)*c)
  camera.up.set(-s*Math.cos(angle),Math.sin(angle),-c*Math.cos(angle))
  camera.lookAt(x,0,z)
  camera.updateProjectionMatrix()
}
// Per-frame hooks: animation mixers, game logic. Each gets (delta seconds, elapsed seconds).
const onFrame=new Set()
const clock=new THREE.Timer()
function frame(t){
  clock.update(t)
  const dt=Math.min(clock.getDelta(),.1)
  for(const f of onFrame)f(dt,clock.getElapsed())
  renderer.info.reset()
  render(x,z,span,angle,yaw())
  requestAnimationFrame(frame)
}
function home(){
  x=(left+right)/2;z=(topZ+bottom)/2
  span=Math.max((right-left)*innerHeight/innerWidth,bottom-topZ)*1.08
  angle=0
  draw()
}
function focus(cx,cz,size=15,tilt=.92,az=.5) {rotation=az;x=cx;z=cz;span=size;angle=tilt;draw()}
function resize(){renderer.setSize(innerWidth,innerHeight);draw()}
renderer.setSize(innerWidth,innerHeight)
home()
const initial=query.get('view') || (query.has('seed')?'map':'yellow')
if(Object.hasOwn(frames,initial))focus(...frames[initial])
if (query.has('x')) focus(+query.get('x'),+query.get('z'),+(query.get('span')||15),+(query.get('tilt')??.56))
addEventListener('resize',resize)
function pan(dx,dz) {
  const a=yaw(),s=Math.sin(a),c=Math.cos(a)
  x+=dx*c+dz*s/Math.cos(angle)
  z+=-dx*s+dz*c/Math.cos(angle)
}
addEventListener('wheel',e=>{
  e.preventDefault()
  const next=THREE.MathUtils.clamp(span*Math.exp(e.deltaY*.0015),4,Math.max(800,(right-left)*innerHeight/innerWidth*1.1))
  pan((e.clientX-innerWidth/2)*(span-next)/innerHeight,(e.clientY-innerHeight/2)*(span-next)/innerHeight)
  span=next
  draw()
},{passive:false})
addEventListener('dblclick',e=>{
  if(span<22)return home()
  pan((e.clientX-innerWidth/2)*span/innerHeight,(e.clientY-innerHeight/2)*span/innerHeight)
  focus(x,z,11,.92,rotation)
})
let last
addEventListener('pointerdown',e=>{last=e;renderer.domElement.setPointerCapture(e.pointerId)})
addEventListener('pointermove',e=>{
  if(!last)return
  pan((last.clientX-e.clientX)*span/innerHeight,(last.clientY-e.clientY)*span/innerHeight)
  last=e; draw()
})
addEventListener('pointerup',()=>{last=null})
addEventListener('pointercancel',()=>{last=null})
addEventListener('keydown',e=>{
  if(e.code==='KeyL')fixtures.visible=!fixtures.visible
  if(e.code==='KeyT')angle=angle?0:.92
  if(e.code==='KeyQ')rotation-=Math.PI/4
  if(e.code==='KeyE')rotation+=Math.PI/4
  const shortcut=['','yellow','residence','classroom','pool','red','chamber','household','gallery','showroom']
  if(/^Digit[1-9]$/.test(e.code))return focus(...frames[shortcut[Number(e.code.at(-1))]])
  if(e.code==='Home'||e.code==='Digit0')return home()
  if(e.code==='KeyN')location.assign('/')
  if(e.code==='KeyF')return focus(world.start.x,world.start.z,40,0)
  draw()
})
const built={scene,fixtures,mounted}
window.complex={world,focus,home,fixtures,frames,scene,camera,renderer,onFrame,bake,env,quality}
window.complex.visuals=createVisuals(window.complex)
if(query.get('demo')==='squad')(await import('./visuals/demo.js')).squad(window.complex)
requestAnimationFrame(frame)
