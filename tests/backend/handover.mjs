// Handing over, and Kiko's answers about who did what.
import assert from 'node:assert/strict'
import { database } from '../../tools/local.js'
import worker from '../../backend/index.js'
import { Records as codec } from '../../shared/records.js'
const DB = database(),
  host = 'https://test.invalid',
  minute = 60000,
  zone = 'Asia/Kolkata'
let now = Date.parse('2026-12-26T06:00:00Z'),
  ip = 0,
  model = () => ({})
Date.now = () => now
const errors = console.error
console.error = (...a) => process.env.SHOW && errors(...a)
globalThis.fetch = async () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(model()) }] } }] }))
function visitor() {
  let cookie = ''
  const address = '10.7.0.' + ++ip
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
    if (expected)
      assert.equal(
        res.status,
        expected,
        b.op + ' status ' + res.status + ' ' + JSON.stringify(b).slice(0, 200)
      )
    return res.ok ? res.json() : res.status
  }
}
const change = (row, fn) => {
  const v = codec.view(row.data, row.zone, row.day),
    old = codec.encode(v)
  fn(v, v.members[v.memberIds.indexOf(row.me)])
  return {
    op: 'change',
    id: row.id,
    day: row.day,
    revision: row.revision,
    label: 't',
    changes: codec.diff(old, codec.encode(v)),
  }
}
const emily = visitor(),
  priya = visitor(),
  ravi = visitor(),
  stranger = visitor()
for (const p of [emily, priya, ravi, stranger]) await p({ op: 'load' })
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
let row = await emily({
  op: 'create',
  slot: 'my' + crypto.randomUUID(),
  zone,
  input: { name: 'Den', centre: false, kind: 0, owner: 'Emily Stone' },
})
const id = row.id,
  read = (p) => p({ op: 'read', id })
row = await emily(
  change(row, (v) => {
    v.pets.push(pet('Cooper', 0, 'Dog'), pet('Mochi', 3, 'Rabbit'))
  })
)
row = await emily(
  change(row, (v) => {
    const c = (p, kind, label, time, x = {}) =>
      v.routines.push({
        pet: p,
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
        ...x,
      })
    c(0, 'meal', 'Breakfast', '08:00')
    c(1, 'meal', 'Breakfast', '08:00')
    c(0, 'walk', 'Morning walk', '09:00')
    c(1, 'meal', 'Dinner', '19:00')
  })
)
const token = (await emily({ op: 'invite', id })).token
const p = await priya({ op: 'join', token, name: 'Priya' }),
  r = await ravi({ op: 'join', token, name: 'Ravi' })
const log = async (who, label, name, time) =>
  who(
    change(await read(who), (v, me) => {
      const t = v.tasks.find((t) => t.label === label && v.pets[t.pet].name === name)
      v.messages.push({ by: me, text: label + ' completed for ' + name + '.', time })
      Object.assign(t, { done: true, source: v.messages.length - 1 })
    })
  )
await log(priya, 'Breakfast', 'Cooper', '08:05')
await log(priya, 'Breakfast', 'Mochi', '08:20')
now += minute
await log(ravi, 'Morning walk', 'Cooper', '09:10')
// Told to the chat: Kiko raises the concern and asks for the medicine to be confirmed. Both stay under Priya's name.
now += minute
row = await priya(
  change(await read(priya), (v, me) =>
    v.messages.push({ by: me, text: 'I gave Cooper his Apoquel tablet. Mochi is limping.', time: '11:30' })
  )
)
model = () => ({
  done: [],
  plan: [],
  concerns: [{ animal: 'A2', what: 'Limping', urgent: false }],
  medicine: [{ animal: 'A1' }],
  records: [],
  new_animals: [],
  answer: '',
})
await priya({ op: 'kiko', id, message: row.data.messages.at(-1).id })
// 1. The preview saves nothing. The saved note says the same.
now += minute
const before = (await read(emily)).revision

