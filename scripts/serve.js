import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { generate } from '../src/generate.js'

const types={'.js':'text/javascript','.html':'text/html','.json':'application/json','.gltf':'model/gltf+json',
  '.bin':'application/octet-stream','.jpg':'image/jpeg','.png':'image/png','.glb':'model/gltf-binary','.wav':'audio/wav','.mp3':'audio/mpeg','.ogg':'audio/ogg','.svg':'image/svg+xml','.webp':'image/webp','.css':'text/css'}
// Served paths: the page, project sources, three.js and its example modules, and the CC0 assets.
const allowed=file=>['/index.html','/viewer.html','/node_modules/three/build/three.module.js','/node_modules/three/build/three.core.js'].includes(file)
  || /^\/src\/(?:[a-z0-9-]+\/)?[a-z0-9-]+\.js$/.test(file)
  || /^\/node_modules\/three\/examples\/jsm\/[\w/.-]+\.js$/.test(file)
  || /^\/vendor\/three\/[\w/.-]+\.js$/.test(file)
  || /^\/assets\/[\w/.-]+\.(?:json|gltf|glb|bin|jpg|png|webp|svg|wav|mp3|ogg|css)$/.test(file)

export function start(port=4173) {
  const server=createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost')
    const path=url.pathname
    if(path==='/world.json'){
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify(generate(url.searchParams.get('seed')??crypto.randomUUID())))
    }
    const file=path==='/'?'/index.html':decodeURIComponent(path)
    if(file.includes('..') || !allowed(file)) return res.writeHead(404).end()
    try {
      const data=await readFile(new URL('..'+file,import.meta.url))
      res.setHeader('Content-Type',types[file.slice(file.lastIndexOf('.'))]||'application/octet-stream')
      if(file.startsWith('/assets/'))res.setHeader('Cache-Control','max-age=3600')
      res.end(data)
    } catch {res.writeHead(404).end()}
  })
  return server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) start(Number(process.env.PORT||4173))
