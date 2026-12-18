import {makeItem,sizes} from './src/catalog.js'
import {model} from './src/props.js'
import {addBlindDoors,inDoorway} from './src/placement.js'
import {passagePolicy,walkDistances} from './src/routes.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {generate} from './src/generate.js'
import {verifyWorld,verifyWalkability} from './scripts/verify.js'

test('repeatability includes props, routes, distortions and lamps',()=>{
  assert.deepEqual(generate('test'),generate('test'))
  assert.notDeepEqual(generate('threshold').walls,generate('kelowna').walls)
})
test('geometry, contents, walking distance and references on 50 numeric seeds',()=>{
  for(let seed=0;seed<50;seed++)verifyWorld(generate(seed))
})
test('door centres stay connected on published and historically failing seeds',()=>{
  for(const seed of ['threshold','kelowna','echo-91',157,20,73,79,974]){
    const w=generate(seed)
    verifyWalkability(w,verifyWorld(w))
  }
})

test('wide openings protect both edges and the space on either side',()=>{
  // The former seed 79 case, kept as a geometry fixture even if IDs change.
  const opening={x:-46,z:-24,width:3.8,axis:'x'}
  const lounge={x:-47.29,z:-22.52,w:.98,d:2.36}
  assert.ok(inDoorway([opening],lounge))
  assert.ok(!inDoorway([{...opening,width:1.1}],lounge))
  assert.ok(inDoorway([{...opening,x:-24,z:-46,axis:'z'}],
    {x:-22.52,z:-47.29,w:2.36,d:.98}))
  assert.ok(!inDoorway([opening],{...lounge,z:-20}))
})

test('passage widths and loop probability are independent of room order',()=>{
  const kinds=generate(0).areas.map(a=>a.kind)
  for(const a of kinds)for(const b of kinds)assert.deepEqual(passagePolicy(a,b),passagePolicy(b,a))
})

test('a crawl cannot shorten the walking route',()=>{
  const rooms=[[0,0],[0,4],[4,4],[4,0]].map(([x,z],id)=>({id,x,z,w:4,d:4}))
  const passages=[
    {a:0,b:1,x:2,z:4},{a:1,b:2,x:4,z:6},{a:2,b:3,x:6,z:4},
    {a:0,b:3,x:4,z:2,kind:'crawl'}
  ]
  walkDistances(rooms,passages,0)
  assert.deepEqual(rooms.map(r=>r.distance),[0,4,8,12])
  assert.equal(rooms[3].depth,1)
})

test('all furniture parts rotate together around the declared centre',()=>{
  function parts(kind,turn){
    const calls=[]
    model((...args)=>calls.push(args),makeItem(kind,7,17,-29,turn))
    assert.ok(calls.length>0)
    return calls
  }
  const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-8)
  for(const k of Object.keys(sizes)){
    const base=parts(k,0)
    for(const turn of [1,2,3]){
      const current=parts(k,turn)
      assert.equal(current.length,base.length)
      for(const [j,part] of current.entries()){
        const original=base[j]
        let x=original[0]-17,z=original[2]+29
        for(let n=0;n<turn;n++) [x,z]=[z,-x]
        close(part[0],x+17);close(part[2],z-29)
        close(part[7],original[7]+turn*Math.PI/2)
        assert.deepEqual(part.slice(3,7),original.slice(3,7))
      }
    }
  }
})

test('the same partition can carry independent lamps on both faces',()=>{
  const w=generate('threshold')
  const sides=new Map()
  for(const l of w.lamps.filter(l=>l.mount==='wall')){
    if(!sides.has(l.wall))sides.set(l.wall,new Set())
    sides.get(l.wall).add(l.room)
  }
  assert.ok([...sides.values()].some(rooms=>rooms.size===2))
})

test('blind doors reject props on the mat, low ceilings, pools and slopes',()=>{
  function attempt({height=3,kind='common',slope=false,blocked=false,axis='x'}={}){
    const horizontal=axis==='x'
    const w={rooms:[{id:0,x:0,z:0,area:0,depth:.8,height}],areas:[{kind}],
      walls:[{a:0,b:null,axis,height,length:6,x:horizontal?3:0,z:horizontal?0:3}],
      items:blocked?[{room:0,x:horizontal?3:.8,z:horizontal?.8:3,w:.5,d:.5}]:[],
      obstacles:[],lamps:[],anomalies:[]}
    addBlindDoors(w,{doors:[[]],reserved:new Set(),slopes:new Set(slope?[0]:[])},{roll:()=>0})
    return w.anomalies.length
  }
  for(const axis of ['x','z']){
    assert.equal(attempt({axis}),1)
    for(const condition of [{height:2.13},{kind:'pool'},{slope:true},{blocked:true}]){
      assert.equal(attempt({axis,...condition}),0)
    }
  }
})
