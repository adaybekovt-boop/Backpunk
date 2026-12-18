// Dimensions are local width, depth and height before turning or scaling.
// A grouped piece (such as a dining set) includes its seats.
export const sizes={
  lounge:[2.36,.98,1.05],armchair:[1,.94,1.04],coffee:[1.35,.68,.49],
  television:[1.35,.65,1.53],shelf:[1.24,.45,2.04],locker:[1,.51,1.91],
  kitchen:[3.36,.72,2.1],fridge:[.83,.8,1.87],dining:[2.55,2.35,1.04],
  pupil:[1.09,1.12,.88],teacher:[1.9,.86,.86],board:[3.65,.14,2.04],
  landscape:[1.75,.11,2.13],plinth:[1.18,1.18,1.12],bench:[1.84,.53,.55],
  bunk:[2.1,.94,2],rack:[1.77,.55,2.06],tripod:[1.02,1,1.68],
  gearCase:[.89,.58,.49],chair:[.55,.58,.93],rations:[.45,.32,.32],
  bed:[2.04,1.12,.8],block:[.7,.7,.7],speaker:[.56,.56,1.27],
  desk:[1.17,.67,.78],sofa:[1.93,.84,.86],table:[1.34,.86,.72],
  cabinet:[1.16,.57,1.65],camera:[.36,.49,.32],cylinder:[.38,.38,1.25]
}
const equipment=new Set(['gearCase','camera','cylinder','speaker','tripod','television','fridge'])

export function makeItem(kind,room,x,z,turn=0,scale=1){
  const [a,b,h]=sizes[kind].map(n=>+(n*scale).toFixed(3))
  const w=turn%2?b:a, d=turn%2?a:b
  const category=kind==='rations'?'food':equipment.has(kind)?'equipment':'furniture'
  const item={room,x,z,kind,category,w,d,h,turn,scale}
  if(category==='furniture')item.salvage=kind==='block'?['plastic']:['wood','metal']
  return item
}
