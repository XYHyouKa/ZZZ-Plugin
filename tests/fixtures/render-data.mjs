// Synthetic account and combat data; no live UID, Cookie, API or game-account request.
const image = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><rect width="600" height="800" fill="#243047"/><circle cx="300" cy="250" r="120" fill="#7083a3"/><path d="M70 800V600Q300 280 530 600V800" fill="#7083a3"/></svg>')
const prop = { base: '1234', add: '567', final: '1801' }
const weapon = { name: '涅槃初翎', rarity: 's', level: 60, level_rank: 5, star: 1, square_icon: image,
  main_properties: [{ property_name: '攻击力', base: '713', classname: 'attack' }], properties: [{ property_name: '暴击率', base: '24.0%', classname: 'crit' }] }
const equip = { name: '云岿如我', rarity: 's', level: 15, suit_icon: image, score: 42.5, comment: 'SSS',
  main_properties: [{ short_name: '生命值', base: '2200', classname: 'hpmax' }],
  properties: [{ property_name: '暴击伤害', base: '14.4%', classname: 'critdam', base_score: 0.8, count: 2 }] }
const damage = { skill: { name: '蕾法爱菈·涅槃初翎', index: 0 }, result: { critDMG: 123456, expectDMG: 98765 },
  areas: { BasicArea: 3200, CriticalArea: 2.4, BoostArea: 1.5 }, usefulBuffs: [{ name: '涅槃初翎', source: '菲欧妮', type: '暴击伤害', value: 0.2 }] }
export const character = { name_mi18n: '菲欧妮', full_name_mi18n: '菲欧妮·蕾法爱菈', rarity: 's', level: 60, rank: 1,
  role_icon: image, square_icon: image, small_square_icon: image, level_rank: 5, sub_element_str: 'fire', element_str: 'fire', avatar_profession: 1,
  skills: Array.from({ length: 6 }, () => ({ level: 12 })), get_label: () => '',
  basic_properties: Object.fromEntries(['hpmax', 'attack', 'def', 'breakstun', 'crit', 'critdam', 'elementabnormalpower', 'elementmystery', 'penratio', 'sprecover'].map(key => [key, prop])),
  weapon, equip_final: Array.from({ length: 6 }, () => equip), damages: [damage], equip_comment: 'SSS' }
const player = { nickname: '字体回归测试', level: 60, region_name: '测试服', game_uid: '000000000' }
const partner = { Name: '菲欧妮', FullName: '菲欧妮·蕾法爱菈', ImpressionF: '合成数据：涅槃初翎与蕾法爱菈的中文显示测试。', ImpressionM: '同字号、同布局对比，数字 12345 保留原字体。' }
const skill = { level: 12, Description: [{ Name: '蕾法爱菈的技能', description: '释放<strong>涅槃初翎</strong>，造成<strong>1234.5%</strong>伤害。检验菈、槃及强调字重。' }],
  rate: [{ name: '技能倍率', data: { rate: [{ label: '伤害倍率', value: '1234.5%' }], details: [{ A: '100%', B: '120%', C: '140%', D: '160%', E: '180%', F: '200%' }] } }] }
const holo = { total_time_str: '03:24', total_star: 9, no_injured_count: 3,
  start_time: { year: 2026, month: 12, day: 1 }, end_time: { year: 2026, month: 12, day: 15 },
  list: [{ boss: { name: '蕾法爱菈测试首领', icon: image }, challenge_time_str: '01:08', rank_str: '前1%', rank_bg: 1,
    avatar_list: [{ role_square_url: image, rank: 1, rarity: 's' }] }] }
const zenkov = { season_unlock: true, season_data: { cur_season_id: 3, season_level: 60, season_stage: 4, formatted_refresh_time: '06天12时' },
  map_list: [{ map_name: '蕾法爱菈测试地图', hell_unlock: true, leave_percent: 8500, max_price: '1234567', is_show_percent: true, max_rank: 1, formatted_max_rank: '前1%', rank_bg: 1 }],
  max_rank: 1, is_show_percent: true, formatted_max_rank: '前1%',
  record_list: [{ map_name: '蕾法爱菈测试地图', formatted_start_time: '2026-12-10 12:00', difficult: 'Hell', formatted_difficult: '高危', is_success: true,
    formatted_challenge_time: '12:34', formatted_material_total_value: '1234567', avatar_list: [{ role_square_url: image, rank: 1 }], item_list: [{ name: '涅槃初翎', price: '12345', icon_url: image }] }] }

export function renderData(page) {
  const common = { player, avatar: image, uid: '000000000', charData: character, count: 5, newChar: 2, list: Array.from({ length: 5 }, () => ({ ...character, isNew: true })) }
  const pages = {
    'panel/damage': { damage, damages: [damage], skill: damage.skill, command: '%菲欧妮伤害1', sub_differences: [], main_differences: [] },
    'proficiency/index': { general: { SCount: 5, total: 5, SWeaponRate: 100, highRank: 2, SSSCount: 6 } },
    'skills/index': { charData: { Name: '菲欧妮', square_icon: image, PartnerInfo: partner, Skill: { normal: skill }, Passive: {} }, displays: [{ key: 'normal', icon: 'normal', name: '普通攻击' }] },
    'cinema/index': { charData: { Name: '菲欧妮', square_icon: image, cinema_image: image, PartnerInfo: partner, Talent: [{ Level: 1, Name: '涅槃初翎', description: '蕾法爱菈获得<strong>涅槃初翎</strong>效果，提升<strong>25.0%</strong>伤害。' }] } },
    'help/index': { helpData: [{ title: '角色面板与技能', icon: 'fire', items: [{ title: '菲欧妮面板', commands: ['菲欧妮面板', '更新面板'], desc: '显示蕾法爱菈、涅槃初翎及 1234.5 数字。' }, { title: '技能与影画', commands: ['菲欧妮技能'], desc: '查看角色技能说明及意象影画。' }] }] },
    'help/version': { versionData: [{ version: '9.00 测试', logs: [{ title: '修复<strong>蕾法爱菈</strong>和涅槃初翎的字体显示。', logs: [{ title: '数字 1234.5% 保留原字体。' }] }] }] },
    'zenkov/index': { zenkov }, 'zenkov/detail': { zenkov },
    'holoBoss/index': { holoBoss: holo, userRankAllowed: true },
    'rank/holoBoss/index': { scoredData: [{ player: { player, avatar: image }, result: holo }] },
    'card/index': { card: { stats: { active_days: 365, avatar_num: 5, buddy_num: 1, cur_period_zone_layer_count: 12 }, avatar_list: [character], buddy_list: [{ square_icon: image, rarity: 's', star: 1, level: 60 }] } },
    'note/index': { note: { energy: { progress: { current: 120, max: 240, rest: '12:00', percent: 50 } }, vitality: { finish: true, current: 400, max: 400 }, vhs_sale: { state: true, state_label: '已完成' }, sign: true, sign_label: '已签到' } }
  }
  return { ...common, ...pages[page] }
}
