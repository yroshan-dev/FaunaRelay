// Who did what, and handing over. Everything here is read from saved records, never from the model.
import { clip, date, hour, lookup, medication, names, spoken, tidy, uuid } from './helpers.js'
import { drug } from './kiko/requests.js'
import { lateCleaning, present, stamp } from './workspace.js'
import { Records } from '../shared/records.js'

const oneLine = (x, n) => clip(x, n).replace(/\s+/g, ' ')
// Only the part of a message that is about medicine.
function doseWords(text) {
  const parts = (text || '').split(/(?<=[.!?])\s+|\n+/),
    about = parts.filter((x) => medication(x) || drug.test(x)),
    said = oneLine((about.length ? about : parts).join(' '), 400)
  return said.length > 90 ? said.slice(0, 90).replace(/\s+\S*$/, '') + '…' : said
}
const isVisitor = (d, who, id) =>
  !!d.info.sitter ||
  (!d.info.centre && id !== d.caregivers[0].id && who.joined.includes(id) && !lookup(d.caregivers, id)?.full)
const finishLabel = (d, who, id) =>
  d.info.centre ? 'Finish my shift' : isVisitor(d, who, id) ? 'Finish my visit' : 'Hand over'
const finishWords = (d, who, id) =>
  d.info.centre ? 'finished the shift' : isVisitor(d, who, id) ? 'finished the visit' : 'handed over'
