// Two or more separate guests in one workspace, through the real Worker code.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid'
let now = Date.parse('2026-12-26T06:00:00Z'),
  ip = 0
Date.now = () => now
function visitor() {
  let cookie = ''
  const address = '10.0.0.' + ++ip
  return async (b, expected = 200) => {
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
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    if (expected) assert.equal(res.status, expected, b.op + ' ' + (b.label || '') + ' status ' + res.status)
    return res.ok ? res.json() : res.status
  }
}
const command = (r, op = 'change') => ({ id: r.id, day: r.day, revision: r.revision, op })
function change(row, fn, label = 'change') {
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  fn(v)
  return { ...command(row), label, changes: codec.diff(old, codec.encode(v)) }
}
const say = (row, id, text, time = '11:30', more = {}) =>
  change(row, (v) => v.messages.push({ by: v.members[v.memberIds.indexOf(id)], text, time, ...more }), 'chat')
const read = (who, row) => who({ op: 'read', id: row.id })
const [sarah, james, mia, stranger] = [visitor(), visitor(), visitor(), visitor()]
for (const v of [sarah, james, mia, stranger]) await v({ op: 'load' })
let own = await sarah({ op: 'create', slot: 'shelter', zone: 'Asia/Kolkata' })
assert(own.owner && own.people === '' && !own.invited)
const people = own.data.caregivers,
  byName = (n) => people.find((c) => c.name.startsWith(n))
// Private until invited. A guessed or malformed link opens nothing.
await james({ op: 'read', id: own.id }, 404)
await james({ op: 'invite', id: own.id }, 404)
await james({ op: 'peek', token: '0'.repeat(32) }, 404)
await james({ op: 'peek', token: 'x' }, 404)
const { token } = await sarah({ op: 'invite', id: own.id })
assert.equal((await sarah({ op: 'invite', id: own.id })).token, token)
assert(!JSON.stringify(DB.sql.prepare('SELECT * FROM invites').all()).includes(token))
const look = await james({ op: 'peek', token })
assert.equal(look.host, 'Sarah Mitchell')
assert.deepEqual(
  look.people.filter((p) => p.taken).map((p) => p.name),
  ['Sarah Mitchell']
)
assert(!('data' in look))
// Join as a listed caregiver, and with a new name.
await james({ op: 'join', token, caregiver: byName('Sarah').id }, 409)
let mine = await james({ op: 'join', token, caregiver: byName('James').id })
assert(!mine.owner && mine.me === byName('James').id && !mine.undo)
// James gets full access here. tests/backend/access.mjs covers people who do not have it.
assert(!mine.full)
own = await read(sarah, own)
own = await sarah(
  change(own, (v) => {
    v.kinds[v.memberIds.indexOf(mine.me)] = 'employee'
  })
)
assert((await read(james, own)).full)
await mia({ op: 'join', token, caregiver: byName('James').id }, 409)
await mia({ op: 'join', token, name: 'Sarah Mitchell' }, 409)
await mia({ op: 'join', token, name: 'Kiko' }, 400)
let mias = await mia({ op: 'join', token, name: 'Mia Torres' })
assert.equal(mias.data.messages.at(-1).text, 'Joined the chat.')
assert.equal(mias.people.split(',').length, 2)
assert.deepEqual(await james({ op: 'peek', token }), { id: own.id })
// A joined demo and your own demo stay separate.
const jamesOwn = await james({ op: 'create', slot: 'shelter', zone: 'Asia/Kolkata' })
assert.notEqual(jamesOwn.id, own.id)
assert.equal((await james({ op: 'load' })).list.length, 2)
// Light checks: tiny when nothing changed, no database writes.
own = await read(sarah, own)
const writes = () => DB.sql.prepare('SELECT total_changes() n').get().n,
  before = writes()
