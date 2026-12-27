// The past seven days, vet visit types and demo history.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid',
  zone = 'Asia/Kolkata'
let now = Date.parse('2026-12-26T06:00:00Z'),
  cookie = ''
Date.now = () => now
console.error = () => {}
async function call(b, expected = 200) {
  const res = await worker.fetch(
    new Request(host + '/api', {
      method: 'POST',
      headers: { origin: host, cookie, 'x-fauna': '1', 'content-type': 'application/json' },
      body: JSON.stringify(b),
    }),
    { DB }
  )
  if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
  assert.equal(res.status, expected, b.op + ' status ' + res.status)
  return res.ok ? res.json() : res.status
}
const view = (row) => codec.view(row.data, row.zone, row.day)
const save = (row, fn, expected) => {
  const v = view(row),
    old = codec.encode(v)
  fn(v)
  return call(
    {
      op: 'change',
      id: row.id,
      day: row.day,
      revision: row.revision,
      label: 't',
      changes: codec.diff(old, codec.encode(v)),
    },
    expected
  )
}
await call({ op: 'load' })

// Family demos start with six past days, kept out of the tasks and the chat.
const home = await call({ op: 'create', slot: 'family2', zone }),
  past = home.data.past
assert.equal(new Set(past.map((t) => t.day)).size, 6)
assert(past.every((t) => t.day < home.day && t.by && !t.message))
assert.equal(home.data.history, undefined)
assert(home.data.tasks.every((t) => t.day === home.day))
assert.equal(home.data.messages.length, view(home).messages.length)
assert(past.some((t) => !t.done))
const visits = home.data.medical.filter((r) => r.category === 'Veterinary visit')
assert(visits.length >= 3 && visits.every((r) => r.date < home.day && r.urgency))
// Every Animal Centre demo has a past week too, with nothing from before an animal arrived.
for (const slot of ['shelter', 'dogs', 'wild']) {
  const centre = await call({ op: 'create', slot, zone }),
    arrived = new Map(centre.data.animals.map((a) => [a.id, a.arrived]))
  // The wildlife animals came in during the week, so their days are fewer.
  assert.equal(new Set(centre.data.past.map((t) => t.day)).size, slot === 'wild' ? 5 : 6, slot)
  assert(centre.data.past.every((t) => t.day < centre.day && t.day >= arrived.get(t.animal) && !t.message))
  assert(centre.data.tasks.every((t) => t.day === centre.day))
}

// A blank workspace has no past, then keeps what was really logged.
let den = await call({
  op: 'create',
  slot: 'my' + crypto.randomUUID(),
  zone,
  input: { name: 'Den', centre: false, kind: 0, owner: 'You' },
})
assert.deepEqual(den.data.past, [])
const pet = { name: 'Rex', i: 0, type: 'Dog', breed: '', age: '', sex: 'Unknown', reason: '', days: 0 }
den = await save(den, (v) => v.pets.push({ ...pet, notes: '', color: '', health: [] }))
den = await save(den, (v) => {
  v.routines.push(
    { pet: 0, owner: 0, kind: 'meal', label: 'Breakfast', time: '08:00' },
    { pet: 0, owner: 0, kind: 'cleaning', label: 'Wash bowls', every: 7, last: '2026-12-22', by: 'You' }
  )
})
den = await save(den, (v) => {
  v.messages.push({ by: 'You', text: 'Fed Rex', time: '08:05' })
  Object.assign(v.tasks[0], { done: true, source: 0 })
})
// Marking cleaning on its card early keeps the date before.
den = await save(den, (v) => Object.assign(v.routines[1], { last: '2026-12-26', by: 'You' }))
assert.deepEqual(den.data.routines[1].past, [{ last: '2026-12-22', by: 'You' }])
assert.deepEqual(view(den).routines[1].past, [{ last: '2026-12-22', by: 'You' }])
// Going back and forth keeps each date once.
den = await save(den, (v) => Object.assign(v.routines[1], { last: '2026-12-24', by: 'You' }))
den = await save(den, (v) => Object.assign(v.routines[1], { last: '2026-12-26', by: 'You' }))
assert.deepEqual(
  den.data.routines[1].past.map((x) => x.last),
  ['2026-12-22', '2026-12-24']
)
den = await save(den, (v) => Object.assign(v.routines[1], { last: '2026-12-22', by: 'You' }))
den = await save(den, (v) => Object.assign(v.routines[1], { last: '2026-12-26', by: 'You' }))
// Editing something else on the card does not lose it.
den = await save(den, (v) => (v.routines[1].label = 'Wash all bowls'))
assert.deepEqual(
  den.data.routines[1].past.map((x) => x.last),
  ['2026-12-24', '2026-12-22']
)
// Cleaning finished through its task keeps the date before too.
{
  let own = await save(den, (v) =>
    v.routines.push({
      pet: 0,
      owner: 0,
      kind: 'cleaning',
      label: 'Mop',
      every: 2,
      last: '2026-12-23',
      by: 'You',
    })
  )
  own = await save(own, (v) => {
    v.messages.push({ by: 'You', text: 'Mopped', time: '08:10' })
    Object.assign(
      v.tasks.find((t) => t.label === 'Mop'),
      { done: true, source: v.messages.length - 1 }
    )
  })
  const mop = own.data.routines.find((r) => r.label === 'Mop')
  assert.deepEqual([mop.last, mop.past], ['2026-12-26', [{ last: '2026-12-23', by: 'You' }]])
  den = own
}

