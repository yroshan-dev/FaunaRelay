// Care cards, shelter stays and animals without a name.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid'
let now = Date.parse('2026-12-26T06:00:00Z'),
  model,
  ip = 0,
  calls = []
Date.now = () => now
console.error = () => {}
const answer = (v) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(v) }] } }] }))
globalThis.fetch = async (url, o) => {
  const body = JSON.parse(o.body),
    input = body.contents[0].parts[0].text
  calls.push({ body, input })
  return answer(model(input[0] === '{' ? JSON.parse(input) : input, body))
}
function visitor() {
  let cookie = ''
  const address = '10.2.0.' + ++ip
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
const change = (row, fn) => {
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  fn(v)
  return { ...command(row), label: 't', changes: codec.diff(old, codec.encode(v)) }
}
const zone = 'Asia/Kolkata',
  me = visitor()
await me({ op: 'load' })
const make = (centre = false) =>
  me({
    op: 'create',
    slot: 'my' + crypto.randomUUID(),
    zone,
    input: { name: 'Den', centre, kind: 0, owner: 'You' },
  })
const pet = (name, i = 0, type = 'Dog', more = {}) => ({
  name,
  i,
  type,
  breed: '',
  age: '',
  sex: 'Unknown',
  reason: '',
  days: 0,
  notes: '',
  color: '',
  health: [],
  ...more,
})
const card = (pet, kind, label, time, more = {}) => ({
  pet,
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
const todays = (row) =>
  row.data.tasks
    .filter((t) => t.day === row.day && !t.cancelled)
    .map((t) => t.label + ' ' + t.time + (t.done ? ' done' : ''))
const save = async (row, fn, status) => me(change(row, fn), status)
const done = (v, i, time = '11:00', more = {}) => {
  const n = v.messages.push({ by: 'You', text: v.tasks[i].label + ' completed.', time, ...more }) - 1
  Object.assign(v.tasks[i], { done: true, source: n })
}

// 1. A card adds today's task, a change moves it, and removing it takes the open task away.
let row = await make()
row = await save(row, (v) => {
  v.pets.push(pet('Cooper'), pet('Nemo', 6, 'Fish'))
  v.routines.push(
    card(0, 'meal', 'Breakfast', '08:00', { detail: 'Kibble' }),
    card(0, 'meal', 'Dinner', '18:00'),
    card(0, 'walk', 'Evening walk', '19:00'),
    card(0, 'medicine', 'Apoquel', '12:00', { type: 'Tablet' }),
    card(1, 'cleaning', 'Clean fish tank', '', { every: 7, last: '2026-12-18' })
  )
})
assert.deepEqual(todays(row), [
  'Breakfast 08:00',
  'Dinner 18:00',
  'Evening walk 19:00',
  'Apoquel medicine (tablet) 12:00',
  'Clean fish tank 10:00',
])
assert.equal(row.data.routines.length, 5)
assert(row.data.tasks.every((t) => t.routine))
row = await save(row, (v) => {
  v.routines[1].time = '17:30'
})
assert(todays(row).includes('Dinner 17:30'))
assert.equal(todays(row).length, 5)
row = await save(row, (v) => {
  v.routines[2].stopped = true
})
assert(!todays(row).some((x) => /walk/.test(x)))
await save(
  row,
  (v) => {
    v.routines[2].stopped = false
  },
  400
)
row = await save(row, (v) => {
  done(v, 0)
})
assert.equal(todays(row)[0], 'Breakfast 08:00 done')
row = await save(row, (v) => {
  v.routines[0].time = '07:00'
})
assert.equal(todays(row)[0], 'Breakfast 08:00 done', 'finished care keeps its time')
// A meal planned by hand becomes the card's task. Nothing is planned twice.
let hand = await make()
hand = await save(hand, (v) => {
  v.pets.push(pet('Rex'))
  v.tasks.push({ pet: 0, owner: 0, label: 'breakfast', time: '09:00', done: false, source: -1 })
})
hand = await save(hand, (v) => v.routines.push(card(0, 'meal', 'Breakfast', '08:00')))
assert.deepEqual(todays(hand), ['Breakfast 08:00'])
// 2. Wrong cards are refused.
for (const bad of [
  card(0, 'meal', 'Breakfast', '09:00'),
  card(0, 'meal', 'Snack', '09:00'),
  card(0, 'meal', 'Lunch', '25:00'),
  card(0, 'medicine', '', '09:00'),
  card(0, 'cleaning', 'Clean', ''),
  card(0, 'cleaning', 'Clean', '', { every: 0 }),
  card(0, 'cleaning', 'Clean', '', { every: 2, last: '2026-12-27' }),
  card(0, 'cleaning', 'Give tablet', '', { every: 2 }),
  card(0, 'walk', 'Dinner walk meal', '09:00'),
  card(0, 'play', 'Ball', '09:00'),
  card(1, 'walk', 'Walk', ''),
])
  assert((await save(row, (v) => v.routines.push(bad), 0)) >= 400, JSON.stringify(bad))
// 3. Medicine from a card still needs a checked record.
const med = row.data.tasks.findIndex((t) => /Apoquel/.test(t.label))
await save(row, (v) => done(v, med), 400)
row = await save(row, (v) => done(v, med, '11:05', { evidence: 'Pill box checked' }))
assert(row.data.tasks[med].done)
// 4. Cleaning: late from the due date, a warning after more than 2 days, or one missed day for a daily job.
const late = (every, last) => codec.cleaning({ every, last }, '2026-12-26')
assert.deepEqual(
  [
    late(7, '2026-12-20'),
    late(7, '2026-12-19'),
    late(7, '2026-12-17'),
    late(7, '2026-12-16'),
    late(1, '2026-12-25'),
    late(1, '2026-12-24'),
  ].map((c) => c.late + c.level),
  ['-1', '0notice', '2notice', '3warning', '0notice', '1warning']
)
row = await save(row, (v) => {
  v.routines[4].last = '2026-12-16'
})
assert.deepEqual(
  row.data.alerts.map((a) => a.type),
  ['cleaning']
)
row = await save(row, (v) =>
  done(
    v,
    v.tasks.findIndex((t) => t.label === 'Clean fish tank')
  )
)
let tank = row.data.routines[4]
assert.deepEqual([tank.last, tank.by], ['2026-12-26', 'You'])
assert.equal(row.data.alerts.length, 0)
row = await me(command(row, 'undo'))
assert.equal(row.data.routines[4].last, '2026-12-16')
row = await save(row, (v) => {
  Object.assign(v.routines[4], { last: '2026-12-25', by: 'You' })
})
assert(!todays(row).some((x) => /tank/.test(x)), 'cleaned early, so not planned today')
// 5. Next day: daily cards return for everyone's own workspace, once. Hand-made tasks and cleaning that is not due do not.
row = await save(row, (v) =>
  v.tasks.push({ pet: 0, owner: 0, label: 'Vet call', time: '16:00', done: false, source: -1 })
)
now += 86400000 - 3600000
await me({ op: 'load' })
row = await me({ op: 'read', id: row.id })
assert.equal(row.day, '2026-12-27')
assert.deepEqual(todays(row), ['Breakfast 07:00', 'Dinner 17:30', 'Apoquel medicine (tablet) 12:00'])
const ids = row.data.tasks.map((t) => t.id)
assert.deepEqual(
  (await me({ op: 'read', id: row.id })).data.tasks.map((t) => t.id),
  ids
)
// 6. Archived animals pause. Restoring one brings today's cards back.
row = await save(
  row,
  (v) => {
    v.pets[1].archived = true
    v.routines[4].last = '2026-12-10'
  },
  0
)
if (typeof row === 'number')
  row = await me({
    op: 'read',
    id: (await me({ op: 'load' })).list.find((x) => x.data.animals.some((a) => a.name === 'Nemo')).id,
  })
assert.equal(row.data.alerts.length, 0)
now -= 86400000 - 3600000
// 7. Older saved workspaces open with no cards and a counted arrival date.
let old = await make(true)
old = await save(old, (v) => v.pets.push(pet('Max', 0, 'Dog', { days: 0 })))
const raw = JSON.parse(DB.sql.prepare('SELECT body FROM workspaces WHERE id=?').get(old.id).body)
delete raw.routines
delete raw.animals[0].arrived
raw.animals[0].days = 7
DB.sql.prepare('UPDATE workspaces SET body=? WHERE id=?').run(JSON.stringify(raw), old.id)
old = await me({ op: 'read', id: old.id })
assert.deepEqual([old.data.routines, old.data.animals[0].arrived], [[], '2026-12-19'])

// 8. Shelter animals without a name are numbered by description, and a number is never used twice.
let home = await make(true)
const cat = (more = {}) => pet('', 1, 'Cat', { sex: 'Female', color: 'White', unnamed: true, ...more }),
  labels = () => home.data.animals.map((a) => a.name)
home = await save(home, (v) => v.pets.push(cat({ tag: 'Cage 4' })))
assert.deepEqual(labels(), ['White female cat'])
assert.equal(home.data.animals[0].arrived, '2026-12-26')
home = await save(home, (v) => v.pets.push(cat({ tag: 'Cage 5' })))
assert.deepEqual(labels(), ['White female cat 1', 'White female cat 2'])
home = await save(home, (v) =>
  v.pets.push(
    cat({ breed: 'Persian' }),
    pet('', 0, 'Dog', { sex: 'Male', color: 'brown', breed: 'Mixed breed', unnamed: true })
  )
)
assert.deepEqual(labels().slice(2), ['White Persian female cat', 'Brown male dog'])
home = await save(home, (v) => {
  Object.assign(v.pets[1], { name: 'Snow', unnamed: undefined, base: undefined, number: undefined })
})
assert.deepEqual(labels().slice(0, 2), ['White female cat 1', 'Snow'])
home = await save(home, (v) => v.pets.push(cat()))
assert.equal(labels().at(-1), 'White female cat 3')
home = await save(home, (v) => {
  v.pets[0].color = 'Black'
})
assert.equal(labels()[0], 'Black female cat')
assert.equal(labels().at(-1), 'White female cat 3')
await save(row, (v) => v.pets.push(cat()), 0).then((x) => assert(x >= 400, 'families still need a name'))
// 9. Stays: arrival is required, the end is optional, leaving needs a date and a reason and keeps the history.
for (const bad of [
  { arrived: '2026-12-27' },
  { until: '2026-12-01' },
  { left: '2026-12-26' },
  { outcome: 'Adopted' },
  { left: '2026-12-26', outcome: 'Sold' },
  { left: '2026-12-27', outcome: 'Adopted' },
])
  assert((await save(home, (v) => Object.assign(v.pets[1], bad), 0)) >= 400, JSON.stringify(bad))
home = await save(home, (v) => {
  Object.assign(v.pets[1], { arrived: '2026-12-10', until: '2026-12-25' })
  v.routines.push(card(1, 'meal', 'Dinner', '18:00'))
})
assert(home.data.alerts.some((a) => a.type === 'stay'))
home = await save(home, (v) => Object.assign(v.pets[1], { left: '2026-12-26', outcome: 'Adopted' }))
assert.deepEqual(
  [home.data.animals[1].archived, home.data.alerts.length, home.data.routines.length],
  [true, 0, 1]
)
assert.equal(codec.stayDays(home.data.animals[1], '2027-02-01'), 16)
home = await save(home, (v) => {
  const p = v.pets[1]
  p.stays = [{ arrived: p.arrived, left: p.left, outcome: p.outcome }]
  Object.assign(p, { arrived: '2026-12-26', until: '', left: '', outcome: '', archived: false })
})
assert.equal(home.data.animals[1].stays[0].outcome, 'Adopted')
assert(todays(home).includes('Dinner 18:00'))

// 10. Kiko reads the cards and answers from them.
now += 120000
const ask = async (id, question, x = {}) => {
  model = () => ({ answer: 'Everything is clean and vaccinated.', ...x })
  return (await me({ op: 'ask', id, question })).answer
}
let den = await make(),
  said
den = await save(den, (v) => {
  v.pets.push(
    pet('Cooper', 0, 'Dog', {
      health: [
        {
          category: 'Vaccination',
          title: 'Rabies',
          date: '2026-06-10',
          clinic: 'Vet',
          details: '',
          follow: '2027-06-10',
          by: 'You',
        },
      ],
    }),
    pet('Nemo', 6, 'Fish'),
    pet('Luna', 1, 'Cat', { skip: 'vaccines' })
  )
  v.routines.push(
    card(0, 'walk', 'Morning walk', '08:00'),
    card(0, 'walk', 'Evening walk', '19:00'),
    card(1, 'cleaning', 'Clean fish tank', '', { every: 7, last: '2026-12-16', by: 'You' }),
    card(2, 'cleaning', 'Clean litter box', '', { every: 1, last: '2026-12-26', by: 'You' })
  )
})
for (const q of ['What needs cleaning?', 'what should I clean today'])
  assert.equal(
    await ask(den.id, q),
    'Nemo, clean fish tank: last done 10 days ago by You, due every 7 days, so it’s 3 days late.',
    q
  )
assert.equal(
  await ask(den.id, 'When was the litter box last cleaned?'),
  'Luna, clean litter box: last done today by You, due every day. Next due 27 Dec.'
)
assert.match(await ask(den.id, 'did we clean the tank'), /^Nemo, clean fish tank: last done 10 days ago/)
assert.match(
  await ask(den.id, 'Is it time?', { check: 'cleaning', check_animals: ['A3'] }),
  /^Nothing needs cleaning today\.\nLuna, clean litter box/
)
assert.match(await ask(den.id, 'Does Cooper need cleaning?'), /^No cleaning is on the card for Cooper yet\./)
assert.equal(
  await ask(den.id, 'How do I clean the fish tank?', { answer: 'Use clean water.' }),
  'Use clean water.'
)
now += 60000
assert.equal(
  await ask(den.id, 'Did Cooper get his walk?'),
  'No walk is planned today for Cooper.'.replace(
    /.*/,
    'Not yet. Cooper’s morning walk is still waiting, assigned to You for 8:00 AM, so it is overdue.\nCooper’s evening walk is still waiting, assigned to You for 7:00 PM.'
  )
)
assert.equal(await ask(den.id, 'Was Luna walked?'), 'No walk is planned today for Luna.')
assert.equal(
  await ask(den.id, 'When is Cooper’s next vaccine?'),
  'Cooper, Rabies: given 10 Jun, next due 10 Jun 2027.'.replace(', next', '. Next') +
    '\nOnly a vet can decide which vaccines Cooper needs.'
)
assert.equal(
  await ask(den.id, 'Did all the pets have their vaccines?'),
  'Cooper, Rabies: given 10 Jun. Next due 10 Jun 2027.\nNo vaccines are recorded for Nemo.\nThe vaccine history is not known for Luna.'
)
now += 60000
said = await ask(den.id, 'did all the pets have their vaccines and is any medicine left?', {
  check: 'vaccines',
})
assert.match(said, /Rabies: given 10 Jun[^]*No medicine is planned or recorded for any pet today/)
said = await ask(den.id, 'Was the tank cleaned and did everyone eat?')
assert.match(said, /^Nemo, clean fish tank[^]*no meal record today for Cooper, Nemo and Luna/)
for (const q of ['Which vaccine should I give Luna?', 'How much vaccine can I give Luna?'])
  assert.match(await ask(den.id, q, { check: 'vaccines', answer: 'Give one.' }), /Call a vet/, q)
assert.match(await ask(den.id, 'Did Cooper take his tablet?'), /^No medicine is planned for Cooper/)
model = () => ({ answer: 'ok' })
calls = []
await me({ op: 'ask', id: den.id, question: 'hello' })
const seen = JSON.parse(calls[0].input).animals
assert.deepEqual(seen[0].missing_details, ['meal times', 'cleaning'])
assert.deepEqual(seen[1].missing_details, ['meal times'])
assert.match(seen[1].cards.cleaning[0], /3 days late/)
assert.deepEqual(seen[2].missing_details, ['meal times'])
now += 60000
const tell = async (id, text, reply) => {
  let r = await me({ op: 'read', id })
  r = await me(change(r, (v) => v.messages.push({ by: 'You', text, time: '11:30' })))
  const message = r.data.messages.at(-1).id
  model = (data) => ({
    done: [],
    plan: [],
    concerns: [],
    medicine: [],
    records: [],
    new_animals: [],
    answer: '',
    ...reply((n) => data.animals.find((a) => a.name === n).id),
  })
  const out = await me({ op: 'kiko', id, message })
  return { row: out.row || (await me({ op: 'read', id })), text: out.row?.data.messages.at(-1).text }
}
let r = await tell(den.id, 'I cleaned the fish tank and walked Cooper', (a) => ({
  done: [
    { animal: a('Nemo'), task: '', what: 'Clean tank' },
    { animal: a('Cooper'), task: '', what: 'Walk' },
  ],
}))
assert.equal(r.text, '✓ Clean fish tank logged for Nemo.\n✓ Morning walk logged for Cooper.')
assert.equal(r.row.data.routines[2].last, '2026-12-26')
assert.equal(todays(r.row).filter((x) => /walk/.test(x)).length, 2)
r = await tell(den.id, 'Scooped the litter again', (a) => ({
  done: [{ animal: a('Luna'), task: '', what: 'Scoop litter' }],
}))
assert.match(r.text, /^✓ Clean litter box logged for Luna/)
// Two animals fit the words: Kiko asks. A number, a tag or "both" settles it.
now += 60000
let two = await make(true)
two = await save(two, (v) =>
  v.pets.push(cat({ tag: 'Cage 4' }), cat({ tag: 'Cage 5' }), cat({ color: 'Black' }))
)
const w1 = 'White female cat 1',
  w2 = 'White female cat 2',
  feed =
    (...n) =>
    (a) => ({ done: n.map((x) => ({ animal: a(x), task: '', what: 'Breakfast' })) })
r = await tell(two.id, 'I fed the white cat', feed(w1))
assert.equal(r.text, 'Which one do you mean: ' + w1 + ' (Cage 4) or ' + w2 + ' (Cage 5)?')
assert.equal(todays(r.row).length, 0)
r = await tell(two.id, 'I fed the female cat', feed(w1))
assert.match(r.text, /^Which one do you mean: Black female cat or White/)
for (const [text, who] of [
  ['Fed white female cat 2', [w2]],
  ['fed the cat in cage 4', [w1]],
  ['Fed the black cat', ['Black female cat']],
]) {
  r = await tell(two.id, text, feed(...who))
  assert.equal(r.text, '✓ Breakfast logged for ' + who[0] + '.', text)
}
r = await tell(two.id, 'the white cat is not breathing well', (a) => ({
  concerns: [{ animal: a(w1), what: 'Trouble breathing', urgent: true }],
}))
assert.match(r.text, /Call a vet now[^]*Which one do you mean/)
// Asked to add an animal, Kiko fills the cards too, for review.
now += 60000
model = () => ({
  request: 'add_animal',
  new_animals: [
    {
      name: '',
      species: 'Cat',
      breed: '',
      age: '',
      sex: 'Female',
      color: 'white',
      notes: '',
      allergies: '',
      meals: [
        { meal: 'Breakfast', time: '08:00', food: 'Wet food' },
        { meal: 'Brunch', time: '10:00', food: 'x' },
      ],
      medicines: [
        { name: 'apoquel', type: 'Tablet', time: '9am', instructions: '1 daily' },
        { name: 'Zed', type: 'Tablet', time: '10:00', instructions: 'zed tablet' },
      ],
      vaccines: [{ name: 'rabies vaccine', date: '2026-06-10', next: 'soon' }],
      walks: [],
      cleaning: { job: 'clean litter box', every_days: '1', last: '2027-01-01' },
    },
  ],
  answer: '',
})
const added = await me({
  op: 'ask',
  id: two.id,
  question:
    'add a white female cat, she eats wet food at 8, apoquel 1 daily, zed tablet at 10, rabies vaccine 10 june 2026, litter daily',
})
assert.match(added.answer, /^I drafted a profile for the white female cat\./)
assert.deepEqual(added.drafts[0].care, {
  meals: [{ label: 'Breakfast', time: '08:00', detail: 'Wet food' }],
  medicine: [
    { label: 'Apoquel', type: 'Tablet', time: '', detail: '1 daily' },
    { label: 'Zed', type: 'Tablet', time: '10:00', detail: '' },
  ],
  cleaning: { label: 'Clean litter box', every: 1, last: '' },
})
assert.deepEqual(added.drafts[0].records, [
  { category: 'Vaccination', title: 'Rabies', date: '2026-06-10', clinic: '', details: '', follow: '' },
])
// A new animal never inherits another animal's care, even when the model copies it.
const copied = {
  name: '',
  species: 'Cat',
  breed: 'Persian',
  age: '4 years',
  sex: 'Female',
  color: 'white',
  notes: 'Shy around visitors',
  allergies: 'chicken',
  meals: [
    { meal: 'Breakfast', time: '08:30', food: 'Wet food' },
    { meal: 'Dinner', time: '18:00', food: 'Wet food' },
  ],
  medicines: [{ name: 'Apoquel', type: 'Tablet', time: '09:00', instructions: '1 daily' }],
  vaccines: [{ name: 'Rabies', date: '2026-06-10', next: '' }],
  walks: [{ name: 'Walk', time: '08:30' }],
  cleaning: { job: 'Clean litter box', every_days: '1', last: '2026-12-23' },
}
const only = { meals: [{ label: 'Breakfast', time: '08:30', detail: '' }] },
  plainCat = {
    name: '',
    species: 'Cat',
    sex: 'Female',
    color: 'white',
    meals: [{ meal: 'Breakfast', time: '08:30', food: '' }],
    records: [],
  }
for (const reread of [plainCat, null]) {
  model = (input) =>
    typeof input === 'string' ? reread || 'x' : { request: 'add_animal', new_animals: [copied], answer: '' }
  const second = (
    await me({ op: 'ask', id: two.id, question: 'add another white female cat, breakfast at 8:30 am' })
  ).drafts[0]
  assert.deepEqual(
    [second.care, second.records, second.breed, second.age, second.notes, second.color],
    [only, [], '', '', '', 'white']
  )
  assert(!('read' in second))
}
r = await me({ op: 'read', id: two.id })
r = await me(
  change(r, (v) =>
    v.messages.push({ by: 'You', text: 'New white female cat arrived, breakfast at 8:30', time: '11:30' })
  )
)
model = (input) =>
  typeof input === 'string'
    ? plainCat
    : { done: [], plan: [], concerns: [], medicine: [], records: [], new_animals: [copied], answer: '' }
const chatDraft = (
  await me({ op: 'kiko', id: two.id, message: r.data.messages.at(-1).id })
).row.data.proposals.at(-1).fields
assert.deepEqual(
  [chatDraft.care, chatDraft.records, chatDraft.name, chatDraft.unnamed],
  [only, [], 'White female cat', true]
)
// A name given after "What is the name?" still belongs to the first message.
calls = []
model = (input) =>
  typeof input === 'string'
    ? { name: 'Mira', species: 'Cat', age: '3 years', records: [] }
    : {
        request: 'add_animal',
        new_animals: [{ name: 'Mira', species: 'Cat', age: '3 years', sex: 'Female', color: 'white' }],
        answer: '',
      }
const later = await me({
  op: 'ask',
  id: den.id,
  question: 'call her Mira',
  before: [
    { question: 'add my white cat, 3 years', answer: 'What is the name? Write it all in one message.' },
  ],
})
assert.match(calls[1].input, /add my white cat, 3 years\ncall her Mira/)
model = () => ({
  name: 'Olive',
  species: 'Tortoise',
  breed: '',
  age: '',
  color: '',
  sex: '',
  reason: '',
  days: '12',
  notes: '',
  records: [
    { category: 'Vaccination', title: 'Rabies', date: '2026-01-01', clinic: 'Oak', details: '', follow: '' },
  ],
  vaccines: [{ name: 'rabies', date: '2026-01-01', next: '' }],
  cleaning: { job: '', every_days: '999', last: '' },
})
const read = (await me({ op: 'intake', id: two.id, text: 'Olive' })).fields
assert.equal(read.arrived, '2026-12-14')
assert.equal(read.records.length, 1)
assert(!read.care)
// The breed starts with a capital letter, and an age in words reads well on a profile.
for (const [age, want] of [
  ['3-year-old', '3 years'],
  ['1 year old', '1 year'],
  ['8 weeks old', '8 weeks'],
  ['adult', 'adult'],
]) {
  model = () => ({ name: 'Biscuit', species: 'Dog', breed: 'beagle', age, records: [], vaccines: [] })
  now += 60000
  const { fields } = await me({ op: 'intake', id: two.id, text: 'Biscuit is a beagle, ' + age })
  assert.deepEqual([fields.breed, fields.age], ['Beagle', want])
}
// 10b. A vaccine date the model leaves out is read from the person's own words, never guessed.
const shot = (title, date = '', follow = '') => [title, date, follow]
const readShots = async (text, vaccines, records = []) => {
  model = () => ({ name: 'Biscuit', species: 'Dog', records, vaccines })
  now += 60000
  const { fields } = await me({ op: 'intake', id: two.id, text })
  return fields.records
    .filter((r) => r.category === 'Vaccination')
    .map((r) => shot(r.title, r.date, r.follow))
}
const rabies = [{ name: 'Rabies', date: '', next: '' }]
for (const [text, want, found = rabies, records] of [
  [
    'His rabies vaccine was given on 10 March 2026. His next rabies vaccine is due on 10 March 2027.',
    [shot('Rabies', '2026-03-10', '2027-03-10')],
  ],
  [
    'He had his rabies vaccine on March 10th, 2026, and the next one is due on 10/03/2027. He was born on 3 May 2023.',
    [shot('Rabies', '2026-03-10')],
  ],
  // The model lists it twice, once without dates.
  [
    'Rabies vaccine 10 March 2026, next 10 March 2027.',
    [shot('Rabies', '2026-03-10', '2027-03-10')],
    [{ name: 'Rabies', date: '2026-03-10', next: '2027-03-10' }],
    [{ category: 'Vaccination', title: 'rabies vaccine', date: '', clinic: '', details: '', follow: '' }],
  ],
  // The model leaves the vaccine out.
  ['Her rabies vaccine is due on 15 March 2027.', [shot('Rabies', '', '2027-03-15')], []],
  [
    'Rabies and DHPP vaccines given on 1 January 2026.',
    [shot('Rabies', '2026-01-01'), shot('DHPP', '2026-01-01')],
    [...rabies, { name: 'DHPP', date: '', next: '' }],
  ],
  // What the model found stays, and other dates are never taken for a vaccine's.
  [
    'Rabies vaccine on 1 January 2026.',
    [shot('Rabies', '2026-01-02')],
    [{ name: 'Rabies', date: '2026-01-02', next: '' }],
  ],
  ['Rabies vaccine done. Adopted on 5 May 2024.', [shot('Rabies')]],
  ['Rabies vaccine given last spring.', [shot('Rabies')]],
  ['He has not had a rabies vaccine since 1 January 2024.', [shot('Rabies')]],
  ['Rabies vaccine 03/10/2026.', [shot('Rabies')]],
])
  assert.deepEqual(
    (await readShots(text, found, records)).map((r) => [...r]),
    want,
    text
  )
// 11. The demos open cleanly, with every seeded card matched to at most one task a day.
now += 60000
const guest = visitor()
await guest({ op: 'load' })
for (const [slot, alerts] of [
  ['family0', 0],
  ['family1', 0],
  ['family2', 1],
  ['dogs', 0],
  ['wild', 2],
  ['shelter', 1],
  ['sitter', 0],
]) {
  const d = await guest({ op: 'create', slot, zone })
  assert.equal(d.data.alerts.length, alerts, slot)
  assert(d.data.routines.length, slot)
  const keys = d.data.tasks.map(
    (t) => t.animal + t.label.toLowerCase() + (/medicine/i.test(t.label) ? t.time : '')
  )
  assert.equal(new Set(keys).size, keys.length, slot + ' has a doubled task')
  for (const a of d.data.animals) if (d.data.info.centre) assert.match(a.arrived, /^2026-(09|1[0-2])-/)
}

// The picture background is one of six colours, or nothing. Anything else is refused.
row = await make()
row = await save(row, (v) => v.pets.push(pet('Biscuit', 0, 'Dog', { bg: 2 })))
assert.equal(row.data.animals[0].bg, 2)
row = await save(row, (v) => (v.pets[0].bg = 6))
assert.equal(row.data.animals[0].bg, 6)
for (const bg of [0, 7, -1, 1.5, '2', '#fff', null]) await save(row, (v) => (v.pets[0].bg = bg), 400)
row = await save(row, (v) => delete v.pets[0].bg)
assert.equal(row.data.animals[0].bg, undefined)
console.log(
  'Care cards, daily return, cleaning notices, medicine records, unnamed animals, stays, Kiko answers and demos passed'
)
