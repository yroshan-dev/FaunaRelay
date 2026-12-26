// Kiko's backup: used only when Gemini cannot answer, with the same safety checks.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid',
  KEY = 'secret-key-123'
let now = Date.parse('2026-12-26T06:00:00Z'),
  gemini = 429,
  reply = () => ({}),
  runs = [],
  asked = 0
Date.now = () => now
const logs = []
console.error = (...x) => logs.push(x.join(' '))
const said = (v) => ({ choices: [{ message: { content: JSON.stringify(v) } }] })
globalThis.fetch = async (url, o) => {
  asked++
  if (gemini !== 200)
    return new Response('{"error":{"status":"RESOURCE_EXHAUSTED","message":"private words"}}', {
      status: gemini,
    })
  return new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text: JSON.stringify({ ...empty, answer: 'From Gemini.' }) }] } }],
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
const AI = {
  async run(model, o) {
    runs.push({ model, o })
    return reply(
      o.messages[1].content[0] === '{' ? JSON.parse(o.messages[1].content) : o.messages[1].content,
      model
    )
  },
}
let env = { DB, GEMINI_API_KEY: KEY, AI },
  cookie = ''
async function me(b, expected = 200) {
  const res = await worker.fetch(
    new Request(host + '/api', {
      method: 'POST',
      headers: { origin: host, cookie, 'x-fauna': '1', 'content-type': 'application/json' },
      body: JSON.stringify(b),
    }),
    env
  )
  if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0]
  const text = await res.text()
  assert(!text.includes(KEY))
  assert.equal(res.status, expected, b.op + ' ' + res.status)
  return res.ok ? JSON.parse(text) : null
}
assert.equal((await me({ op: 'load' })).ai, true)
const id = (await me({ op: 'create', slot: 'family2', zone: 'Asia/Kolkata' })).id
async function tell(text, fn) {
  let row = await me({ op: 'read', id })
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  v.messages.push({ by: v.members[0], text, time: '11:20' })
  row = await me({
    op: 'change',
    id,
    day: row.day,
    revision: row.revision,
    label: 't',
    changes: codec.diff(old, codec.encode(v)),
  })
  reply = (d, m) => fn(d, m)
  const out = await me({ op: 'kiko', id, message: row.data.messages.at(-1).id })
  return { out, row: out.row, said: out.row?.data.messages.at(-1).text }
}
const of = (d, n) => d.animals.find((a) => a.name === n).id
// 1. Gemini over its limit: the backup logs the meal, once.
let r = await tell('Bella had breakfast', (d) =>
  said({ ...empty, done: [{ animal: of(d, 'Bella'), task: '', what: 'Breakfast' }] })
)
assert.equal(r.said, '✓ Breakfast logged for Bella.')
assert.equal(runs.length, 1)
assert.equal(runs[0].model, '@cf/google/gemma-4-26b-a4b-it')
assert.equal(asked, 2, 'both Gemini models were tried first')
const sent = JSON.stringify(runs[0])
assert(!sent.includes(KEY) && !/[0-9a-f]{8}-[0-9a-f]{4}-/.test(sent), 'no key or internal ID leaves')
assert.match(runs[0].o.messages[0].content, /one JSON object only/)
// 2. The same safety checks: medicine is never marked as given, invented animals are ignored, doses go to a vet.
r = await tell('I gave Cooper his tablet', (d) =>
  said({
    ...empty,
    done: [{ animal: of(d, 'Cooper'), task: '', what: 'Tablet' }],
    answer: 'Marked as given.',
  })
)
assert.match(r.said, /^Medicine is not confirmed yet/)
assert(!r.row.data.tasks.some((t) => /tablet/i.test(t.label) && t.done))
r = await tell('Zed ate', () => said({ ...empty, done: [{ animal: 'A99', task: 'T99', what: 'Dinner' }] }))
assert(!r.said || !/logged/.test(r.said))
reply = () => said({ answer: 'Give 5 mg twice a day.' })
const dose = await me({ op: 'ask', id, question: 'How much paracetamol can I give Bella?' })
assert.match(dose.answer, /vet/i)
assert(!/5 mg/.test(dose.answer))
// The app finds an allergy by itself if the model misses it, once, and only from a plain statement.
r = await tell('Bella is allergic to chicken and she ate well', () =>
  said({ ...empty, answer: 'Olivia fed Bella.' })
)
assert.equal(
  r.said,
  'Save “Chicken” to Bella’s medical history?',
  'missed allergy drafted, wrong summary dropped'
)
r = await tell('Bella is allergic to chicken', (d) =>
  said({
    ...empty,
    records: [{ animal: of(d, 'Bella'), category: 'Allergy', title: 'Chicken', details: '' }],
  })
)
assert(!r.said || !/Save/.test(r.said))
for (const t of [
  'Is Rio allergic to nuts?',
  'Rio is not allergic to nuts',
  'Ask the vet if Rio is allergic to nuts',
])
  assert(!/Save/.test((await tell(t, () => said(empty))).said || ''), t)
