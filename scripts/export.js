import { generate } from '../src/generate.js'
import { writeFileSync } from 'node:fs'
const world=generate(process.argv[2] ?? crypto.randomUUID())
writeFileSync('world.json',JSON.stringify(world,null,2)+'\n')
console.log('world.json', world.seed, world.rooms.length, 'rooms')
