// Turns what Kiko understood into records, after checking each part.
import { asksWork } from '../handover.js'
import {
  clip,
  clock,
  date,
  foreignMedicine,
  healthKinds,
  hour,
  listOf,
  lookup,
  meal,
  medication,
  names,
  ownerOf,
  species,
  spoken,
  tidy,
  uuid,
} from '../helpers.js'
import { careCheck, cleanWord, isAsk, pendingList, places, safeAnswer, spokenOf } from './answers.js'
import { vaccinesFrom } from './vaccines.js'
import { asksDose, byLooks, cleanCare, draftFields, nameless, petName, spokenName } from './requests.js'
import { noteCleaning, stamp } from '../workspace.js'
import { Records } from '../../shared/records.js'

// "I fed the female cat" with two of them needs a question, not a guess.
function whichOne(d, a, text) {
  if (!a.unnamed) return ''
  const t = spokenOf(text),
    kind = (a.type || '').toLowerCase()
  if ((a.name !== a.base && t.includes(spokenOf(a.name))) || (a.tag && t.includes(spokenOf(a.tag)))) return ''
  if (/\b(all|both|every|each|everyone)\b/i.test(text) || t.includes(' ' + kind + 's ')) return ''
  if (
    new RegExp('(?:\\b(?:number|no|' + kind + '|cat|dog|male|female)\\.? |#)' + a.number + '\\b', 'i').test(
      text
    )
  )
    return ''
  const score = (b) =>
    [b.color, b.breed, b.sex, b.type]
      .flatMap((v) =>
        spokenOf(v || '')
          .trim()
          .split(' ')
      )
      .filter((w) => w && w !== 'unknown' && t.includes(' ' + w + ' ')).length
  const rivals = d.animals.filter(
    (b) => b.unnamed && !b.archived && b.id !== a.id && b.type === a.type && score(b) >= score(a)
  )
  return rivals.length
    ? 'Which one do you mean: ' +
        [a, ...rivals]
          .map((b) => b.name + (b.tag ? ' (' + b.tag + ')' : ''))
          .sort()
          .slice(0, 5)
          .join(' or ') +
        '?'
    : ''
}
// Applies the model's suggestions to the records. Returns what Kiko may say.
// An allergy must never be missed, so the app also looks for one itself.
// It becomes a draft for a person to approve, like every other health detail.
function toldAllergies(d, text, known = []) {
  const out = []
  for (const part of text.match(/[^.!?\n;]+[.!?]?/g) || []) {
    const m = /\ballerg(?:ic|y)\s+to\s+([^.!?;\n]+)/i.exec(part)
    if (
      !m ||
      /\?$/.test(part) ||
      /\b(not|isn['’]?t|aren['’]?t|never|no longer|if|whether)\b/i.test(part.slice(0, m.index))
    )
      continue
    const who = d.animals.filter(
      (a) => !a.archived && spokenOf(part.slice(0, m.index)).includes(spokenOf(a.name))
    )
    const what = m[1]
      .split(
        /\s+(?:and|but|so|because|which|then)\s+(?=(?:she|he|it|they|i|we|please|don['’]?t|do|her|his|the)\b)|,\s*(?=(?:so|but|please|and)\b)/i
      )[0]
      .replace(/^(?:the|any|some)\s+/i, '')
      .trim()
    if (who.length !== 1 || !what || known.includes(who[0])) continue
    const has = (t) => spokenOf(t).includes(spokenOf(what))
    if (
      [
        ...d.medical.filter((r) => r.animal === who[0].id && r.category === 'Allergy').map((r) => r.title),
        ...(d.proposals || [])
          .filter((p) => p.open && p.kind === 'record' && p.animal === who[0].id)
          .map((p) => p.fields.title),
      ].some(has)
    )
      continue
    out.push({ animalId: who[0].id, category: 'Allergy', title: what.slice(0, 100), details: '' })
  }
  return out
}
// The model sometimes keeps a meal in the person's own language, or repeats the animal's name.
const mealWords = [
  [/\b(?:raat|shaam) ka khaa?na\b|(?:रात|शाम) का खाना/i, 'Dinner'],
  [/\bdopahar ka khaa?na\b|दोपहर का खाना/i, 'Lunch'],
  [/\bnaa?shta\b|नाश्ता|\bdesayuno\b/i, 'Breakfast'],
  [/\bkhaa?na\b|\bbhojan\b|खाना|भोजन|\bcomida\b/i, 'Meal'],
]
const namesMeal = (x) =>
  /\b(?:breakfast|lunch|dinner|supper)\b/i.test(x) || mealWords.slice(0, 3).some(([k]) => k.test(x))
const escaped = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
function jobOf(x, a) {
  const what = clip(x, 80),
    word = mealWords.find(([k]) => k.test(what.trim()))
  if (word) return word[1]
  if (!a) return what
  const short = what
    .trim()
    .replace(new RegExp('\\s+(?:for\\s+|of\\s+)?' + escaped(a.name) + "(?:[’']s)?(?=\\s|$)", 'iu'), '')
    .replace(new RegExp('^' + escaped(a.name) + "(?:[’']s)?\\s+", 'iu'), '')
    .replace(/\s+(?:with|for|of|to)$/i, '')
    .trim()
  return short || what
}
// "I did not feed Luna, that was a mistake" opens her meal again, so nobody thinks she has eaten.
// Only the person who logged it can take it back, and never medicine.
function takeBack(d, message, now) {
  const say = [],
    denied = new Set(),
    meals = /\b(?:breakfast|lunch|dinner|supper)\b/i.exec(message.text)?.[0] || ''
  let known = false
  for (const sentence of message.text.split(/(?<=[.!?\n;])/)) {
    if (/\?\s*$/.test(sentence)) continue
    // "I fed Bella but I did not feed Oliver" is about Oliver only.
    for (const part of sentence.split(
      /\s+but\s+|(?:,\s*(?:and\s+)?|\s+and\s+)(?=(?:[Ii]|[Ww]e|[Hh]e|[Ss]he|[Nn]obody|[Nn]o one|[Ff]ed|[Gg]ave|[Ww]alked|[Dd]id|[Dd]idn['’]?t|not|\p{Lu}\p{L}+ (?:did|didn|was|wasn|has|hasn|had|got|never))\b)/u
    )) {
      const own =
          /\b(?:I|we)\s+(?:actually\s+|really\s+)?(?:did\s?n['’]?t|did not|have\s?n['’]?t|have not|never)\s+(?:actually\s+|really\s+|yet\s+)?(feed|fed|walk|walked|give|gave|given)\b/i.exec(
            part
          ),
        other =
          /\b(?:nobody|no one)\s+(?:has\s+|actually\s+)*(fed|walked|gave|given)\b/i.exec(part) ||
          /\b(?:was\s?n['’]?t|was not|has\s?n['’]?t been|has not been|never got|never)\s+(?:actually\s+)?(fed|walked)\b/i.exec(
            part
          ) ||
          /\b(?:did\s?n['’]?t|did not|has\s?n['’]?t|has not|never)\s+(?:actually\s+)?(have|had|get|got|gotten)\b/i.exec(
            part
          ),
        bare = meals && /^\s*not\b/i.test(part),
        verb = own?.[1] || other?.[1] || (bare ? 'fed' : '')
      if (
        !verb ||
        medication(part) ||
        foreignMedicine(part) ||
        /\b(?:yesterday|twice|again|already|treats?|snacks?|water|only|much|more|extra|because|if|ate|eaten|sure|think)\b/i.test(
          part
        )
      )
        continue
      const walk = /^walk/i.test(verb) || /\bwalk\b/i.test(part),
        kind = meal(part) || (bare && meal(meals)) || '',
        others = d.caregivers.some(
          (c) => c.id !== message.author && spokenOf(message.text).includes(spokenOf(c.name.split(' ')[0]))
        )
      if (/^(?:g|h)/i.test(verb) && !kind && !walk) continue
      for (const a of d.animals.filter((a) => !a.archived && spokenOf(part).includes(spokenOf(a.name)))) {
        const does = walk ? 'walk ' : 'feed ',
          done = d.tasks.filter(
            (t) =>
              t.day === d.day &&
              t.done &&
              t.animal === a.id &&
              !medication(t.label) &&
              (walk
                ? /\bwalk/i.test(t.label)
                : meal(t.label) && (!kind || kind === 'meal' || meal(t.label) === kind))
          )
        denied.add(a.id)
        const mine = done.filter((t) => lookup(d.messages, t.source)?.author === message.author)
        if (!done.length) continue
        known = true
        if (!mine.length) {
          const by = lookup(d.messages, done.at(-1).source)
          say.push(
            a.name +
              '’s ' +
              done.at(-1).label.toLowerCase() +
              ' is logged by ' +
              by.by +
              ' at ' +
              spoken(by.time) +
              ', so I left it as done. Check with ' +
              by.by +
              '.'
          )
        } else if (mine.length > 1 || others)
          say.push(
            'You logged ' +
              names(mine.map((t) => t.label.toLowerCase())) +
              ' for ' +
              a.name +
              ', and it is still marked as done. ' +
              (mine.length > 1
                ? 'Which one did not happen?'
                : 'If nobody did it, write “I did not ' + does + a.name + '”.')
          )
        else {
          Object.assign(mine[0], { done: false, source: null, updatedAt: now })
          say.push(
            a.name + '’s ' + mine[0].label.toLowerCase() + ' is open again in Planner. It is not done.'
          )
        }
      }
    }
  }
  return { say: known ? say : null, denied }
}
// "Max ate chocolate" when nobody is called Max must not become an alert for another animal.
function stranger(d, text) {
  const known = [...d.animals, ...d.caregivers].map((x) => spokenOf(x.name)).join('')
  for (const m of text.matchAll(
    /(?:^|[.!?\n]\s*|\band\s+)(\p{Lu}\p{Ll}+)\s+(?:just\s+)?(?:ate|is|was|has|had|threw|looks|seems|vomited|keeps|swallowed|drank|fell|got|won['’]?t|can['’]?t|refuse[sd])\b/gu
  )) {
    const word = m[1]
    if (
      !known.includes(spokenOf(word)) &&
      !/^(?:he|she|it|they|this|that|there|here|someone|somebody|everyone|everybody|one|who|what|which|when|where|how|why|my|our|the|a|an|all|both|nobody|puppy|kitten|doggy|kitty|mom|dad|dinner|breakfast|lunch|food|medicine|water|kiko)$/i.test(
        word
      ) &&
      !species.some((k) => k.toLowerCase() === word.toLowerCase())
    )
      return word
  }
  return ''
}
// "Remind Olivia to brush Luna at 7pm" is always planned, even if the model says it cannot.
function toldPlans(d, text) {
  const out = []
  for (const s of text.match(/[^.!?;\n]+[.!?]*/g) || []) {
    const m =
      /^\s*(?:(?:hey|hi|kiko|please|can you|could you)[\s,]+)*(?:remind|ask|tell)\s+(.+?)\s+to\s+([a-z]+)\s+(.+?)\s+(?:today\s+)?at\s+(\d{1,2})(?::(\d\d))?\s*(am|pm)\b\s*(?:today|tonight|please)?\s*[.!?]*\s*$/i.exec(
        s
      )
    if (!m || later.test(s) || before.test(s)) continue
    const same = (x, y) => spokenOf(x) === spokenOf(y),
      person = d.caregivers.filter(
        (c) => !c.inactive && (same(c.name, m[1]) || same(c.name.split(' ')[0], m[1]))
      ),
      pets = d.animals.filter((a) => !a.archived && same(a.name, m[3]))
    if (person.length !== 1 || pets.length !== 1 || +m[4] < 1 || +m[4] > 12) continue
    const h = (+m[4] % 12) + (/pm/i.test(m[6]) ? 12 : 0)
    out.push({
      animalId: pets[0].id,
      what: tidy(m[2].toLowerCase()),
      time: String(h).padStart(2, '0') + ':' + (m[5] || '00'),
    })
  }
  return out
}
// The model sometimes reports only the medicine in "Fed Bella lunch and did not give Luna her
// medicine". A meal stated this plainly is always logged.
function toldMeals(d, text) {
  const out = [],
    live = d.animals.filter((a) => !a.archived)
  for (const s of text.match(/[^.!?;\n]+[.!?]*/g) || []) {
    if (s.includes('?') || before.test(s) || later.test(s)) continue
    for (const m of s.matchAll(
      /(?:^|,|\band|\bthen)\s*(?:(?:i|we)(?:['’]ve|\s+have)?\s+)?(?:(?:just|already|also|then)\s+)*(?:fed|gave)\s+((?:(?!\b(?:breakfast|lunch|dinner|supper)\b).)*?)\s+(?:(?:her|his|their|its|a|the)\s+)?(breakfast|lunch|dinner|supper)\b/gi
    )) {
      let rest = spokenOf(m[1])
      const who = []
      for (const a of [...live].sort((x, y) => y.name.length - x.name.length)) {
        const name = spokenOf(a.name)
        if (!rest.includes(name)) continue
        rest = rest.replace(name, ' ')
        who.push(a)
      }
      // Only names may stand there. Anything else is left to the model.
      if (!who.length || /\S/.test(rest.replace(/\b(?:and|both)\b/g, ''))) continue
      const what = /supper/i.test(m[2]) ? 'Dinner' : tidy(m[2].toLowerCase())
      const at = (a) => spokenOf(m[1]).indexOf(spokenOf(a.name))
      for (const a of who.sort((x, y) => at(x) - at(y))) out.push({ animalId: a.id, what })
    }
  }
  return out
}
// The part of a message that is about one animal and one job.
function partAbout(text, a, what) {
  const words = spokenOf(what)
    .split(' ')
    .filter((w) => w.length > 2)
    .map((w) => w.slice(0, 4))
  let best = { part: '', whole: '', score: 0 }
  for (const whole of text.split(/[.!?;\n।]+/))
    for (const part of whole.split(/,|\s(?:and|then|but)\s/i)) {
      const t = spokenOf(part),
        score = 2 * words.some((w) => t.includes(' ' + w)) + t.includes(spokenOf(a.name))
      if (score > best.score) best = { part, whole, score }
    }
  return best
}
const later =
  /\b(?:tomorrow|day after|next (?:week|month|time)|(?:on|next) (?:mon|tues|wednes|thurs|fri|satur|sun)day|in \d+ days|mañana)\b/i
const before = /\b(?:yesterday|last (?:night|week|month)|\d+ days ago|the other day|ayer)\b/i
// The app has no one-time tasks for another day, so such a plan must not land on today.
function forLater(text, a, what) {
  const { part, whole } = partAbout(text, a, what)
  if (/\b(?:today|tonight|now)\b/i.test(part)) return false
  return later.test(part) || later.test(whole.trim().split(/\s+/).slice(0, 4).join(' '))
}
// "Remind James to brush Bella" gives the task to James, even if the model leaves him out.
function askedOf(d, text, a, what) {
  const { part, whole } = partAbout(text, a, what)
  for (const x of [part, whole]) {
    const found = d.caregivers.filter(
      (c) =>
        !c.inactive &&
        [c.name, c.name.split(' ')[0]].some((n) =>
          new RegExp(
            '\\b(?:remind|ask|tell|assign|have|get|let)\\s+(?:it\\s+)?(?:to\\s+)?' +
              escaped(n) +
              '(?![\\p{L}\\d])|(?:^|[^\\p{L}\\d])' +
              escaped(n) +
              '\\s+(?:will|should|can|must|needs? to|has to)\\b',
            'iu'
          ).test(x)
        )
    )
    if (found.length === 1) return found[0]
    if (found.length) return null
  }
  return null
}
const sick =
  /\b(?:limp\w*|vomit\w*|threw up|throwing up|bleed\w*|sneez\w*|cough\w*|swallowed|chocolate|seizure|collapsed?|not eating|swollen|injured|hurt|poison\w*)\b/i
const danger = /\b(?:chocolate|poison\w*|seizure|collapsed?|swallowed|bleed\w*)\b/i
// The one animal a message names when it says nothing else, such as "Luna" or "I mean Luna".
function onlyName(d, text) {
  const pets = d.animals.filter((a) => !a.archived && spokenOf(text).includes(spokenOf(a.name)))
  if (pets.length !== 1) return null
  const rest = spokenOf(text)
    .replace(spokenOf(pets[0].name), ' ')
    .replace(/\b(?:it|s|is|was|i|mean|meant|about|the|sorry|for|cat|dog)\b/g, '')
  return /\S/.test(rest) ? null : pets[0]
}
// "She is limping" – "Which animal is this about?" – "Luna" must still raise the alert.
// "She is limping" – "Luna", sent before Kiko has answered, is one report about Luna.
function namedNow(d, message) {
  const at = d.messages.findIndex((m) => m.id === message.id),
    sign = (m) => (isAsk(m.text) ? '' : sick.exec(m.text)?.[0]),
    concern = (told, a) => ({
      animalId: a.id,
      what: /^chocolate$/i.test(sign(told)) ? 'Ate chocolate' : sign(told),
      urgent: danger.test(told.text),
      named: true,
    })
  // A report that names nobody, followed by a name from the same person.
  const pair = (told, name) =>
    told?.author &&
    name?.author === told.author &&
    told.day === d.day &&
    name.day === d.day &&
    sign(told) &&
    !d.animals.some((a) => !a.archived && spokenOf(told.text).includes(spokenOf(a.name))) &&
    onlyName(d, name.text)
  const next = pair(message, d.messages[at + 1])
  if (next) return { concerns: [concern(message, next)] }
  const before = pair(d.messages[at - 1], message)
  if (before)
    return {
      concerns: d.concerns?.some((c) => c.message === d.messages[at - 1].id && c.animal === before.id)
        ? []
        : [concern(d.messages[at - 1], before)],
    }
  const asked = d.messages[at - 1],
    told = d.messages[at - 2],
    pet = onlyName(d, message.text)
  if (!told?.author || told.day !== d.day || asked?.author || !/\?\s*$/.test(asked.text)) return null
  if (!/which (?:animal|pet|one|cat|dog)|who (?:is|do)/i.test(asked.text) || !pet || !sign(told)) return null
  return { concerns: [concern(told, pet)] }
}
function applyKiko(d, plan, ids, message, who, zone, now, records = '') {
  const say = [],
    animalOf = (x) => {
      const a = lookup(d.animals, x?.animalId || ids.get(x?.animal))
      return a && !a.archived ? a : null
    }
  const todays = () => d.tasks.filter((t) => t.day === d.day && !t.cancelled)
  const time = hour(message.time) || Records.local(zone, now).slice(11, 16)
  const finished = new Map(),
    repeated = new Map(),
    skipped = new Set()
  let medicine = false,
    anotherDay = false
  const { say: undone, denied } = takeBack(d, message, now),
    unknown = stranger(d, message.text)
  if (undone) {
    say.push(...undone)
    plan = { ...plan, lists_pending: false, check: 'none', answer: '' }
  }
  // An animal the person says was not cared for is never logged from the same message.
  if (denied.size) plan = { ...plan, done: listOf(plan.done).filter((x) => !denied.has(animalOf(x)?.id)) }
  if (!/\?\s*$/.test(clip(plan.answer, 600))) {
    const has = listOf(plan.done).filter((x) => meal(jobOf(x.what)))
    plan = {
      ...plan,
      done: [
        ...listOf(plan.done),
        ...toldMeals(d, message.text).filter(
          (x) => !denied.has(x.animalId) && !has.some((y) => animalOf(y)?.id === x.animalId)
        ),
      ],
    }
  }
  const about = namedNow(d, message)
  if (about) plan = { ...plan, concerns: about.concerns, answer: '' }
  if (!listOf(plan.plan).some(animalOf) && !d.info.sitter) {
    const told = toldPlans(d, message.text)
    if (told.length) plan = { ...plan, plan: told, answer: '' }
  }
  if (foreignMedicine(message.text) && !message.text.includes('?') && !listOf(plan.medicine).some(animalOf))
    medicine = true
  const note = (map, key, name) => map.set(key, [...(map.get(key) || []), name])
  for (const x of listOf(plan.done).slice(0, 60)) {
    const a = animalOf(x),
      what = jobOf(x.what, a)
    if (!a || !what) continue
    if (medication(what)) {
      medicine = true
      continue
    }
    const unclear = whichOne(d, a, message.text)
    if (unclear) {
      skipped.add(unclear)
      continue
    }
    if (before.test(partAbout(message.text, a, what).part)) {
      say.push('That was before today, so ' + what.toLowerCase() + ' for ' + a.name + ' is not logged today.')
      continue
    }
    const mine = todays().filter((t) => t.animal === a.id),
      kind = meal(what)
    const meals = mine.filter((t) => meal(t.label) && !t.exception)
    let t = mine.find((t) => t.id === ids.get(x.task))
    if (t && kind && meal(t.label) && kind !== 'meal' && meal(t.label) !== 'meal' && kind !== meal(t.label))
      t = null
    t ??=
      mine.find((t) => t.label.toLowerCase() === what.toLowerCase() && !t.done) ||
      mine.find((t) => t.label.toLowerCase() === what.toLowerCase())
    if (!t && kind && kind !== 'meal') t = meals.find((t) => meal(t.label) === kind)
    if (!t && kind === 'meal') {
      const open = meals.filter((t) => !t.done),
        mins = (x) => +x.slice(0, 2) * 60 + +x.slice(3),
        due = open.filter((t) => mins(t.time) - mins(time) <= 60)
      if (open.length === 1) t = open[0]
      // At noon, with breakfast still open and dinner hours away, "fed" means breakfast.
      else if (due.length === 1) t = due[0]
      else if (open.length > 1) {
        skipped.add('Which meal did ' + a.name + ' have?')
        continue
      }
      // Every planned meal is done, so another "fed" is a possible repeat, not a new meal.
      else t = meals.filter((t) => t.done).at(-1)
    }
    // "I fed Bella" at noon, after her breakfast, is a possible repeat. It never fills a dinner
    // that is still hours away. "I fed Bella dinner" does.
    if (t && !t.done && meal(t.label) && !namesMeal(message.text)) {
      const mins = (x) => +x.slice(0, 2) * 60 + +x.slice(3),
        had = meals.filter((t) => t.done).at(-1)
      if (had && mins(t.time) - mins(time) > 120) t = had
    }
    if (!t && /\bwalk/i.test(what)) {
      const gap = (t) =>
        Math.abs(+t.time.slice(0, 2) * 60 + +t.time.slice(3) - (+time.slice(0, 2) * 60 + +time.slice(3)))
      t = mine.filter((t) => /\bwalk/i.test(t.label) && !t.done).sort((p, r) => gap(p) - gap(r))[0]
    }
    const chores =
      cleanWord.test(what) || /\b(litter|tank|cage|enclosure|kennel|hutch|stable)\b/i.test(what)
        ? d.routines.filter((r) => r.animal === a.id && r.kind === 'cleaning' && !r.stopped)
        : []
    const chore =
      chores.find((r) => r.label.toLowerCase() === what.toLowerCase()) ||
      (chores.length === 1
        ? chores[0]
        : chores.find((r) =>
            places.some(
              (p) =>
                r.label.toLowerCase().includes(p) && (what + ' ' + message.text).toLowerCase().includes(p)
            )
          ))
    if (!t && chore) t = mine.find((t) => t.routine === chore.id)
    if (t && medication(t.label)) {
      medicine = true
      continue
    }
    if (t?.done) {
      const by = lookup(d.messages, t.source)
      if (by?.id !== message.id)
        note(repeated, t.label + '|' + (by?.by || '') + '|' + (by?.time || ''), a.name)
      continue
    }
    if (!t) {
      if (d.info.sitter || d.tasks.length > 1500) continue
      t = {
        id: uuid(),
        animal: a.id,
        owner: message.author,
        label: chore ? chore.label : tidy(what),
        time,
        done: false,
        cancelled: false,
        source: null,
        exception: '',
        ...(chore ? { routine: chore.id } : {}),
      }
      stamp('tasks', t, zone, d.day, now)
      d.tasks.push(t)
    }
    Object.assign(t, { done: true, source: message.id, updatedAt: now })
    noteCleaning(d, t, now)
    if (t.blockA && [0, 1].includes(d.block)) d.block = 2
    note(finished, t.label, a.name)
  }
  for (const [label, who] of finished) say.push('✓ ' + label + ' logged for ' + names(who) + '.')
  for (const [key, who] of repeated) {
    const [label, by, at] = key.split('|')
    say.push(
      names(who) +
        ' already had ' +
        label.toLowerCase() +
        ' logged' +
        (by ? ' by ' + by + ' at ' + spoken(at) : '') +
        '. ' +
        (meal(label) ? 'Check before feeding again.' : 'Nothing was added twice.')
    )
  }
  if (!d.info.sitter)
    for (const x of listOf(plan.plan).slice(0, 20)) {
      const a = animalOf(x),
        what = jobOf(x.what, a)
      if (!a || !what) continue
      if (medication(what)) {
        say.push(
          'Please plan ' +
            a.name +
            '’s medicine yourself in Planner, or on the medicine card for every day, from the vet’s instructions.'
        )
        continue
      }
      const unclear = whichOne(d, a, message.text)
      if (unclear) {
        skipped.add(unclear)
        continue
      }
      if (forLater(message.text, a, what)) {
        anotherDay = true
        say.push(
          'I can only plan one-time care for today, so ' +
            what.toLowerCase() +
            ' for ' +
            a.name +
            ' is not planned. Please add it on that day.'
        )
        continue
      }
      if (!clock(x.time)) {
        skipped.add('What time should I plan ' + what.toLowerCase() + ' for ' + a.name + '?')
        continue
      }
      const kind = meal(what)
      if (
        todays().some(
          (t) =>
            t.animal === a.id &&
            ((t.label.toLowerCase() === what.toLowerCase() && !t.done) ||
              (kind &&
                !t.exception &&
                meal(t.label) &&
                (kind === meal(t.label) || kind === 'meal' || meal(t.label) === 'meal')))
        )
      ) {
        say.push(a.name + ' already has ' + what.toLowerCase() + ' in today’s plan.')
        continue
      }
      const chosen = askedOf(d, message.text, a, what) || lookup(d.caregivers, ids.get(x.caregiver))
      const t = {
        id: uuid(),
        animal: a.id,
        owner: chosen && !chosen.inactive ? chosen.id : message.author,
        label: tidy(what),
        time: x.time,
        done: false,
        cancelled: false,
        source: null,
        exception: '',
      }
      stamp('tasks', t, zone, d.day, now)
      d.tasks.push(t)
      say.push(
        'Planned: ' +
          t.label +
          ' for ' +
          a.name +
          ' at ' +
          spoken(t.time) +
          ', ' +
          lookup(d.caregivers, t.owner).name +
          '.'
      )
    }
  d.concerns ??= []
  const lately = d.messages
    .slice(0, d.messages.findIndex((m) => m.id === message.id) + 1)
    .filter((m) => m.author && m.day === d.day)
    .slice(-3)
    .map((m) => spokenOf(m.text))
    .join('')
  for (const x of listOf(plan.concerns).slice(0, 6)) {
    const a = animalOf(x),
      what = tidy(clip(x.what, 100))
    if (!a || !what) continue
    if (unknown && !spokenOf(message.text).includes(spokenOf(a.name))) {
      if (x.urgent === true) say.push('This can be urgent. Call a vet now.')
      continue
    }
    // "She is limping" with several animals: ask, unless the messages just before name one.
    if (
      /^\W*(?:s?he|it|they)\b/i.test(message.text) &&
      d.animals.filter((a) => !a.archived).length > 1 &&
      !x.named &&
      !lately.includes(spokenOf(a.name))
    ) {
      if (x.urgent === true) say.push('This can be urgent. Call a vet now.')
      skipped.add('Which animal is this about?')
      continue
    }
    if (d.concerns.some((c) => c.open && c.animal === a.id && c.what.toLowerCase() === what.toLowerCase())) {
      say.push('This is already an open alert for ' + a.name + '.')
      continue
    }
    // A sick animal always gets the alert. The question comes on top of it.
    if (whichOne(d, a, message.text)) skipped.add(whichOne(d, a, message.text))
    d.concerns.push({
      id: uuid(),
      animal: a.id,
      message: message.id,
      what,
      urgent: x.urgent === true,
      open: true,
      createdAt: now,
    })
    say.push(
      '⚠ Alert raised for ' +
        a.name +
        ': ' +
        what +
        '. ' +
        (x.urgent === true
          ? 'This can be urgent. Call a vet now.'
          : 'Keep watching, and call your vet if it continues or gets worse.')
    )
  }
  if (unknown && sick.test(message.text) && !isAsk(message.text) && !listOf(plan.new_animals).length) {
    const alarm = 'This can be urgent. Call a vet now.'
    if (danger.test(message.text) && !say.includes(alarm)) say.push(alarm)
    skipped.add('Nobody here is called ' + unknown + '. Which animal is this about?')
  }
  // Chat cannot record that an animal left, so say where to do it.
  if (
    /\b(?:was|is|been|got|gets) (?:adopted|re-?homed)\b/i.test(message.text) &&
    !message.text.includes('?')
  ) {
    const gone = d.animals.filter((a) => !a.archived && spokenOf(message.text).includes(spokenOf(a.name)))
    if (gone.length === 1)
      say.push(
        d.info.centre
          ? 'To record that ' + gone[0].name + ' left, open the profile and tap Has left.'
          : gone[0].name + '’s profile was not changed.'
      )
  }
  // Medicine is never marked as given here. It becomes a report for a person to check.
  const mentioned = [
    ...new Set(
      listOf(plan.medicine)
        .map(animalOf)
        .filter((a) => a && !whichOne(d, a, message.text))
    ),
  ]
  let report = d.reports.find((r) => r.message === message.id)
  // "Who gave Bella her tablet?", "Mark all medicine as given" and "Nobody gave Oliver his ear
  // drops" report no dose, so there is nothing to confirm.
  const noDose = medication(message.text) && !Records.doseNews(message.text),
    lines = say.length
  if (noDose && !report && !message.text.includes('?')) {
    const said = spokenOf(message.text),
      waiting = d.animals
        .filter((a) => !a.archived && said.includes(spokenOf(a.name)))
        .flatMap((a) =>
          todays()
            .filter((t) => t.animal === a.id && !t.done && medication(t.label))
            .map((t) => t.label + ' for ' + a.name + ': still waiting, from ' + spoken(t.time) + '.')
        )
    if (/\b(?:mark|confirm|set|log|record)\b/i.test(message.text))
      say.push('I never mark medicine as given. A person confirms it in Planner or Alerts.')
    else if (waiting.length) say.push(...waiting)
    else if (/\b(?:nobody|no one|not|\w+n['’]?t|never)\b/i.test(message.text) && !listOf(plan.plan).length)
      say.push('No medicine was marked as given.')
    if (say.length > lines) plan = { ...plan, answer: '' }
  }
  if (!report && !noDose && (mentioned.length || listOf(plan.medicine).some(animalOf) || medicine)) {
    message.medicine = true
    report = {
      id: uuid(),
      message: message.id,
      author: message.author,
      animal: mentioned.length === 1 ? mentioned[0].id : null,
      outcome: '',
      confirmation: null,
      followUp: null,
    }
    stamp('reports', report, zone, d.day, now)
    d.reports.push(report)
  }
  if (report && !report.outcome)
    say.push(
      'Medicine is not confirmed yet. ' +
        (!who.full
          ? tidy(ownerOf(d)) + ' needs to check it in Alerts.'
          : Records.reviewers(d.caregivers, who.joined, !!d.info.demo).some((c) => c.id !== message.author)
            ? 'Another caregiver needs to check it in Alerts.'
            : 'Check it in Alerts.')
    )
  d.proposals ??= []
  const draft = (kind, value) =>
    d.proposals.push({ id: uuid(), kind, message: '', open: true, createdAt: now, ...value })
  if (!d.info.sitter) {
    const drafted = []
    for (const x of listOf(plan.new_animals).slice(0, 8)) {
      const own = petName(x.name),
        name =
          own ||
          (/\b(new|add|arriv\w*|came|brought|found|rescued?|intake|admit\w*|register|surrender\w*)\b/i.test(
            message.text
          )
            ? nameless(d, x)
            : '')
      if (!own && name) {
        const f = byLooks(d, {
          ...(plan.readNew || draftFields(x, name, d.day, message.text, true)),
          name,
          unnamed: true,
        })
        draft('animal', { fields: f })
        drafted.push(spokenName(f))
        continue
      }
      if (!name && d.info.centre) continue
      if (!name) {
        say.push('What is the new ' + (d.info.centre ? 'animal' : 'pet') + '’s name?')
        continue
      }
      if (d.animals.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
        say.push(name + ' already has a profile.')
        continue
      }
      if (
        d.proposals.some(
          (p) => p.open && p.kind === 'animal' && p.fields.name.toLowerCase() === name.toLowerCase()
        )
      ) {
        say.push(
          'A draft profile for ' +
            name +
            ' is already waiting for ' +
            (who.full ? 'your review' : tidy(ownerOf(d)) + ' to approve') +
            '.'
        )
        continue
      }
      draft('animal', { fields: { ...(plan.readNew || draftFields(x, name, d.day, message.text)), name } })
      drafted.push(name)
    }
    if (drafted.length)
      say.push(
        'I drafted ' +
          (drafted.length > 1 ? 'profiles' : 'a profile') +
          ' for ' +
          names(drafted) +
          '. ' +
          (who.full ? 'Please review before saving.' : tidy(ownerOf(d)) + ' can approve it.')
      )
    const facts = listOf(plan.records).slice(0, 6)
    for (const x of [
      ...facts,
      ...toldAllergies(d, message.text, facts.filter((x) => x.category === 'Allergy').map(animalOf)),
    ]) {
      const a = x.animalId ? lookup(d.animals, x.animalId) : animalOf(x),
        title = tidy(clip(x.title, 200))
      if (!a || !title || !healthKinds.includes(x.category)) continue
      // Everyday care is not a medical record. A walk or a dose has its own place.
      if (
        /\b(walk\w*|breakfast|lunch|dinner|meals?|fed|feeding|clean\w*|play\w*)\b/i.test(title) ||
        (plan.backup &&
          (x.category === 'Other' ||
            (mentioned.includes(a) && !['Allergy', 'Condition', 'Vaccination'].includes(x.category))))
      )
        continue
      if (/\b(?:adopt\w*|re-?homed|transferred|released|fostered)\b/i.test(title)) continue
      const same = (v) => v.category === x.category && v.title.toLowerCase() === title.toLowerCase()
      if (d.medical.some((r) => r.animal === a.id && same(r))) {
        say.push(title + ' is already in ' + a.name + '’s medical history.')
        continue
      }
      if (d.proposals.some((p) => p.open && p.animal === a.id && p.kind === 'record' && same(p.fields)))
        continue
      draft('record', {
        animal: a.id,
        fields: { category: x.category, title, details: clip(x.details, 1000) },
      })
      say.push(
        who.full
          ? 'Save “' + title + '” to ' + a.name + '’s medical history?'
          : 'I drafted “' +
              title +
              '” for ' +
              a.name +
              '’s medical history. ' +
              tidy(ownerOf(d)) +
              ' can approve it.'
      )
    }
  }
  for (const q of skipped) say.push(q)
  // The backup sometimes repeats a statement in its own words, and can get a name wrong.
  const chatty =
    plan.backup &&
    !message.text.includes('?') &&
    !isAsk(message.text) &&
    !/\?\s*$/.test(clip(plan.answer, 600)) &&
    !asksDose(message.text)
  // The app writes what was logged. The model sometimes copies those lines from the chat.
  const own = clip(plan.answer, 600)
    .replace(/\s*✓[^\n✓⚠.!?]*[.!?]?|\s*⚠️? Alert raised for[^\n✓⚠.!?]*[.!?]?/g, '')
    .trim()
  const told = chatty
    ? ''
    : safeAnswer(own, message.text, records)
        .split(/(?<=[.!?])\s+/)
        .filter(
          (x, i, l) => !plan.backup || l.length < 2 || !plan.lists_pending || /\b(vet|medicine)\b/i.test(x)
        )
        .join(' ')
  const checked = undone ? '' : careCheck(d, plan, message.text, ids, zone, now, who),
    waiting = checked || pendingList(d, plan)
  if (waiting) say.push(waiting)
  // The app says what it saved, so the model may not claim it, repeat the list or add a second medicine notice.
  const answer = told
    .split(/(?<=[.!?])\s+/)
    .filter(
      (x) =>
        !/\bI(?:['’]ve| have)?\s+(?:just\s+)?(?:noted|recorded|logged|saved|updated|marked|added|removed|changed|scheduled)\b/i.test(
          x
        ) &&
        !(anotherDay && /\b(?:another day|one-time|tomorrow|care card|schedule|plan)\b/i.test(x)) &&
        !(waiting && !checked && /\b(?:still|waiting|pending|left|remaining)\b/i.test(x)) &&
        !(
          say.length &&
          !asksDose(message.text) &&
          /\badvise on medicine|\bbefore giving (?:anything|him|her|it|them)\b/i.test(x)
        )
    )
    .join(' ')
  if (
    answer &&
    (!checked || (!(asksWork(message.text) || plan.check === 'person') && /\bvet/i.test(answer))) &&
    (!skipped.size || asksDose(message.text))
  )
    say.push(answer)
  if (!say.length) return false
  const reply = {
    id: uuid(),
    author: null,
    by: 'Kiko',
    // The model sometimes repeats a line the app already wrote.
    text: [...new Set(say.join('\n').split('\n'))]
      .filter((x, i, l) => !x || !l.some((y, j) => j < i && y.includes(x)))
      .join('\n')
      .slice(0, 3000),
    time: Records.local(zone, now).slice(11, 16),
    importDay: '',
    evidence: '',
    distinction: '',
  }
  stamp('messages', reply, zone, d.day, now)
  d.messages.push(reply)
  for (const p of d.proposals) if (!p.message) p.message = reply.id
  d.proposals = d.proposals.filter((p) => p.open).slice(-30)
  message.kiko = true
  return true
}
function cleanIntake(x, today, text = '') {
  const out = {}
  for (const k of ['name', 'breed', 'age', 'color', 'reason']) out[k] = clip(x[k], 120)
  out.name = tidy(out.name)
  out.breed = tidy(out.breed)
  // "3-year-old" reads as "3 years" on a profile.
  out.age = out.age.replace(
    /^(\d+(?:\.\d+)?)[- ](year|month|week|day)s?[- ]old$/i,
    (_, n, unit) => n + ' ' + unit.toLowerCase() + (+n === 1 ? '' : 's')
  )
  out.species = species.includes(x.species) ? x.species : ''
  out.sex = ['Female', 'Male'].includes(x.sex) ? x.sex : ''
  out.days = /^\d{1,5}$/.test(String(x.days ?? '').trim()) ? String(x.days).trim() : ''
  out.arrived =
    date(x.arrived) && x.arrived <= today ? x.arrived : out.days ? Records.offsetDay(today, -out.days) : ''
  out.notes = clip(x.notes, 3000)
  out.records = listOf(x.records)
    .slice(0, 20)
    .map((r) => {
      const day = date(r.date) && r.date <= today ? r.date : ''
      return {
        category: healthKinds.includes(r.category) ? r.category : 'Other',
        title: tidy(clip(r.title, 200)),
        date: day,
        clinic: clip(r.clinic, 200),
        details: clip(r.details, 1400),
        follow: date(r.follow) && r.follow >= (day || today) ? r.follow : '',
      }
    })
    .filter((r) => r.title)
  // A vaccine can come back twice, once without its dates. Both are joined into one.
  const { care, vaccines } = cleanCare(x, today),
    shot = (r) => r.category === 'Vaccination'
  out.records = [
    ...out.records.filter((r) => !shot(r)),
    ...vaccinesFrom([...out.records.filter(shot), ...vaccines], text, today),
  ]
  if (care) out.care = care
  return out
}

export { applyKiko, cleanIntake }
