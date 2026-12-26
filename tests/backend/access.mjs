// What an invited person may do before the owner gives them full access.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid'
let now = Date.parse('2026-12-26T06:00:00Z'),
  ip = 0,
  model = () => ({}),
  asked = 0
Date.now = () => now
console.error = () => {}
globalThis.fetch = async (url, o) => {
  asked++
  const input = JSON.parse(o.body).contents[0].parts[0].text
  return new Response(
    JSON.stringify({
      candidates: [
        {
          content: { parts: [{ text: JSON.stringify(model(input[0] === '{' ? JSON.parse(input) : input)) }] },
        },
      ],
    })
  )
}
const empty = {
  done: [],
  plan: [],
  concerns: [],
  medicine: [],
  records: [],
  new_animals: [],
  check: '',
  check_animals: [],
  medicine_tasks: [],
  lists_pending: false,
  pending_what: '',
  pending_species: '',
  answer: '',
}
function visitor() {
  let cookie = ''
  const address = '10.4.0.' + ++ip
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
      { DB, GEMINI_API_KEY: 'k' }
    )
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
    if (expected) assert.equal(res.status, expected, b.op + ' ' + (b.label || '') + ' status ' + res.status)
    return res.ok ? res.json() : res.status
  }
}
const command = (r, op = 'change') => ({ id: r.id, day: r.day, revision: r.revision, op })
const change = (row, fn, label = 't') => {
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  fn(v, v.members[v.memberIds.indexOf(row.me)])
  return { ...command(row), label, changes: codec.diff(old, codec.encode(v)) }
}
const raw = (row, group, value) => ({ ...command(row), label: 'raw', changes: [{ group, value }] })
const owner = visitor(),
  ravi = visitor(),
  meera = visitor()
for (const p of [owner, ravi, meera]) await p({ op: 'load' })
const card = (kind, label, time, more = {}) => ({
  pet: 0,
  owner: 0,
  kind,
  label,
  time,
  detail: '',
  type: '',
  every: 0,
  last: '',
  by: '',
  stopped: false,
  ...more,
})
let home = await owner({
  op: 'create',
  slot: 'my' + crypto.randomUUID(),
  zone: 'Asia/Kolkata',
  input: { name: 'Den', centre: false, kind: 0, owner: 'You' },
})
const id = home.id,
  see = (who) => who({ op: 'read', id })
home = await owner(
  change(home, (v) => {
    v.pets.push({
      name: 'Luna',
      i: 1,
      type: 'Cat',
      breed: '',
      age: '',
      sex: 'Female',
      reason: '',
      days: 0,
      notes: '',
      color: '',
      health: [],
    })
    v.routines.push(
      card('meal', 'Breakfast', '08:00'),
      card('meal', 'Dinner', '18:00'),
      card('medicine', 'Apoquel', '09:00', { type: 'Tablet' }),
      card('cleaning', 'Clean litter box', '', { every: 7, last: '2026-12-24', by: 'You' })
    )
  })
)
const { token } = await owner({ op: 'invite', id })
let r = await ravi({ op: 'join', token, name: 'Ravi' })
await meera({ op: 'join', token, name: 'Meera' })
assert(!r.owner && !r.full)
r = await see(ravi)
assert((await see(owner)).full)
// 1. Allowed: chat, log a planned meal as yourself, mark cleaning as done, undo your own step.
const done =
  (label, more = {}) =>
  (v, me) => {
    const n = v.messages.push({ by: me, text: label + ' completed for Luna.', time: '11:00', ...more }) - 1
    Object.assign(
      v.tasks.find((t) => t.label === label),
      { done: true, source: n }
    )
  }
