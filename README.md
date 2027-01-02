# CubixBuild

Lets AI agents build in Minecraft: Java Edition. An agent writes code that places blocks. The tool builds it in the
real game and gives the agent pictures, so it can see its work, fix it and film it.

![A castle with glowing windows at sunset](docs/castle.jpg)

`examples/castle.ts` made this. Every block was placed by code that an AI wrote.

NOT AN OFFICIAL MINECRAFT PRODUCT. NOT APPROVED BY OR ASSOCIATED WITH MOJANG OR MICROSOFT.

## Start

You need [Bun](https://bun.sh), and macOS, Debian or Ubuntu. You do not need a graphics card.

```bash
mkdir my-builds && cd my-builds && bun init -y
bun add github:cubix-hosts/cubix-build
bunx cubix-build look node_modules/cubix-build/examples/house.ts --out house
```

The first run downloads Java 25, the game, the mods and the shaders into `~/.cache/cubix-build`. Then it prints the
path of `sheet.jpg`, with four pictures of a house.

**The first run downloads about 1.1 GB and keeps 1.5 GB on the disk.** It says little while it downloads. These are
first runs of the house, measured on January 2, 2027 on Linux without a graphics card:

| Machine | Time |
| --- | --- |
| 4 processor cores, fast connection | 3 to 5 minutes |
| 2 processor cores and 4 GB of memory, fast connection | 8 minutes |
| 4 processor cores, connection of 8 Mbit/s | 25 minutes |

Later runs download nothing. The same house then took 2 to 4 minutes with 4 processor cores.

On Debian and Ubuntu it installs the system packages that it needs when it runs as root. Otherwise it prints the command
that installs the missing ones. On macOS a game window opens while it works, so somebody has to be signed in on the
screen.

It stops by itself when nothing happens for 5 to 10 minutes, and names the log of the game. Ctrl+C stops the game too.

## Write a build

Save this as `build.ts` and run `bunx cubix-build look build.ts`:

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

| Command | What it does |
| --- | --- |
| `check build.ts` | Counts the blocks. It starts no game |
| `look build.ts` | Builds it and puts some pictures on one sheet |
| `film build.ts` | Builds it and saves every frame of your shots, 30 for each second |
| `setup` | Downloads everything now. `look` and `film` also do it |

To make a video from the frames of one shot, such as the `circle` that a build without shots gets:

```bash
ffmpeg -framerate 30 -i cubix-build-out/build/film/pictures/circle-%05d.png -pix_fmt yuv420p build.mp4
```

## For agents

[`skills/cubix-build/SKILL.md`](skills/cubix-build/SKILL.md) teaches an agent the loop, the shots and what makes a build look good.
Copy the folder into the skills of your agent, or tell it to read the file.

## Shaders

Shaders are on by default. Turn them off with `shaders: false`, or give the path of another pack. Change the settings of
the pack with `shaderSettings`, by the names in its files, such as `{ LIGHT_NIGHT_I: '2.00' }` for a brighter night.

The tool downloads [Iris](https://modrinth.com/mod/iris), [Sodium](https://modrinth.com/mod/sodium) and
[Complementary Unbound](https://modrinth.com/shader/complementary-unbound) from Modrinth. None of them is in this
repository, and each has its own license. The license of Complementary allows footage in other videos, and it forbids
using the pack or footage made with it to train AI.

## Speed

Measured on January 1, 2027 with the castle, which has about 33,000 visible blocks, in 1440x2560 with shaders:

| Machine | Time for each frame |
| --- | --- |
| Mac mini, M4 Pro | 0.5 seconds |
| Linux, 4 processor cores, no graphics card | about 4 seconds |

`look` takes small pictures, so it needs minutes and not hours, also without a graphics card.

## How it works

Your file becomes a list of `setblock` commands and a list of camera positions. A small Fabric mod starts the real
game in a new single player world, runs the commands and saves a picture for each camera position. Blocks that nobody
can see are left out. A second patch gives the shaders the time of the film, so water and leaves move smoothly even
when one picture takes seconds.

It builds in its own new world only. It does not connect to a server.

## Good to know

- It works with version 26.4.1 of the game. Another version needs changes in `src/studio.ts` and `mod/Director.java`.
- The game comes from Mojang's own servers when you run the tool. You accept the
  [Minecraft EULA](https://www.minecraft.net/eula) and follow the
  [usage guidelines](https://www.minecraft.net/usage-guidelines) when you use it.

## Textures

Give `textures` the path of a resource pack, as a zip file for the game version of this tool. For more than one, give a
list. A later pack wins over an earlier one. The path starts at the folder where you run the command. Each pack has its
own license. [Faithful 64x](https://modrinth.com/resourcepack/faithful-64x) allows videos when you credit it with a link.

## Mods and your own sky

Give `mods` a list of paths to Fabric mods, as jar files for the game version of this tool.

[Nuit](https://modrinth.com/mod/nuit) draws a sky from a resource pack, which you give in `textures`. Shader packs often
repaint such a sky. The tool draws it in another step, so its picture shows with shaders too. With Complementary, turn
its own clouds off, or they cover the sky:

```ts
textures: ['./my-sky.zip'],
mods: ['./nuit.jar'],
shaderSettings: { CLOUD_STYLE_DEFINE: '0' },
```

## License

[MIT](LICENSE) for the code in this repository. Made by [Cubix Hosts](https://cubixhosts.com), Minecraft server hosting.
