// Renders each area at game zoom with the real GPU and places it next to its reference frame.
//   node scripts/compare.js            -> docs/visuals/*.jpg
// Needs refimages/ (reference frames, not in git) and Brave or BROWSER_PATH.
import { chromium } from 'playwright'
import { readFileSync, mkdirSync, writeFileSync, existsSync } from 'node:fs'
import { once } from 'node:events'
import { start } from './serve.js'

const pairs=[
  ['yellow','02-yellow-corridor','Yellow corridor'],
  ['chamber','03-column-hall','Column hall'],
  ['household','06-household','Kitchen'],
  ['red','11-red-district','Red district'],
  ['pool','09-tiled-pool','Tiled pool'],
  ['squad','16-outpost','Squad at a base'],
  ['squadTop','16-outpost','Squad, game camera (straight down)'],
  ['residence','05-residential','Residence'],
  ['classroom','07-classroom','Classroom'],
]
const out='docs/visuals'
mkdirSync(out,{recursive:true})
const server=start(0)
await once(server,'listening')
const url='http://127.0.0.1:'+server.address().port
const browser=await chromium.launch({executablePath:process.env.BROWSER_PATH||'/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  args:['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist']})
const W=1280,H=720
try{
  const page=await browser.newPage({viewport:{width:W,height:H}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.goto(url+'/viewer.html?seed=threshold&demo=squad')
  await page.waitForFunction(()=>window.complex?.frames?.squad,null,{timeout:120000})
  const shots={}
  for(const [view] of pairs){
    await page.evaluate(v=>window.complex.focus(...window.complex.frames[v]),view)
    await page.waitForTimeout(view.startsWith('squad')?3200:900)
    shots[view]=(await page.screenshot({type:'png'})).toString('base64')
  }
  const sheet=await browser.newPage({viewport:{width:W*2+24,height:H+56}})
  for(const [view,ref,label] of pairs){
    const refPath='refimages/'+ref+'.png'
    if(!existsSync(refPath)){console.log('missing',refPath);continue}
    const refData=readFileSync(refPath).toString('base64')
    const jpg=await sheet.evaluate(async([a,b,label,W,H])=>{
      const load=src=>new Promise(r=>{const i=new Image();i.onload=()=>r(i);i.src=src})
      const [ri,gi]=await Promise.all([load('data:image/png;base64,'+a),load('data:image/png;base64,'+b)])
      const c=document.createElement('canvas');c.width=W*2+24;c.height=H+56
      const g=c.getContext('2d')
      g.fillStyle='#111';g.fillRect(0,0,c.width,c.height)
      // Cover-fit the reference into the panel.
      const s=Math.max(W/ri.width,H/ri.height),rw=ri.width*s,rh=ri.height*s
      g.save();g.beginPath();g.rect(0,56,W,H);g.clip();g.drawImage(ri,(W-rw)/2,56+(H-rh)/2,rw,rh);g.restore()
      g.drawImage(gi,W+24,56,W,H)
      g.fillStyle='#ddd';g.font='22px -apple-system,Helvetica,sans-serif'
      g.fillText('Reference · '+label,12,36);g.fillText('Game (Three.js, seed threshold)',W+36,36)
      return c.toDataURL('image/jpeg',.88).split(',')[1]
    },[refData,shots[view],label,W,H])
    writeFileSync(`${out}/${view}.jpg`,Buffer.from(jpg,'base64'))
    console.log('wrote',`${out}/${view}.jpg`)
  }
  if(errors.length)console.log('ERRORS',errors)
}finally{await browser.close();server.close()}
