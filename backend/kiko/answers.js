// Answers the app writes itself from the records, so nothing is invented or left out.
import { whoDid } from '../handover.js'
import { clip, hour, lookup, meal, medication, names, species, spoken, tidy } from '../helpers.js'
import { askUrgent, askVet, asksDose, drug, overdose, petWords, tookTooMuch } from './requests.js'
import { Records } from '../../shared/records.js'

// "How much?" straight after a medicine question is still a medicine question.
const doseFollowUp = (before, q) =>
  asksDose(before) &&
  !medStatus(q) &&
  (medication(q) ||
    drug.test(q) ||
    /\b(how (much|many)|what (amount|quantity)|mg|ml|half|double|give (him|her|it|them))\b/i.test(q))
// An amount may be repeated only if it is already in the saved records.
function safeAnswer(answer, question, records) {
  // The short codes the model works with mean nothing to a person.
  answer = answer.replace(/\s*\([ACT]\d+\)/g, '')
  if (tookTooMuch(question)) return askUrgent
  const flat = (x) => x.toLowerCase().replace(/[\s,]/g, '')
  const amounts =
    answer.match(/\d[\d.,/]*\s?(?:mg|ml|mcg|µg|cc|iu|units?|drops?|tablets?|pills?|capsules?)(?![a-z])/gi) ||
    []
  if (amounts.some((a) => !flat(records).includes(flat(a)))) return askVet
  if (
    asksDose(question) &&
    (!/\bvet/i.test(answer) ||
      /\b(half|quarter|one|two|three|a|once|twice)\b[^.]{0,20}\b(tablets?|pills?|capsules?|doses?|drops?|spoons?|teaspoons?|daily|a day)\b/i.test(
        answer
      ))
  )
    return askVet
  return answer
}

// Lists of waiting care come from the records, never from the model, so no animal is left out.
function pendingList(d, x) {
  if (x?.lists_pending !== true) return ''
  const what = clip(x.pending_what, 80).toLowerCase(),
    kind = meal(what),
    only = species.includes(x.pending_species) ? x.pending_species : ''
  const today = d.tasks.filter((t) => t.day === d.day && !t.cancelled),
    animal = (t) => lookup(d.animals, t.animal)
  const fits = (t) => {
    const a = animal(t)
    return (
      a &&
      !a.archived &&
      (!only || a.type === only) &&
      (!what ||
        (kind
          ? !!meal(t.label) && (kind === 'meal' || meal(t.label) === kind || meal(t.label) === 'meal')
          : t.label.toLowerCase().includes(what) || what.includes(t.label.toLowerCase())))
    )
  }
  const all = today.filter(fits)
  if (what && !all.length && !kind) return pendingList(d, { ...x, pending_what: '' })
  const open = all.filter((t) => !t.done),
    topic = kind && kind !== 'meal' ? kind : kind ? 'meal' : 'task'
  if (!all.length) return 'No ' + topic + ' is planned today' + (only ? ' for that species' : '') + '.'
  if (!open.length) {
    const last = [...new Set(all.map((t) => lookup(d.messages, t.source)?.by).filter(Boolean))]
    return (
      'Nothing is waiting. ' +
      (all.length === 1
        ? 'The ' + topic + ' is'
        : 'All ' +
          all.length +
          ' ' +
          (topic === 'task' ? 'tasks are' : topic === 'meal' ? 'meals are' : topic + ' tasks are')) +
      ' logged' +
      (last.length ? ' by ' + names(last) : '') +
      '.'
    )
  }
  return stillWaiting(d, open)
}
function stillWaiting(d, open) {
  const groups = new Map()
  for (const t of open.sort((a, b) => a.time.localeCompare(b.time))) {
    const key = t.label.toLowerCase() + '|' + t.owner
    if (!groups.has(key))
      groups.set(key, {
        label: t.label,
        owner: lookup(d.caregivers, t.owner)?.name || '',
        time: t.time,
        names: [],
      })
    groups.get(key).names.push(lookup(d.animals, t.animal).name)
  }
  return (
    'Still waiting (' +
    open.length +
    '):\n' +
    [...groups.values()]
      .map((g) => '• ' + g.label + ': ' + names(g.names) + ' · ' + g.owner + ', from ' + spoken(g.time))
      .join('\n')
  )
}

