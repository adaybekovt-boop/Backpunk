// Local coordinates follow each furniture group's orientation.
export function model(box,o){
  const {x,z,kind,turn=0}=o,angle=turn*Math.PI/2
  const c=Math.cos(angle),s=Math.sin(angle)
  const W=turn%2?o.d:o.w,D=turn%2?o.w:o.d
  const dark='#30241b',wood='#85522d',oak='#b37b43',brass='#c8a967',iron='#49443a',ivory='#ddcda5'
  const b=(u,y,v,w,h,d,col,spin=0,lean=0)=>box(x+c*u+s*v,y+.012,z-s*u+c*v,w,h,d,col,angle+spin,lean)
  function top(u,v,w,d,h,col=oak) {
    for(const i of [-1,1])for(const j of [-1,1])b(u+i*(w/2-.075),0,v+j*(d/2-.07),.06,h-.05,.06,dark)
    b(u,h-.15,v,w-.09,.12,d-.08,wood)
    b(u,h-.06,v,w,.06,d,col)
  }
  function seat(u,v,dir=1){
    for(const i of [-1,1]) for(const j of [-1,1])b(u+i*.18,0,v+j*.18,.034,.45,.034,iron)
    b(u,.42,v,.48,.055,.43,oak)
    for(const i of [-1,1])b(u+i*.18,.4,v+.195*dir,.03,.44,.033,iron)
    b(u,.647,v+.21*dir,.47,.206,.046,wood)
    b(u,.82,v+.21*dir,.47,.035,.052,oak)
  }
  switch(kind){
    case 'pupil':
      top(0,-.23,1.04,.57,.72);seat(0,.27)
      if((x+z)%3>0) b(.21,.72,-.23,.29,.024,.21,ivory,.085)
      break
    case 'teacher':case 'coffee':
      top(0,0,W,D,o.h)
      b(-.26,o.h,0,.34,.045,.24,'#584934',.07)
      b(-.25,o.h+.04,0,.31,.015,.22,ivory,.07)
      b(.22,o.h,0,.26,.012,.35,'#e6d5b5',-.18)
      break
    case 'dining':
      top(0,0,1.61,.88,.75);b(0,.75,0,.52,.012,.86,ivory)
      for(const i of [-1,1])for(const j of [-1,1])seat(i*.44,j*.79,j)
      b(0,.77,0,.19,.12,.18,wood);b(0,.89,0,.1,.13,.1,'#888450')
      break
    case 'board':case 'landscape': {
      const art=kind==='landscape',h=art?1.09:1.21
      b(0,.81,0,W,h,.07,wood)
      b(0,.85,.038,W-.09,h-.08,.02,art?brass:dark)
      b(0,.89,.056,W-.16,h-.16,.012,art?'#91825b':'#263932')
      if(art){
        for(let i=-7;i<=7;i++)b(i*.101,.89,.067,.101,.24+.19*Math.cos(i*.53),.012,'#464830')
      } else {
        b(0,.82,.074,W,.044,.09,oak)
        b(-.75,.87,.084,.11,.017,.02,ivory)
        for(let j=0;j<4;j++)for(let i=0;i<4;i++)b(-1.28+i*.25,1.69-j*.116,.064,.095+(j+i)%3*.064,.012,.009,'#8c957c')
      }
      break
    }
    case 'shelf':case 'rack': {
      b(0,0,-D*.43,W,2,.053,dark)
      for(const k of [-1,1])b(k*(W/2-.035),0,0,.07,2,D,wood)
      for(let i=0;i<6;i++){
        b(0,.03+i*.39,0,W,.049,D,kind==='shelf'?wood:iron)
        if(i===5)continue
        if(kind==='rack'){
          for(let j=-1;j<=1;j++){
            const u=j*.5
            b(u,.08+i*.39,0,.44,.29,.44,j===0?'#90724d':'#60422d')
            b(u,.16+i*.39,.223,.17,.086,.008,ivory)
          }
        }else for(let j=0;j<10;j++){
          if((j+i)%7===0)continue
          const f=(j*3+i*7)%5
          b(-.48+j*.103,.081+i*.39,.04,.093,.202+f*.029,.263,
            ['#714436','#4a5747','#a97c47','#51443d','#85634b'][f])
          b(-.48+j*.103,.12+i*.39,.174,.087,.012,.009,brass)
        }
      }
      break
    }
    case 'television':
      b(0,0,0,1.32,.63,.61,wood)
      for(let i=-1;i<=1;i++)b(i*.416,.095,.313,.39,.45,.029,dark)
      b(0,.63,0,1.12,.83,.6,'#413124')
      b(-.074,.685,.265,.872,.697,.11,'#191713')
      b(-.074,.748,.309,.76,.56,.079,'#47514a')
      for(let i=0;i<6;i++)b(.45,.79+i*.04,.313,.128,.017,.017,iron)
      b(.45,1.19,.32,.08,.08,.047,brass)
      break
    case 'lounge':case 'armchair':{
      const count=kind==='lounge'?3:1, fabric=['#96683d','#786041','#9a713e','#665038'][Math.abs(Math.floor(x*6+z))%4]
      b(0,.09,0,W,.32,D,dark)
      for(const i of [-1,1])b(i*(W/2-.097),.26,0,.194,.46,D,fabric)
      const width=(W-.37)/count
      for(let i=0;i<count;i++){
        const u=(i-(count-1)/2)*width
        b(u,.32,.096,width-.012,.206,D-.27,fabric)
        b(u,.398,-D*.34,width-.011,.616,.29,fabric)
        for(const j of [-1,1])b(u+j*.13,.725,-D*.34+.145,.034,.034,.013,dark)
      }
      break
    }
    case 'locker':case 'fridge':
      b(0,0,0,W,1.84,D-.056,kind==='locker'?'#716750':'#c9bfa3')
      for(const i of [-1,1]){
        if(kind==='locker'){
          b(i*.243,.083,.241,.464,1.71,.04,'#938769')
          b(i*.243-.14,.86,.27,.042,.15,.04,iron)
          for(let j=0;j<4;j++)b(i*.243,1.53+j*.047,.265,.29,.022,.01,dark)
        }else{
          b(0,i<0?.055:1.327,.373,.82,i<0?1.24:.51,.064,ivory)
          b(-.31,i<0?.89:1.43,.42,.028,.28,.04,iron)
        }
      }
      break
    case 'kitchen':
      b(0,0,0,W,.88,.65,dark)
      b(0,.88,0,W,.064,.71,'#b8a987')
      for(let i=-2;i<=2;i++){
        for(const y of [.048,1.42]){
          b(i*.656,y,y>1?-.166:.301,.643,y>1?.67:.8,y>1?.365:.074,wood)
          b(i*.656,y+.056,y>1?.027:.345,.547,y>1?.55:.69,.031,'#956134')
          b(i*.656+.221,y+.23,y>1?.055:.379,.024,.113,.023,brass)
        }
      }
      b(-.29,.944,0,.83,.02,.48,iron);b(-.29,.969,0,.71,.01,.395,'#262522')
      b(-.29,.95,-.27,.037,.29,.047,iron);b(-.29,1.19,-.17,.04,.05,.227,iron)
      b(1.22,.94,0,.78,.034,.61,ivory)
      for(const i of [-1,1])for(const j of [-1,1]) b(1.22+i*.18,.978,j*.136,.211,.023,.211,dark)
      b(1.22,.19,.365,.63,.46,.04,iron)
      break
    case 'bunk':
      for(const i of [-1,1])for(const j of [-1,1]) b(i*1.01,0,j*.42,.051,1.97,.06,iron)
      for(const h of [.34,1.42]){
        b(0,h,0,2.05,.09,.9,iron);b(0,h+.09,0,2,.144,.86,'#9f9278')
        b(-.716,h+.24,0,.45,.111,.69,ivory)
        b(.417,h+.24,0,.99,.048,.873,'#706847')
      }
      break
    case 'tripod':
      for(let i=0;i<3;i++){
        const a=i*2*Math.PI/3
        b(.22*Math.cos(a),0,-.22*Math.sin(a),.038,1.4,.04,iron,a,.325)
      }
      b(0,1.33,0,.43,.272,.52,iron)
      b(0,1.38,.31,.172,.18,.22,'#1c201d')
      break
    case 'plinth':
      b(0,0,0,W,.135,D,oak);b(0,.135,0,1,.84,1,'#b59a6d')
      b(0,.975,0,W,.145,D,ivory)
      break
    default: simpleModel(b,kind,W,D,o.h,Math.abs(Math.floor(x+z)))
  }
  return true
}

