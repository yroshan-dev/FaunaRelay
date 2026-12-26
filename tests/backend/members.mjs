// Access types and last active times in a shared workspace.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid',
  minute = 60000
let now = Date.parse('2026-12-26T06:00:00Z'),
  ip = 0
Date.now = () => now
const errors = console.error
console.error = () => {}
function visitor() {
  let cookie = ''
  const address = '10.6.0.' + ++ip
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
    if (expected) assert.equal(res.status, expected, b.op + ' status ' + res.status)
    return res.ok ? res.json() : res.status
  }
}
const saved = () =>
  DB.sql
    .prepare('SELECT caregiver,seen FROM presence ORDER BY caregiver')
    .all()
    .map((x) => x.caregiver + x.seen)
    .join()
const command = (r, op = 'change') => ({ id: r.id, day: r.day, revision: r.revision, op })
const change = (row, fn) => {
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  fn(v)
  return { ...command(row), label: 't', changes: codec.diff(old, codec.encode(v)) }
}
const head = visitor(),
  asha = visitor(),
  noor = visitor(),
  stranger = visitor()
for (const p of [head, asha, noor, stranger]) await p({ op: 'load' })
let row = await head({ op: 'create', slot: 'shelter', zone: 'Asia/Kolkata' })
const id = row.id,
  read = (p) => p({ op: 'read', id })
await read(head)
assert.equal(saved(), '', 'nothing is stored for a private workspace')
const token = (await head({ op: 'invite', id })).token
const a = await asha({ op: 'join', token, name: 'Asha' })
assert.equal(a.seen[a.me], 0)
assert.equal(a.data.caregivers.find((c) => c.id === a.me).role, '')
row = await read(head)
assert.equal(row.seen[a.me], 0)
assert.equal(row.seen[row.data.caregivers[0].id], 0)
// Live checks every few seconds store a time at most once a minute.
let before = saved()
for (let i = 0; i < 9; i++) {
  now += 6000
  const r = await head({ op: 'sync', id, revision: row.revision, people: row.people })
  assert.equal(r.same, true)
  assert.equal(r.seen[a.me], 6 * (i + 1))
}
assert.equal(saved(), before)
now += 10000
await head({ op: 'sync', id, revision: row.revision, people: row.people })
assert.notEqual(saved(), before)
now += 20 * minute
const later = await head({ op: 'sync', id, revision: row.revision, people: row.people })
assert(later.seen[a.me] > 20 * 60 && later.seen[a.me] < 22 * 60)
await stranger({ op: 'read', id }, 404)
// Types: only the owner sets them, and the level must match the name.
const at = (v, p) => v.memberIds.indexOf(p.me),
  person = (r, p) => r.data.caregivers.find((c) => c.id === p.me)
const b = await noor({ op: 'join', token, name: 'Noor' })
row = await read(head)
row = await head(
  change(row, (v) => {
    v.kinds[at(v, a)] = 'trainer'
  })
)
assert.equal(person(row, a).kind, 'trainer')
assert(!person(row, a).full)
assert(!(await read(asha)).full)
row = await head(
  change(row, (v) => {
    v.kinds[at(v, a)] = 'employee'
  })
)
assert.equal(person(row, a).full, true)
assert((await read(asha)).full)
const put = (p, value, expected) =>
  p({ ...command(row), label: 't', changes: [{ group: 'caregivers', value }] }, expected)
await put(head, { ...person(row, b), kind: 'temporary', full: true }, 400)
await put(head, { ...person(row, b), kind: 'employee' }, 400)
await put(head, { ...person(row, b), full: true }, 400)
for (const kind of ['family', 'head', 'boss', '']) await put(head, { ...person(row, b), kind }, 400)
await put(asha, { ...person(row, b), kind: 'employee', full: true }, 403)
await put(noor, { ...person(row, b), kind: 'employee', full: true }, 403)
// Reset keeps the types. A name that is freed starts again as limited.
row = await head(command(row, 'reset'))
assert.equal(person(row, a).kind, 'employee')
assert.equal(person(row, a).full, true)
row = (await head({ op: 'remove', id, caregiver: a.me })).row
assert(!(a.me in row.seen))
assert(!saved().includes(a.me))
await asha({ op: 'read', id }, 404)
const next = visitor()
await next({ op: 'load' })
const taken = await next({ op: 'join', token: (await head({ op: 'invite', id })).token, caregiver: a.me })
assert(!taken.full)
assert.equal(person(taken, a).kind, undefined)
await noor({ op: 'leave', id })
assert(!saved().includes(b.me))
console.error = errors
console.log('Members: access types, last active times, once-a-minute saving and privacy passed')
