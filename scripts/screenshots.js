import { chromium } from 'playwright'
import { existsSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'
const server=start(0)
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const brave='/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
const executablePath=process.env.BROWSER_PATH ||
  (!existsSync(chromium.executablePath()) && existsSync(brave) ? brave:undefined)
let browser
try {
  browser=await chromium.launch({executablePath,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
  const page=await browser.newPage({viewport:{width:1800,height:1300}})
  page.on('pageerror',err=>console.error(err))
  page.on('console',msg=>{if(msg.type()==='error') console.error(msg.text())})
  for (const seed of ['threshold','kelowna','echo-91']) {
    await page.goto(url+'/?seed='+seed)
    await page.waitForFunction(()=>window.complex!==undefined,null,{timeout:15000})
    await page.screenshot({path:'screenshots/'+seed+'.png'})
    console.log(seed,await page.evaluate(()=>window.complex.world.rooms.length))
    if (seed==='threshold') {
      const view=await page.evaluate(()=>{
        const {world,focus}=window.complex
        const around=(a,b)=>Math.abs(a.x-b.x)<9 && Math.abs(a.z-b.z)<6
        const score=a=>world.items.filter(b=>around(a,b)).length+
          3*new Set(world.anomalies.filter(b=>around(a,b)).map(b=>b.kind)).size
        const p=world.anomalies.filter(a=>a.kind==='wrongScale').sort((a,b)=>score(b)-score(a))[0]
        focus(p.x,p.z,16,.57)
        return p
      })
      console.log('detail',view)
      await page.screenshot({path:'screenshots/detail.png'})
    }
  }
} finally {await browser?.close();server.close()}