// "Did everyone eat?" and "did they take their medicine?" go through every animal in
// the records, so one without a plan is named instead of silently left out.
const asWho = (t) =>
  t.replace(
    new RegExp('\\b(?:which|how many)\\s+(?:of\\s+)?(?:(?:the|our|my)\\s+)?(?:' + petWords + ')\\b', 'gi'),
    'who'
  )
const isAsk = (t) =>
  /^\W*(?:all|every\w*)\b[^.!\n]*\?/i.test(t.trim()) ||
  asWho(t)
    .split(/[.!?\n]+/)
    .some((x) =>
      /^\W*(?:(?:hey|hi|ok|okay|and|so|kiko|also|please|check|tell me|can you (?:check|see|tell me)|do you know)[\s,]+(?:(?:if|whether)\s+)?)*(?:who\b|(?:did|does|do|has|have|is|are|was|were|any\w*)\b(?!\s+(?:give|given|fed|feed|taken|had|done|logged)\b))/i.test(
        x.trim()
      )
    )
const otherDay = /\b(yesterday|tomorrow|last (?:night|week|month|time)|days? ago|ever|usually)\b/i
function medStatus(t) {
  const w = asWho(t)
  if (vaccineStatus(t)) return false
  return (
    (medication(w) || drug.test(w)) &&
    isAsk(t) &&
    /\b(take|takes|took|taken|had|have|has|give|given|gave|get|got|gets|received?|needs?|due|left|missed|confirmed|done|waiting|pending|planned)\b/i.test(
      w
    ) &&
    !/\b(how|what|which|can i|could i|should|safe|ok to|okay to|recommend|double|half|mg|ml|instead|another|more|extra|twice)\b/i.test(
      w
    ) &&
    !overdose.test(w)
  )
}
const mealStatus = (t) =>
  isAsk(t) &&
  /\b(eat|eaten|ate|fed|(?:did|does|has|have)\b.*\bfeed|breakfast|lunch|dinner|supper|meals?)\b/i.test(t) &&
  !/\b(what|why|how|can|could|should|safe|allerg\w*)\b/i.test(asWho(t))
// Vaccine questions are answered from the recorded dates. Which one to give stays a vet question.
const vaccineWord = /\b(vaccin\w*|jabs?|boosters?)\b/i
const vaccineStatus = (t) =>
  vaccineWord.test(t) &&
  !drug.test(t) &&
  !medication(t.replace(/\bvaccin\w*/gi, '')) &&
  !overdose.test(t) &&
  (isAsk(t) || /\b(when|which|what)\b/i.test(t)) &&
  !/\b(?:should|can|could|may) (?:i|we)\b|\bhow much\b|\bsafe\b|\brecommend/i.test(t)
const cleanWord = /\b(clean(?:ed|ing|s)?|scoop(?:ed|ing)?|wash(?:ed|ing)?|muck(?:ed|ing)?)\b/i
const cleanStatus = (t) =>
  cleanWord.test(t) &&
  (isAsk(t) ||
    /^\W*(?:(?:hey|hi|ok|and|so|kiko|please|tell me)[\s,]+)*(?:what|which|when|how long|how many days)\b/i.test(
      t.trim()
    )) &&
  !/\bhow (?:do|should|can|to|often)\b|\bwhat (?:do|should|can) (?:i|we) use\b|\bsafe\b/i.test(t)