r = await ravi(change(r, (v, me) => v.messages.push({ by: me, text: 'Hello', time: '10:00' })))
r = await ravi(change(r, done('Breakfast')))
assert(r.data.tasks.find((t) => t.label === 'Breakfast').done)
r = await ravi(command(r, 'undo'))
assert(!r.data.tasks.find((t) => t.label === 'Breakfast').done)
r = await ravi(change(r, done('Breakfast')))
r = await ravi(
  change(r, (v, me) => {
    Object.assign(v.routines[3], { last: '2026-12-26', by: me })
  })
)
assert.deepEqual([r.data.routines[3].last, r.data.routines[3].by], ['2026-12-26', 'Ravi'])
// 2. Refused by the server, whatever the screen shows.
const no = async (fn, what) => {
  r = await see(ravi)
  assert.equal(await ravi(change(r, fn), 0), 403, what)
}
await no((v) => {
  v.pets[0].notes = 'x'
}, 'edit a pet')
await no((v) => {
  v.pets[0].archived = true
}, 'archive a pet')
await no(
  (v) =>
    v.pets.push({
      name: 'New',
      i: 0,
      type: 'Dog',
      breed: '',
      age: '',
      sex: 'Unknown',
      reason: '',
      days: 0,
      notes: '',
      color: '',
      health: [],
    }),
  'add a pet'
)
await no(
  (v, me) =>
    v.pets[0].health.push({
      category: 'Allergy',
      title: 'Fish',
      date: '2026-12-26',
      clinic: 'Clinic',
      by: me,
      details: '',
      follow: '',
    }),
  'add a medical record'
)
await no((v) => v.routines.push(card('walk', 'Evening walk', '19:00')), 'add a card')
await no((v) => {
  v.routines[1].time = '17:00'
}, 'edit a meal card')
await no((v) => {
  v.routines[2].stopped = true
}, 'stop a medicine card')
await no((v, me) => Object.assign(v.routines[3], { every: 30, by: me }), 'change how often to clean')
await no(
  (v) => Object.assign(v.routines[3], { last: '2026-12-26', by: 'You' }),
  'clean in the name of someone else'
)
await no((v, me) => Object.assign(v.routines[3], { last: '2026-12-20', by: me }), 'move cleaning back')
await no(
  (v) => v.tasks.push({ pet: 0, owner: 0, label: 'Play', time: '20:00', done: false, source: -1 }),
  'plan a task'
)
await no((v) => {
  v.tasks.find((t) => t.label === 'Dinner').time = '20:00'
}, 'move a task')
await no((v) => {
  v.tasks.find((t) => t.label === 'Dinner').cancelled = true
}, 'cancel a task')
await no(done('Apoquel medicine (tablet)', { evidence: 'Pill box checked' }), 'mark medicine as given')
await no((v) => {
  v.kinds[v.members.indexOf('Ravi')] = 'family'
}, 'give themselves full access')
await no((v) => {
  v.members[0] = 'Boss'
}, 'rename the owner')
await no(
  (v) => v.messages.push({ by: 'Someone · Imported', text: 'Old chat', time: '10:00' }),
  'import a chat'
)
r = await see(ravi)
await ravi(
  raw(r, 'caregivers', {
    ...r.data.caregivers.find((c) => c.id === r.me),
    createdAt: undefined,
    updatedAt: undefined,
    full: true,
  }),
  0
).then((x) => assert.notEqual(typeof x, 'object'))
await ravi({ op: 'intake', id, text: 'Olive is a dog' }, 403)
for (const op of ['invite', 'uninvite']) await ravi({ op, id }, 403)
await ravi({ op: 'remove', id, caregiver: r.data.caregivers.at(-1).id }, 403)
await ravi(command(r, 'reset'), 403)
assert(!(await see(ravi)).full)
assert.equal((await see(owner)).data.animals.length, 1)
// 3. Kiko acts on what they say: finished care is logged, the rest waits for the owner.
async function tell(who, text, reply) {
  let row = await see(who)
  row = await who(change(row, (v, me) => v.messages.push({ by: me, text, time: '11:20' })))
  const message = row.data.messages.at(-1).id
  model = (d) => ({ ...empty, ...reply(d) })
  const out = await who({ op: 'kiko', id, message })
  return { row: out.row, said: out.row?.data.messages.at(-1).text }
}
let k = await tell(ravi, 'Luna had her dinner early', (d) => ({
  done: [{ animal: d.animals[0].id, task: '', what: 'Dinner' }],
}))
assert.equal(k.said, '✓ Dinner logged for Luna.')
assert.equal(
  k.row.data.messages.find((m) => m.id === k.row.data.tasks.find((t) => t.label === 'Dinner').source).by,
  'Ravi'
)
k = await tell(ravi, 'Luna is allergic to fish', (d) => ({
  records: [{ animal: d.animals[0].id, category: 'Allergy', title: 'Fish', details: '' }],
}))
assert.match(k.said, /^I drafted “Fish” for Luna’s medical history\. The owner can approve it\./)
assert.equal(k.row.data.medical.length, 0)
const item = k.row.data.proposals.find((p) => p.open).id
await ravi({ op: 'settle', id, kind: 'proposal', item }, 403)
k = await tell(ravi, 'We found a cat, Mira', () => ({ new_animals: [{ name: 'Mira', species: 'Cat' }] }))
assert.match(k.said, /^I drafted a profile for Mira\. The owner can approve it\./)
assert.equal(k.row.data.animals.length, 1)
k = await tell(owner, 'Luna is allergic to eggs', (d) => ({
  records: [{ animal: d.animals[0].id, category: 'Allergy', title: 'Eggs', details: '' }],
}))
assert.match(k.said, /^Save “Eggs” to Luna’s medical history\?/)
await owner({ op: 'settle', id, kind: 'proposal', item })
k = await tell(ravi, 'Luna is vomiting', (d) => ({
  concerns: [{ animal: d.animals[0].id, what: 'Vomiting', urgent: false }],
}))
await ravi({ op: 'settle', id, kind: 'concern', item: k.row.data.concerns[0].id, note: 'All fine now' }, 403)
// 4. Medicine they mention stays open until the owner confirms it.
k = await tell(ravi, 'I gave Luna her tablet', (d) => ({ medicine: [{ animal: d.animals[0].id }] }))
assert.match(k.said, /^Medicine is not confirmed yet\. The owner needs to check it in Alerts\./)
const verify = (row, name) =>
  change(row, (v) => {
    const x = v.med.at(-1),
      n = v.messages.push({ by: name, text: 'Checked', time: '11:27', evidence: 'Asked Ravi' }) - 1
    Object.assign(x, { outcome: 'Given', confirmation: n })
  })
