import * as THREE from 'three'

// Surface layers, in array order. Sources and licenses: assets/manifest.json, CREDITS.md.
export const LAYERS=['carpet','wallpaper','oldpaper','checker','pooltile','redplaster','concrete','woodfloor','plaster','linoleum','stone']
export const layer=Object.fromEntries(LAYERS.map((n,i)=>[n,i]))
const SIZE=1024

async function pixels(url,size=SIZE){
  try{
    const blob=await (await fetch(url)).blob()
    const bmp=await createImageBitmap(blob,{resizeWidth:size,resizeHeight:size,colorSpaceConversion:'none'})
    const c=new OffscreenCanvas(size,size),g=c.getContext('2d',{willReadFrequently:true})
    g.drawImage(bmp,0,0)
    return g.getImageData(0,0,size,size).data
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
  await Promise.all(LAYERS.map(async(name,i)=>{
    const base=new URL('../../assets/textures/'+name+'/',import.meta.url).href
    const has=manifest.textures[name]?.maps??['albedo','normal','rough','ao']
    const [a,o,nm,r]=await Promise.all(['albedo','ao','normal','rough'].map(m=>has.includes(m)?pixels(base+m+'.jpg'):null))
    for(let p=0,q=i*plane;p<plane;p+=4,q+=4){
      albedo[q]=a?a[p]:200;albedo[q+1]=a?a[p+1]:200;albedo[q+2]=a?a[p+2]:200;albedo[q+3]=o?o[p]:255
      normal[q]=nm?nm[p]:128;normal[q+1]=nm?nm[p+1]:128;normal[q+2]=nm?nm[p+2]:255;normal[q+3]=r?r[p]:200
    }
  }))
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