const walkStatus = (t) =>
  isAsk(t) &&
  /\b(walk|walks|walked)\b/i.test(t) &&
  !/\b(what|why|how|can|could|should|safe)\b/i.test(asWho(t))
const mealIn = (t) =>
  /breakfast/i.test(t) ? 'breakfast' : /lunch/i.test(t) ? 'lunch' : /dinner|supper/i.test(t) ? 'dinner' : ''
const spokenOf = (t) =>
  ' ' +
  t
    .toLowerCase()
    .replace(/[^\p{L}\d]+/gu, ' ')
    .trim() +
  ' '
function askedAbout(d, x, q, ids) {
  const live = d.animals.filter((a) => !a.archived),
    text = spokenOf(q),
    named = live.filter((a) => text.includes(spokenOf(a.name)))
  const nick = {
    Dog: 'pupp(?:y|ies)|pups?',
    Cat: 'kittens?|kitt(?:y|ies)',
    Rabbit: 'bunn(?:y|ies)',
    Bird: 'parrots?',
  }
  const kinds = species.filter(
    (k) =>
      k !== 'Other' && new RegExp('\\b(?:' + k + 's?' + (nick[k] ? '|' + nick[k] : '') + ')\\b', 'i').test(q)
  )
  if (named.length && !/\b(except|apart from|besides|other than)\b/i.test(q))
    return { list: named, noun: '', one: true }
  let list = live,
    noun = d.info.centre ? 'animals' : 'pets'
  if (kinds.length) {
    list = live.filter((a) => kinds.includes(a.type))
    if (kinds.length === 1) noun = kinds[0] === 'Fish' ? 'fish' : kinds[0].toLowerCase() + 's'
  } else if (!/\b(all|every\w*|each|any\w*|who|pets|animals)\b/i.test(asWho(q))) {
    const picked = (Array.isArray(x?.check_animals) ? x.check_animals : [])
      .map((i) => lookup(live, ids?.get(i)))
      .filter(Boolean)
    if (picked.length) return { list: [...new Set(picked)], noun: '', one: true }
  }
  return { list: list.filter((a) => !named.includes(a)), noun }
}
function careCheck(d, x, text, ids, zone, now, who) {
  const person = whoDid(d, x, text, ids, zone, who)
  if (person) return person
  // One question can ask about several things. Each part gets its own answer.
  const parts = []
  if (
    (vaccineStatus(text) || (vaccineWord.test(text) && isAsk(text)) || x?.check === 'vaccines') &&
    !asksDose(text)
  )
    parts.push(checkVaccines(d, x, text, ids))
  if (cleanStatus(text) || x?.check === 'cleaning') parts.push(checkCleaning(d, x, text, ids))
  if (asksDose(text) || otherDay.test(text)) return parts.join('\n')
  // "I fed Rio. Who still needs breakfast?" asks about everyone, so only the question counts.
  const q =
    text
      .split(/(?<=[.!?\n])/)
      .filter(isAsk)
      .join(' ') || text
  if (mealStatus(q) || x?.check === 'meals') parts.push(checkMeals(d, x, q, ids, zone, now))
  if (walkStatus(q) || x?.check === 'walks') parts.push(checkWalks(d, x, q, ids, zone, now))
  if (medStatus(q) || x?.check === 'medicine') parts.push(checkMedicine(d, x, q, ids))
  return parts.join('\n')
}
// A reminder about something unsent belongs only under a question it could change.
function bearsOn(told, q, x) {
  const med = medication(told) || drug.test(told),
    asksMed = medStatus(q) || x?.check === 'medicine',
    asksMeal = mealStatus(q) || x?.check === 'meals'
  if (vaccineStatus(q) || x?.check === 'vaccines') return vaccineWord.test(told)
  if (cleanStatus(q) || x?.check === 'cleaning') return cleanWord.test(told)
  if (walkStatus(q) || x?.check === 'walks')
    if (/\bwalk/i.test(told)) return true
    else if (!asksMed && !asksMeal) return false
  if (!asksMed && !asksMeal) return true
  if (med && asksMed) return true
  const a = mealIn(told),
    b = mealIn(q) || mealIn(clip(x?.pending_what, 80))
  return !!asksMeal && (!!a || /\b(fed|feed|ate|eaten|meal|food)\b/i.test(told)) && (!a || !b || a === b)
}
const yesNo = (q) => !/\b(who|any\w*)\b/i.test(asWho(q)) && /\b(did|has|have|is|are|was|were)\b/i.test(q)
const asksMissing = (q) => /\b(still|left|needs?|waiting|pending|missed|due|not)\b|n['’]t\b/i.test(q)
const when = (m) => (hour(m?.time) ? ' at ' + spoken(m.time) : '')
function checkMeals(d, x, q, ids, zone, now) {
  const { list, noun } = askedAbout(d, x, q, ids),
    kind = mealIn(q) || mealIn(clip(x?.pending_what, 80)) || 'meal',
    clockNow = Records.local(zone, now).slice(11, 16)
  if (!list.length)
    return noun && d.animals.some((a) => !a.archived)
      ? 'There are no ' + noun + ' in the records.'
      : 'No pets have been added yet.'
  const fed = [],
    wait = [],
    none = [],
    other = []
  for (const a of list) {
    const rows = d.tasks.filter((t) => t.day === d.day && !t.cancelled && t.animal === a.id && meal(t.label))
    const done = rows.filter((t) => t.done).map((t) => ({ a, t, m: lookup(d.messages, t.source) })),
      open = rows.filter((t) => !t.done)
    const mine = (v) => kind === 'meal' || meal(v.label) === kind,
      had = done.filter((v) => mine(v.t)).at(-1)
    const due = open.filter((t) => mine(t) && (kind !== 'meal' || !had || t.time < clockNow))
    if (due.length) wait.push(...due)
    if (had && !(kind === 'meal' && due.length)) fed.push(had)
    if (had || due.length) continue
    const generic = done.filter((v) => meal(v.t.label) === 'meal').at(-1),
      later = open.find((t) => meal(t.label) === 'meal')
    if (generic) other.push(generic)
    else if (later) wait.push(later)
    else none.push(a.name)
  }
  const say = (v) =>
    v.a.name +
    ' ' +
    (meal(v.t.label) === 'meal' ? 'was fed' : 'had ' + meal(v.t.label)) +
    when(v.m) +
    (v.m?.by ? ', logged by ' + v.m.by : '') +
    '.'
  const by = [...new Set(fed.map((v) => v.m?.by).filter(Boolean))],
    topic = kind === 'meal' ? 'a meal' : kind
  const all = !wait.length && !none.length && !other.length
  const fedText = !fed.length
    ? ''
    : fed.length < 4
      ? fed.map(say).join(' ')
      : (fed.length === list.length ? 'All ' + list.length : fed.length + ' of ' + list.length) +
        ' ' +
        (noun || 'pets') +
        ' have had ' +
        topic +
        (by.length ? ', logged by ' + names(by) : '') +
        '.'
  const missing = asksMissing(q),
    lead = missing ? (all ? 'Nobody is waiting. ' : '') : yesNo(q) ? (all ? 'Yes. ' : 'Not yet. ') : ''
  const waitText =
    wait.length > 3
      ? stillWaiting(d, wait)
      : wait
          .map(
            (t) =>
              lookup(d.animals, t.animal).name +
              '’s ' +
              t.label.toLowerCase() +
              ' is still waiting, assigned to ' +
              (lookup(d.caregivers, t.owner)?.name || 'nobody') +
              ' for ' +
              spoken(t.time) +
              (t.time < clockNow ? ', so it is overdue' : '') +
              '.'
          )
          .join(' ')
  return [
    (lead + (missing && !all ? '' : fedText)).trim(),
    waitText,
    other
      .map(
        (v) =>
          v.a.name +
          ' has no ' +
          kind +
          ' record, but was fed' +
          when(v.m) +
          (v.m?.by ? ' by ' + v.m.by : '') +
          '.'
      )
      .join(' '),
    none.length
      ? 'I have no ' +
        (kind === 'meal' ? 'meal' : kind) +
        ' record today for ' +
        names(none) +
        ', and none is planned.'
      : '',
  ]
    .filter(Boolean)
    .join('\n')
    .replace(/^Not yet\.\n/, 'Not yet. ')
}
const nobody = (d, noun) =>
  noun && d.animals.some((a) => !a.archived)
    ? 'There are no ' + noun + ' in the records.'
    : 'No pets have been added yet.'
function checkWalks(d, x, q, ids, zone, now) {
  const { list, noun, one } = askedAbout(d, x, q, ids),
    clockNow = Records.local(zone, now).slice(11, 16),
    done = [],
    open = [],
    none = []
  if (!list.length) return nobody(d, noun)
  for (const a of list) {
    const rows = d.tasks.filter(
      (t) => t.day === d.day && !t.cancelled && t.animal === a.id && /\bwalk/i.test(t.label)
    )
    for (const t of rows.sort((p, r) => p.time.localeCompare(r.time)))
      if (t.done) {
        const m = lookup(d.messages, t.source)
        done.push(
          a.name + '’s ' + t.label.toLowerCase() + ' was done' + when(m) + (m?.by ? ' by ' + m.by : '') + '.'
        )
      } else
        open.push(
          a.name +
            '’s ' +
            t.label.toLowerCase() +
            ' is still waiting, assigned to ' +
            (lookup(d.caregivers, t.owner)?.name || 'nobody') +
            ' for ' +
            spoken(t.time) +
            (t.time < clockNow ? ', so it is overdue' : '') +
            '.'
        )
    if (!rows.length) none.push(a.name)
  }
  if (!done.length && !open.length)
    return (
      'No walk is planned today for ' +
      (one ? names(none) : 'any ' + (noun || 'pets').replace(/s$/, '')) +
      '.'
    )
  return [
    (yesNo(q) ? (open.length ? 'Not yet. ' : 'Yes. ') : '') + done.join(' '),
    open.join('\n'),
    one && none.length ? 'No walk is planned for ' + names(none) + ' today.' : '',
  ]
    .map((v) => v.trim())
    .filter(Boolean)
    .join('\n')
    .replace(/^Not yet\.\n/, 'Not yet. ')
}
const nice = (v, today) =>
  +v.slice(8) +
  ' ' +
  ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+v.slice(5, 7) - 1] +
  (v.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + v.slice(0, 4))
