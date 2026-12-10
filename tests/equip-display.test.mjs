import assert from 'node:assert/strict'
import { test } from 'node:test'
import { equipFixture, mainStats } from './helpers/equip-fixture.mjs'
import { driveWeight, makeDriveSet, driveView } from './fixtures/drive-data.mjs'

const { Score } = await equipFixture()

test('drive samples use legal slots, complete substats and real score/grade calculation', () => {
  const equips = makeDriveSet()
  assert.deepEqual(equips.map(equip => equip.comment), ['MAX', 'ACE', 'S', 'ACE', 'ACE', 'S'])
  assert.deepEqual(equips.map(equip => equip.effective_count), [7.5, 6.25, 4.5, 5.75, 5.25, 3])
  for (const equip of equips) {
    const main = equip.main_properties[0].property_id
    assert.ok(mainStats[equip.equipment_type].includes(main))
    assert.equal(equip.properties.length, 4)
    assert.equal(new Set(equip.properties.map(prop => prop.property_id)).size, 4)
    assert.ok(equip.properties.every(prop => prop.property_id !== main))
    assert.equal(equip.properties.reduce((sum, prop) => sum + prop.count, 0), 5)
    assert.equal(equip.effective_count, new Score(equip, driveWeight).get_actual_count())
  }
  assert.equal(driveView(equips).equip_score, equips.reduce((sum, equip) => sum + equip.score, 0))
})

test('effective count preserves zero and hides unavailable scores', () => {
  const equip = makeDriveSet()[0]
  equip.get_score({})
  assert.equal(equip.has_score, true)
  assert.equal(equip.score, 0)
  assert.equal(equip.effective_count, 0)
  equip.get_score(false)
  assert.equal(equip.has_score, false)
  assert.equal(equip.effective_count, false)
  equip.score = NaN
  assert.equal(equip.has_score, false)
})

test('effective count rounds display precision without changing the underlying score', () => {
  const equip = makeDriveSet()[0], weight = { 21103: 0.3333 }
  equip.get_score(weight)
  const score = equip.score
  assert.equal(new Score(equip, weight).get_actual_count(), 1.3332)
  assert.equal(equip.effective_count, 1.33)
  assert.equal(equip.score, score)
  equip.properties[0].count = -1
  assert.equal(equip.effective_count, false)
})

test('suit title separates the slot suffix and retains the actual suit name', () => {
  const equip = makeDriveSet()[0]
  assert.equal(equip.suit_name, '啄木鸟电音')
  equip.equip_suit = undefined
  assert.equal(equip.suit_name, '啄木鸟电音')
})
