import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {packGltf} from './scripts/pack-gltf.js'

test('GLB preserves the exact original independent buffer ranges and image payloads',t=>{
 const dir=mkdtempSync(join(tmpdir(),'backpunk-glb-'));t.after(()=>rmSync(dir,{recursive:true,force:true}))
 const model={asset:{version:'2.0'},buffers:[{uri:'a.bin',byteLength:5},{uri:'b.bin',byteLength:4}],
   bufferViews:[{buffer:0,byteOffset:1,byteLength:3},{buffer:1,byteLength:4}],images:[{uri:'c.jpg',name:'original'}],materials:[{name:'original'}]}
 for(const [n,b] of Object.entries({'a.bin':[0,1,2,3,4],'b.bin':[5,6,7,8],'c.jpg':[9,10,11]}))writeFileSync(join(dir,n),Buffer.from(b))
 const file=join(dir,'model.gltf');writeFileSync(file,JSON.stringify(model))
 const {bytes,consumed}=packGltf(file)
 assert.equal(consumed.size,4);assert.equal(bytes.readUInt32LE(8),bytes.length);assert.equal(bytes.toString('ascii',0,4),'glTF')
 const metaEnd=20+bytes.readUInt32LE(12),json=JSON.parse(bytes.subarray(20,metaEnd).toString('utf8'))
 const bin=bytes.subarray(metaEnd+8)
 assert.equal(bin.length,json.buffers[0].byteLength)
 const ranges=json.bufferViews.map(v=>[...bin.subarray(v.byteOffset,v.byteOffset+v.byteLength)])
 assert.deepEqual(ranges,[[1,2,3],[5,6,7,8],[9,10,11]]);assert.deepEqual(json.images[0],{name:'original',mimeType:'image/jpeg',bufferView:2})
 assert.deepEqual(json.materials,model.materials)
})
