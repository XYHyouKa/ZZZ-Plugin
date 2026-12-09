import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { allButtons, character, fixture, rulePrefix } from './helpers/panel-fixture.mjs'

// Public QQBot-Plugin makeButton snapshot, captured at 8aafca2 on 2026-12-09.
// Use the conversion/timer seam rather than assuming callback and input are equivalent.
const adapterSource = readFileSync(new URL('./fixtures/qqbot-make-button.txt', import.meta.url), 'utf8')

function transport() {
  const timers = []
  let id = 0, now = 0
  const bot = { callback: {} }
  const data = {
    self_id: 'fixture-bot', user_id: 'fixture-bot:fixture-user',
    group_id: 'fixture-group', message_id: 'fixture-request', bot
  }
  const context = vm.createContext({
    config: { toCallback: true },
    ulid: () => 'fixture-button-' + (++id),
    setTimeout(fn, delay) { timers.push({ fn, at: now + delay }) }
  })
  const adapter = vm.runInContext('({' + adapterSource + '})', context)
  adapter.sep = ':'
  return {
    button: definition => adapter.makeButton(data, { ...definition }, 0),
    advance(ms) {
      now += ms
      for (const timer of timers.filter(t => !t.fired && t.at <= now)) {
        timer.fired = true
        timer.fn()
      }
    },
    command(button) {
      return button.action.type === 2 ? button.action.data : bot.callback[button.id]?.message
    },
    callbackCount: () => Object.keys(bot.callback).length
  }
}

for (const groupId of [undefined, 'fixture-group']) {
  for (const elapsed of [300000, 520016, 3600000]) {
    test((groupId ? 'group' : 'C2C') + ' panel button still queries its role after ' + elapsed + 'ms', async () => {
      const f = await fixture({
        groupId, userId: 'fixture-bot:fixture-user',
        characters: [character('挽昼', true, 1601)]
      })
      await f.panel.handleRule()
      const definition = allButtons(f.sent[0][1]).find(b => b.text === '挽昼面板')
      const t = transport()
      const button = t.button(definition)
      t.advance(elapsed)
      const command = t.command(button)
      assert.equal(command, '#zzz挽昼面板')
      assert.equal(button.action.type, 2)
      assert.equal(button.action.enter, true)
      assert.equal(t.callbackCount(), 0)
      assert.equal(button.action.permission.specify_user_ids[0], 'fixture-user')
      f.event.msg = command
      await f.panel.handleRule()
      assert.equal(f.handlerCalls.length, 1)
      assert.equal(f.handlerCalls[0].data.data.id, 1601)
    })
  }
}

test('all role/list/update actions keep their command and requester permission without callback state', async () => {
  const f = await fixture({ userId: 'fixture-bot:fixture-user' })
  const helper = new f.buttons.PanelButtons(f.event)
  const t = transport()
  const definitions = [
    ...allButtons(helper.detail('妮可')),
    ...allButtons(helper.list([character('挽昼')])),
    ...allButtons(helper.list([character('挽昼')], true))
  ]
  const buttons = definitions.map(t.button)
  t.advance(520016)
  for (const button of buttons) {
    assert.match(t.command(button), new RegExp(rulePrefix))
    assert.equal(button.action.enter, true)
    assert.equal(button.action.permission.specify_user_ids[0], 'fixture-user')
  }
  assert.equal(t.callbackCount(), 0)
})
