// Capture frames with the real GPU. Usage:
//   node scripts/look.js out-dir view[,view...] [--seed=threshold] [--size=1600x1000] [--dpr=1] [--fps] [--headed] [--squad]
// Views are names from window.complex.frames, or x:z:span:tilt:yaw.
import { chromium } from 'playwright'
import { mkdirSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const args=process.argv.slice(2)
const flag=(n,d)=>{const a=args.find(a=>a.startsWith('--'+n));return a?(a.includes('=')?a.split('=')[1]:true):d}
const [out='shots',list='yellow']=args.filter(a=>!a.startsWith('--'))
const seed=flag('seed','threshold')
const [w,h]=String(flag('size','1600x1000')).split('x').map(Number)
mkdirSync(out,{recursive:true})
const server=start(0)
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({
  executablePath:process.env.BROWSER_PATH||'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  headless:!flag('headed',false),
  args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist',...(flag('vsync')?[]:['--disable-gpu-vsync','--disable-frame-rate-limit'])]})
const errors=[]
try{
  const page=await browser.newPage({viewport:{width:w,height:h},deviceScaleFactor:Number(flag('dpr',1))})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errors.push(m.text().slice(0,2000))})
  const t0=Date.now()
  await page.goto(url+'/viewer.html?seed='+seed+(flag('squad')?'&demo=squad':''))
  await page.waitForFunction(()=>window.complex?.ready??window.complex,null,{timeout:120000})
  console.log('loaded in',Date.now()-t0,'ms', await page.evaluate(()=>navigator.userAgent.match(/Chrome\/[\d.]+/)?.[0]),
    await page.evaluate(()=>{const gl=window.complex.renderer.getContext();const e=gl.getExtension('WEBGL_debug_renderer_info');return e?gl.getParameter(e.UNMASKED_RENDERER_WEBGL):'?'}))
  for(const name of list.split(',')){
    const ok=await page.evaluate(name=>{
      const {frames,focus}=window.complex
      if(name.includes(':')){const v=name.split(':').map(Number);focus(...v);return true}
      if(!frames[name])return false
      focus(...frames[name]);return true
    },name)
    if(!ok){console.log('no view',name);continue}
    await page.waitForTimeout(700)
    await page.screenshot({path:`${out}/${name.replace(/[:.]/g,'_')}.png`})
    if(flag('fps')){
      const r=await page.evaluate(()=>new Promise(res=>{
        let n=0,t0=performance.now()
        const tick=t=>{n++;if(t-t0<4000)requestAnimationFrame(tick);else res({fps:n*1000/(t-t0),info:window.complex.renderer.info.render})}
        requestAnimationFrame(tick)}))
      console.log(name,'fps',r.fps.toFixed(1),'calls',r.info.calls,'tris',r.info.triangles)
    }
    console.log('shot',name)
  }
}finally{
  if(errors.length)console.log('ERRORS:\n'+[...new Set(errors)].join('\n'))
  await browser.close();server.close()
}
