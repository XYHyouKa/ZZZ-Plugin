import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { createServer } from 'node:http'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import template from 'art-template'
import { chromium } from 'playwright'
import { renderData } from '../tests/fixtures/render-data.mjs'
import { verifyAlignment, verifyHeadingStrength } from '../tests/helpers/font-visual.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const resources = path.resolve(process.env.FONT_RESOURCES || path.join(root, 'resources'))
const output = path.resolve(process.env.FONT_OUTPUT || path.join(root, 'output/fonts/after'))
const baseline = process.env.FONT_BASELINE === '1'
let resourceManifest
try { resourceManifest = JSON.parse(await readFile(path.join(resources, 'common/fonts/wenhei.json'), 'utf8')) }
catch (error) { if (error.code !== 'ENOENT') throw error }
const strictFontResources = !baseline || !!resourceManifest
const plan = JSON.parse(await readFile(new URL('../tests/fixtures/font-weights.json', import.meta.url), 'utf8'))
await mkdir(output, { recursive: true })

// The same numeric font as the installed genshin plugin; test-only public upstream asset.
const numericResponse = await fetch('https://raw.githubusercontent.com/yoimiya-kokomi/miao-plugin/master/resources/common/font/tttgbnumber.ttf', { signal: AbortSignal.timeout(15000) })
assert.ok(numericResponse.ok, 'Numeric fixture download failed')
const numeric = Buffer.from(await numericResponse.arrayBuffer())
assert.equal(createHash('sha256').update(numeric).digest('hex'), '2397a53ac610214da8a6823968c9573c99704b767759d9781707cdb4efde1005')
const pages = [...new Set(plan.assignments.map(item => item.page))]
const html = new Map()
const missing = new Set()
const failures = []
const mime = { '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.svg': 'image/svg+xml' }
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (html.has(url.pathname)) { response.setHeader('Content-Type', 'text/html; charset=utf-8'); response.end(html.get(url.pathname)); return }
  if (url.pathname === '/plugins/genshin/resources/font/tttgbnumber.ttf') { response.setHeader('Content-Type', 'font/ttf'); response.end(numeric); return }
  if (url.pathname === '/plugins/genshin/resources/font/HYWenHei-55W.ttf') {
    response.setHeader('Content-Type', 'font/ttf')
    response.end(await readFile(path.join(root, 'resources/common/fonts/HYWenHei-55W.ttf')))
    return
  }
  const relative = decodeURIComponent(url.pathname.replace(/^\/plugins\/ZZZ-Plugin\/resources\//, ''))
  const target = path.resolve(resources, relative)
  if (!target.startsWith(resources + path.sep)) { missing.add(url.pathname); response.writeHead(404).end(); return }
  try {
    const data = await readFile(target)
    response.setHeader('Content-Type', mime[path.extname(target)] || 'application/octet-stream')
    response.end(data)
  } catch {
    missing.add(url.pathname)
    response.writeHead(404).end()
  }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`
const resUrl = `${base}/plugins/ZZZ-Plugin/resources`
const layout = path.join(resources, 'common/layout')
let browser
try {
  for (const page of pages) {
    const data = { ...renderData(page), defaultLayout: path.join(layout, 'index.html'), sys: {
      resourcesPath: resUrl, currentPath: `${resUrl}/${path.posix.dirname(page)}`,
      playerInfo: path.join(layout, 'playerinfo.html'), specialTitle: path.join(layout, 'specialtitle.html'),
      scale: '', createdby: 'Synthetic font regression · ZZZ-Plugin'
    } }
    const rendered = template(path.join(resources, `${page}.html`), { ...data })
    html.set(`/${page}.html`, rendered)
    await mkdir(path.join(output, path.dirname(page)), { recursive: true })
    await writeFile(path.join(output, `${page}.html`), rendered)
  }
  browser = await chromium.launch(process.env.FONT_BROWSER ? { executablePath: process.env.FONT_BROWSER } : {})
  const tab = await browser.newPage({ viewport: { width: 2400, height: 1600 }, deviceScaleFactor: 1 })
  const cdp = await tab.context().newCDPSession(tab)
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable')
  const results = [], visuals = []
  for (const page of pages) {
    await tab.goto(`${base}/${page}.html`)
    await tab.evaluate(() => globalThis.document.fonts.ready)
    const { root: dom } = await cdp.send('DOM.getDocument')
    for (const item of plan.assignments.filter(item => item.page === page)) {
      const element = tab.locator(item.selector).first()
      assert.ok(await element.count(), `Missing template element: ${page} ${item.element}`)
      const computed = await element.evaluate(node => {
        const css = globalThis.getComputedStyle(node)
        const context = globalThis.document.createElement('canvas').getContext('2d')
        context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
        const metrics = context.measureText('菈槃 012345')
        return { text: node.textContent.trim().slice(0, 100), size: css.fontSize, weight: css.fontWeight,
          family: css.fontFamily, lineHeight: css.lineHeight, stroke: css.webkitTextStrokeWidth,
          fontAscent: metrics.fontBoundingBoxAscent, fontDescent: metrics.fontBoundingBoxDescent,
          width: node.clientWidth, scrollWidth: node.scrollWidth }
      })
      const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: dom.nodeId, selector: `${item.selector}, ${item.selector} *` })
      const fonts = []
      for (const nodeId of nodeIds) {
        const used = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
        for (const font of used.fonts) if (!fonts.some(existing => existing.postScriptName === font.postScriptName)) fonts.push(font)
      }
      results.push({ page, element: item.element, ...computed, fonts })
      if (!baseline) {
        if (computed.weight !== String(item.recommended_css_weight)) failures.push(`${page} ${item.element}: weight ${computed.weight}, expected ${item.recommended_css_weight}`)
        if (item.display_emphasis && parseFloat(computed.stroke) <= 0) failures.push(`${page} ${item.element}: heading emphasis missing`)
        const size = parseFloat(computed.size)
        if (Math.abs(computed.fontAscent - size * 0.85) > 1 || Math.abs(computed.fontDescent - size * 0.15) > 1) failures.push(`${page} ${item.element}: mixed font metrics are not normalized`)
      }
      // A baseline follows its own CSS weight, not the current revision's typography plan.
      const declaresOfficialFace = computed.family.split(',')[0].trim().replace(/['"]/g, '') === 'ZZZ-WenHei'
      const expectedFace = baseline
        ? (declaresOfficialFace && resourceManifest?.fonts.find(font => font.weight === Number(computed.weight))?.file.replace(/\.ttf$/i, ''))
        : `HYWenHei-${item.recommended_wenhei_weight}`
      if (expectedFace && /[\u2e80-\u9fff]/.test(computed.text)) {
        if (!fonts.some(font => font.postScriptName === expectedFace)) failures.push(`${page} ${item.element}: expected ${expectedFace}, got ${JSON.stringify(fonts)}`)
        if (fonts.some(font => !font.isCustomFont)) failures.push(`${page} ${item.element}: unexpected system font fallback`)
      }
    }
    if (!baseline && page === 'panel/card') {
      for (const selector of ['.value-detail .base', '.basic .properties .value', '.uid']) {
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: dom.nodeId, selector })
        const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId })
        assert.ok(fonts.every(font => !font.postScriptName.startsWith('HYWenHei')), `Numeric font replaced: ${selector}`)
        if (selector.includes('value-detail')) assert.ok(fonts.some(font => font.isCustomFont && font.postScriptName === 'FontName'))
        else assert.ok(fonts.some(font => font.isCustomFont && font.postScriptName === 'inpin-hongmengti'))
        results.push({ page, numeric: selector, fonts })
      }
    }
    if (!baseline) {
      const alignment = await verifyAlignment(tab, page)
      const strength = page === 'panel/card' ? await verifyHeadingStrength(tab) : undefined
      if (alignment.length || strength) visuals.push({ page, alignment, strength })
    }
    await tab.locator('#container').screenshot({ path: path.join(output, `${page.replaceAll('/', '-')}.png`) })
  }
  await writeFile(path.join(output, 'verification.json'), JSON.stringify({ baseline, officialFontVersion: resourceManifest?.version || null,
    fontResourceChecks: strictFontResources ? 'required' : 'legacy-comparison', browser: browser.version(), results, visuals, missing: [...missing] }, null, 2))
  if (strictFontResources) assert.equal([...missing].filter(url => /\.ttf$/.test(url)).length, 0, 'Font resource 404')
  if (!baseline) {
    const beforeFile = path.join(root, 'output/fonts/before/verification.json')
    let before
    try { before = JSON.parse(await readFile(beforeFile, 'utf8')) } catch (error) { if (error.code !== 'ENOENT') throw error }
    if (before) {
      for (const result of results.filter(item => item.element)) {
        const old = before.results.find(item => item.page === result.page && item.element === result.element)
        assert.ok(old, `Missing baseline: ${result.page} ${result.element}`)
        const assignment = plan.assignments.find(item => item.page === result.page && item.element === result.element)
        assert.equal(result.size, assignment.layout_size_change ? assignment.css_size : old.size, `Font size changed: ${result.page} ${result.element}`)
        assert.ok(result.scrollWidth - result.width <= Math.max(1, old.scrollWidth - old.width) + 1, `New overflow: ${result.page} ${result.element}`)
      }
    }
  }
  assert.deepEqual(failures, [], 'Actual template font regressions')
  if (!baseline) {
    for (const [directory, filename, beforeLabel] of [
      ['before', 'index.html', '修改前 · PR 基线'],
      ['review-before', 'review.html', '文黑初版：优化前']
    ]) {
      const beforeDirectory = path.join(root, 'output/fonts', directory)
      try {
        const image = async (directory, page) => `data:image/png;base64,${(await readFile(path.join(directory, `${page.replaceAll('/', '-')}.png`))).toString('base64')}`
        const before = await image(beforeDirectory, 'panel/card')
        const after = await image(output, 'panel/card')
        let comparison = '<!doctype html><html lang="zh"><meta charset="utf-8"><title>ZZZ 模板字体前后对比</title><style>body{margin:24px;background:#151a24;color:#eef2fa;font:18px system-ui}section{margin:32px 0}.pair,header{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start}img{width:100%;display:block}h3{margin:8px 0}#preview{width:1692px;padding:12px;background:#151a24}#preview .pair{grid-template-columns:840px 840px}#preview .crop{height:805px;overflow:hidden}</style><h1>实际模板 · 字体与布局对比</h1><p>相同合成数据、占位头像；各版本使用各自的中文字体，保留原数字字体。</p><p><a style="color:#a9ccff" href="index.html">与 PR 基线比较</a> · <a style="color:#a9ccff" href="review.html">与文黑初版比较</a></p>'
        const header = `<header><h3>${beforeLabel}</h3><h3>优化后 · 官方 9.00</h3></header>`
        comparison += `<section id="preview">${header}<div class="pair"><div class="crop"><img src="${before}"></div><div class="crop"><img src="${after}"></div></div></section>`
        for (const page of pages) comparison += `<section><h2>${page}</h2>${header}<div class="pair"><img src="${await image(beforeDirectory, page)}"><img src="${await image(output, page)}"></div></section>`
        comparison += '</html>'
        await writeFile(path.join(root, 'output/fonts', filename), comparison)
        await tab.setContent(comparison)
        // Prefer the immediate pre-optimization version for the compact review preview.
        await tab.locator('#preview').screenshot({ path: path.join(root, 'output/fonts/comparison-preview.png') })
      } catch (error) { if (error.code !== 'ENOENT') throw error }
    }
  }

  console.log(`${baseline ? 'Before' : 'After'}: rendered ${pages.length} real templates, checked ${plan.assignments.length} assignments`)
} finally {
  await browser?.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
