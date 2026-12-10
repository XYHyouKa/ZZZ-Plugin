import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import ts from 'typescript'
import lodash from 'lodash'
import path from 'node:path'

const read = file => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8')
const map = name => JSON.parse(read(`resources/map/${name}.json`))
export const propertyNames = map('Property2Name')
export const baseValues = map('EquipBaseValue')
export const mainStats = map('EquipMainStats')
export const suits = map('SuitData')

let pending
export function equipFixture() {
  return pending ??= load()
}

async function load() {
  const context = vm.createContext({ logger: {
    debug() {}, warn() {}, error() {}, blue: String, green: String, magenta: String
  } })
  const compile = source => ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext
  } }).outputText
  const synthetic = values => new vm.SyntheticModule(Object.keys(values), function () {
    for (const [name, value] of Object.entries(values)) this.setExport(name, value)
  }, { context })
  const utility = synthetic({ getMapData: name => name === 'EquipScore' ? {} : map(name) })
  const convert = synthetic({ char: {} })
  const property = new vm.SourceTextModule(compile(read('src/lib/convert/property.ts')), { context })
  await property.link(() => utility); await property.evaluate()
  const scoreUtils = new vm.SourceTextModule(compile(read('src/lib/score.ts')), { context })
  await scoreUtils.link(specifier => specifier.endsWith('convert/property.js') ? property : specifier.endsWith('utils/file.js') ? utility : convert)
  await scoreUtils.evaluate()
  const enumFile = ts.createSourceFile('BuffManager.ts', read('src/model/damage/BuffManager.ts'), ts.ScriptTarget.Latest, true)
  const enums = new vm.SourceTextModule(compile(enumFile.statements.filter(node => ts.isEnumDeclaration(node) && ['rarityEnum', 'professionEnum'].includes(node.name.text)).map(node => node.getText(enumFile)).join('\n')), { context })
  await enums.link(() => { throw new Error('Enums must not load runtime dependencies') }); await enums.evaluate()
  const score = new vm.SourceTextModule(compile(read('src/model/score/Score.ts')), { context })
  const settings = synthetic({ default: { getConfig: () => ({ score_debug_log: false }) } })
  const avatar = synthetic({ scoreFnc: {}, avatar_calc: () => undefined })
  await score.link(specifier => {
    if (specifier.endsWith('lib/score.js')) return scoreUtils
    if (specifier.endsWith('BuffManager.js')) return enums
    if (specifier.endsWith('convert/property.js')) return property
    if (specifier.endsWith('utils/file.js')) return utility
    if (specifier.endsWith('damage/avatar.js')) return avatar
    if (specifier.endsWith('settings.js')) return settings
    if (specifier.endsWith('convert.js')) return convert
    throw new Error(`Unexpected score dependency: ${specifier}`)
  })
  await score.evaluate()
  const equip = new vm.SourceTextModule(compile(read('src/model/equip.ts')), { context })
  const downloads = synthetic(Object.fromEntries(['getSuitImage', 'getWeaponImage', 'getRoleImage', 'getSmallSquareAvatar', 'getSquareAvatar'].map(name => [name, async () => null])))
  const equipConvert = synthetic({ property: property.namespace })
  await equip.link(specifier => {
    if (specifier.endsWith('download.js')) return downloads
    if (specifier.endsWith('lib/score.js')) return scoreUtils
    if (specifier.endsWith('convert.js')) return equipConvert
    if (specifier.endsWith('score/Score.js')) return score
    throw new Error(`Unexpected equip dependency: ${specifier}`)
  })
  await equip.evaluate()
  const avatarModel = new vm.SourceTextModule(compile(read('src/model/avatar.ts')), { context })
  const dependencies = {
    '../lib/convert.js': synthetic({ char: {}, element: {} }),
    '../lib/download.js': downloads,
    '../lib/convert/property.js': property,
    '../lib/path.js': synthetic({ imageResourcesPath: '/fixture-images' }),
    './damage/avatar.js': avatar,
    '../lib/score.js': scoreUtils,
    './equip.js': equip,
    './property.js': synthetic({ Property: class {} }),
    './score/Score.js': score,
    './skill.js': synthetic({ Skill: class {} }),
    path: synthetic({ default: path }),
    lodash: synthetic({ default: lodash }),
    fs: synthetic({ default: {} })
  }
  await avatarModel.link(specifier => {
    if (!dependencies[specifier]) throw new Error(`Unexpected avatar dependency: ${specifier}`)
    return dependencies[specifier]
  })
  await avatarModel.evaluate()
  const prototype = avatarModel.namespace.ZZZAvatarInfo.prototype
  function view(equips, weight) {
    const result = { equip: equips, scoreWeight: weight, weightRule: '主C·双爆（示例）' }
    for (const key of ['equip_final', 'equip_score', 'equip_comment', 'propertyStats']) Object.defineProperty(result, key, { ...Object.getOwnPropertyDescriptor(prototype, key), enumerable: true })
    return result
  }
  return { Equip: equip.namespace.Equip, Score: score.namespace.default, view }
}