// Everyday care never becomes a medical record.
r = await tell('Walked Cooper', (d) =>
  said({ ...empty, records: [{ animal: of(d, 'Cooper'), category: 'Other', title: 'Walk', details: '' }] })
)
assert(!r.said || !/Save/.test(r.said))
// An older message is not acted on again. A whole group and "they" still work.
r = await tell('Bella is limping. Which birds need breakfast?', (d) =>
  said({
    ...empty,
    done: [{ animal: of(d, 'Cooper'), task: '', what: 'Bath' }],
    plan: [{ animal: of(d, 'Mochi'), what: 'Bath', time: '17:00', caregiver: '' }],
    medicine: [{ animal: of(d, 'Cooper') }],
    new_animals: [{ name: 'Olive', species: 'Cat' }],
    concerns: [{ animal: of(d, 'Bella'), what: 'Limping', urgent: false }],
    lists_pending: true,
    pending_what: 'breakfast',
    pending_species: 'Bird',
    answer: 'Rio still needs breakfast.',
  })
)
assert.match(r.said, /^⚠ Alert raised for Bella: Limping/)
assert(!/Bath|Olive|Medicine|Cooper/.test(r.said), r.said)
assert.match(r.said, /Rio/)
r = await tell('Bella had breakfast. Can I give her paracetamol?', (d) =>
  said({
    ...empty,
    medicine: [{ animal: of(d, 'Bella') }],
    answer: 'I cannot advise on medicine. Please call a vet.',
  })
)
assert(!/not confirmed/.test(r.said))
assert.match(r.said, /vet/)
r = await tell('Gave Bella her Apoquel. How many tablets are left?', (d) =>
  said({ ...empty, medicine: [{ animal: of(d, 'Bella') }] })
)
assert.match(r.said, /not confirmed yet/)
r = await tell('Brushed all of them', (d) =>
  said({ ...empty, done: ['Cooper', 'Bella'].map((n) => ({ animal: of(d, n), task: '', what: 'Brushing' })) })
)
assert.equal(r.said, '✓ Brushing logged for Cooper and Bella.')
assert(!runs.at(-1).o.messages[1].content.includes('"from":"Kiko"'))
// 3. Different reply shapes and wrapped JSON are understood.
r = await tell('Rio had breakfast', (d) => ({
  response:
    'Here you go:\n```json\n' +
    JSON.stringify({ ...empty, done: [{ animal: of(d, 'Rio'), task: '', what: 'Breakfast' }] }) +
    '\n```',
}))
assert.equal(r.said, '✓ Breakfast logged for Rio.')
r = await tell('Spike had breakfast', (d) => ({
  response: { ...empty, done: [{ animal: of(d, 'Spike'), task: '', what: 'Breakfast' }] },
}))
assert.equal(r.said, '✓ Breakfast logged for Spike.')
// 4. If the first backup model fails, the second answers.
runs = []
r = await tell('Mochi had breakfast', (d, m) => {
  if (/gemma/.test(m)) throw Error('3040: Capacity temporarily exceeded')
  return { response: { ...empty, done: [{ animal: of(d, 'Mochi'), task: '', what: 'Breakfast' }] } }
})
assert.equal(r.said, '✓ Breakfast logged for Mochi.')
assert.deepEqual(
  runs.map((x) => x.model.split('/')[1]),
  ['google', 'meta']
)
// 5. Nothing answers: the message is safe and nothing is invented.
r = await tell('Sheldon had breakfast', () => ({ response: 'I cannot do that' }))
assert.deepEqual(r.out, { busy: true })
// 6. Free allowance used: it is not tried again until the next day.
runs = []
const over = () => {
  throw Error('4006: you have used up your daily free allocation of 10,000 neurons')
}
assert.deepEqual((await tell('One', over)).out, { busy: true })
assert.deepEqual((await tell('Two', over)).out, { busy: true })
assert.equal(runs.length, 1)
// 7. Gemini works again: the backup is not used.
now += 86400000
gemini = 200
runs = []
await me({ op: 'load' })
const back = await me({ op: 'ask', id, question: 'Thanks' })
assert.equal(back.answer, 'From Gemini.')
assert.equal(runs.length, 0)
// 8. The next day the backup is ready again, and it works without a Gemini key.
gemini = 429
env = { DB, AI }
reply = () => said({ answer: 'From the backup.' })
assert.equal((await me({ op: 'ask', id, question: 'Hello Kiko' })).answer, 'From the backup.')
env = { DB }
assert.deepEqual(await me({ op: 'ask', id, question: 'Hello Kiko' }), { busy: true })
assert(!logs.join().includes(KEY))
assert(
  logs.join().includes('RESOURCE_EXHAUSTED') && !logs.join().includes('private words'),
  'only the kind of error is logged'
)
console.log('Kiko backup: switching, reply shapes, safety checks, used allowance and recovery passed')
