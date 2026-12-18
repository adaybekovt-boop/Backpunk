// Showcase for ?demo=squad: a small squad at a base with a campfire and a flag.
// Not game logic: paths are fixed loops so the captures are reproducible.
export async function squad(complex){
  const {world,visuals,frames,onFrame,focus}=complex
  const base=world.bases.find(b=>b.radius>=2.5)??world.bases[0]
  const {x,z}=base
  const fire=visuals.campfire()
  fire.object.position.set(x,0,z)
  const flag=visuals.flag()
  flag.object.position.set(x+1.7,0,z-1.3)
  const sitter=visuals.person({variant:0})
  sitter.object.position.set(x-.95,0,z+.35);sitter.face(1,-.35);sitter.play('rest')
  const worker=visuals.person({variant:3})
  worker.object.position.set(x+.35,0,z+1.45);worker.face(0,1);worker.play('work')
  const planter=visuals.person({variant:1})
  planter.object.position.set(x+1.7,0,z-.68);planter.face(0,-1);planter.play('plant-flag')
  const carrier=visuals.person({variant:4})
  const box=visuals.item('rations',{scale:.8})
  carrier.hold(box);carrier.play('carry')
  const runner=visuals.person({variant:5})
  runner.play('run')
  // A guard holding the line, a survivor waiting further out, and the thing that hunts them.
  const guard=visuals.person({variant:2})
  guard.object.position.set(x-1.9,0,z-1.5);guard.face(-1,-.6);guard.play('defend')
  const {createCreature,createSurvivor}=await import('./creature.js')
  const survivor=createSurvivor({id:'demo',x:x-2.4,z:z+1.9})
  survivor.root.position.set(x-2.4,0,z+1.9)
  const creature=createCreature()
  creature.root.position.set(x-3.6,0,z-2.4);creature.root.rotation.y=Math.atan2(1,.55)
  complex.scene.add(survivor.root,creature.root)
  onFrame.add((dt,t)=>{survivor.setAnimation('idle',t);creature.setAnimation(Math.floor(t/5)%3===1?'work':Math.floor(t/5)%3===2?'run':'idle',t)})
  let replant=0
  onFrame.add((dt,t)=>{
    // Carrier walks a slow loop around the fire, runner a wider one.
    const a=t*visuals.carrySpeed/2.6,b=-t*visuals.runSpeed/4.2+1.5
    carrier.object.position.set(x+Math.cos(a)*2.6,0,z+Math.sin(a)*2.6);carrier.face(-Math.sin(a),Math.cos(a))
    runner.object.position.set(x+Math.cos(b)*4.2,0,z+Math.sin(b)*4.2);runner.face(Math.sin(b),-Math.cos(b))
    replant+=dt
    flag.setRaised(Math.min(1,Math.max(0,(replant-.9)/1.2)))
    if(replant>6){replant=0;planter.actions['plant-flag'].reset().play()}
  })
  frames.squad=[x+.4,z+.2,7.5,.95,.55]
  // The game's own camera: straight down, orthographic, default span 44, closest 9.
  frames.squadTop=[x+.4,z+.2,14,0,0]
  frames.squadGame=[x,z,44,0,0]
  focus(...frames.squad)
  return {fire,flag,people:[sitter,worker,planter,carrier,runner,guard],survivor,creature}
}