await ravi(verify(await see(ravi), 'Ravi'), 403)
await meera(verify(await see(meera), 'Meera'), 403)
let o = await owner(verify(await see(owner), 'You'))
assert.equal(o.data.reports.at(-1).outcome, 'Given')
// With only limited helpers around, the owner can confirm their own dose with a checked record.
now += 60000
k = await tell(owner, 'I gave Luna her evening tablet', (d) => ({ medicine: [{ animal: d.animals[0].id }] }))
assert.match(k.said, /Check it in Alerts\./)
o = await owner(
  change(k.row, (v) => {
    const x = v.med.at(-1),
      n =
        v.messages.push({
          by: 'You',
          text: 'Checked',
          time: '11:29',
          evidence: 'Pill box checked',
          distinction: 'Evening dose',
        }) - 1
    Object.assign(x, { outcome: 'Given', confirmation: n })
  })
)
assert.equal(o.data.reports.at(-1).outcome, 'Given')
// 5. Ask Kiko offers the chat instead of a form.
model = () => ({ answer: '', request: 'add_animal', new_animals: [{ name: 'Mira', species: 'Cat' }] })
const words = await ravi({ op: 'ask', id, question: 'add my cat Mira' })
assert(!words.drafts, 'no form for limited access')
// 6. Full access opens all of it, and can be taken back.
const seat = (await see(ravi)).me,
  grant = async (v1) =>
    owner(
      change(await see(owner), (v) => {
        v.kinds[v.memberIds.indexOf(seat)] = v1 ? 'family' : 'guest'
      })
    )
await grant(true)
r = await see(ravi)
assert(r.full && !r.owner)
r = await ravi(
  change(r, (v) => {
    v.pets[0].notes = 'Hides under the bed'
  })
)
r = await ravi(change(r, (v) => v.routines.push(card('meal', 'Lunch', '13:00'))))
await ravi(
  change(r, (v) => {
    v.kinds[v.members.indexOf('Meera')] = 'family'
  }),
  403
)
await ravi({ op: 'invite', id }, 403)
await grant(false)
r = await see(ravi)
assert(!r.full)
await ravi(
  change(r, (v) => {
    v.pets[0].notes = 'x'
  }),
  403
)
// 7. Access is tied to the person, not the name. A new person under the same name starts limited.
await grant(true)
await owner({ op: 'remove', id, caregiver: seat })
await ravi({ op: 'read', id }, 404)
const next = visitor()
await next({ op: 'load' })
const t2 = (await owner({ op: 'invite', id })).token
const taken = await next({ op: 'join', token: t2, caregiver: seat })
assert(!taken.full && taken.me === seat)
await next(
  change(taken, (v) => {
    v.pets[0].notes = 'x'
  }),
  403
)
// 8. Limited people keep working when Kiko does not.
const before = asked
let plain = await next(
  change(await see(next), (v, me) => {
    const t = v.tasks.find((t) => t.label === 'Lunch')
    const n = v.messages.push({ by: me, text: 'Lunch completed', time: '11:30' }) - 1
    Object.assign(t, { done: true, source: n })
  })
)
assert(plain.data.tasks.find((t) => t.label === 'Lunch').done)
assert.equal(asked, before)
console.log('Limited access, Kiko drafts, medicine confirmation, full access and taking it back passed')
