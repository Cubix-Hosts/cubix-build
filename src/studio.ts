import { existsSync, mkdirSync, rmSync } from 'node:fs'
import { appendFile, copyFile, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { run, succeeds } from './run'

/** These versions belong together. Change them together, and expect to fix mod/Director.java for a new game. */
const versions = {
  game: '26.4.1',
  java: 25,
  exampleCommit: '03ef2ed',
  downloads: {
    'mods/iris.jar': 'YL57xq9U/versions/nBF8yX1c/iris-fabric-1.12.5%2Bmc26.4.1.jar',
    'mods/sodium.jar': 'AANobbMI/versions/Q5eO2uNw/sodium-fabric-0.9.4%2Bmc26.4.jar',
    'ComplementaryUnbound.zip': 'R6NEzAwj/versions/6R8q1g3h/ComplementaryUnbound_r5.10.1.zip',
  },
}
const linuxPackages = ['xvfb', 'xauth', 'mesa-vulkan-drivers', 'libgl1-mesa-dri', 'libegl1', 'git', 'curl', 'ca-certificates']
const modFiles = {
  'Director.java': 'java/cubixbuild',
  'ShaderClock.java': 'java/cubixbuild/mixin',
  'fabric.mod.json': 'resources',
  'cubixbuild.mixins.json': 'resources',
}
const gradle = `
fabricApi {
	configureTests {
		createSourceSet = true
		modId = "cubixbuild"
		enableGameTests = false
		enableClientGameTests = true
		username = "CubixBuild"
	}
}
`
const isMac = process.platform === 'darwin'

/** The folder with Java, the game, the shaders and the camera. All builds share it. */
export class Studio {
  readonly folder = resolve(process.env.CUBIXBUILD_HOME ?? join(homedir(), '.cache/cubix-build'))
  readonly mod = join(this.folder, 'mod')
  readonly shaderMods = join(this.folder, 'shaders/mods')
  readonly defaultShaders = join(this.folder, 'shaders/ComplementaryUnbound.zip')
  readonly environment = {
    JAVA_HOME: join(this.folder, isMac ? 'jdk/Contents/Home' : 'jdk'),
    GRADLE_USER_HOME: join(this.folder, 'gradle'),
  }

  /** Does only what is missing, so it is safe to call before every picture. */
  async setUp() {
    if (!isMac && process.platform !== 'linux') throw new Error('cubix-build runs on macOS and Linux')
    mkdirSync(this.folder, { recursive: true })
    if (!isMac) await this.installPackages()
    await this.installJava()
    await this.cloneMod()
    for (const [file, address] of Object.entries(versions.downloads))
      await this.download(join(this.folder, 'shaders', file), `https://cdn.modrinth.com/data/${address}`)
    await this.copyCamera()
  }

  private async installPackages() {
    const missing = []
    for (const name of linuxPackages) if (!(await succeeds(['dpkg', '-s', name]))) missing.push(name)
    if (!missing.length) return
    if (process.getuid?.() !== 0 || !Bun.which('apt-get'))
      throw new Error(`Install these packages first: ${missing.join(' ')}`)
    console.log('Installing', missing.join(', '))
    await run(['apt-get', 'update', '-qq'])
    await run(['apt-get', 'install', '-y', '-qq', ...missing])
  }

  private async installJava() {
    if (existsSync(join(this.environment.JAVA_HOME, 'bin/java'))) return
    console.log(`Downloading Java ${versions.java}`)
    const system = isMac ? 'mac' : 'linux'
    const chip = process.arch === 'arm64' ? 'aarch64' : 'x64'
    const archive = join(this.folder, 'jdk.tar.gz')
    await this.download(archive, `https://api.adoptium.net/v3/binary/latest/${versions.java}/ga/${system}/${chip}/jdk/hotspot/normal/eclipse`)
    mkdirSync(join(this.folder, 'jdk'), { recursive: true })
    await run(['tar', '-xzf', archive, '-C', join(this.folder, 'jdk'), '--strip-components=1'])
    rmSync(archive)
  }

  private async cloneMod() {
    const settings = join(this.mod, 'build.gradle')
    if (!existsSync(settings)) {
      console.log('Getting the Fabric example mod')
      await run(['git', 'clone', '-q', '-b', versions.game, 'https://github.com/FabricMC/fabric-example-mod', this.mod])
      await run(['git', '-C', this.mod, 'checkout', '-q', versions.exampleCommit])
    }
    if (!(await readFile(settings, 'utf8')).includes('configureTests')) await appendFile(settings, gradle)
  }

  private async download(path: string, address: string) {
    if (existsSync(path)) return
    mkdirSync(join(path, '..'), { recursive: true })
    await run(['curl', '-fsSL', '--retry', '3', '-o', `${path}.part`, address])
    await run(['mv', `${path}.part`, path])
  }

  private async copyCamera() {
    for (const [file, folder] of Object.entries(modFiles)) {
      const target = join(this.mod, 'src/gametest', folder)
      mkdirSync(target, { recursive: true })
      await copyFile(join(import.meta.dir, '../mod', file), join(target, file))
    }
  }
}
