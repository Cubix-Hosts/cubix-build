import { expect, test } from 'bun:test'
import { delimiter, resolve } from 'node:path'
import { defineBuild } from '../src'
import { gameSettings, problemsOf } from '../src/pictures'

const studio = { defaultShaders: '/studio/shaders.zip', shaderMods: '/studio/mods' }
const empty = { stages: ['all'], build() {} }

test('gives the game the packs in order, the mods beside the shaders and the settings of the shaders', () => {
  const build = defineBuild({
    ...empty,
    textures: ['README.md', 'LICENSE'],
    mods: ['package.json'],
    shaderSettings: { CLOUD_STYLE_DEFINE: '0', LIGHT_NIGHT_I: '2.00' },
  })
  expect(gameSettings({ build, studio })).toEqual({
    CUBIXBUILD_SHADERS: '/studio/shaders.zip',
    CUBIXBUILD_SHADER_SETTINGS: 'CLOUD_STYLE_DEFINE=0\nLIGHT_NIGHT_I=2.00',
    CUBIXBUILD_TEXTURES: [resolve('README.md'), resolve('LICENSE')].join(delimiter),
    JAVA_TOOL_OPTIONS: `-Dfabric.addMods=${['/studio/mods', resolve('package.json')].join(delimiter)}`,
  })
})

test('leaves the plain game alone and names a missing file', () => {
  expect(gameSettings({ build: defineBuild({ ...empty, shaders: false }), studio })).toEqual({})
  const missing = (build: object) => () => gameSettings({ build: defineBuild({ ...empty, ...build }), studio })
  expect(missing({ mods: ['none.jar'] })).toThrow('There is no mod at')
  expect(missing({ textures: 'none.zip' })).toThrow('There is no texture pack at')
})

test('finds the cause of a failed download in the log of Gradle', () => {
  const log = `
> Configure project :
* What went wrong:
> Could not resolve all files for configuration ':compileClasspath'.
   > Could not resolve com.google.code.gson:gson:2.15.0.
      > Could not get resource 'https://repo.maven.apache.org/gson.pom'.
         > Received status code 429 from server: Too Many Requests
   > Could not resolve com.google.guava:guava:33.8.0-jre.
`
  expect(problemsOf(log)[0]).toBe('Could not get the game ready: Received status code 429 from server: Too Many Requests')
  expect(problemsOf('> Task :compileJava')).toEqual([])
})
