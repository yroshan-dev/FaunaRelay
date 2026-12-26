import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database()
const host = 'https://test.invalid'
let now = Date.parse('2026-12-31T18:25:00Z')
Date.now = () => now
function visitor() {
  let cookie = ''
  return async (b, expected = 200) => {
    const req = new Request(host + '/api', {
      method: 'POST',
      headers: { origin: host, cookie, 'x-fauna': '1', 'content-type': 'application/json' },
      body: JSON.stringify(b),
    })
    const res = await worker.fetch(req, { DB })
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    if (expected) assert.equal(res.status, expected, b.op + ' ' + b.label + ' status ' + res.status)
    return res.ok ? res.json() : res.status
  }
}
const a = visitor(),
  b = visitor()
const load = { op: 'load' },
  create = { op: 'create', slot: 'shelter', zone: 'Asia/Kolkata' }
const command = (r, op = 'change') => ({ id: r.id, day: r.day, revision: r.revision, op })
function change(row, fn) {
  const v = codec.view(row.data, row.zone, row.day)
  const old = codec.encode(v)
  fn(v)
  return { ...command(row), label: 'change', changes: codec.diff(old, codec.encode(v)) }
}
await a(load)
await b(load)
let row = await a(create)
const other = await b(create)
assert.notEqual(row.id, other.id)
assert.notEqual(row.data.animals[0].id, other.data.animals[0].id)
assert.equal(row.data.tasks[0].animal, row.data.animals[0].id)
assert.equal(row.data.medical.find((x) => x.follow).follow, '2027-01-05')
await b({ op: 'read', id: row.id }, 404)
await b(command(row, 'reset'), 404)
assert.equal((await a(load)).list.length, 1)
row = await a(
  change(row, (v) => {
    v.pets[12].health.push({
      category: 'Allergy',
      title: 'Test allergy',
      clinic: 'Test',
      date: row.day,
      details: '',
      follow: '',
      by: v.members[0],
    })
  })
)
assert.equal((await a(load)).list[0].data.medical.length, 4)
assert.equal((await b(load)).list[0].data.medical.length, 3)
row = await a(command(row, 'undo'))
assert.equal(row.data.medical.length, 3)
row = await a(
  change(row, (v) => {
    v.pets[12].archived = true
  })
)
assert.equal((await a(load)).list[0].data.animals[12].archived, true)
row = await a(
  change(row, (v) => {
    v.pets[12].archived = false
  })
)
row = await a(command(row, 'reset'))
assert.equal(row.data.medical.length, 3)
assert(!row.undo)
const task = (label, time = '09:00') => ({ pet: 0, owner: 0, time, label, done: false, source: -1 })
row = await a(change(row, (v) => v.tasks.push(task('Medication'), task('Medicine', '15:00'))))
function give(v, i) {
  const source =
    v.messages.push({ by: v.members[0], text: 'Medication checked', time: '09:01', evidence: 'Clinic log' }) -
    1
  Object.assign(v.tasks[i], { done: true, source })
}
const race = await Promise.all([
  a(
    change(row, (v) => give(v, 32)),
    0
  ),
  a(
    change(row, (v) => give(v, 33)),
    0
  ),
])
assert.equal(race.filter((x) => x === 409).length, 1)
row = (await a(load)).list[0]
assert.equal(row.data.tasks.filter((t) => t.done && /Med/.test(t.label)).length, 1)
await a(
  change(row, (v) => give(v, v.tasks[32].done ? 33 : 32)),
  409
)
await a(
  change(row, (v) => v.tasks.push(task('Morning meal'))),
  409
)
await a(
  change(row, (v) => v.messages.push({ by: v.members[0], text: 'x'.repeat(6000), time: '09:00' })),
  400
)
const last = command(row)
now += 6 * 60000
await a({ ...last, changes: [], label: 'late' }, 409)
row = (await a(load)).list[0]
assert.equal(row.day, '2027-01-01')
// A demo starts the new day with its usual tasks, all pending, saved once.
// 6 kennels and 8 litter boxes are due on that day too.
assert.equal(row.data.tasks.length, 48)
assert(row.data.tasks.every((t) => !t.done && t.day === row.day))
assert.deepEqual(
  (await a(load)).list[0].data.tasks.map((t) => t.id),
  row.data.tasks.map((t) => t.id)
)
await a(command(row, 'undo'), 409)
assert(!row.data.messages.some((m) => m.day === row.day))
row = await a(change(row, (v) => v.tasks.push(task('Enrichment', '00:01'), task('Eye drops', '00:01'))))
assert.equal(row.data.tasks.find((t) => t.label === 'Enrichment').at, '2026-12-31T18:31:00.000Z')
row = await a(
  change(row, (v) => {
    v.messages.push({ by: v.members[0], text: 'I think Max had his tablet', time: '00:01' })
    v.med.push({ pet: 0, id: v.messages.length - 1, author: 0 })
  })
)
assert.equal(row.data.alerts[0].type, 'unconfirmed')
row = await a(
  change(row, (v) => {
    const id =
      v.messages.push({ by: v.members[1], text: 'Given', time: '00:01', evidence: 'Clinic record' }) - 1
    Object.assign(v.med[0], { confirmation: id, outcome: 'Given' })
    Object.assign(
      v.tasks.find((t) => t.label === 'Eye drops'),
      { done: true, source: id }
    )
  })
)
assert.equal(row.data.tasks.find((t) => t.label === 'Eye drops').source, row.data.reports[0].confirmation)
assert.equal(row.data.alerts.length, 0)
assert.equal(codec.utc('America/New_York', '2026-03-08', '03:30'), '2026-03-08T07:30:00.000Z')
assert.throws(() => codec.utc('America/New_York', '2026-03-08', '02:30'))
await a({ op: 'end' })
assert.equal(DB.sql.prepare('SELECT count(*) n FROM undo_history').get().n, 0)
assert.equal(DB.sql.prepare('SELECT count(*) n FROM workspaces').get().n, 1)
// Kept for 7 days after the owner last opened it. Reading alone does not extend it.
now += 6.9 * 86400000
await b({ op: 'read', id: other.id })
now += 0.2 * 86400000
await b({ op: 'read', id: other.id }, 401)
await b(load)
assert.equal(DB.sql.prepare('SELECT count(*) n FROM workspaces').get().n, 0)
console.log(
  'Private copies, reload, archive, reset, undo, concurrent doses, meals, UTC, midnight, DST, alerts and deletion passed'
)
const c = visitor()
await c(load)
const family = await c({ ...create, slot: 'family0' })
const dinner = change(family, (v) => {
  const n = v.messages.push({ by: v.members[0], text: 'Dinner complete', time: '00:00' }) - 1
  Object.assign(v.tasks[2], { done: true, source: n })
})
const meals = await Promise.all([c(dinner, 0), c(dinner, 0)])
assert.equal(meals.filter((x) => x === 409).length, 1)
const persisted = (await c(load)).list[0]
assert.equal(persisted.data.tasks.filter((x) => x.done && x.label === 'Dinner').length, 1)
await c(
  change(persisted, (v) => {
    v.pets[0].days = -5
  }),
  400
)
await c(
  {
    ...command(persisted),
    changes: [{ group: 'animals', value: { id: crypto.randomUUID(), bad: true } }],
    label: 'test',
  },
  400
)
let rate
for (let i = 0; i < 91; i++) {
  rate = await c({ op: 'read', id: persisted.id }, 0)
  if (rate === 429) break
}
assert.equal(rate, 429)
console.log('Concurrent meal log, malformed writes and visitor throttling passed')
