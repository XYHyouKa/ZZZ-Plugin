import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const source = readFileSync(new URL('../build.js', import.meta.url), 'utf8')

async function buildFixture({ onlySrc, failCommand }) {
  const commands = [], fileOperations = [], exits = []
  const failure = new Error('fixture compiler failed')
  const context = vm.createContext({
    console: { log() {}, warn() {} },
    process: {
      argv: ['node', 'build.js', ...(onlySrc ? ['--only-src'] : [])],
      exit(code) { exits.push(code) }
    }
  })
  const dependencies = {
    child_process: {
      execSync(command) {
        commands.push(command)
        if (command.startsWith(failCommand)) throw failure
      }
    },
    url: { fileURLToPath },
    path: { default: path },
    crypto: { default: {} },
    fs: {
      default: {
        existsSync: () => false,
        readdirSync(dir) { fileOperations.push(['read', dir]); return [] },
        mkdirSync(dir) { fileOperations.push(['mkdir', dir]) },
        rmSync(dir) { fileOperations.push(['remove', dir]) },
        copyFileSync(from, to) { fileOperations.push(['copy', from, to]) }
      }
    }
  }
  const module = new vm.SourceTextModule(source, {
    context,
    initializeImportMeta(meta) { meta.url = new URL('../build.js', import.meta.url).href }
  })
  await module.link(specifier => {
    const values = dependencies[specifier]
    assert.ok(values, 'Unexpected build dependency: ' + specifier)
    return new vm.SyntheticModule(Object.keys(values), function () {
      for (const [key, value] of Object.entries(values)) this.setExport(key, value)
    }, { context })
  })
  return { run: () => module.evaluate(), commands, fileOperations, exits, failure }
}

test('TypeScript compiler failure stops the build before copying or cleaning artifacts', async () => {
  const f = await buildFixture({ onlySrc: true, failCommand: 'tsc ' })
  await assert.rejects(f.run(), error => error === f.failure)
  assert.deepEqual(f.commands, ['tsc -p tsconfig.src.json'])
  assert.deepEqual(f.fileOperations, [])
  assert.deepEqual(f.exits, [])
})

test('SCSS compiler failure stops the full build before TypeScript or artifact writes', async () => {
  const f = await buildFixture({ onlySrc: false, failCommand: 'npx sass ' })
  await assert.rejects(f.run(), error => error === f.failure)
  assert.equal(f.commands.length, 1)
  assert.match(f.commands[0], /^npx sass /)
  assert.deepEqual(f.fileOperations, [])
  assert.deepEqual(f.exits, [])
})

test('successful source compilation can finish the build normally', async () => {
  const f = await buildFixture({ onlySrc: true, failCommand: 'not-a-build-command' })
  await f.run()
  assert.deepEqual(f.commands, ['tsc -p tsconfig.src.json'])
  assert.deepEqual(f.exits, [0])
})