// Everything one person logged on one day. "since" leaves out what an earlier handover already covered.
function workOf(d, id, day, zone, since = '', only = null) {
  const person = lookup(d.caregivers, id),
    messages = new Map(d.messages.map((m) => [m.id, m])),
    said = (x) => messages.get(x)
  const about = (x) => !only || only.has(x),
    pet = (x) => lookup(d.animals, x)?.name || 'An animal'
  const mine = (m) => m?.author === id && m.day === day,
    fresh = (x) => (x || '') > since
  const done = d.tasks
    .filter(
      (t) =>
        t.done &&
        t.day === day &&
        about(t.animal) &&
        mine(said(t.source)) &&
        fresh(t.updatedAt || said(t.source).createdAt)
    )
    .map((t) => ({
      label: t.label + (medication(t.label) ? ', confirmed' : ''),
      pet: pet(t.animal),
      time: hour(said(t.source).time),
    }))
  // "Mark as done" on a card that was not due leaves a chat message, and the card's last date.
  const jobs = d.routines.filter((r) => r.kind === 'cleaning' && about(r.animal)),
    used = new Set(d.tasks.map((t) => t.source))
  for (const m of d.messages)
    if (mine(m) && fresh(m.createdAt) && !used.has(m.id)) {
      const r = jobs.find((r) => m.text === r.label + ' completed for ' + pet(r.animal) + '.')
      if (r) done.push({ label: r.label, pet: pet(r.animal), time: hour(m.time) })
    }
  // A cleaning entered later for an earlier day has only the date and the name.
  if (day < d.day)
    for (const r of jobs)
      if (
        r.last === day &&
        r.by === person.name &&
        !person.inactive &&
        !done.some((x) => x.label === r.label && x.pet === pet(r.animal))
      )
        done.push({ label: r.label, pet: pet(r.animal), time: '' })
  // "waiting" is what still needs someone. A handover lists it under Needs checking, never as done.
  const also = [],
    waiting = []
  for (const r of d.reports) {
    const m = said(r.message),
      c = said(r.confirmation)
    if (r.outcome === 'Linked to existing record' || !about(r.animal)) continue
    if (mine(m) && fresh(m.createdAt))
      (r.outcome ? also : waiting).push(
        'Medicine reported: “' +
          doseWords(m.text) +
          '” · ' +
          (r.outcome === 'Given'
            ? 'confirmed by ' + c.by
            : r.outcome
              ? 'not given, checked by ' + c.by
              : 'not confirmed yet')
      )
    if (r.outcome && mine(c) && fresh(c.createdAt) && !d.tasks.some((t) => t.source === c.id))
      also.push('Checked ' + pet(r.animal) + '’s medicine: ' + r.outcome.toLowerCase())
  }
  for (const c of d.concerns || []) {
    const m = said(c.message),
      end = said(c.closedBy)
    if (!about(c.animal)) continue
    if (mine(m) && fresh(c.createdAt || m.createdAt))
      (c.open ? waiting : also).push('Health concern raised: ' + pet(c.animal) + ', ' + c.what)
    if (mine(end) && fresh(end.createdAt))
      also.push('Health concern checked: ' + pet(c.animal) + ', ' + c.what)
  }
  for (const r of d.medical)
    if (
      r.author === id &&
      about(r.animal) &&
      fresh(r.createdAt) &&
      Records.local(zone, r.createdAt).slice(0, 10) === day
    )
      also.push(
        'Added to ' + pet(r.animal) + '’s history: ' + r.title + ' (' + r.category.toLowerCase() + ')'
      )
  return { done, also, waiting, count: done.length + also.length + waiting.length }
}
function doneLines(done) {
  const groups = new Map()
  for (const x of done.sort((a, b) => a.time.localeCompare(b.time)))
    groups.set(x.label.toLowerCase(), [...(groups.get(x.label.toLowerCase()) || []), x])
  return [...groups.values()].map((list) => {
    const times = [...new Set(list.map((x) => x.time).filter(Boolean))],
      pets = [...new Set(list.map((x) => x.pet))]
    const at = !times.length
      ? ''
      : times.length === 1
        ? ' · ' + spoken(times[0])
        : ' · ' + spoken(times[0]) + ' to ' + spoken(times.at(-1))
    return (
      '• ' +
      list[0].label +
      ': ' +
      (times.length > 1 && list.length < 4
        ? names(list.map((x) => x.pet + (x.time ? ' at ' + spoken(x.time) : '')))
        : names(pets) + at)
    )
  })
}
// The shelter demo's open question about who in Block A was fed.
function groupCheck(d) {
  const waiting = d.tasks.filter((t) => t.blockA && t.day === d.day && !t.done && !t.cancelled),
    who = names(waiting.map((t) => lookup(d.animals, t.animal).name))
  if (d.block === 0 && waiting.length)
    return [who + (waiting.length > 1 ? ' have' : ' has') + ' no breakfast record. Check with Sarah.']
  if (d.block === 1)
    return ['Did Sarah feed only ' + (who || 'one dog') + ', or all of Block A? Check with Sarah.']
  if (d.block === 3) return ['11 possible repeat meals in Block A. Check with Sarah.']
  return []
}
function toCheck(d, id) {
  const own = (x) => +(lookup(d.messages, x.message)?.author === id),
    first = (list) => [...list].sort((a, b) => own(b) - own(a))
  const pet = (x) => lookup(d.animals, x)?.name || 'an animal'
  const list = [
    ...first((d.concerns || []).filter((c) => c.open))
      .sort((a, b) => !!b.urgent - !!a.urgent)
      .map((c) => (c.urgent ? 'Urgent: ' : 'Health concern: ') + pet(c.animal) + ', ' + c.what),
    ...first(d.reports.filter((r) => !r.outcome)).map(
      (r) => 'Medicine not confirmed: “' + doseWords(lookup(d.messages, r.message)?.text) + '”'
    ),
    ...d.reports
      .filter((r) => r.outcome === 'Not given' && !r.followUp)
      .map((r) => 'Missed medicine: ' + pet(r.animal)),
    ...groupCheck(d),
    ...d.repeats
      .filter((r) => !r.closed)
      .map((r) => 'Possible repeat meal: ' + r.proposed.label + ' for ' + pet(r.animal)),
    ...lateCleaning(d).map((r) => 'Cleaning overdue: ' + r.label + ' for ' + pet(r.animal)),
    ...(d.proposals || [])
      .filter((p) => p.open)
      .map(
        (p) =>
          'Waiting for approval: ' +
          (p.kind === 'animal' ? 'profile for ' + p.fields.name : p.fields.title + ' for ' + pet(p.animal))
      ),
    ...d.animals
      .filter((a) => Records.stayEnded(a, d.day))
      .map((a) => 'Expected leaving date has passed: ' + a.name),
  ]
  return [
    ...list.slice(0, 6).map((x) => '• ' + x),
    ...(list.length > 6 ? ['• ' + (list.length - 6) + ' more in Alerts and Chat'] : []),
  ]
}
// Short enough for a phone: the earliest care first, the rest is in Planner.
function openLines(d, open) {
  const groups = new Map()
  for (const t of open.sort((a, b) => a.time.localeCompare(b.time)))
    groups.set(t.label.toLowerCase(), [...(groups.get(t.label.toLowerCase()) || []), t])
  const list = [...groups.values()],
    rest = list.slice(5).flat().length
  return [
    ...list
      .slice(0, 5)
      .map(
        (g) =>
          '• ' +
          g[0].label +
          ': ' +
          (g.length > 6
            ? g.length + ' animals'
            : names([...new Set(g.map((t) => lookup(d.animals, t.animal).name))])) +
          ' · ' +
          (g.length > 1 ? 'from ' : '') +
          spoken(g[0].time)
      ),
    ...(rest ? ['• ' + rest + ' more in Planner'] : []),
  ]
}
const lastHandover = (d, id, day = d.day) =>
  (d.handovers || []).filter((h) => h.person === id && h.day === day).at(-1)