// Only the visit type of a saved record can change.
const visit = { category: 'Veterinary visit', title: 'Check', date: '2026-12-20', clinic: 'Vet', by: 'You' }
den = await save(den, (v) => v.pets[0].health.push({ ...visit, details: '', follow: '', urgency: 'Urgent' }))
assert.equal(den.data.medical[0].urgency, 'Urgent')
den = await save(den, (v) => (v.pets[0].health[0].urgency = 'Routine'))
assert.equal(den.data.medical[0].urgency, 'Routine')
den = await save(den, (v) => delete v.pets[0].health[0].urgency)
assert.equal(den.data.medical[0].urgency, undefined)
await save(den, (v) => (v.pets[0].health[0].title = 'Changed'), 400)
await save(den, (v) => (v.pets[0].health[0].urgency = 'Mild'), 400)
await save(
  den,
  (v) => v.pets[0].health.push({ ...visit, category: 'Allergy', details: '', follow: '', urgency: 'Urgent' }),
  400
)

// A follow-up is closed by a person, once, on a saved record that has one.
const limp = { ...visit, category: 'Condition', title: 'Limp', details: '', follow: '2026-12-25' }
await save(den, (v) => v.pets[0].health.push({ ...limp, followed: '2026-12-26' }), 400)
den = await save(den, (v) => v.pets[0].health.push(limp))
await save(den, (v) => (v.pets[0].health[1].followed = '2026-12-27'), 400)
await save(den, (v) => (v.pets[0].health[0].followed = '2026-12-26'), 400)
den = await save(den, (v) => (v.pets[0].health[1].followed = '2026-12-26'))
assert.equal(den.data.medical[1].followed, '2026-12-26')

// It stays done, on the same date, and is never done before the visit.
await save(den, (v) => delete v.pets[0].health[1].followed, 400)
await save(den, (v) => (v.pets[0].health[1].followed = '2026-12-25'), 400)
den = await save(den, (v) => v.pets[0].health.push({ ...limp, uid: undefined, title: 'Cough' }))
await save(den, (v) => (v.pets[0].health[2].followed = '2026-12-19'), 400)

// The next day, yesterday's care is in the past list with who logged it.
now += 86400000
let next = (await call({ op: 'load' })).list.find((w) => w.id === den.id)
assert.equal(next.day, '2026-12-27')
const fed = next.data.past.find((t) => t.label === 'Breakfast')
assert.deepEqual([fed.day, fed.done, fed.by, fed.at], ['2026-12-26', true, 'You', '08:05'])
assert.equal(next.data.tasks.find((t) => t.label === 'Breakfast').done, false)
// After a week it is gone from the list.
now += 7 * 86400000 - 3600000
next = (await call({ op: 'load' })).list.find((w) => w.id === den.id)
assert(!next.data.past.some((t) => t.day === '2026-12-26'))
console.log('History, visit types and demo history checks passed')