const calm = await sarah({ op: 'sync', id: own.id, revision: own.revision, people: own.people })
assert.equal(calm.same, true)
assert(!('data' in calm))
assert.equal(writes(), before)
await stranger({ op: 'sync', id: own.id, revision: 1, people: '' }, 404)
// Messages reach everyone. Authors cannot be faked.
mine = await read(james, own)
mine = await james(say(mine, mine.me, 'I fed Bella breakfast'))
assert.equal(
  (await sarah({ op: 'sync', id: own.id, revision: own.revision, people: own.people })).data.messages.at(-1)
    .text,
  'I fed Bella breakfast'
)
await james(say(mine, byName('Sarah').id, 'Fake Sarah'), 403)
await james(say(mine, byName('Olivia').id, 'Fake Olivia'), 403)
await james(
  change(mine, (v) => v.messages.push({ by: 'Kiko', text: 'Fake Kiko', time: '11:31' })),
  403
)
own = await read(sarah, own)
await sarah(say(own, byName('James').id, 'Fake James'), 403)
own = await sarah(say(own, byName('Olivia').id, 'Demo owner speaks for an unclaimed caregiver'))
await james(
  change(await read(james, own), (v) =>
    v.pets[0].health.push({
      category: 'Condition',
      title: 'Fake',
      clinic: 'Clinic',
      date: own.day,
      details: '',
      follow: '',
      by: 'Sarah Mitchell',
    })
  ),
  403
)
// Members cannot manage the workspace.
mine = await read(james, own)
await james(command(mine, 'reset'), 403)
await james({ op: 'invite', id: own.id }, 403)
await james({ op: 'remove', id: own.id, caregiver: mias.me }, 403)
await james(
  change(mine, (v) => {
    v.roles[1] = 'Boss'
  }),
  403
)
await james(
  change(mine, (v) => {
    v.block = 1
  }),
  403
)
// Undo: only your own change, only while it is the latest.
assert(!mine.undo)
await james(command(mine, 'undo'), 409)
mine = await james(say(mine, mine.me, 'Oops'))
assert(mine.undo)
assert(!(await read(sarah, own)).undo)
await sarah(command(mine, 'undo'), 409)
mine = await james(command(mine, 'undo'))
assert(!mine.data.messages.some((m) => m.text === 'Oops'))
// The same moment: the guard keeps one, and the client replays the other.
own = await read(sarah, own)
const both = await Promise.all([sarah(say(own, own.me, 'One'), 0), james(say(own, mine.me, 'Two'), 0)])
assert.equal(both.filter((x) => x === 409).length, 1)
// Two people complete the same dose. The second is refused after a refresh.
own = await read(sarah, own)
own = await sarah(
  change(own, (v) =>
    v.tasks.push(
      { pet: 12, owner: 0, time: '11:00', label: 'Tablet', done: false, source: -1 },
      { pet: 12, owner: 0, time: '11:10', label: 'Pill', done: false, source: -1 }
    )
  )
)
const dose = (row, label) =>
  change(row, (v) => {
    const i =
      v.messages.push({
        by: v.members[v.memberIds.indexOf(row.me)],
        text: label + ' given',
        time: '11:25',
        evidence: 'Chart note',
      }) - 1
    Object.assign(
      v.tasks.find((t) => t.label === label),
      { done: true, source: i }
    )
  })
own = await sarah(dose(own, 'Tablet'))
mine = await read(james, own)
await james(dose(mine, 'Pill'), 409)
// A second person must verify, as themselves.
mine = await james(
  change(mine, (v) => {
    const id = v.messages.push({ by: 'James Davis', text: 'I think Max had the tablet', time: '11:26' }) - 1
    v.med.push({ id, author: v.members.indexOf('James Davis'), pet: 0 })
  })
)
const verify = (row, name) =>
  change(row, (v) => {
    const r = v.med.at(-1),
      id = v.messages.push({ by: name, text: 'Checked', time: '11:27', evidence: 'Chart note' }) - 1
    Object.assign(r, { outcome: 'Given', confirmation: id })
  })
