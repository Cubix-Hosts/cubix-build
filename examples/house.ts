import { blend, defineBuild } from '../src'

const wall = blend({ spruce_planks: 8, stripped_spruce_log: 2 })
const base = blend({ cobblestone: 7, mossy_cobblestone: 2, andesite: 1 })

/** A small house with a light in the window. It has no shots, so the camera circles it once. */
export default defineBuild({
  stages: ['base', 'walls', 'roof', 'details'],
  build(world) {
    world.box('base', [-4, 0, -3], [4, 0, 3], base)
    for (let y = 1; y <= 4; y++)
      for (let x = -4; x <= 4; x++)
        for (let z = -3; z <= 3; z++) {
          const isCorner = Math.abs(x) === 4 && Math.abs(z) === 3
          const isEdge = Math.abs(x) === 4 || Math.abs(z) === 3
          if (isCorner) world.place('walls', [x, y, z], 'dark_oak_log')
          else if (isEdge) world.place('walls', [x, y, z], wall([x, y, z]))
        }
    for (let step = 0; step <= 4; step++)
      for (let x = -5; x <= 5; x++) {
        const y = 4 + step
        for (const [z, facing] of [[4 - step, 'north'], [step - 4, 'south']] as const)
          world.place('roof', [x, y, z], step === 4 ? 'dark_oak_slab' : `dark_oak_stairs[facing=${facing}]`)
        if (Math.abs(x) === 4 && step > 0)
          for (let z = step - 3; z <= 3 - step; z++) world.place('walls', [x, y, z], 'spruce_planks')
      }
    for (const y of [1, 2]) world.remove([0, y, 3])
    world.place('details', [0, 1, 3], 'dark_oak_door[facing=north,half=lower]')
    world.place('details', [0, 2, 3], 'dark_oak_door[facing=north,half=upper]')
    for (const x of [-2, 2]) for (const z of [-3, 3]) world.place('details', [x, 2, z], 'glass_pane[east=true,west=true]')
    for (const z of [-1, 1]) for (const x of [-4, 4]) world.place('details', [x, 2, z], 'glass_pane[north=true,south=true]')
    world.place('details', [0, 1, 0], 'lantern')
    for (const x of [-1, 1]) world.place('details', [x, 0, 5], 'oak_fence')
    for (const x of [-1, 1]) world.place('details', [x, 1, 5], 'lantern')
  },
})
