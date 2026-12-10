import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

export const fontDirectory = fileURLToPath(new URL('../resources/common/fonts/', import.meta.url))
export const fontManifest = JSON.parse(await readFile(new URL('../resources/common/fonts/wenhei.json', import.meta.url), 'utf8'))

const sha256 = data => createHash('sha256').update(data).digest('hex')

// Keep licensed font binaries out of Git. Never replace a cache with an unverified response.
export async function ensureFonts({ directory = fontDirectory, fonts = fontManifest.fonts, fetcher = globalThis.fetch } = {}) {
  await mkdir(directory, { recursive: true })
  for (const font of fonts) {
    const target = path.join(directory, font.file)
    try {
      if (sha256(await readFile(target)) === font.sha256) continue
    } catch (error) {
      if (error.code !== 'ENOENT') throw error
    }
    const response = await fetcher(font.url, { signal: AbortSignal.timeout(15000) })
    if (!response.ok) throw new Error(`Font download failed: ${font.file} HTTP ${response.status}`)
    const data = Buffer.from(await response.arrayBuffer())
    if (sha256(data) !== font.sha256) throw new Error(`Font SHA256 mismatch: ${font.file}`)
    const temporary = `${target}.${process.pid}.tmp`
    try {
      await writeFile(temporary, data)
      await rename(temporary, target)
    } finally {
      await rm(temporary, { force: true })
    }
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await ensureFonts()
  console.log(`Official WenHei ${fontManifest.version}: 4 weights verified`)
}
