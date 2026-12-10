import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import template from 'art-template'
import { chromium } from 'playwright'
import { ensureFonts } from './fonts.mjs'
import { renderData } from '../tests/fixtures/render-data.mjs'
import { makeDriveSet, driveView, driveWeight } from '../tests/fixtures/drive-data.mjs'
import { equipFixture, baseValues } from '../tests/helpers/equip-fixture.mjs'

const root = fileURLToPath(new URL('../', import.meta.url))
const output = path.join(root, 'output/playwright/drive-card-trial')
const before = path.join(output, 'before-source')
await mkdir(path.join(output, 'assets'), { recursive: true })
await ensureFonts()
if (!existsSync(path.join(before, 'resources/panel/card.html'))) {
  await mkdir(before, { recursive: true })
  const archive = execFileSync('git', ['archive', '33030c6', 'resources'], { cwd: root, maxBuffer: 128 * 1024 * 1024 })
  execFileSync('tar', ['-x', '-C', before], { input: archive })
}
for (const weight of [55, 65, 75, 85]) await copyFile(path.join(root, `resources/common/fonts/HYWenHei-${weight}W.ttf`), path.join(before, `resources/common/fonts/HYWenHei-${weight}W.ttf`))
for (const directory of ['resources', path.relative(root, path.join(before, 'resources'))]) execFileSync(process.execPath, [path.join(root, 'node_modules/sass/sass.js'), `${directory}:${directory}`, '--update', '--no-error-css'], { cwd: root, stdio: 'pipe' })

const icons = {}
for (const name of ['SuitWoodpeckerElectro', 'SuitHormonePunk']) {
  const file = path.join(output, `assets/${name}.png`)
  if (existsSync(file)) icons[name] = 'data:image/png;base64,' + (await readFile(file)).toString('base64')
}
const numericFile = path.join(output, 'assets/tttgbnumber.ttf')
if (!existsSync(numericFile)) {
  const response = await fetch('https://raw.githubusercontent.com/yoimiya-kokomi/miao-plugin/master/resources/common/font/tttgbnumber.ttf', { signal: AbortSignal.timeout(15000) })
  assert.ok(response.ok)
  await writeFile(numericFile, Buffer.from(await response.arrayBuffer()))
}
const numeric = await readFile(numericFile)
assert.equal(createHash('sha256').update(numeric).digest('hex'), '2397a53ac610214da8a6823968c9573c99704b767759d9781707cdb4efde1005')
const { Equip } = await equipFixture()
const normal = makeDriveSet(icons)
const edge = makeDriveSet(icons).filter(equip => equip.equipment_type !== 2)
edge.find(equip => equip.equipment_type === 3).get_score(false)
const low = edge.find(equip => equip.equipment_type === 4)
const lowRaw = { ...low, level: 0,
  main_properties: low.main_properties.map(prop => ({ ...prop, base: `${parseFloat(prop.base) / 4}%` })),
  properties: low.properties.map(prop => ({ ...prop, base: `${baseValues[prop.property_id]}${prop.base.includes('%') ? '%' : ''}` })) }
