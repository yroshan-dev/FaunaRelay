// Works out what a person is asking for: a medicine question, a new pet, or a message to send.
import { clip, clock, date, listOf, medication, names, ownerOf, species, tidy } from '../helpers.js'
import { cleanIntake } from './actions.js'
import { cleanWord, medStatus, places, spokenOf, vaccineStatus } from './answers.js'
import { think } from './models.js'
import { intakeRules, intakeSchema } from './prompts.js'
import { vaccinesFrom } from './vaccines.js'
import { Records } from '../../shared/records.js'

// Medicine questions always get this, whatever the model says or leaves out.
const askVet =
  'I can’t advise on medicine or doses. Call a vet before giving anything. Some human medicines, such as paracetamol and ibuprofen, can kill pets.'
const drug =
  /\b(paracetamol|acetaminophen|tylenol|crocin|dolo|ibuprofen|brufen|aspirin|naproxen|diclofenac|meloxicam|antibiotics?|amoxicillin|painkillers?|steroids?|dewormer|insulin)\b/i
// Too much, twice or the wrong one is an emergency question, never a status check.
const overdose =
  /\b(too (?:much|many)|overdos\w*|by (?:mistake|accident)|accidentally|(?:had|given|gave|got|took|taken)\b[^.!?\n]*\btwice\b(?! (?:a|per|daily|every))|wrong (?:\w+ )?(?:meds?|medicines?|medications?|tablets?|pills?|doses?))\b/i
const tookTooMuch = (t) => (medication(t) || drug.test(t)) && overdose.test(t)
const askUrgent =
  'Call a vet now. Tell them what was given, how much and when, and don’t give anything else until they say so.'