const note = await priya({ op: 'finish', id, person: p.me, preview: true })
assert.equal((await read(emily)).revision, before)
assert.equal(
  note.text,
  `Priya finished the visit · 11:33 AM

Done (2)
• Breakfast: Cooper at 8:05 AM and Mochi at 8:20 AM

Needs checking
• Health concern: Mochi, Limping
• Medicine not confirmed: “I gave Cooper his Apoquel tablet.”

Still open (1)
• Dinner: Mochi · 7:00 PM`
)
const done = (await priya({ op: 'finish', id, person: p.me })).row
assert.equal(done.data.messages.at(-1).text, note.text)
assert.equal(done.data.messages.at(-1).by, 'Kiko')
assert.equal(done.data.handovers.length, 1)
assert.equal(done.data.reports.length, 1, 'the note is not a new medicine report')
// 2. Pressing it again posts nothing. New work since then is listed on its own.
now += minute
assert.equal((await priya({ op: 'finish', id, person: p.me })).nothing, true)
assert.equal((await read(emily)).data.handovers.length, 1)
await log(priya, 'Dinner', 'Mochi', '11:34')
now += minute
const more = await priya({ op: 'finish', id, person: p.me, preview: true })
assert.match(
  more.text,
  /^Priya finished the visit · 11:35 AM\n\nDone since 11:33 AM \(1\)\n• Dinner: Mochi · 11:34 AM\n\n[\s\S]*Nothing is left for today\.$/
)
// 3. Nobody can hand over for someone else.
await priya({ op: 'finish', id, person: r.me }, 403)
await emily({ op: 'finish', id, person: p.me }, 403)
await stranger({ op: 'finish', id, person: p.me }, 404)
await priya({ op: 'finish', id, person: 'x' }, 400)
await priya({ op: 'finish', id, person: crypto.randomUUID() }, 400)
// 4. Kiko answers from the records, whatever the model says, for every wording.
const ask = async (who, question, x = {}) => {
  model = () => ({ answer: 'Priya took Cooper to the vet.', check: 'none', ...x })
  const a = await who({ op: 'ask', id, question })
  assert(!a.chat, question)
  return a.answer
}
const all = `Priya · Today
• Breakfast: Cooper at 8:05 AM and Mochi at 8:20 AM
• Dinner: Mochi · 11:34 AM
• Medicine reported: “I gave Cooper his Apoquel tablet.” · not confirmed yet
• Health concern raised: Mochi, Limping
Finished the visit at 11:33 AM.`
for (const q of [
  'What did Priya do today?',
  'what did priya do',
  'What has Priya done so far?',
  'What was done by Priya today?',
  'Tell me everything Priya did today',
  'How was Priya’s visit?',
  "Show me Priya's work",
  'When did Priya finish her visit?',
  'what all did Priya log?',
])
  assert.equal(await ask(emily, q), all, q)
assert.equal(await ask(priya, 'What did I do today?'), all)
assert.match(await ask(emily, 'What did Ravi do today?'), /^Ravi · Today\n• Morning walk: Cooper · 9:10 AM$/)
for (const q of ['What did the sitter do today?', 'What did the pet sitters do?']) {
  const a = await ask(emily, q)
  assert(a.startsWith(all) && a.includes('Ravi · Today'), q)
}
assert.match(await ask(emily, 'Who did what today?'), /Priya · Today[\s\S]*Ravi · Today/)
assert.equal(
  await ask(emily, 'What did Priya and Emily do today?'),
  all + '\n\nEmily Stone has no care logged today.'
)
assert.equal(await ask(emily, 'What did Ravi do yesterday?'), 'Ravi has no care logged yesterday.')
assert.equal(await ask(emily, 'What did Emily do today?'), 'Emily Stone has no care logged today.')
// News in the same message does not change who, which animal or which day is asked about.
for (const q of [
  'I just fed Cooper. What did Priya do today?',
  'Ravi walked Cooper. What did Priya do today?',
  'Ravi was here yesterday. What did Priya do today?',
  'I just fed Cooper, what did Priya do today?',
  'I just fed Cooper and what did Priya do today?',
  'What did Priya do today? I just fed Cooper.',
  'Priya was here. What did she do today?',
])
  assert.equal(await ask(emily, q), all, q)