// Reuse the same local-to-world transform for all multipart objects.
function simpleModel(bLocal,kind,w,d,h,paletteIndex){
  const wood='#895635', metal='#343e3b', leather='#845039', trim='#462f24'
  const part=(u,v,y,a,b,c,color)=>bLocal(u*w,.033+y*h,v*d,a*w,c*h,b*d,color)

  switch(kind) {
    case 'chair': case 'desk': case 'table': case 'bench': {
      const chair=kind==='chair',top=chair?.45:.86
      for(const i of [-1,1]) for(const j of [-1,1]) part(.41*i,j*.38,0,.075,.1,top,metal)
      part(0,0,top,1,1,.13,chair?'#9c452b':'#b97b46')
      if(chair) {
        part(0,-.43,.54,1,.16,.46,'#6e3526')
        part(0,-.34,.65,.83,.06,.29,'#ab5436')
        part(0,.02,.58,.91,.81,.044,'#bb593b')
      } else if(kind!=='bench') {
        part(.18,-.08,1,.34,.57,.025,'#e2d9bb')
        part(.14,-.09,1.03,.19,.018,.01,metal)
        part(-.27,.14,1,.08,.38,.04,'#d8ad53')
      }
      if(kind==='desk') {
        part(.17,0,1,.34,.57,.025,'#dfd7b9')
        part(-.24,.32,0,.44,.34,.55,'#69523a')
      }
      break
    }
    case 'bed': case 'sofa': {
      const bed=kind==='bed'
      part(0,0,0,1,1,.46,trim)
      part(0,.06,.46,.95,.85,.23,bed?'#d7c499':leather)
      if(bed) part(-.32,0,.69,.21,.72,.18,'#e9debb')
      else {
        part(0,-.38,.45,1,.24,.55,'#68432e')
        for(const s of [-1,1]) part(.44*s,0,.4,.12,1,.44,'#a7704d')
        part(0,0,.69,.023,.76,.02,trim)
      }
      break
    }
    case 'cabinet':
      part(0,0,0,1,1,1,wood)
      for(let i=0;i<4;i++) part(0,.5,.12+.23*i,.85,.04,.035,trim)
      part(0,0,1,.9,.84,.02,'#a97148')
      for(const s of [-1,1]) {
        part(.24*s,.525,.5,.43,.06,.44,'#b77d49')
        part(.08*s,.57,.63,.04,.05,.17,'#e6c685')
      }
      break
    case 'block': part(0,0,0,1,1,1,['#ce573c','#608987','#e2b442'][paletteIndex%3]); break
    case 'rations': part(0,0,0,1,1,1,'#a84729');part(0,0,1,.35,1,.03,'#f0d59e');break
    case 'camera': part(0,0,0,1,1,1,metal);part(0,-.62,.2,.63,.35,.6,'#121917');break
    case 'speaker':part(0,0,0,1,1,1,'#33312b');part(0,.49,.1,.82,.05,.79,'#151816');break
    case 'cylinder':
      for(let i=0;i<8;i++) bLocal(0,.028,0,w*.39,h*.82,d*.94,'#476c66',i*Math.PI/8)
      part(0,0,.82,.65,.65,.08,'#ced0ac')
      part(0,0,.9,.23,.23,.08,'#ab8051')
      part(0,0,.98,.59,.12,.05,'#c13d24');break
    default:
      part(0,0,0,1,1,1,metal)
      for(const side of [-1,1]){
        part(0,side*.472,.68,.98,.075,.047,'#b09667')
        part(side*.46,0,.69,.06,.99,.053,'#917f59')
        part(side*.462,0,1,.07,.99,.027,'#aa996b')
      }
      for(const s of [-1,1]) part(s*.32,0,.05,.075,1.04,1,'#a79258')
      part(0,0,1,.31,.37,.025,'#efd8ab')
      part(0,.53,.38,.37,.1,.16,'#141c1b')
      for(const s of [-1,1]) part(.35*s,.53,.43,.12,.06,.27,'#cbc6a3')
  }
}
