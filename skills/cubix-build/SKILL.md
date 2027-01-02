---
name: cubix-build
description: Build something in Minecraft Java Edition with code, look at pictures of it from the real game, fix it, and film it. Use when asked to build a house, castle, island, statue or whole scene in Minecraft, to take a picture of a build, or to film one.
---

# Building with cubix-build

You write a TypeScript file that places blocks. The tool builds it in the real game and gives you pictures.

## The loop

1. Write `build.ts`.
2. `cubix-build check build.ts` counts the blocks. It takes a second and starts no game.
3. `cubix-build look build.ts` makes `sheet.jpg`. Open it and look at it.
4. Name what is ugly or wrong, fix the code and look again. Your first version is never your best one.
5. `cubix-build film build.ts` saves every frame, when somebody wants a video.

Never say that a build is done before you have looked at it.

## A build

```ts
import { blend, defineBuild } from 'cubix-build'

const wall = blend({ stone_bricks: 7, cracked_stone_bricks: 2, mossy_stone_bricks: 1 })

export default defineBuild({
  stages: ['walls', 'lights'],
  build(world) {
    world.box('walls', [-3, 0, -3], [3, 5, 3], wall)
    world.place('lights', [0, 6, 0], 'lantern')
  },
})
```

- East is +x, up is +y and south is +z. Your [0, 0, 0] is on the grass. Use `origin: [0, 150, 0]` for the sky.
- A block is written as in the `setblock` command: `oak_stairs[facing=north,half=top]`.
- `stages` is the order in which blocks are placed. Put a support in an earlier stage than what hangs on it.
- A later block replaces an earlier one at the same place. `world.remove` cuts doors and windows.
- `blend` mixes blocks by share. `noise` makes hills. Both give the same result in each run.
- Without `shots`, the camera circles the build once.

## Shots

```ts
shots: [
  {
    name: 'rise',
    seconds: 6,
    time: [1000, 12000],
    reveal: [{ at: 0, stage: 'walls', share: 0.3 }, { at: 0.9, stage: 'lights' }],
    camera: orbit({ angle: [0, 270], radius: 40, height: [5, 20], look: [0, 4, 0] }),
  },
]
```

- `reveal` lets the world build itself on camera. Start with about a third, because an empty sky is a weak start.
- `commands` run before the first picture of a shot, and the world then gets 60 ticks to settle. Use them to place mobs.
- `actions: [{ at: 0.2, commands: [...] }]` run while the camera films. Use them for an explosion or a launch, or the
  film starts when it is already over. `look` lets the world settle before each picture, so check motion with `film`.
- `orbit` circles and `fly` moves in a line. A camera can also be your own function of `t`, from 0 to 1.
- The sun sets in the west. Film from the east to have the glow behind the build.
- `textures: './pack.zip'` uses a resource pack, and a list uses more than one. Read the license before you publish a film.
- `mods: ['./mod.jar']` adds Fabric mods. With Nuit and a sky pack you film under your own sky. The README says how.
- `shaderSettings: { LIGHT_NIGHT_I: '2.00' }` changes the shader pack. This one gives a brighter night.
- With shaders, `time: [12050, 12550]` is a warm sunset. After 12700 walls are almost black.

## What makes a build look good

- Mix 2 to 4 similar blocks in each surface. One block alone looks flat.
- Give walls depth: corners, a base, a band and a roof that sticks out.
- Put lights in windows and along paths.
- A tower that starts in the air needs a cone of blocks below it, or it seems to hang there.
- Set `persistent=true` on leaves, or they decay.
- Water flows from the moment it is placed. Put it in an early stage, so it has time to fall.
- Check that nothing floats in front of the camera halfway through a shot.

## When something goes wrong

| What you see | Do this |
| --- | --- |
| `The game does not know these commands` | Fix the block name or its state. The message names them |
| `The game stopped early` | Read the line above it and the end of `game.log` |
| It says nothing for minutes | The first run downloads 1.1 GB. Give it 30 minutes. It stops by itself when it is stuck |
| A block is missing | It hangs on a block that comes in a later stage |
| Part of the build is cut off far away | Raise `viewDistance` |
