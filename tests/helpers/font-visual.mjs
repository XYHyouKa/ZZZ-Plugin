import assert from 'node:assert/strict'

const alignmentCases = {
  'panel/card': [
    ['property label', '.property_info .properties .label', '.property_info .properties .prop-icon'],
    ['property title', '.property_info .special-title .content', '.property_info .special-title .parallelograms span'],
    ['drive title', '.other > .title .special-title .content', '.other > .title .special-title .parallelograms span'],
    ['role name', '.char_info .name', '.char_info .rank-icon'],
    ['weapon name', '.weapon_info .base .name', '.weapon_info .base .rarity-icon']
  ],
  'panel/damage': [
    ['role name', '.char_info .name', '.char_info .rank-icon'],
    ['weapon name', '.weapon_info .base .name', '.weapon_info .base .rarity-icon']
  ],
  'help/index': [['module title', '.part > .title .content', '.part > .title .element-icon']]
}

export async function verifyAlignment(tab, page) {
  const results = await tab.evaluate(cases => {
    const canvas = globalThis.document.createElement('canvas'), context = canvas.getContext('2d')
    return cases.map(([name, selector, reference]) => {
      const element = globalThis.document.querySelector(selector), target = globalThis.document.querySelector(reference)
      const css = globalThis.getComputedStyle(element)
      const marker = globalThis.document.createElement('span')
      marker.style.cssText = 'display:inline-block;width:0;height:0;padding:0;margin:0;border:0;vertical-align:baseline'
      element.append(marker)
      const baseline = marker.getBoundingClientRect().top
      marker.remove()
      context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`
      const ink = context.measureText(element.textContent.trim()), box = target.getBoundingClientRect()
      const inkCenter = baseline + (ink.actualBoundingBoxDescent - ink.actualBoundingBoxAscent) / 2
      return { name, selector, inkCenter, targetCenter: box.y + box.height / 2, delta: inkCenter - box.y - box.height / 2 }
    })
  }, alignmentCases[page] || [])
  // CSS pixels at 1x; leaves room for integer font hinting differences across Chromium/Edge.
  for (const item of results) assert.ok(Math.abs(item.delta) <= 1.25, `${page} ${item.name}: visible glyph is off-center by ${item.delta}px`)
  return results
}

export async function verifyHeadingStrength(tab) {
  const style = await tab.locator('.char_info .name').first().evaluate(element => {
    const css = globalThis.getComputedStyle(element)
    return { family: css.fontFamily, size: css.fontSize, weight: css.fontWeight, stroke: css.webkitTextStrokeWidth }
  })
  assert.equal(style.weight, '800')
  assert.ok(parseFloat(style.stroke) > 0)
  await tab.evaluate(async style => {
    await globalThis.document.fonts.load(`700 ${style.size} ${style.family}`, '菲欧妮')
    const stage = globalThis.document.createElement('div')
    stage.id = 'font-strength-probe'
    stage.style.cssText = 'position:absolute;left:0;top:0;z-index:99999;background:black'
    for (const [name, weight, stroke] of [['control', '700', '0px'], ['heading', style.weight, style.stroke]]) {
      const item = globalThis.document.createElement('div')
      item.id = `font-strength-${name}`
      Object.assign(item.style, { width: '160px', height: '70px', fontFamily: style.family, fontSize: style.size,
        fontWeight: weight, fontSynthesis: 'none', color: 'white', background: 'black', lineHeight: '60px',
        webkitTextStroke: `${stroke} white`, paintOrder: 'stroke fill', textShadow: 'none' })
      item.textContent = '菲欧妮'
      stage.append(item)
    }
    globalThis.document.body.append(stage)
    await globalThis.document.fonts.ready
  }, style)
  try {
    const ink = {}
    for (const name of ['control', 'heading']) {
      const png = await tab.locator(`#font-strength-${name}`).screenshot()
      ink[name] = await tab.evaluate(async bytes => {
        const bitmap = await globalThis.createImageBitmap(new globalThis.Blob([new Uint8Array(bytes)], { type: 'image/png' }))
        const canvas = globalThis.document.createElement('canvas')
        canvas.width = bitmap.width; canvas.height = bitmap.height
        const context = canvas.getContext('2d')
        context.drawImage(bitmap, 0, 0)
        bitmap.close()
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
        let total = 0
        for (let i = 0; i < pixels.length; i += 4) total += pixels[i] / 255
        return total
      }, [...png])
    }
    const ratio = ink.heading / ink.control
    assert.ok(ratio >= 1.12 && ratio <= 1.75, `Heading ink ratio ${ratio}: expected visible strengthening without closing counters`)
    return { ...ink, ratio, ...style }
  } finally {
    await tab.locator('#font-strength-probe').evaluate(element => element.remove())
  }
}
