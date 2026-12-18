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
  const errors=[]
  const page=await browser.newPage({viewport:{width:1800,height:1300}})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
  for (const seed of ['threshold','kelowna','echo-91']) {
    await page.goto(url+'/viewer.html?seed='+seed)
    await page.waitForFunction(()=>window.complex!==undefined,null,{timeout:15000})
    await page.screenshot({path:'screenshots/'+seed+'.png'})
    console.log(seed,await page.evaluate(()=>window.complex.world.rooms.length))
    if (seed==='threshold') {
      await page.setViewportSize({width:1440,height:960})
      for(const name of ['yellow','classroom','residence','pool','detail','red','household','chamber','gallery','showroom','outpost','slope']){
        const frame=await page.evaluate(name=>{
          const {frames,focus}=window.complex
          if(!frames[name])return
          focus(...frames[name])
          return frames[name]
        },name)
        if(!frame)continue
        console.log(name,frame)
        await page.screenshot({path:'screenshots/'+name+'.png'})
      }
      await page.setViewportSize({width:1800,height:1300})
    }
  }
  await page.keyboard.press('1')
  await page.keyboard.press('t')
  await page.mouse.wheel(0,-120)
  await page.keyboard.press('0')
  const same=await page.evaluate(async()=>{
    const data=await (await fetch('/world.json?seed=echo-91')).json()
    return JSON.stringify(data)===JSON.stringify(window.complex.world)
  })
  if(!same)throw Error('Browser world differs from Node export')
  if(errors.length)throw Error(errors.join('\n'))
  console.log('Node and browser data match. WebGL reported no errors.')
} finally {await browser?.close();server.close()}
