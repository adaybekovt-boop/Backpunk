import test from 'node:test'
import assert from 'node:assert/strict'
import {generate} from './src/generate.js'
import {views} from './src/views.js'

test('repeatability includes props, routes, distortions and lamps',()=>{
  assert.deepEqual(generate('test'),generate('test'))
  assert.notDeepEqual(generate('threshold').walls,generate('kelowna').walls)
})
test('graph, item bounds, campsite footprints and references on 50 seeds',()=>{
  for(let seed=0;seed<50;seed++){
    const w=generate(seed), seen=new Set([w.start.room])
    const adj=w.rooms.map(()=>[]),occupied=w.rooms.map(()=>[])
    for(const p of w.passages) if(p.kind!=='crawl'){
      adj[p.a].push(p.b);adj[p.b].push(p.a)
    }
    for(const id of seen)for(const next of adj[id])seen.add(next)
    assert.equal(seen.size,w.rooms.length)
    assert.ok(w.passages.length>w.rooms.length)
    assert.equal(new Set(w.items.map(i=>i.category)).size,3)
    assert.ok(w.bases.length && w.survivors.length && views(w).yellow)
    for(const o of [...w.items,...w.obstacles]){
      const r=w.rooms[o.room]
      assert.ok(o.x-o.w/2>=r.x+.14 && o.x+o.w/2<=r.x+r.w-.14 &&
        o.z-o.d/2>=r.z+.14 && o.z+o.d/2<=r.z+r.d-.14,seed+' '+JSON.stringify(o))
      for(const p of occupied[o.room]) assert.ok(Math.abs(p.x-o.x)>=(p.w+o.w)/2 ||
        Math.abs(p.z-o.z)>=(p.d+o.d)/2,seed+' '+JSON.stringify([p,o]))
      occupied[o.room].push(o)
    }
    for(const b of w.bases)for(const o of occupied[b.room]){
      assert.ok(Math.hypot(Math.max(0,Math.abs(b.x-o.x)-o.w/2),Math.max(0,Math.abs(b.z-o.z)-o.d/2))>=b.radius)
    }
    for(const a of w.anomalies){
      if(a.item!==undefined)assert.equal(w.items[a.item].room,a.room)
      if(a.obstacle!==undefined)assert.equal(w.obstacles[a.obstacle].room,a.room)
    }
  }
})

// Sample clear space on a 20 cm grid, dilating obstacles by the agent radius.
// This checks passability inside each room separately from graph reachability.
test('door centres stay connected after furnishing the three illustrated worlds',()=>{
  for(const seed of ['threshold','kelowna','echo-91']){
    const w=generate(seed)
    const solids=w.rooms.map(()=>[]),doors=w.rooms.map(()=>[])
    for(const p of w.passages){doors[p.a].push(p);doors[p.b].push(p)}
    for(const o of [...w.items,...w.obstacles])solids[o.room].push(o)
    for(const r of w.rooms){
      if(!solids[r.id].length) continue
      const width=r.w*5+1,depth=r.d*5+1,grid=new Uint8Array(width*depth)
      for(const obj of solids[r.id]){
        const lo=Math.ceil((obj.x-r.x-obj.w/2-.259)*5),hi=Math.floor((obj.x-r.x+obj.w/2+.259)*5)
        for(let z=Math.ceil((obj.z-r.z-obj.d/2-.259)*5);z<=(obj.z-r.z+obj.d/2+.259)*5;z++)
          grid.fill(1,Math.max(0,lo)+z*width,Math.min(width,hi+1)+z*width)
      }
      const index=({x,z})=>Math.max(3,Math.min(width-4,(x-r.x)*5))+width*Math.max(3,Math.min(depth-4,(z-r.z)*5))
      const q=[index(doors[r.id][0])]
      const diagnostic=()=>JSON.stringify([seed,r,solids[r.id],doors[r.id]])
      if(grid[q[0]])assert.fail(diagnostic())
      grid[q[0]]=2
      for(const pos of q){
        const x=pos%width,z=Math.floor(pos/width)
        function visit(j){if(!grid[j]){q.push(j);grid[j]=2}}
        if(x>3)visit(pos-1)
        if(x<width-4)visit(pos+1)
        if(z>3)visit(pos-width)
        if(z<depth-4)visit(pos+width)
      }
      for(const d of doors[r.id])if(grid[index(d)]!==2)assert.fail(diagnostic())
    }
  }
})
