// How long guest workspaces are kept, and what is dropped from idle ones.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid',
  day = 86400000
let now = Date.parse('2026-12-26T06:00:00Z'),
  ip = 0
Date.now = () => now
const errors = console.error
console.error = () => {}
function visitor() {
  let cookie = '',
    set = ''
  const address = '10.3.0.' + ++ip
  const call = async (b, expected = 200) => {
    const res = await worker.fetch(
      new Request(host + '/api', {
        method: 'POST',
        headers: {
          origin: host,
          cookie,
          'x-fauna': '1',
          'content-type': 'application/json',
          'CF-Connecting-IP': address,
        },
        body: JSON.stringify(b),
      }),
      { DB }
    )
    set = res.headers.get('set-cookie') || ''
    if (set) cookie = set.split(';')[0]
    if (expected) assert.equal(res.status, expected, b.op + ' status ' + res.status)
    return res.ok ? res.json() : res.status
  }
  call.set = () => set
  return call
}
const count = (t) => DB.sql.prepare('SELECT count(*) n FROM ' + t).get().n
const zone = 'Asia/Kolkata',
  owner = visitor(),
  friend = visitor()
const say = (row, text) => {
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  v.messages.push({ by: v.members[0], text, time: '09:00' })
  return {
    op: 'change',
    id: row.id,
    day: row.day,
    revision: row.revision,
    label: 't',
    changes: codec.diff(old, codec.encode(v)),
  }
}
let first = await owner({ op: 'load' })
assert.equal(first.until, now + 7 * day)
assert.match(owner.set(), /Max-Age=604800/)
let row = await owner({ op: 'create', slot: 'shelter', zone })
row = await owner(say(row, 'Hello'))
row = await owner(say(row, 'Again'))
assert.equal(count('undo_history'), 2)
// Opening it again within the hour changes nothing. Later, the 7 days start again.
now += 3600000
assert.equal((await owner({ op: 'load' })).until, first.until)
assert.equal(owner.set(), '')
await worker.scheduled({}, { DB })
assert.equal(count('undo_history'), 2, 'undo stays while it is in use')
// Two hours after it was opened, opening it again gives the full 7 days.
now += 3600000
assert.equal((await owner({ op: 'load' })).until, now + 7 * day)
now += 2 * day
const again = await owner({ op: 'load' })
assert.equal(again.until, now + 7 * day)
assert.match(owner.set(), /Max-Age=604800/)
assert.equal(again.list.length, 1)
// Idle for a day: old versions go, every record stays.
row = again.list[0]
row = await owner(say(row, 'Third'))
const messages = row.data.messages.length
now += 1.5 * day
await worker.scheduled({}, { DB })
assert.equal(count('undo_history'), 0)
row = await owner({ op: 'read', id: row.id })
assert.equal(row.data.messages.length, messages)
assert.equal(row.undo, '')
// A person who joined and is still using it keeps the undo steps.
const { token } = await owner({ op: 'invite', id: row.id })
await friend({ op: 'load' })
let mine = await friend({ op: 'join', token, name: 'Ravi' })
const v = codec.view(mine.data, mine.zone, mine.day),
  old = codec.encode(v)
v.messages.push({ by: 'Ravi', text: 'Hi', time: '09:00' })
await friend({
  op: 'change',
  id: mine.id,
  day: mine.day,
  revision: mine.revision,
  label: 't',
  changes: codec.diff(old, codec.encode(v)),
})
await worker.scheduled({}, { DB })
assert.equal(count('undo_history'), 1)
// A session made under the old 24-hour rule is extended when it is next opened.
const early = visitor()
await early({ op: 'load' })
DB.sql
  .prepare('UPDATE visitors SET expires=? WHERE expires=(SELECT max(expires) FROM visitors)')
  .run(now + 5 * 3600000)
assert.equal((await early({ op: 'load' })).until, now + 7 * day)
// Seven days without the owner: closed for everyone and removed.
now += 8 * day
await friend({ op: 'read', id: row.id }, 0)
await worker.scheduled({}, { DB })
assert.deepEqual(['workspaces', 'undo_history', 'members', 'invites', 'visitors'].map(count), [0, 0, 0, 0, 0])
// Size of the busiest case: the large shelter with a full undo list.
const busy = visitor()
await busy({ op: 'load' })
let big = await busy({ op: 'create', slot: 'shelter', zone })
const alone = DB.sql.prepare('SELECT length(body) n FROM workspaces').get().n
for (let i = 0; i < 28; i++) big = await busy(say(big, 'Update ' + i))
const all = DB.sql.prepare('SELECT sum(length(body)) n FROM undo_history').get().n
assert.equal(count('undo_history'), 25)
assert(all < 2e6)
console.log(
  'Seven-day workspaces passed. Large shelter ' +
    Math.round(alone / 1000) +
    ' KB, with a full undo list ' +
    Math.round((alone + all) / 1000) +
    ' KB'
)
console.error = errors
