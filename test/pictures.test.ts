import { expect, test } from 'bun:test'
import { problemsOf } from '../src/pictures'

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