await james(verify(mine, 'James Davis'), 400)
await james(verify(mine, 'Sarah Mitchell'), 403)
own = await sarah(verify(await read(sarah, own), 'Sarah Mitchell'))
assert.equal(own.data.reports.at(-1).outcome, 'Given')
// A reset keeps everyone's seat.
own = await sarah(command(own, 'reset'))
mine = await read(james, own)
mias = await read(mia, own)
assert.equal(mine.data.caregivers.find((c) => c.id === mine.me).name, 'James Davis')
assert(mine.full && !mias.full)
assert.equal(mias.data.caregivers.find((c) => c.id === mias.me).name, 'Mia Torres')
await mia(say(mias, mias.me, 'Still here'))
// Leaving, removing and switching the link off.
await mia({ op: 'leave', id: own.id })
await mia({ op: 'read', id: own.id }, 404)
own = await read(sarah, own)
assert.equal(own.people.split(',').length, 1)
await sarah({ op: 'leave', id: own.id }, 403)
await sarah({ op: 'uninvite', id: own.id })
await mia({ op: 'peek', token }, 404)
await james({ op: 'read', id: own.id })
const second = (await sarah({ op: 'invite', id: own.id })).token
assert.notEqual(second, token)
await sarah({ op: 'remove', id: own.id, caregiver: byName('James').id })
await james({ op: 'read', id: own.id }, 404)
await james({ op: 'join', token: second, caregiver: byName('James').id }, 404)
// Removing the caregiver also ends access.
const third = (await sarah({ op: 'invite', id: own.id })).token
await mia({ op: 'join', token: third, caregiver: byName('Olivia').id }, 409) // stale after the reset
people.splice(0, people.length, ...own.data.caregivers)
mias = await mia({ op: 'join', token: third, caregiver: byName('Olivia').id })
own = await read(sarah, own)
own = await sarah(
  change(own, (v) => {
    const i = v.members.indexOf('Olivia Brooks')
    v.inactive[i] = true
    for (const t of v.tasks) if (!t.done && t.owner === i) t.owner = 0
  })
)
assert.equal(own.people, '')
await mia({ op: 'read', id: own.id }, 404)
// Many people joining at once each get one seat.
const crowd = Array.from({ length: 4 }, visitor)
for (const v of crowd) await v({ op: 'load' })
const seats = await Promise.all(
  crowd.map((v) => v({ op: 'join', token: third, caregiver: byName('Daniel').id }, 0))
)
assert.equal(seats.filter((x) => typeof x === 'object').length, 1)
const named = await Promise.all(
  crowd
    .filter((_, i) => typeof seats[i] !== 'object')
    .map((v, i) => v({ op: 'join', token: third, name: 'Helper ' + i }))
)
assert.equal((await read(sarah, own)).people.split(',').length, 4)
// Outside a demo, the owner speaks only as themselves once shared.
let home = await sarah({
  op: 'create',
  slot: 'my' + crypto.randomUUID(),
  zone: 'Asia/Kolkata',
  input: { name: 'Home', centre: false, kind: 0, owner: 'You' },
})
home = await sarah(
  change(home, (v) => {
    v.members.push('Asha')
    v.roles.push('Sitter')
  })
)
const asha = home.data.caregivers[1].id
home = await sarah(say(home, asha, 'Allowed while private'))
const t4 = (await sarah({ op: 'invite', id: home.id })).token
await stranger({ op: 'join', token: t4, name: 'Ravi' })
home = await read(sarah, home)
await sarah(say(home, asha, 'Not allowed once shared'), 403)
// The sitter demo has no owner to invite from.
const sit = await sarah({ op: 'create', slot: 'sitter', zone: 'Asia/Kolkata' })
await sarah({ op: 'invite', id: sit.id }, 403)
// The owner ending or expiring closes it for everyone.
await stranger({ op: 'read', id: home.id })
await sarah({ op: 'end' })
await stranger({ op: 'read', id: home.id }, 404)
assert.equal(DB.sql.prepare('SELECT count(*) n FROM members').get().n, 0)
assert.equal(DB.sql.prepare('SELECT count(*) n FROM invites').get().n, 0)
console.log(
  'Invites, seats, authorship, live checks, permissions, undo, doses, reset, leaving and closing passed'
)
