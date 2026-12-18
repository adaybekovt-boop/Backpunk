// Losslessly wrap a source glTF, its original buffer and its original images in one GLB.
// No transcoding, mesh simplification, texture resampling or change in material parameters.
import {readFileSync} from 'node:fs'
import {dirname,resolve,sep,extname} from 'node:path'
const align=n=>Math.ceil(n/4)*4
export function packGltf(file){
  const json=JSON.parse(readFileSync(file,'utf8')), dir=dirname(resolve(file))
  const consumed=new Set([resolve(file)]), parts=[], offsets=[]
  let length=0
  function resource(uri){
    if(typeof uri!=='string'||/^[a-z]+:|^\/\/|[?#]/i.test(uri))throw Error('Expected a local resource in '+file+': '+uri)
    const path=resolve(dir,decodeURIComponent(uri))
    if(!path.startsWith(dir+sep))throw Error('Resource outside model folder: '+uri)
    consumed.add(path);return readFileSync(path)
  }
  function add(data){
    const at=length;parts.push([at,data]);length=align(at+data.length);return at
  }
  for(const b of json.buffers??[]){
    const bytes=resource(b.uri)
    if(bytes.length!==b.byteLength)throw Error('Buffer length mismatch: '+file)
    offsets.push(add(bytes))
  }
  json.bufferViews??=[]
  for(const v of json.bufferViews){
    if(!Number.isInteger(offsets[v.buffer]))throw Error('Invalid buffer: '+file)
    v.byteOffset=(v.byteOffset??0)+offsets[v.buffer];v.buffer=0
  }
  const types={'.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'}
  for(const image of json.images??[]){
    if(!image.uri)continue
    const bytes=resource(image.uri),offset=add(bytes),mime=image.mimeType??types[extname(image.uri).toLowerCase()]
    if(!mime)throw Error('Unknown image type in '+file)
    image.bufferView=json.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length})-1
    image.mimeType=mime;delete image.uri
  }
  json.buffers=[{byteLength:length}]
  const meta=Buffer.from(JSON.stringify(json)),jl=align(meta.length)
  const bytes=Buffer.alloc(12+8+jl+8+length)
  bytes.writeUInt32LE(0x46546c67,0);bytes.writeUInt32LE(2,4);bytes.writeUInt32LE(bytes.length,8)
  bytes.writeUInt32LE(jl,12);bytes.writeUInt32LE(0x4e4f534a,16)
  bytes.fill(32,20,20+jl);meta.copy(bytes,20)
  bytes.writeUInt32LE(length,20+jl);bytes.writeUInt32LE(0x004e4942,24+jl)
  for(const [at,data] of parts)data.copy(bytes,28+jl+at)
  return {bytes,consumed}
}