assert.equal(
  await ask(emily, 'Ravi ne Cooper ko walk karaya. Priya ne aaj kya kiya?', { check: 'person' }),
  all
)
assert.equal(
  await ask(emily, 'What did Priya do today? And Emily?'),
  all + '\n\nEmily Stone has no care logged today.'
)
for (const q of ['Cooper looks tired. What did Priya do for him?', 'For Cooper, what did Priya do today?'])
  assert.match(await ask(emily, q), /^Priya · Today\n• Breakfast: Cooper · 8:05 AM\n• Medicine reported/, q)
for (const q of ['Priya was here yesterday. What did she do?', 'Yesterday, what did Priya do?'])
  assert.equal(await ask(emily, q), 'Priya has no care logged yesterday.', q)
assert.match(
  await ask(emily, 'What did Priya do for Cooper?'),
  /^Priya · Today\n• Breakfast: Cooper · 8:05 AM\n• Medicine reported/
)
// Another language or wording: the model only says who and when.
const people = (await read(emily)).data.caregivers.map((c) => c.id),
  code = (x) => 'C' + (people.indexOf(x) + 1)
assert.equal(
  await ask(emily, 'Priya ne aaj kya kiya?', { check: 'person', check_people: [code(p.me)], answer: '' }),
  all
)
assert.match(
  await ask(emily, 'Aaj kisne kya kiya?', { check: 'person', check_people: [], answer: '' }),
  /Priya · Today[\s\S]*Ravi · Today/
)
// Plans, opinions and one-animal questions keep their old answers.
for (const q of [
  'What should Priya do tomorrow?',
  'Can Priya do the evening walk?',
  'What does Priya need to do?',
])
  assert(!/· Today/.test(await ask(emily, q)), q)
assert.match(
  await ask(emily, 'Did Cooper have breakfast?'),
  /^Yes\. Cooper had breakfast at 8:05 AM, logged by Priya\./
)
// 5. The next day, and with Kiko's model unavailable.
now += 24 * 60 * minute
await emily({ op: 'load' })
const old = all.replace('Today', 'Yesterday')
globalThis.fetch = async () => new Response('{}', { status: 503 })
for (const q of [
  'What did Priya do yesterday?',
  'What did Priya do on 26 Dec?',
  'What did Priya do on Dec 26th?',
  'What did Priya do on Saturday?',
  'What did Priya do 1 day ago?',
  'What did Priya do on 2026-12-26?',
])
  assert.equal((await emily({ op: 'ask', id, question: q })).answer, old, q)