const asksDose = (t) => {
  const about = medication(t) || drug.test(t)
  if (tookTooMuch(t)) return true
  if (medStatus(t) || vaccineStatus(t)) return false
  if (
    about &&
    (/\bcan (?!you\b|we\b|some\w*|any\w*|every\w*)[\p{L}'’-]+ (?:have|take|eat|get|use|be given)\b/iu.test(
      t
    ) ||
      /\bis\b.*\b(?:safe|ok|okay|good)\b/i.test(t) ||
      /\bshould (?!be\b|have\b|get\b|take\b)[\p{L}'’-]+ (?:have|take|get|give|be given|stop)\b/iu.test(t) ||
      /\bhow often\b/i.test(t))
  )
    return true
  return (
    (about &&
      /\b(how (much|many)|what (dose|dosage|amount|quantity)|which|can i|could i|should i|is it (ok|okay|safe|fine)|safe to give|recommend|double)\b/i.test(
        t
      )) ||
    /\b(dose|dosage)\b.*\?/i.test(t)
  )
}
// Asked to do something in Ask Kiko, the person gets a button that posts it in Chat.
// The app decides this from the records, so Kiko never asks for details it does not need.
// "Add my new puppy" gives a kind of animal, not a name.
const petWords =
  'pets?|animals?|pupp(?:y|ies)|pups?|kittens?|kitt(?:y|ies)|bunn(?:y|ies)|birds?|parrots?|' +
  species
    .filter((x) => x !== 'Other')
    .map((x) => x.toLowerCase() + 's?')
    .join('|')
const onlyKind = new RegExp('^(?:(?:my|our|a|an|the|new|another|little|baby)\\s+)*(?:' + petWords + ')$', 'i')
const petName = (x) => {
  const name = tidy(clip(x, 120))
  return onlyKind.test(name) || /^(unknown|none|unnamed|n\/a)$/i.test(name) ? '' : name
}
// A plain "add a cat called Luna" is always a request, even if the model reads it as a question.
const addsPet = new RegExp(
  "^(?:(?:hi|hey|hello|ok|okay|kiko|please|can you|could you|would you|will you|i want to|i want you to|i would like to|i’d like to|i'd like to)[\\s,]+)*(?:please\\s+)?(?:add|register)\\s+(?:[\\w-]+\\s+){0,5}?(?:" +
    petWords +
    ')\\b(?!\\W*s?\\s*(?:task|record|note|allerg|vaccin|walk))',
  'i'
)
// "Tell everyone ..." is a message even if the model reads it as something else.
const tells =
  /^(?:(?:hey|hi|kiko|please|can you|could you|will you|would you)[\s,]+)*(?:(?:tell|inform|message|text|let|notify)\s+(?:everyone|everybody|them all|(?:the|my|our)\s+(?:team|family|group|others|household|caregivers?))\s+(?:know\s+)?|(?:send|post|write)\s+(?:(?:this|a)\s+)?(?:message\s+)?(?:in|to)\s+(?:the\s+)?(?:chat|group|everyone|team|family)\s*)(?:that\s+|saying\s+)?[:,-]?\s*(.+)$/is
// Copies a described animal into profile fields. Chat and Ask Kiko share it.
// Regular care read from a description. A person checks it before it is saved.
function cleanCare(x, today) {
  const at = (v) => (clock(v) ? v : ''),
    when = (v) => (date(v) && v <= today ? v : ''),
    c = x?.cleaning || {},
    every = /^\d{1,3}$/.test(String(c.every_days ?? '').trim()) ? +c.every_days : 0,
    out = {}
  const meals = listOf(x?.meals)
    .filter(
      (m, i, all) =>
        ['Breakfast', 'Lunch', 'Dinner'].includes(m.meal) && all.findIndex((y) => y.meal === m.meal) === i
    )
    .map((m) => ({ label: m.meal, time: at(m.time), detail: tidy(clip(m.food, 120)) }))
  const medicine = listOf(x?.medicines)
    .slice(0, 8)
    .map((m) => ({
      label: tidy(clip(m.name, 80)),
      type: clip(m.type, 40),
      time: at(m.time),
      detail: clip(m.instructions, 120),
    }))
    .filter((m) => m.label)
    // "Apoquel tablet" only repeats the name and type, so it is not an instruction.
    .map((m) =>
      spokenOf(m.detail)
        .trim()
        .split(' ')
        .every((w) => spokenOf(m.label + ' ' + m.type).includes(' ' + w + ' '))
        ? { ...m, detail: '' }
        : m
    )
  const walks = listOf(x?.walks)
    .slice(0, 4)
    .map((w) => ({ label: /walk/i.test(w.name || '') ? tidy(clip(w.name, 60)) : 'Walk', time: at(w.time) }))
    .filter((w) => w.time)
  if (meals.length) out.meals = meals
  if (medicine.length) out.medicine = medicine
  if (walks.length) out.walks = walks
  if ((every >= 1 && every <= 365) || when(c.last))
    out.cleaning = { label: tidy(clip(c.job, 80)), every: every > 365 ? 0 : every, last: when(c.last) }
  const vaccines = listOf(x?.vaccines)
    .slice(0, 12)
    .map((v) => ({
      category: 'Vaccination',
      title: tidy(clip(v.name, 120).replace(/\s+vaccin\w*$/i, '')),
      date: when(v.date),
      clinic: '',
      details: '',
      follow: date(v.next) && v.next >= (when(v.date) || today) ? v.next : '',
    }))
    .filter((v) => v.title)
  return { care: Object.keys(out).length ? out : null, vaccines }
}
// The model also sees the animals already in care, and may copy one onto the next.
// A new animal keeps only what the person actually wrote about it.
function ground(f, text) {
  const t = spokenOf(text),
    said = new Set((text.match(/\d+/g) || []).map(Number)),
    plainWords = /^(vaccin\w*|medicines?|tablets?|the|and|with|allerg\w*|for|every|day|daily|food)$/
  const near = (v) =>
    spokenOf(v || '')
      .trim()
      .split(' ')
      .some(
        (w) => w.length > 2 && !plainWords.test(w) && t.includes(' ' + w.slice(0, Math.max(4, w.length - 2)))
      )
  const at = (v) => (v && (said.has(+v.slice(0, 2)) || said.has(+v.slice(0, 2) % 12 || 12)) ? v : ''),
    on = (v) => (v && (said.has(+v.slice(8)) || /\b(today|yesterday|ago)\b/i.test(text)) ? v : '')
  const out = { ...f }
  for (const k of ['breed', 'color', 'notes']) if (f[k] && !near(f[k])) out[k] = ''
  if (
    f.age &&
    !(f.age.match(/\d+/g) || []).every((n) => said.has(+n)) &&
    !/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|year|month|week)\b/i.test(text)
  )
    out.age = ''
  out.records = (f.records || [])
    .filter((r) => near(r.title))
    .map((r) => (r.category === 'Vaccination' ? { ...r, date: on(r.date), follow: on(r.follow) } : r))
  if (f.care) {
    const c = f.care,
      care = {}
    const meals = (c.meals || [])
      .map((m) => ({ ...m, time: at(m.time), detail: near(m.detail) ? m.detail : '' }))
      .filter((m) => m.time || m.detail)
    const medicine = (c.medicine || []).filter((m) => near(m.label)).map((m) => ({ ...m, time: at(m.time) })),
      walks = /\bwalk/i.test(text) ? (c.walks || []).filter((w) => at(w.time)) : []
    if (meals.length) care.meals = meals
    if (medicine.length) care.medicine = medicine
    if (walks.length) care.walks = walks
    if (c.cleaning && (cleanWord.test(text) || places.some((p) => t.includes(' ' + p)))) {
      const cleaning = {
        ...c.cleaning,
        every: /\b(every|each|daily|days?|week\w*|month\w*|fortnight\w*|once|twice)\b/i.test(text)
          ? c.cleaning.every
          : 0,
        last: on(c.cleaning.last),
      }
      if (cleaning.every || cleaning.last) care.cleaning = cleaning
    }
    delete out.care
    if (Object.keys(care).length) out.care = care
  }
  return out
}
// Reads the person's own words again without any other animal in view, then fills the gaps.
async function readAgain(env, f, text, today) {
  const { read, ...known } = { records: [], ...f },
    more = await think(env, intakeRules, '<text>\n' + text + '\n</text>', intakeSchema)
  if (!more) return known
  const x = cleanIntake(more, today, text),
    out = { ...known }
  for (const k of ['breed', 'age', 'color', 'notes', 'reason', 'arrived', 'care']) if (x[k]) out[k] = x[k]
  if (x.species && known.species === 'Other') out.species = x.species
  if (x.sex && known.sex === 'Unknown') out.sex = x.sex
  out.records = [
    ...x.records,
    ...(known.records || []).filter(
      (r) =>
        !x.records.some((y) => y.category === r.category && y.title.toLowerCase() === r.title.toLowerCase())
    ),
  ]
  return out
}
const kindOf = (x) =>
  x && {
    ...x,
    type: x.species === 'Other' && clip(x.breed, 60) ? clip(x.breed, 60) : x.species,
    breed: x.species === 'Other' ? '' : clip(x.breed, 60),
    color: clip(x.color, 40),
  }
