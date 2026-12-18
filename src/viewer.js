import * as THREE from 'three'
import {generate} from './generate.js'
import {buildScene} from './scene.js'

const query=new URLSearchParams(location.search)
const seed=query.get('seed')??crypto.randomUUID()
const world=generate(seed)
document.title='The Complex · '+seed
const {scene,fixtures}=buildScene(world)
const renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setPixelRatio(Math.min(2,devicePixelRatio))
document.body.append(renderer.domElement)
const camera=new THREE.OrthographicCamera(-1,1,1,-1,.1,2000)
const left=Math.min(...world.rooms.map(r=>r.x)),right=Math.max(...world.rooms.map(r=>r.x+r.w))
const topZ=Math.min(...world.rooms.map(r=>r.z)),bottom=Math.max(...world.rooms.map(r=>r.z+r.d))
let x,z,span,angle
function draw() {
  const w=span*innerWidth/innerHeight
  Object.assign(camera,{left:-w/2,right:w/2,top:span/2,bottom:-span/2})
  camera.position.set(x,700*Math.cos(angle),z+700*Math.sin(angle))
  camera.up.set(0,Math.sin(angle),-Math.cos(angle))
  camera.lookAt(x,0,z)
  camera.updateProjectionMatrix()
  renderer.render(scene,camera)
}
function home(){
  x=(left+right)/2;z=(topZ+bottom)/2
  span=Math.max((right-left)*innerHeight/innerWidth,bottom-topZ)*1.08
  angle=0
  draw()
}
function focus(cx,cz,size=15,tilt=.56) {x=cx;z=cz;span=size;angle=tilt;draw()}
function resize(){renderer.setSize(innerWidth,innerHeight);draw()}
renderer.setSize(innerWidth,innerHeight)
home()
if (query.has('x')) focus(+query.get('x'),+query.get('z'),+(query.get('span')||15),+(query.get('tilt')??.56))
addEventListener('resize',resize)
addEventListener('wheel',e=>{
  e.preventDefault()
  const next=THREE.MathUtils.clamp(span*Math.exp(e.deltaY*.0015),4,800)
  x+=(e.clientX-innerWidth/2)*(span-next)/innerHeight
  z+=(e.clientY-innerHeight/2)*(span-next)/innerHeight/Math.cos(angle)
  span=next
  draw()
},{passive:false})
let last
addEventListener('pointerdown',e=>{last=e;renderer.domElement.setPointerCapture(e.pointerId)})
addEventListener('pointermove',e=>{
  if(!last)return
  x-=(e.clientX-last.clientX)*span/innerHeight
  z-=(e.clientY-last.clientY)*span/innerHeight/Math.cos(angle)
  last=e; draw()
})
addEventListener('pointerup',()=>{last=null})
addEventListener('pointercancel',()=>{last=null})
addEventListener('keydown',e=>{
  if(e.code==='KeyL')fixtures.visible=!fixtures.visible
  if(e.code==='KeyT')angle=angle?0:.56
  if(e.code==='Home'||e.code==='Digit0')home()
  if(e.code==='KeyN')location.assign('/')
  if(e.code==='KeyF')focus(world.start.x,world.start.z,40,0)
  draw()
})
window.complex={world,focus,home,fixtures}