assert.equal(
  (await emily({ op: 'ask', id, question: 'What did Priya do today?' })).answer,
  'Priya has no care logged today.'
)
assert.match(
  (await emily({ op: 'ask', id, question: 'What did Priya do this week?' })).answer,
  /^Priya · Yesterday/
)
assert.equal((await read(emily)).data.handovers.length, 0, 'only today is sent to the page')
// Yesterday's handover does not limit today's note. A confirmed dose shows who confirmed it.
row = await emily(
  change(await read(emily), (v, me) => {
    const m = v.med[0]
    v.messages.push({
      by: me,
      text: 'Cooper’s Apoquel was given.',
      time: '11:00',
      evidence: 'Priya by phone',
    })
    Object.assign(m, { outcome: 'Given', confirmation: v.messages.length - 1 })
  })
)
assert.match(
  (await emily({ op: 'ask', id, question: 'What did Priya do yesterday?' })).answer,
  /not confirmed yet|confirmed by Emily Stone/
)
assert.match(
  (await emily({ op: 'ask', id, question: 'What did Priya do yesterday?' })).answer,
  /confirmed by Emily Stone/
)
assert.match(
  (await emily({ op: 'finish', id, person: row.me, preview: true })).text,
  /^Emily Stone handed over · .*\n\nDone\n• No care logged\n• Checked Cooper’s medicine: given/
)
// 6. Undo takes the handover back.
now += minute
await priya({ op: 'finish', id, person: p.me })
const mine = await read(priya)
assert.equal(mine.data.handovers.length, 1)
const back = await priya({ op: 'undo', id, day: mine.day, revision: mine.revision })
assert.equal(back.data.handovers.length, 0)
// 7. A shelter calls it a shift, and the demo works for one person alone.
let shelter = await emily({ op: 'create', slot: 'shelter', zone })
const s1 = await emily({ op: 'finish', id: shelter.id, person: shelter.me, preview: true })
assert.match(s1.text, /^Sarah Mitchell finished the shift · /)
assert(s1.text.length < 1200 && /18 animals|19 animals/.test(s1.text), s1.text)
// The open question about Max stays in the note, with who can answer it.
assert.match(s1.text, /Needs checking\n• Max has no breakfast record\. Check with Sarah\./)
let asking = await emily({
  op: 'change',
  id: shelter.id,
  day: shelter.day,
  revision: shelter.revision,
  label: 't',
  changes: [{ group: 'block', value: 1 }],
})
const checking = async () =>
  (await emily({ op: 'finish', id: shelter.id, person: shelter.me, preview: true })).text
assert.match(await checking(), /• Did Sarah feed only Max, or all of Block A\? Check with Sarah\./)
await emily({ op: 'undo', id: shelter.id, day: asking.day, revision: asking.revision })
assert.equal(await checking(), s1.text)
// In the sitter demo only the sitter hands over.
const sitterDemo = await emily({ op: 'create', slot: 'sitter', zone })
const [jessica, james] = sitterDemo.data.caregivers
assert.match(
  (await emily({ op: 'finish', id: sitterDemo.id, person: jessica.id, preview: true })).text,
  /^Jessica Wilson finished the visit/
)
if (james) await emily({ op: 'finish', id: sitterDemo.id, person: james.id, preview: true }, 403)
const olivia = shelter.data.caregivers.find((c) => c.name === 'Olivia Brooks').id
assert.match(
  (await emily({ op: 'finish', id: shelter.id, person: olivia })).row.data.messages.at(-1).text,
  /^Olivia Brooks finished the shift/
)
assert.match(
  (await emily({ op: 'ask', id: shelter.id, question: 'What did the last shift do?' })).answer,
  /^Olivia Brooks · Today/
)
assert.match(
  (await emily({ op: 'ask', id: shelter.id, question: 'What did the shift lead do today?' })).answer,
  /^Sarah Mitchell /
)
assert.match(
  (await emily({ op: 'ask', id: shelter.id, question: 'What did the shift employee do today?' })).answer,
  / · Today/
)
assert.equal(
  (await emily({ op: 'ask', id: shelter.id, question: 'What did the trainer do today?' })).answer,
  'Nobody has joined as a trainer yet.'
)
// 8. Found in the final check. Someone removed in Household who joins again under the same name can still chat and log.
globalThis.fetch = async () =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(model()) }] } }] }))
row = await emily(
  change(await read(emily), (v) => {
    v.inactive[v.memberIds.indexOf(p.me)] = true
  })
)
await priya({ op: 'read', id }, 404)
assert.equal(DB.sql.prepare('SELECT count(*) n FROM presence WHERE caregiver=?').get(p.me).n, 0)
const again = await priya({ op: 'join', token, name: 'Priya' })
assert(again.me !== p.me && !again.full)
const wrote = await priya(
  change(await read(priya), (v, me) => v.messages.push({ by: me, text: 'Hello again', time: '00:01' }))
)
assert.equal(wrote.data.messages.at(-1).author, again.me)
// Cleaning marked as done early keeps its person and time, after a rename and after the next cleaning.
row = await emily(
  change(await read(emily), (v) =>
    v.routines.push({
      pet: 1,
      owner: 0,
      kind: 'cleaning',
      label: 'Clean hutch',
      time: '',
      detail: '',
      type: '',
      every: 7,
      last: codec.offsetDay(row.day, -2),
      by: '',
      stopped: false,
    })
  )
)
const hutch = async (who, extra) =>
  who(
    change(await read(who), (v, me) => {
      Object.assign(
        v.routines.find((x) => x.label === 'Clean hutch'),
        { last: extra.day, by: me }
      )
      v.messages.push({ by: me, text: 'Clean hutch completed for Mochi.', time: extra.time })
    })
  )
