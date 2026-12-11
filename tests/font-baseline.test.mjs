import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { prepareFontBaseline } from '../scripts/prepare-font-baseline.mjs'

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex')
const font = bytes => ({ file: 'HYWenHei-55W.ttf', weight: 500, url: 'https://example.invalid/archived-version.ttf', sha256: sha256(bytes) })

async function fixture(t, manifest) {
  const root = await mkdtemp(path.join(tmpdir(), 'zzz-baseline-fonts-'))
  t.after(() => rm(root, { recursive: true, force: true }))
  const resources = path.join(root, 'resources'), cacheDirectory = path.join(root, 'cache')
  const directory = path.join(resources, 'common/fonts')
  await mkdir(directory, { recursive: true }); await mkdir(cacheDirectory)
  if (manifest) await writeFile(path.join(directory, 'wenhei.json'), JSON.stringify(manifest))
  return { resources, directory, cacheDirectory }
}

test('archived baseline uses matching verified cache without network', async t => {
  const bytes = Buffer.from('archived official font'), manifest = { version: '9.00.00', fonts: [font(bytes)] }
  const files = await fixture(t, manifest)
  await writeFile(path.join(files.cacheDirectory, manifest.fonts[0].file), bytes)
  const result = await prepareFontBaseline(files.resources, { cacheDirectory: files.cacheDirectory, fetcher: () => { throw Error('Must not download') } })
  assert.equal(result.official, true)
  assert.equal(result.version, manifest.version)
  assert.deepEqual(await readFile(path.join(files.directory, manifest.fonts[0].file)), bytes)
})

test('baseline manifest wins when current cache contains a different font version', async t => {
  const bytes = Buffer.from('older official font'), manifest = { version: '8.00.00', fonts: [font(bytes)] }
  const files = await fixture(t, manifest), target = manifest.fonts[0].file
  await writeFile(path.join(files.cacheDirectory, target), 'current version')
  const urls = []
  await prepareFontBaseline(files.resources, { cacheDirectory: files.cacheDirectory, fetcher: async url => { urls.push(url); return new Response(bytes) } })
  assert.deepEqual(urls, [manifest.fonts[0].url])
  assert.deepEqual(await readFile(path.join(files.directory, target)), bytes)
  assert.equal(await readFile(path.join(files.cacheDirectory, target), 'utf8'), 'current version')
})

test('legacy baseline without official manifest stays untouched', async t => {
  const files = await fixture(t)
  const result = await prepareFontBaseline(files.resources, { cacheDirectory: files.cacheDirectory, fetcher: () => { throw Error('Legacy baseline must not download') } })
  assert.equal(result.official, false)
  assert.deepEqual(await readdir(files.directory), [])
})

test('official baseline cannot silently pass with unavailable font bytes', async t => {
  const manifest = { version: '9.00.00', fonts: [font(Buffer.from('valid font'))] }
  const files = await fixture(t, manifest)
  await assert.rejects(prepareFontBaseline(files.resources, { cacheDirectory: files.cacheDirectory, fetcher: () => { throw Error('offline') } }), /offline/)
  assert.deepEqual(await readdir(files.directory), ['wenhei.json'])
})

test('malformed archived manifest is an error rather than a legacy fallback', async t => {
  const files = await fixture(t)
  await writeFile(path.join(files.directory, 'wenhei.json'), '{invalid')
  await assert.rejects(prepareFontBaseline(files.resources), SyntaxError)
})