// The message a person posts when they finish. The preview uses the same words.
function handoverNote(d, who, id, zone, now) {
  const person = lookup(d.caregivers, id),
    last = lastHandover(d, id),
    time = Records.local(zone, now).slice(11, 16),
    work = workOf(d, id, d.day, zone, last?.at)
  const open = d.tasks.filter((t) => t.day === d.day && !t.done && !t.cancelled && present(d, t.animal)),
    check = toCheck(d, id)
  const text = [
    [person.name + ' ' + finishWords(d, who, id) + ' · ' + spoken(time)],
    [
      (last ? 'Done since ' + spoken(last.time) : 'Done') +
        (work.done.length ? ' (' + work.done.length + ')' : ''),
      ...(work.done.length
        ? doneLines(work.done)
        : work.also.length
          ? []
          : ['• No care logged by ' + person.name]),
      ...work.also.map((x) => '• ' + x),
    ],
    check.length ? ['Needs checking', ...check] : [],
    open.length
      ? ['Still open (' + open.length + ')', ...openLines(d, open)]
      : ['Nothing is left for today.'],
  ]
    .filter((x) => x.length)
    .map((x) => x.join('\n'))
    .join('\n\n')
  return {
    text: text.length > 5000 ? text.slice(0, 4980) + '\n…' : text,
    time,
    last: last?.time || '',
    nothing: !!last && !work.count,
  }
}
function addHandover(d, who, id, zone, now) {
  const note = handoverNote(d, who, id, zone, now)
  if (note.nothing) return false
  const m = {
    id: uuid(),
    author: null,
    by: 'Kiko',
    text: note.text,
    time: note.time,
    importDay: '',
    evidence: '',
    distinction: '',
  }
  stamp('messages', m, zone, d.day, now)
  d.messages.push(m)
  d.handovers = [
    ...(d.handovers || []),
    {
      id: uuid(),
      person: id,
      day: d.day,
      time: note.time,
      at: now,
      words: finishWords(d, who, id),
      message: m.id,
    },
  ].slice(-300)
  return true
}

