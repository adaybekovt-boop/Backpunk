import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { generate } from '../src/generate.js'

export function start(port=4173) {
  const server=createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost')
    const path=url.pathname
    if(path==='/world.json'){
      res.setHeader('Content-Type','application/json')
      return res.end(JSON.stringify(generate(url.searchParams.get('seed')??crypto.randomUUID())))
    }
    const file=path==='/'?'/index.html':path
    if(!['/index.html','/node_modules/three/examples/jsm/geometries/RoundedBoxGeometry.js','/node_modules/three/build/three.module.js',
        '/node_modules/three/build/three.core.js'].includes(file) && !/^\/src\/([a-z0-9-]+\/)?[a-z0-9-]+\.js$/.test(file))
      return res.writeHead(404).end()
    try {
      const data=await readFile(new URL('..'+file,import.meta.url))
      res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html')
      res.end(data)
    } catch {res.writeHead(404).end()}
  })
  return server.listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+server.address().port))
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) start(Number(process.env.PORT||4173))