const unenhanced = new Equip(lowRaw)
unenhanced.suit_icon = low.suit_icon; unenhanced.get_score(driveWeight)
edge[edge.indexOf(low)] = unenhanced
edge.find(equip => equip.equipment_type === 5).equip_suit.name = '长名称排版测试·激素朋克'
const unscored = makeDriveSet(icons); unscored.forEach(equip => equip.get_score(false))
const zero = makeDriveSet(icons); zero.forEach(equip => equip.get_score({}))
const cases = [
  { name: 'normal', title: '六盘完整样例', equips: normal, weight: driveWeight },
  { name: 'edge', title: '缺盘、未评分、零强化与长名称', equips: edge, weight: driveWeight },
  { name: 'unscored', title: '没有评分规则', equips: unscored, weight: false },
  { name: 'zero', title: '全零权重的真实零分', equips: zero, weight: {} },
  { name: 'empty', title: '六个槽位均未装备', equips: [], weight: driveWeight }
]
const resources = { before: path.join(before, 'resources'), after: path.join(root, 'resources') }
const html = new Map(), failures = new Set()
const mime = { '.css': 'text/css', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' }
const server = createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (html.has(url.pathname)) { response.setHeader('Content-Type', 'text/html; charset=utf-8'); response.end(html.get(url.pathname)); return }
  if (url.pathname.endsWith('/plugins/genshin/resources/font/tttgbnumber.ttf')) { response.setHeader('Content-Type', 'font/ttf'); response.end(numeric); return }
  if (url.pathname.endsWith('/plugins/genshin/resources/font/HYWenHei-55W.ttf')) { response.setHeader('Content-Type', 'font/ttf'); response.end(await readFile(path.join(root, 'resources/common/fonts/HYWenHei-55W.ttf'))); return }
  const match = url.pathname.match(/^\/(before|after)\/plugins\/ZZZ-Plugin\/resources\/(.*)$/)
  if (!match) { response.writeHead(404).end(); return }
  const file = path.resolve(resources[match[1]], decodeURIComponent(match[2]))
  if (!file.startsWith(resources[match[1]] + path.sep)) { response.writeHead(404).end(); return }
  try { response.setHeader('Content-Type', mime[path.extname(file)] || 'application/octet-stream'); response.end(await readFile(file)) }
  catch { failures.add(url.pathname); response.writeHead(404).end() }
})
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`
let browser
try {
  for (const [version, directory] of Object.entries(resources)) for (const item of cases) {
    const data = renderData('panel/card')
    data.charData = { ...data.charData, ...driveView(item.equips, item.weight) }
    if (item.name === 'zero') data.charData.weightRule = '全零权重（边界样例）'
    const layout = path.join(directory, 'common/layout'), res = `${base}/${version}/plugins/ZZZ-Plugin/resources`
    const rendered = template(path.join(directory, 'panel/card.html'), { ...data,
      defaultLayout: path.join(layout, 'index.html'), sys: { resourcesPath: res, currentPath: `${res}/panel`,
        playerInfo: path.join(layout, 'playerinfo.html'), specialTitle: path.join(layout, 'specialtitle.html'),
        scale: '', createdby: '本机合成样例 · 评分由插件现有模型计算' } })
    html.set(`/${version}/${item.name}.html`, rendered)
    await writeFile(path.join(output, `${item.name}-${version}.html`), rendered)
  }
  browser = await chromium.launch(process.env.FONT_BROWSER ? { executablePath: process.env.FONT_BROWSER } : {})
  const page = await browser.newPage({ viewport: { width: 1000, height: 2400 }, deviceScaleFactor: 1 })
  const results = []
  for (const item of cases) for (const version of ['before', 'after']) {
    await page.goto(`${base}/${version}/${item.name}.html`)
    await page.evaluate(() => globalThis.document.fonts.ready)
    if (version === 'after') {
      const cards = page.locator('.equip-list > .box')
      assert.equal(await cards.count(), 6, `${item.name}: must preserve six slots`)
      const values = await cards.evaluateAll(nodes => nodes.map(node => {
        const rect = element => { const r = element.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } }
        const select = selector => node.querySelector(selector)
        return { slot: Number(node.dataset.slot), empty: node.classList.contains('empty'), box: rect(node),
          score: select('.score-number .value')?.textContent, grade: select('.comment')?.textContent,
          effective: select('.effective-count')?.textContent.trim(),
          head: select('.drive-head') ? rect(select('.drive-head')) : null,
          identity: select('.drive-identity') ? rect(select('.drive-identity')) : null,
          icon: select('.icon') ? rect(select('.icon')) : null,
          number: select('.score-number') ? rect(select('.score-number')) : null,
          labelInBadge: !!select('.score-grade .score-label'),
          scoreY: select('.score') ? rect(select('.score')).y : null,
          mainY: select('.properties.main') ? rect(select('.properties.main')).y : null,
          substats: [...node.querySelectorAll('.sub-properties .properties')].map(row => ({
            name: row.querySelector('.label').textContent, value: row.querySelector('.value').textContent,
            upgrades: row.querySelector('.count')?.textContent })),
          metaOverflow: select('.drive-meta') ? select('.drive-meta').scrollWidth - select('.drive-meta').clientWidth : 0,
          statOverflow: [...node.querySelectorAll('.stat-label')].some(el => el.scrollWidth > el.clientWidth + 1) }
      }))
      for (const card of values) {
        assert.ok(card.metaOverflow <= 1, `${item.name} slot ${card.slot}: metadata overflow`)
        assert.equal(card.statOverflow, false, `${item.name} slot ${card.slot}: stat name clipped`)
        if (!card.empty) {
          assert.ok(card.scoreY < card.mainY, 'Score must be above main attribute')
          const topInset = card.icon.y - card.head.y
          const rightInset = card.head.x + card.head.width - card.icon.x - card.icon.width
          assert.ok(Math.abs(topInset - 14) <= 1 && Math.abs(topInset - rightInset) <= 1, 'Disc top/right insets must match')
          assert.ok(Math.abs(card.identity.x - card.head.x - rightInset) <= 1, 'Disc inset must match the title side inset')
          const intrusion = card.icon.y + card.icon.height - card.head.y - card.head.height
          assert.ok(intrusion > 0 && intrusion <= 8, 'Disc should extend only slightly below the header')
          assert.ok(card.identity.y >= card.head.y + 6 && card.identity.y + card.identity.height <= card.head.y + card.head.height - 6, 'Keep padding around one- or two-line titles')
          if (card.number) {
            assert.equal(card.labelInBadge, true, 'Score label belongs with the grade badge')
            assert.ok(card.number.y >= card.icon.y + card.icon.height + 4, 'Large disc must not cover score digits')
          }
        }
      }
      assert.ok(Math.abs(values[0].box.y - values[2].box.y) <= 1)
      assert.ok(values[3].box.y > values[0].box.y)
      if (item.name === 'normal') for (const card of values) {
        const equip = item.equips[card.slot - 1]
        assert.equal(card.grade, equip.comment)
        assert.equal(card.score, `${equip.score.toFixed(2)}分`)
        assert.equal(card.effective, `有效词条 ${equip.effective_count}`)
        assert.equal(card.substats.length, 4)
        card.substats.forEach((row, index) => {
          const prop = equip.properties[index]
          assert.equal(row.name, prop.property_name)
          assert.equal(row.value, prop.base)
          assert.equal(row.upgrades, prop.count > 0 ? `+${prop.count}` : undefined)
        })
      }
      if (item.name === 'edge') { assert.ok(values[1].empty); assert.equal(values[2].score, undefined); assert.equal(values[2].effective, undefined) }
      if (item.name === 'unscored') { assert.equal(await page.locator('.unrated').count(), 6); assert.equal(await page.locator('.effective-count').count(), 0) }
      if (item.name === 'zero') { assert.ok(values.every(card => card.score === '0.00分' && card.effective === '有效词条 0')); assert.equal(await page.locator('.equip-stats').count(), 1) }
      if (item.name === 'empty') assert.ok(values.every(card => card.empty))
      assert.ok(!(await page.locator('.equip-list').innerText()).includes('命中'))
      results.push({ case: item.name, cards: values })
    }
    if (item.name !== 'empty' || version === 'after') await page.locator('.equip-list').screenshot({ path: path.join(output, `${item.name}-${version}.png`) })
    if (item.name === 'normal') {
      await page.locator('#container').screenshot({ path: path.join(output, `panel-${version}.png`) })
      await page.locator('.equip-stats').screenshot({ path: path.join(output, `summary-${version}.png`) })
    }
  }
  assert.deepEqual([...failures], [], 'Resource requests must succeed')
  const image = async name => `data:image/png;base64,${(await readFile(path.join(output, name))).toString('base64')}`
  let gallery = '<!doctype html><html lang="zh"><meta charset="utf-8"><title>驱动盘卡片试做</title><style>body{margin:24px;background:#121720;color:#edf0f7;font:17px system-ui}a{color:#a9caff}.pair,header{display:grid;grid-template-columns:1fr 1fr;gap:16px;align-items:start}img{display:block;width:100%}section{margin:30px 0}#preview{width:1696px;padding:14px;background:#121720}#preview .pair{grid-template-columns:840px 840px}h2{margin:8px 0}h3{margin:8px 0}p{color:#b9c5d8}</style><h1>驱动盘卡片 · 官方结构与插件评分融合试做</h1><p>本机实际模板，同一组合成装备；分数、评级与有效词条均由插件现有模型计算。套装图片复用插件资源，未查询任何账号。</p>'
  for (const item of cases) gallery += `<section ${item.name === 'normal' ? 'id="preview"' : ''}><h2>${item.title}</h2><header><h3>修改前 · 字体优化版</h3><h3>试做版 · 评分前置</h3></header><div class="pair">${item.name === 'empty' ? '<p>原模板未装备时不显示卡片。</p>' : `<img src="${await image(`${item.name}-before.png`)}">`}<img src="${await image(`${item.name}-after.png`)}"></div></section>`
  gallery += `<section><h2>六盘汇总</h2><div class="pair"><img src="${await image('summary-before.png')}"><img src="${await image('summary-after.png')}"></div></section></html>`
  await writeFile(path.join(output, 'index.html'), gallery)
  await writeFile(path.join(output, 'verification.json'), JSON.stringify({ browser: browser.version(), baseline: '33030c6', cases: results, resourceFailures: [...failures] }, null, 2))
  await page.setContent(gallery)
  await page.locator('#preview').screenshot({ path: path.join(output, 'comparison.png') })
  const previous = path.join(output, 'previous-trial')
  if (existsSync(path.join(previous, 'normal-after.png'))) {
    let refinement = '<!doctype html><html lang="zh"><meta charset="utf-8"><title>盘子弧边优化对比</title><style>body{margin:24px;background:#121720;color:#edf0f7;font:17px system-ui}.pair,header{display:grid;grid-template-columns:840px 840px;gap:16px;align-items:start}img{display:block;width:840px}section{margin:30px 0;width:1696px;padding:14px}h2,h3{margin:8px 0}p{color:#b9c5d8}</style><h1>盘子弧边与评分位置优化</h1><p>第一版试做与当前版，使用同一组本机合成装备。盘子放大后向下嵌入；评分标签移至评级徽章内。</p>'
    for (const name of ['normal', 'edge']) {
      const old = (await readFile(path.join(previous, `${name}-after.png`))).toString('base64')
      refinement += `<section ${name === 'normal' ? 'id="preview"' : ''}><h2>${name === 'normal' ? '完整六盘' : '缺盘、未评分与长名称'}</h2><header><h3>上一版试做</h3><h3>本次优化</h3></header><div class="pair"><img src="data:image/png;base64,${old}"><img src="${await image(`${name}-after.png`)}"></div></section>`
    }
    refinement += '</html>'
    await writeFile(path.join(output, 'refinement.html'), refinement)
    await page.setContent(refinement)
    await page.locator('#preview').screenshot({ path: path.join(output, 'refinement.png') })
  }
  const beforeCompact = path.join(output, 'before-compact')
  if (existsSync(path.join(beforeCompact, 'normal-after.png'))) {
    let compact = '<!doctype html><html lang="zh"><meta charset="utf-8"><title>紧凑顶栏前后对比</title><style>body{margin:24px;background:#121720;color:#edf0f7;font:17px system-ui}.pair,header{display:grid;grid-template-columns:840px 840px;gap:16px;align-items:start}img{display:block;width:840px}section{margin:30px 0;width:1696px;padding:14px}h2,h3{margin:8px 0}p{color:#b9c5d8}</style><h1>统一圆盘边距与紧凑顶栏</h1><p>同一组本机合成装备。上、右边距与文字侧边距统一，顶栏收紧，盘子下沿仅略微嵌出。</p>'
    for (const name of ['normal', 'edge']) {
      const old = (await readFile(path.join(beforeCompact, `${name}-after.png`))).toString('base64')
      compact += `<section ${name === 'normal' ? 'id="preview"' : ''}><h2>${name === 'normal' ? '完整六盘' : '缺盘、未评分与长名称'}</h2><header><h3>上一版 · 顶部边距偏大</h3><h3>本次 · 统一边距、压缩顶栏</h3></header><div class="pair"><img src="data:image/png;base64,${old}"><img src="${await image(`${name}-after.png`)}"></div></section>`
    }
    compact += '</html>'
    await writeFile(path.join(output, 'compact.html'), compact)
    await page.setContent(compact)
    await page.locator('#preview').screenshot({ path: path.join(output, 'compact.png') })
  }
  console.log(`Drive cards: ${cases.length} real-template cases passed; screenshots and offline comparison saved to ${output}`)
} finally {
  await browser?.close()
  server.closeAllConnections()
  await new Promise(resolve => server.close(resolve))
}
