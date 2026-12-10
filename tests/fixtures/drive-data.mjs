import { equipFixture, baseValues, propertyNames, suits } from '../helpers/equip-fixture.mjs'

const { Equip, view } = await equipFixture()
export const driveWeight = { 12102: 0.75, 12103: 0.25, 20103: 1, 21103: 1, 23203: 0.25, 31603: 1 }
const disc = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><circle cx="64" cy="64" r="60" fill="#687b75" stroke="#c5d0c7" stroke-width="5"/><circle cx="64" cy="64" r="18" fill="#2a2a2a" stroke="#c5d0c7" stroke-width="5"/></svg>')
const percentIds = new Set([11102, 12102, 13102, 20103, 21103, 23103, 31603])
const property = (id, value) => ({ property_id: id, property_name: propertyNames[id][1], base: String(value) })
const sub = (id, count) => property(id, `${Number((baseValues[id] * (count + 1)).toFixed(2))}${percentIds.has(id) ? '%' : ''}`)
const specifications = [
  [11103, '2200', [[21103, 3], [20103, 1], [12102, 1], [13103, 0]]],
  [12103, '316', [[20103, 1], [21103, 1], [12102, 2], [11103, 1]]],
  [13103, '184', [[20103, 0], [21103, 2], [11103, 2], [23203, 1]]],
  [20103, '24%', [[21103, 4], [12102, 0], [11103, 0], [13103, 1]]],
  [31603, '30%', [[20103, 3], [21103, 0], [12103, 0], [11103, 2]]],
  [12102, '30%', [[20103, 1], [21103, 0], [13103, 3], [11103, 1]]]
]

export function makeDriveSet(icons = {}) {
  return specifications.map(([main, value, properties], index) => {
    const slot = index + 1, suitId = slot <= 4 ? 31000 : 31400, suit = suits[suitId]
    const equip = new Equip({ id: suitId + 40 + slot, equipment_type: slot, level: 15, rarity: 'S',
      name: `${suit.name}[${slot}]`, icon: '', main_properties: [property(main, value)],
      properties: properties.map(([id, count]) => sub(id, count)),
      equip_suit: { suit_id: suitId, name: suit.name, own: slot <= 4 ? 4 : 2, desc1: suit.desc1, desc2: suit.desc2 }
    })
    equip.suit_icon = icons[suit.sprite_file] || disc
    equip.get_score(driveWeight)
    return equip
  })
}

export const driveView = (equips, weight = driveWeight) => view(equips, weight)