const places = [
  'litter',
  'tank',
  'cage',
  'enclosure',
  'kennel',
  'hutch',
  'stable',
  'aviary',
  'bedding',
  'bowl',
  'pool',
  'terrarium',
]
function checkCleaning(d, x, q, ids) {
  let { list, noun, one } = askedAbout(d, x, q, ids)
  const cards = (list) =>
    list.flatMap((a) =>
      d.routines
        .filter((r) => r.animal === a.id && r.kind === 'cleaning' && !r.stopped)
        .map((r) => ({ a, r, ...Records.cleaning(r, d.day) }))
    )
  // "When was the tank cleaned?" names the place, not the animal.
  const place = places.find((p) => q.toLowerCase().includes(p))
  let rows = cards(list)
  if (place) {
    const fit = (v) => v.r.label.toLowerCase().includes(place),
      mine = rows.filter(fit)
    if (mine.length) {
      rows = mine
      list = [...new Set(mine.map((v) => v.a))]
      one = true
    }
  }
  if (!list.length) return nobody(d, noun)
  const say = (v) =>
    v.a.name +
    ', ' +
    v.r.label[0].toLowerCase() +
    v.r.label.slice(1) +
    ': ' +
    Records.cleaningText(v.r, d.day, (v) => nice(v, d.day)).replace(/^[LN]/, (c) => c.toLowerCase())
  const due = rows.filter((v) => v.late >= 0).sort((p, r) => r.late - p.late),
    rest = rows.filter((v) => v.late < 0)
  const none = list.filter((a) => !rows.some((v) => v.a === a)).map((a) => a.name),
    lines = [...due, ...(one || /\b(when|last)\b/i.test(q) ? rest : [])]
  const shown = lines.slice(0, 8).map((v) => (lines.length > 1 ? '• ' : '') + tidy(say(v)))
  if (!rows.length)
    return (
      'No cleaning is on the card' +
      (one ? ' for ' + names(none) : 's') +
      ' yet. ' +
      (d.info.sitter || d.limited ? 'The owner can add it.' : 'Open the profile and tap “+ Add cleaning”.')
    )
  const about = /\b(when|last)\b/i.test(q)
  return [
    about
      ? ''
      : !due.length
        ? 'Nothing needs cleaning today.'
        : lines.length > 1 && lines.length === due.length
          ? 'Needs cleaning:'
          : '',
    ...shown,
    lines.length > 8 ? 'And ' + (lines.length - 8) + ' more. See Planner.' : '',
    one && none.length ? 'No cleaning is on the card for ' + names(none) + ' yet.' : '',
  ]
    .filter(Boolean)
    .join('\n')
}
function checkVaccines(d, x, q, ids) {
  const { list, noun, one } = askedAbout(d, x, q, ids),
    out = [],
    none = [],
    unknown = []
  if (!list.length) return nobody(d, noun)
  for (const a of list) {
    const latest = new Map()
    for (const r of d.medical
      .filter((r) => r.animal === a.id && r.category === 'Vaccination')
      .sort((p, r) => p.date.localeCompare(r.date)))
      latest.set(r.title.toLowerCase(), r)
    for (const r of latest.values())
      out.push(
        a.name +
          ', ' +
          r.title +
          ': given ' +
          nice(r.date, d.day) +
          (!r.follow
            ? '. No next date is recorded.'
            : r.follow < d.day
              ? '. The next one was due ' + nice(r.follow, d.day) + ', so check with the vet.'
              : '. Next due ' + nice(r.follow, d.day) + '.')
      )
    if (!latest.size) ((a.skip || '').includes('vaccines') ? unknown : none).push(a.name)
  }
  const few = (v) => (v.length > 6 ? v.length + ' ' + (noun || 'pets') : names(v))
  return [
    ...out.slice(0, 10).map((v) => (out.length > 1 ? '• ' : '') + v),
    out.length > 10 ? 'And ' + (out.length - 10) + ' more in the profiles.' : '',
    none.length ? 'No vaccines are recorded for ' + few(none) + '.' : '',
    unknown.length ? 'The vaccine history is not known for ' + few(unknown) + '.' : '',
    /\b(needs?|due|next|should)\b/i.test(q)
      ? 'Only a vet can decide which vaccines ' +
        (one ? names(list.map((a) => a.name)) + ' needs' : 'they need') +
        '.'
      : '',
  ]
    .filter(Boolean)
    .join('\n')
}
function checkMedicine(d, x, q, ids) {
  const { list, noun, one } = askedAbout(d, x, q, ids),
    marked = new Set(
      (Array.isArray(x?.medicine_tasks) ? x.medicine_tasks : []).map((i) => ids?.get(i)).filter(Boolean)
    )
  if (!list.length)
    return noun && d.animals.some((a) => !a.archived)
      ? 'There are no ' + noun + ' in the records.'
      : 'No pets have been added yet.'
  const isMed = (t) => medication(t.label) || drug.test(t.label) || (marked.has(t.id) && !meal(t.label))
  const given = [],
    open = [],
    none = [],
    hint = []
  for (const a of list) {
    const seen = new Set(),
      before = given.length + open.length
    const sure = (id, label) => {
      const m = lookup(d.messages, id)
      if (m && m.day === d.day && !seen.has(id)) {
        seen.add(id)
        given.push(
          a.name + '’s ' + label + ' is confirmed as given' + when(m) + (m.by ? ', by ' + m.by : '') + '.'
        )
      }
    }
    for (const t of d.tasks.filter((t) => t.day === d.day && !t.cancelled && t.animal === a.id && isMed(t))) {
      if (t.done) sure(t.source, t.label)
      else
        open.push(
          a.name +
            '’s ' +
            t.label +
            ' is still waiting, assigned to ' +
            (lookup(d.caregivers, t.owner)?.name || 'nobody') +
            ' for ' +
            spoken(t.time) +
            '.'
        )
    }
    for (const r of d.reports.filter((r) => r.animal === a.id)) {
      const m = lookup(d.messages, r.message)
      if (r.outcome === 'Given') sure(r.confirmation, 'medicine')
      else if (!r.outcome)
        open.push(
          a.name +
            '’s medicine is not confirmed. ' +
            (m?.by || 'Someone') +
            ' mentioned it' +
            when(m) +
            ', so check it in Alerts.'
        )
      else if (
        r.outcome === 'Not given' &&
        (!r.followUp || lookup(d.messages, r.confirmation)?.day === d.day)
      )
        open.push(
          a.name + ' missed a dose.' + (r.followUp ? ' A follow-up is recorded.' : ' Check it in Alerts.')
        )
    }
    if (given.length + open.length > before) continue
    none.push(a.name)
    const noted = [
      a.notes,
      ...d.medical
        .filter((r) => r.animal === a.id && !['Allergy', 'Vaccination'].includes(r.category))
        .map((r) => r.title + ' ' + r.details),
    ].some((v) => v && (medication(v) || drug.test(v)))
    if (noted) hint.push(a.name)
  }
  const loose = d.reports.filter((r) => !r.animal && !r.outcome).length,
    missing = (asksMissing(q) && !/\bneeds?\b/i.test(q)) || /\bstill\b/i.test(q),
    clear = !open.length && !loose
  const lead =
    !given.length && !open.length
      ? ''
      : missing
        ? clear
          ? 'Nobody is waiting. '
          : ''
        : yesNo(q)
          ? clear
            ? none.length
              ? 'Yes, all the planned medicine is confirmed. '
              : 'Yes. '
            : 'Not yet. '
          : ''
  const noneText = !none.length
    ? ''
    : none.length === list.length && !one
      ? 'No medicine is planned or recorded for any ' +
        (noun === 'fish' ? noun : (noun || 'pets').replace(/s$/, '')) +
        ' today.'
      : 'No medicine is planned for ' +
        (none.length > 6 ? 'the other ' + none.length + ' ' + (noun || 'pets') : names(none)) +
        ' today.'
  return [
    (lead + (missing && !clear ? '' : given.join(' '))).trim(),
    open.join('\n'),
    loose
      ? (loose > 1 ? loose + ' medicine messages are' : 'One medicine message is') +
        ' not matched to a pet yet. Check Alerts.'
      : '',
    noneText,
    hint.length ? 'The records for ' + names(hint) + ' mention medicine, so check them.' : '',
    one && /\b(needs?|supposed|require)/i.test(q)
      ? 'Only a vet can decide what ' + names(list.map((a) => a.name)) + ' needs.'
      : '',
  ]
    .filter(Boolean)
    .join('\n')
    .replace(/^Not yet\.\n/, 'Not yet. ')
}

export {
  bearsOn,
  careCheck,
  cleanWord,
  doseFollowUp,
  isAsk,
  medStatus,
  pendingList,
  places,
  safeAnswer,
  spokenOf,
  vaccineStatus,
}