await hutch(priya, { day: row.day, time: '00:02' })
now += minute
await priya({ op: 'finish', id, person: again.me })
now += minute
await emily(
  change(await read(emily), (v) => {
    v.routines.find((x) => x.label === 'Clean hutch').every = 5
  })
)
assert.equal(
  (await priya({ op: 'finish', id, person: again.me, preview: true })).nothing,
  true,
  'an edited card is not new work'
)
await emily(
  change(await read(emily), (v) => {
    v.members[v.memberIds.indexOf(again.me)] = 'Priya Rao'
  })
)
assert.match(
  await ask(emily, 'What did Priya do today?'),
  /^Priya Rao · Today\n• Clean hutch: Mochi · 12:02 AM\nFinished the visit/
)
const dayOfHutch = row.day
now += 24 * 60 * minute
await emily({ op: 'load' })
await hutch(emily, { day: codec.offsetDay(dayOfHutch, 1), time: '00:02' })
assert.match(await ask(emily, 'What did Priya do yesterday?'), /Clean hutch: Mochi · 12:02 AM/)
// Plans, instructions and other people's visits never make Kiko post someone's work.
const post = async (text) => {
  const m = await emily(
    change(await read(emily), (v, me) => v.messages.push({ by: me, text, time: '00:03' }))
  )
  model = () => ({ answer: '' })
  now += 1000
  const k = await emily({ op: 'kiko', id, message: m.data.messages.at(-1).id })
  return k.row?.data.messages.at(-1).text || ''
}
for (const q of [
  'Tell Priya the visit is at 5 PM',
  'Give Cooper his walk before the vet visit, Priya',
  'Show Priya the work schedule',
  'What has to be done today, Priya?',
  'What was Priya supposed to do?',
  'Priya finished the shift early, please feed Mochi',
])
  assert(!/· Today|no care logged/.test(await post(q)), q)
for (const q of [
  'Can you tell me what Priya did yesterday?',
  'What’s Priya done yesterday?',
  'Priya did what yesterday?',
])
  assert.match(await ask(emily, q), /^Priya Rao · Yesterday/, q)
// A date it cannot read is said, and a short date is the last one that has passed.
assert.match(await ask(emily, 'What did Priya do on 30 Feb?'), /^I could not read that date/)
for (const q of ['What did Ravi do on the 26th?', 'What did Ravi do on 26/12?'])
  assert.match(await ask(emily, q), /^Ravi · 26 Dec\n• Morning walk: Cooper/, q)
// The app writes its own "logged" lines, but a warning from Kiko is never cut.
const warn = async (text, answer) => {
  const m = await emily(
    change(await read(emily), (v, me) => v.messages.push({ by: me, text, time: '00:04' }))
  )
  model = () => ({ answer })
  return (await emily({ op: 'kiko', id, message: m.data.messages.at(-1).id })).row.data.messages.at(-1).text
}
assert.equal(
  await warn('Cooper ate some chocolate, is that bad?', '⚠ Chocolate can kill dogs. Call a vet now.'),
  '⚠ Chocolate can kill dogs. Call a vet now.'
)
console.error = errors
console.log('Handover: note, repeats, permissions, who did what, dates, undo and demos passed')