// A shelter animal without a name is called by its description instead.
const nameless = (d, x) =>
  d.info.centre && species.includes(x?.species) && (x.species !== 'Other' || !!clip(x.breed, 60))
    ? Records.describe(kindOf(x))
    : ''
const byLooks = (d, f) => ({ ...f, name: nameless(d, f) || f.name })
function draftFields(x, name, today, text, unnamed = false) {
  const { care, vaccines } = cleanCare(x, today)
  const f = {
    name,
    ...(unnamed ? { unnamed } : {}),
    ...(care ? { care } : {}),
    species: species.includes(x.species) ? x.species : 'Other',
    sex: ['Female', 'Male'].includes(x.sex) ? x.sex : 'Unknown',
    notes: clip(x.notes, 1000),
  }
  for (const k of ['breed', 'age', 'color']) f[k] = clip(x[k], 120)
  f.breed = tidy(f.breed)
  const allergies = clip(x.allergies, 200)
  return ground(
    {
      ...f,
      records: [
        ...(allergies && !/^(none|no|unknown)\b/i.test(allergies)
          ? [{ category: 'Allergy', title: tidy(allergies), date: '', clinic: '', details: '', follow: '' }]
          : []),
        ...vaccinesFrom(vaccines, text, today),
      ],
    },
    text
  )
}
const spokenName = (f) => (f.unnamed ? 'the ' + f.name[0].toLowerCase() + f.name.slice(1) : f.name)
function askRequest(d, x, question, told0 = question) {
  const q = question.trim(),
    told = tells.exec(q)?.[1]
  const kinds = ['add_animal', 'send_message', 'log_care', 'plan_care', 'record_health'],
    kind = told
      ? 'send_message'
      : kinds.includes(x?.request)
        ? x.request
        : addsPet.test(q)
          ? 'add_animal'
          : ''
  if (!kind) return null
  if (kind === 'send_message') {
    const post = tidy(clip(x?.message_text, 300) || clip(told, 300))
    // Their own words unchanged are an update to record, so an unsent one is still remembered.
    if (!told && post && spokenOf(post) === spokenOf(q))
      return { text: 'Tap “Send to Chat” and I’ll do that there, where everyone can see it.', chat: true }
    return post
      ? { text: 'Ready to send: “' + post + '”', chat: true, post }
      : { text: 'What should the message say?' }
  }
  if (kind !== 'add_animal')
    return { text: 'Tap “Send to Chat” and I’ll do that there, where everyone can see it.', chat: true }
  if (d.info.sitter) return { text: 'Only the owner can add a pet here.' }
  if (d.limited)
    return {
      text: 'Tap “Send to Chat” and I’ll draft it there for ' + ownerOf(d) + ' to approve.',
      chat: true,
    }
  const say = [],
    drafts = [],
    said = petName(/\b(?:called|named?)\s+(?:is\s+)?([\p{L}'’-]+)/iu.exec(q)?.[1])
  let found = listOf(x?.new_animals)
    .slice(0, 3)
    .map((v) => [petName(v.name) || nameless(d, v), v])
    .filter(([name]) => name)
  if (!found.length && said) found = [[said, null]]
  // "Add a dog" is enough in a shelter. The description becomes its label.
  const kind0 =
    d.info.centre &&
    !found.length &&
    (species.find((k) => k !== 'Other' && new RegExp('\\b' + k + 's?\\b', 'i').test(q)) ||
      (/\bpup(?:py|s)?\b/i.test(q) ? 'Dog' : /\bkitten\b/i.test(q) ? 'Cat' : ''))
  if (kind0)
    return {
      text:
        'I drafted a profile for the new ' + kind0.toLowerCase() + '. Nothing is saved until you review it.',
      drafts: [{ name: kind0, species: kind0, sex: 'Unknown', unnamed: true, read: true }],
    }
  if (!found.length && d.info.centre)
    return {
      text: 'What kind of animal is it? Write it all in one message, with the colour, breed and sex you know. A name is optional.',
    }
  if (!found.length)
    return {
      text: 'What is the name? Write it all in one message, with the kind of animal, age and any allergies you know.',
    }
  for (const [name, v] of found) {
    const same = (y) => y.name.toLowerCase() === name.toLowerCase(),
      unnamed = !!v && !petName(v.name)
    if (unnamed) drafts.push(byLooks(d, { ...draftFields(v, name, d.day, told0, true), read: true }))
    else if (d.animals.some(same)) say.push(name + ' already has a profile.')
    else if ((d.proposals || []).some((p) => p.open && p.kind === 'animal' && same(p.fields)))
      say.push('A draft profile for ' + name + ' is already waiting for your review in Chat.')
    else if (!drafts.some(same))
      drafts.push({
        ...(v ? draftFields(v, name, d.day, told0) : { name, species: 'Other', sex: 'Unknown' }),
        read: true,
      })
  }
  if (drafts.length)
    say.unshift(
      'I drafted ' +
        (drafts.length > 1 ? 'profiles' : 'a profile') +
        ' for ' +
        names(drafts.map(spokenName)) +
        '. Nothing is saved until you review it.'
    )
  return { text: say.join('\n'), drafts }
}

export {
  askRequest,
  askUrgent,
  askVet,
  asksDose,
  byLooks,
  cleanCare,
  draftFields,
  drug,
  nameless,
  overdose,
  petName,
  petWords,
  readAgain,
  spokenName,
  tookTooMuch,
}
