import assert from 'node:assert/strict'
import {generate} from '../src/generate.js'
import {verifyWorld,verifyWalkability} from './verify.js'

const seeds=['threshold','kelowna','echo-91','','Привет','茶室','🛗','0007',
  ...Array.from({length:1000},(_,i)=>i)]
const stats={}
const totals={worlds:0,rooms:0,blindDoors:0,wallLamps:0,openings:0}
for(const seed of seeds){
  const w=generate(seed)
  verifyWalkability(w,verifyWorld(w))
  totals.worlds++
  totals.rooms+=w.rooms.length
  totals.blindDoors+=w.anomalies.filter(a=>a.kind==='blindDoor').length
  totals.wallLamps+=w.lamps.filter(l=>l.mount).length
  totals.openings+=w.passages.length
  for(const r of w.rooms){
    const kind=w.areas[r.area].kind
    if(kind==='common'||kind==='chamber')continue
    const s=stats[kind]??={vertical:0,horizontal:0,totalArea:0,fullArea:0}
    if(r.w===4&&r.d>4)s.vertical++
    if(r.d===4&&r.w>4)s.horizontal++
    s.totalArea+=r.w*r.d
    if(r.w>=8&&r.d>=8)s.fullArea+=r.w*r.d
  }
}
for(const [kind,s] of Object.entries(stats)){
  assert.ok(Math.abs(s.vertical-s.horizontal)<.12*(s.vertical+s.horizontal),kind+' orientation bias')
  assert.ok(s.fullArea/s.totalArea>.75,kind+' too few full rooms')
}
console.table(stats)
console.log(totals)
