import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { ensureFonts, fontManifest } from '../scripts/fonts.mjs'

test('font cache verifies existing bytes and repairs corrupt data', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'zzz-fonts-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const bytes = Buffer.from('font fixture')
  const font = { file: 'fixture.ttf', url: 'https://example.invalid/font', sha256: createHash('sha256').update(bytes).digest('hex') }
  const target = path.join(directory, font.file)
  let requests = 0
  const fetcher = async () => { requests++; return new Response(bytes) }
  await writeFile(target, bytes)
  await ensureFonts({ directory, fonts: [font], fetcher })
  assert.equal(requests, 0)
  await writeFile(target, 'corrupt')
  await ensureFonts({ directory, fonts: [font], fetcher })
  assert.equal(requests, 1)
  assert.deepEqual(await readFile(target), bytes)
  assert.deepEqual(await readdir(directory), [font.file])
})

for (const failure of ['status', 'hash', 'network']) {
  test(`font download ${failure} failure preserves existing cache`, async t => {
    const directory = await mkdtemp(path.join(tmpdir(), 'zzz-fonts-'))
    t.after(() => rm(directory, { recursive: true, force: true }))
    const font = { file: 'fixture.ttf', url: 'https://example.invalid/font', sha256: '0'.repeat(64) }
    await writeFile(path.join(directory, font.file), 'existing cache')
    const fetcher = async () => {
      if (failure === 'network') throw new Error('offline')
      return new Response('invalid download', { status: failure === 'status' ? 503 : 200 })
    }
    await assert.rejects(ensureFonts({ directory, fonts: [font], fetcher }))
    assert.equal(await readFile(path.join(directory, font.file), 'utf8'), 'existing cache')
    assert.deepEqual(await readdir(directory), [font.file])
  })
}

test('manifest pins four official 9.00 weights', () => {
  assert.equal(fontManifest.version, '9.00.00')
  assert.deepEqual(fontManifest.fonts.map(font => font.weight), [500, 600, 700, 800])
  for (const font of fontManifest.fonts) {
    assert.equal(new URL(font.url).hostname, 'hellofonts.oss-cn-beijing.aliyuncs.com')
    assert.match(font.sha256, /^[a-f0-9]{64}$/)
  }
})
