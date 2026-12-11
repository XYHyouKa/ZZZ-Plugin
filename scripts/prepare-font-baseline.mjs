import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ensureFonts, fontDirectory } from './fonts.mjs'

// An archived revision owns its font versions; the current checkout is only a verified cache.
export async function prepareFontBaseline(resources, { cacheDirectory = fontDirectory, fetcher = globalThis.fetch } = {}) {
  const directory = path.join(resources, 'common/fonts')
  let manifest
  try { manifest = JSON.parse(await readFile(path.join(directory, 'wenhei.json'), 'utf8')) }
  catch (error) {
    if (error.code === 'ENOENT') return { official: false }
    throw error
  }
  await ensureFonts({ directory, fonts: manifest.fonts, fetcher: async (url, options) => {
    const font = manifest.fonts.find(item => item.url === url)
    try {
      const bytes = await readFile(path.join(cacheDirectory, font.file))
      if (createHash('sha256').update(bytes).digest('hex') === font.sha256) return new Response(bytes)
    } catch (error) { if (error.code !== 'ENOENT') throw error }
    return fetcher(url, options)
  } })
  return { official: true, version: manifest.version, files: manifest.fonts.length }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) throw new Error('Usage: node scripts/prepare-font-baseline.mjs <archived-resources>')
  const result = await prepareFontBaseline(path.resolve(process.argv[2]))
  console.log(result.official ? `Baseline fonts ${result.version}: ${result.files} files verified` : 'Legacy baseline: no official font manifest')
}
