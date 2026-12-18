import {chromium} from 'playwright'
import assert from 'node:assert/strict'
// Compare two local previews without ever opening a real user's browser profile.
const [oldURL,newURL]=process.argv.slice(2).map(s=>new URL(s))
if(!oldURL||!newURL||[oldURL,newURL].some(u=>!['localhost','127.0.0.1','[::1]'].includes(u.hostname))||oldURL.origin===newURL.origin)throw Error('Pass two different localhost preview origins: main first, candidate second')
oldURL.searchParams.set('seed','threshold');newURL.searchParams.set('seed','threshold')
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_PATH||undefined,args:process.env.SOFTWARE==='1'?['--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]})
try{
const ctx=await browser.newContext({viewport:{width:800,height:500},deviceScaleFactor:1})
const page=await ctx.newPage(),errors=[]
page.on('pageerror',e=>errors.push(e.message))
await page.addInitScript(()=>{const raf=requestAnimationFrame.bind(window);window.requestAnimationFrame=cb=>cb.name==='frame'?0:raf(cb)})
const awaitBoot=()=>page.waitForFunction(()=>!!window.backpunk,null,{timeout:180000})
await page.goto(oldURL.href,{waitUntil:'commit'});await awaitBoot()
await page.locator('[data-menu=new]').click({timeout:60000})
await page.waitForFunction(()=>window.backpunk.isPlaying())
const save=await page.evaluate(()=>{
 const bp=window.backpunk;bp.sim.selectBase(0)
 for(let i=0;i<5000 && bp.sim.state.phase!=='active';i++)bp.sim.step(.05)
 const u=bp.sim.state.squad[0]
 bp.sim.commandScavenge(u.id)
 bp.saveGame();return JSON.parse(localStorage.getItem('backpunk.save.v1'))
})
assert.equal(save.state.phase,'active')
console.log('Original save recorded:',save.seed,save.state.phase,'reserved',save.state.items.filter(i=>i.status==='reserved').length)
let block=true
// The authentically generated main save is placed in the optimized localhost origin; no real storage used.
await page.addInitScript(s=>{if(location.origin===s.origin)localStorage.setItem('backpunk.save.v1',JSON.stringify(s.save))},{save,origin:newURL.origin})
await page.route('**/assets/models/creature/creature.glb',route=>block?route.abort('failed'):route.continue())
await page.goto(newURL.href,{waitUntil:'commit'});await awaitBoot()
await page.locator('[data-menu=continue]').click({timeout:60000})
await page.waitForFunction(()=>/Не удалось|Could not load/.test(document.querySelector('[data-el=menu-foot]')?.textContent??''),null,{timeout:60000})
assert.equal(await page.evaluate(()=>window.backpunk.isPlaying()),false)
assert.equal(await page.evaluate(()=>document.getElementById('loading').classList.contains('done')),true)
const onError=await page.evaluate(()=>JSON.parse(localStorage.getItem('backpunk.save.v1')));assert.deepEqual(onError,save)
block=false;await page.reload({waitUntil:'commit'});await awaitBoot()
await page.locator('[data-menu=continue]').click({timeout:60000})
await page.waitForFunction(()=>window.backpunk.isPlaying(),null,{timeout:60000})
const observed=await page.evaluate(()=>{
 const s=window.backpunk.sim.serialize();return {rng:s.rng,gameTime:s.gameTime,stock:s.stockpile,phase:s.phase,squad:s.squad.map(u=>u.id),items:s.items.map(x=>x.status)}
})
assert.equal(observed.phase,'active');assert.equal(observed.rng,save.state.rng);assert.equal(observed.gameTime,save.state.gameTime)
assert.deepEqual(observed.stock,save.state.stockpile);assert.deepEqual(observed.squad,save.state.squad.map(u=>u.id));assert.deepEqual(observed.items,save.state.items.map(x=>x.status))
assert.deepEqual(errors,[])
console.log('PASS: real menu click; failed deferred model leaves menu and save intact; reload + Continue restored original RNG, time, stockpile, every item status and squad.')
}finally{await browser.close()}