// "What did Priya do yesterday?" The app writes this answer itself, so nothing is invented or left out.
const plainWords = (x) =>
  ' ' +
  x
    .toLowerCase()
    .replace(/[’']s\b/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim() +
  ' '
// Plans and instructions are not questions about finished work. Asking politely still is.
const polite =
  /^\W*(?:(?:hi|hey|hello|ok|okay|kiko|please)[\s,]+)*(?:(?:can|could|would|will) you\s+(?:please\s+)?|i (?:want|need|would like) to (?:know|see)\s+|i['’]d like to (?:know|see)\s+)/i
const notPast =
  /\b(should|shall|can|could|will|would|must|needs?|going to|tomorrow|supposed to|ha(?:s|ve|d) to|ought)\b/i
const asksWork = (t) =>
  t
    .split(/(?<=[.!?\n])/)
    .map((q) => q.replace(polite, ' ').replace(/\bwhat['’]?s\b/gi, 'what has'))
    .some(
      (q) =>
        !notPast.test(q) &&
        (/\bwhat\b[^.?!\n]*\b(?:did|has|have|had|was|were)\b[^.?!\n]*\b(?:do|done|doing|log|logged|complete|completed|finish|finished|handle|handled|work|worked|up to)\b/i.test(
          q
        ) ||
          /\b(?:what|everything|anything)\b[^.?!\n]*\b(?:did|logged|completed)\b(?=\s*(?:today|yesterday|on|this|last|during|so far|for|while|[.?!]|$))/i.test(
            q
          ) ||
          /\bwho did what\b|\bdid what\b[^.!\n]*\?/i.test(q) ||
          /\b(?:how (?:was|did)|(?:show|give|tell)(?: me| us)|summar\w+|what (?:happened|about))\b[^.?!\n]*\b(?:shift|visit|handover|work|activity|activities)\b/i.test(
            q
          ) ||
          /^\W*(?:when|what time|has|did)\b[^.?!\n]*\b(?:(?:finish|end|start|complet)\w*\b[^.?!\n]*\b(?:shift|visit)|hand(?:ed)? over)\b/i.test(
            q
          ) ||
          /\b(?:when|what time) did\b[^.?!\n]*\b(?:finish|leave)\b\s*(?:today|yesterday)?\s*[?.!]*\s*$/i.test(
            q
          ))
    )
// "Ravi walked Cooper. What did Priya do today?" asks only about Priya, so names and
// dates are read from the question and not from the news around it.
const news =
  /\b(?:just|fed|gave|given|walked|cleaned|washed|brushed|bathed|took|did|done|had|ate|came|left|is|are|was|were|has|have)\b/i
const alsoAsks =
  /^\W*(?:and|or|what about|how about)\b(?![^?]*\b(?:did|does|do|has|have|is|are|was|were)\b)[^?]*\?/i
function questionOnly(text) {
  const parts = text
    // A dot inside a date such as 24.12 does not end a sentence.
    .split(/(?<=[!?\n])|(?<=\.)(?!\d)/)
    .flatMap((part) => {
      const at = part.search(/(?:[,;:–—]|\s(?:and|but|so))\s*(?:what (?:did|has|have|was|were)|who did)\b/i)
      return at > 0 && news.test(part.slice(0, at)) ? [part.slice(0, at), part.slice(at)] : [part]
    })
  const asks = parts.map(asksWork)
  const picked = parts.filter(
    (part, i) => asks[i] || (asks.slice(0, i).includes(true) && alsoAsks.test(part))
  )
  // In another language or wording, the question mark shows which part is the question.
  const marked = picked.length ? picked : parts.filter((part) => /[?？]\s*$/.test(part))
  return marked.join(' ').trim() || text
}
function peopleAsked(d, q, x, ids, who) {
  const t = plainWords(q),
    live = d.caregivers,
    has = (w) => t.includes(plainWords(w)),
    out = new Set()
  for (const c of live) if (has(c.name)) out.add(c.id)
  for (const c of live) {
    const first = c.name.trim().split(/\s+/)[0]
    // A removed person's full name does not hide an active one with the same first name.
    if (
      ![...out].some((id) => !lookup(live, id).inactive && lookup(live, id).name.split(/\s+/)[0] === first) &&
      first.length > 1 &&
      !/^you$/i.test(first) &&
      has(first)
    )
      for (const y of live)
        if (y.name.trim().split(/\s+/)[0].toLowerCase() === first.toLowerCase()) out.add(y.id)
  }
  if (out.size) return { people: [...out] }
  if (/\b(?:did|have|had) i\b|\bi (?:did|logged|finished)\b|\bmy (?:shift|visit|work)\b/i.test(q))
    return { people: [who.me] }
  if (/\b(?:last|previous) (?:shift|person|caregiver)\b/i.test(q) && (d.handovers || []).length) {
    const h = d.handovers.at(-1)
    return { people: [h.person], day: h.day }
  }
  for (const c of live)
    if (c.role && !/^(caregiver|family member|member)$/i.test(c.role.trim()) && has(c.role)) out.add(c.id)
  if (out.size) return { people: [...out] }
  const joined = live.filter((c) => c.id !== live[0].id && who.joined.includes(c.id)),
    limited = joined.filter((c) => !c.full)
  for (const [word, name, list] of [
    [/\b(?:pet )?(?:sitters?|guests?)\b/i, 'a sitter or guest', d.info.sitter ? [live[0]] : limited],
    [/\btrainers?\b/i, 'a trainer', limited.filter((c) => c.kind === 'trainer')],
    [/\b(?:temporary|temp|volunteers?)\b/i, 'temporary help', limited.filter((c) => c.kind !== 'trainer')],
    [
      /\b(?:employees?|staff|workers?|shift (?:person|people))\b/i,
      'an employee',
      joined.filter((c) => c.full),
    ],
  ])
    if (word.test(q)) {
      if (list.length) return { people: list.map((c) => c.id) }
      // In a demo nobody has joined yet, so the named team is the staff.
      if (name === 'an employee') return { people: live.map((c) => c.id), all: true }
      return { none: 'Nobody has joined as ' + name + ' yet.' }
    }
  const chosen = (Array.isArray(x?.check_people) ? x.check_people : [])
    .map((c) => ids.get(c))
    .filter((c) => lookup(live, c))
  if (x?.check === 'person' && chosen.length) return { people: chosen }
  if (
    x?.check === 'person' ||
    /\b(?:every(?:one|body)|each|who did what|the (?:team|family|others)|all (?:the )?(?:caregivers|members))\b/i.test(
      q
    )
  )
    return { people: live.map((c) => c.id), all: true }
  return {}
}
const monthNames = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  weekNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
function daysAsked(q, today, x) {
  const t = q.toLowerCase(),
    back = (n) => [Records.offsetDay(today, -n)],
    past = (v) => date(v) && v <= today
  const iso = /\b\d{4}-\d\d-\d\d\b/.exec(t)?.[0]
  if (past(iso)) return [iso]
  if (/\bday before yesterday\b/.test(t)) return back(2)
  if (/\byesterday\b|\blast night\b/.test(t)) return /\btoday\b/.test(t) ? [...back(1), today] : back(1)
  const ago = /\b(\d{1,2}) days? ago\b/.exec(t)
  if (ago) return back(+ago[1])
  const range = /\b(?:last|past) (\d{1,2}) days\b/.exec(t),
    n = range ? Math.min(+range[1], 7) : /\b(?:this|last|past) week\b/.test(t) ? 7 : 0
  if (n) return Array.from({ length: n }, (_, i) => Records.offsetDay(today, i - n + 1))
  const slash = /\b(\d{1,2})[/.](\d{1,2})\b/.exec(t)
  const m =
      /\b(\d{1,2})(?:st|nd|rd|th)?(?: of)? (jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b/.exec(t),
    w = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2})(?:st|nd|rd|th)?\b/.exec(t)
  if (m || w || slash) {
    const tail =
        '-' +
        String(m || w ? monthNames.indexOf(m ? m[2] : w[1]) + 1 : slash[2]).padStart(2, '0') +
        '-' +
        (m ? m[1] : w ? w[2] : slash[1]).padStart(2, '0'),
      year = +today.slice(0, 4)
    for (const y of [year, year - 1]) if (past(y + tail)) return [y + tail]
    return []
  }
  // "On the 24th" is the last 24th that has passed.
  const nth = /\b(\d{1,2})(?:st|nd|rd|th)\b/.exec(t)
  if (nth) {
    for (let i = 0; i < 62; i++) if (+Records.offsetDay(today, -i).slice(8) === +nth[1]) return back(i)
    return []
  }
  const day = weekNames.findIndex((k) => new RegExp('\\b' + k + '\\b').test(t))
  if (day >= 0)
    for (let i = /\blast\b/.test(t) ? 1 : 0; i < 8; i++)
      if (new Date(Records.offsetDay(today, -i) + 'T00:00:00Z').getUTCDay() === day) return back(i)
  return !/\btoday\b/.test(t) && x?.check === 'person' && past(x.check_date) ? [x.check_date] : [today]
}
function whoDid(d, x, text, ids, zone, who) {
  if (!asksWork(text) && x?.check !== 'person') return ''
  let q = questionOnly(text),
    found = peopleAsked(d, q, x, ids, who)
  // "Priya was here yesterday. What did she do?" needs the sentence before it.
  if (q !== text && !found.none && (!found.people || (found.all && /\b(?:he|she|they)\b/i.test(q)))) {
    q = text
    found = peopleAsked(d, q, x, ids, who)
  }
  if (found.none) return found.none
  if (!found.people) return ''
  const today = d.day,
    days = found.day ? [found.day] : daysAsked(q, today, x),
    // "Cooper looks tired. What did Priya do for him?" is still about Cooper.
    t = plainWords(/\b(?:him|her|it|them)\b/i.test(q) ? text : q)
  if (!days.length) return 'I could not read that date. Try “on 24 Dec” or “yesterday”.'
  const pets = d.animals.filter(
      (a) =>
        t.includes(plainWords(a.name)) &&
        !found.people.some((id) => plainWords(lookup(d.caregivers, id).name).includes(plainWords(a.name)))
    ),
    only = pets.length ? new Set(pets.map((a) => a.id)) : null
  const say = (v) =>
    v === today
      ? 'today'
      : v === Records.offsetDay(today, -1)
        ? 'yesterday'
        : 'on ' +
          new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(
            new Date(v + 'T00:00:00Z')
          )
  const out = [],
    called = (id) => lookup(d.caregivers, id).name
  for (const id of found.people)
    for (const day of days) {
      const name = lookup(d.caregivers, id).name,
        work = workOf(d, id, day, zone, '', only),
        ends = (d.handovers || []).filter((h) => h.person === id && h.day === day)
      if (!work.count && !ends.length) continue
      out.push(
        [
          name + ' · ' + tidy(say(day).replace(/^on /, '')),
          ...(work.done.length
            ? doneLines(work.done)
            : ['• No finished care logged' + (only ? ' for ' + names(pets.map((a) => a.name)) : '')]),
          ...[...work.also, ...work.waiting].map((v) => '• ' + v),
          ...(ends.length
            ? [tidy((ends.at(-1).words || 'handed over') + ' at ' + spoken(ends.at(-1).time) + '.')]
            : []),
        ].join('\n')
      )
    }
  const period = days.length > 1 ? 'in the last ' + days.length + ' days' : say(days[0])
  // Someone asked about by name is never left out in silence.
  const idle = found.all
    ? []
    : [
        ...new Set(
          found.people.filter((id) => !out.length || !lookup(d.caregivers, id).inactive).map(called)
        ),
      ].filter((n) => !out.some((x) => x.startsWith(n + ' · ')))
  if (out.length)
    return [
      ...out.slice(0, 10),
      ...(idle.length
        ? [names(idle) + (idle.length > 1 ? ' have' : ' has') + ' no care logged ' + period + '.']
        : []),
    ].join('\n\n')
  const asked = [...new Set(found.people.map(called))],
    subject = names(asked) + (asked.length > 1 ? ' have no' : ' has no')
  return (
    (found.all ? 'Nobody has' : subject) +
    ' care logged' +
    (only ? ' for ' + names(pets.map((a) => a.name)) : '') +
    ' ' +
    period +
    '.'
  )
}

export { addHandover, asksWork, finishLabel, handoverNote, lastHandover, whoDid }
