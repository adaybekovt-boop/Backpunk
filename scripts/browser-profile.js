// Measure the built browser entry with a fresh profile and its normal assets. No shipped code or settings are instrumented.
// PORT=4174 npm run preview, then: node scripts/browser-profile.js http://127.0.0.1:4174/
import {chromium} from 'playwright'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'

const base=process.argv[2] || 'http://127.0.0.1:4174/'
const seed=process.env.SEED || 'threshold'
const url=new URL(base);url.searchParams.set('seed',seed)
if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw Error('Use a local preview URL')
const full=process.env.FULL==='1'
const out=process.env.PERF_OUT
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined,args:process.env.SOFTWARE==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]})
try{
 const context=await browser.newContext({viewport:{width:640,height:360},deviceScaleFactor:1})
 const page=await context.newPage(), errors=[],resources=[],pending=new Set()
 page.on('pageerror',e=>errors.push(e.message))
 page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 context.on('response',r=>{if(r.status()>=400&&r.url().startsWith(url.origin))errors.push(r.status()+' '+r.url())})
 context.on('requestfinished',req=>{
   if(!req.url().startsWith(url.origin+'/'))return
   const p=req.sizes().then(s=>resources.push({name:req.url(),body:s.responseBodySize})).catch(()=>{}).finally(()=>pending.delete(p));pending.add(p)
 })
 await page.addInitScript(()=>{
   // Deterministic camera: the real renderer is driven explicitly for both revisions.
   const raf=requestAnimationFrame.bind(window)
   window.requestAnimationFrame=cb=>cb.name==='frame'?0:raf(cb)
   performance.setResourceTimingBufferSize(1500)
 })
 const cdp=await context.newCDPSession(page)
 await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true})
 if(process.env.THROTTLE==='1')await cdp.send('Network.emulateNetworkConditions',{offline:false,latency:15,downloadThroughput:6*1024*1024,uploadThroughput:1024*1024})
 await page.goto(url.href,{waitUntil:'commit'})
 await page.waitForFunction(()=>!!window.backpunk,null,{timeout:240000})
 const observed=()=>({requests:resources.length,bodyBytes:resources.reduce((n,e)=>n+e.body,0)})
 const menuNetwork=observed()
 const row=await page.evaluate(async full=>{
   const {sim,cam,gfx,ui,uiState,settings}=window.backpunk
   const gl=gfx.renderer.getContext(),ex=gl.getExtension('WEBGL_debug_renderer_info'),px=new Uint8Array(4)
   const now=performance.now.bind(performance), gpu=ex?gl.getParameter(ex.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER)
   const sample=()=>{gfx.syncAndRender(0,uiState);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)}
   const ready=now();sample();const firstScene=now()
   if(!ui.isMenuOpen())throw Error('Expected original main menu')
   await window.backpunk.newGame()
   if(!window.backpunk.isPlaying())throw Error('New Game did not enter play')
   const play=now()
   if(!full)return {ready,firstScene,play,gpu}
   sim.selectBase(0);for(let i=0;i<5000&&sim.state.phase!=='active';i++)sim.step(.05)
   if(sim.state.phase!=='active')throw Error('Base failed to activate')
   window.backpunk.saveGame()
   const save=JSON.parse(localStorage.getItem('backpunk.save.v1'))
   if(!save||!sim.restore(save.state))throw Error('Save/restore failed')
   const captures={},views={}
   Object.defineProperty(performance,'now',{value:()=>12000,configurable:true})
   for(const [view,span] of [['close',18],['map',0]]){
     if(span)cam.focus(sim.state.base.x,sim.state.base.z,span,false);else cam.overview()
     cam.update(1)
     const t=now();sample()
     views[view]={drawCalls:gfx.stats.calls,triangles:gfx.stats.triangles,readbackMs:now()-t}
     captures[view]=gfx.renderer.domElement.toDataURL()
   }
   delete performance.now
   return {ready,firstScene,play,gpu,views,captures,save:true,settings:{resolution:settings.resolution,bloom:settings.bloom,grain:settings.grain}}
 },full)
 if(out)mkdirSync(out,{recursive:true})
 for(const [view,img] of Object.entries(row.captures||{}))if(out)writeFileSync(join(out,view+'.png'),Buffer.from(img.split(',')[1],'base64'))
 delete row.captures
 await Promise.allSettled([...pending])
 const result={seed,full,...row,menuNetwork,completedNetwork:observed(),errors}
 if(out)writeFileSync(join(out,'report.json'),JSON.stringify(result,null,2)+'\n')
 console.log(JSON.stringify(result))
 if(errors.length)process.exitCode=1
}finally{await browser.close()}
