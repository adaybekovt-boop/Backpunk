import * as THREE from 'three'

// Surface layers, in array order. Sources and licenses: assets/manifest.json, CREDITS.md.
export const LAYERS=['carpet','wallpaper','oldpaper','checker','pooltile','redplaster','concrete','woodfloor','plaster','linoleum','stone']
export const layer=Object.fromEntries(LAYERS.map((n,i)=>[n,i]))
const SIZE=1024

let scratch
async function pixels(url,size=SIZE){
  try{
    const blob=await (await fetch(url)).blob()
    const bmp=await createImageBitmap(blob,{resizeWidth:size,resizeHeight:size,colorSpaceConversion:'none'})
    // Drawing and reading are synchronous: all in-flight requests may safely reuse a canvas.
    try{
      scratch??=new OffscreenCanvas(size,size).getContext('2d',{willReadFrequently:true})
      scratch.drawImage(bmp,0,0)
      return scratch.getImageData(0,0,size,size).data
    }finally{bmp.close()}
  }catch{return null}
}

function arrayTexture(data,count,srgb){
  const t=new THREE.DataArrayTexture(data,SIZE,SIZE,count)
  t.wrapS=t.wrapT=THREE.RepeatWrapping
  t.magFilter=THREE.LinearFilter
  t.minFilter=THREE.LinearMipmapLinearFilter
  t.generateMipmaps=true
  t.anisotropy=8
  t.colorSpace=srgb?THREE.SRGBColorSpace:THREE.NoColorSpace
  t.needsUpdate=true
  return t
}

// Two arrays keep one material for every wall and floor:
// albedo.rgb + ambient occlusion in alpha, and normal.xyz + roughness in alpha.
export async function surfaceTextures(){
  const n=LAYERS.length, plane=SIZE*SIZE*4
  const albedo=new Uint8Array(plane*n), normal=new Uint8Array(plane*n)
  // Only request the maps a texture ships with (assets/manifest.json), so no 404s reach the console.
  const manifest=await (await fetch(new URL('../../assets/manifest.json',import.meta.url))).json()
  // Limit decoded layers in flight; 11 layers × 4 maps × 4 MiB otherwise peak together.
  let next=0
  async function fillLayer(i){
    const name=LAYERS[i]
    const base=new URL('../../assets/textures/'+name+'/',import.meta.url).href
    const has=manifest.textures[name]?.maps??['albedo','normal','rough','ao']
    const [a,o,nm,r]=await Promise.all(['albedo','ao','normal','rough'].map(m=>has.includes(m)?pixels(base+m+'.jpg'):null))
    for(let p=0,q=i*plane;p<plane;p+=4,q+=4){
      albedo[q]=a?a[p]:200;albedo[q+1]=a?a[p+1]:200;albedo[q+2]=a?a[p+2]:200;albedo[q+3]=o?o[p]:255
      normal[q]=nm?nm[p]:128;normal[q+1]=nm?nm[p+1]:128;normal[q+2]=nm?nm[p+2]:255;normal[q+3]=r?r[p]:200
    }
  }
  async function worker(){while(next<n)await fillLayer(next++)}
  await Promise.all(Array.from({length:Math.min(3,n)},worker))
  scratch=null
  return {albedo:arrayTexture(albedo,n,true),normal:arrayTexture(normal,n,false)}
}

// Single detail sets for props and characters.
const cache=new Map()
export function detailTexture(name,map){
  const key=name+'/'+map
  if(!cache.has(key)){
    const t=new THREE.TextureLoader().load(new URL('../../assets/textures/'+name+'/'+map+'.jpg',import.meta.url).href)
    t.wrapS=t.wrapT=THREE.RepeatWrapping
    t.anisotropy=8
    t.colorSpace=map==='albedo'?THREE.SRGBColorSpace:THREE.NoColorSpace
    cache.set(key,t)
  }
  return cache.get(key)
}
