// What a workspace holds, how a new one starts, and how a new day begins.
import { fixtures } from './generated.js'
import { check, fields, flag, lookup, meal, text, uuid } from './helpers.js'
import { Records } from '../shared/records.js'

function makeWorkspace(slot, input, zone, now) {
  const day = Records.local(zone, now).slice(0, 10)
  let v
  if (Object.hasOwn(fixtures, slot)) {
    v = structuredClone(fixtures[slot])
    // Demo dates are stored as "days ago", so they always fit today.
    for (const p of v.pets) {
      if (v.centre) p.arrived = Records.offsetDay(day, -p.days)
      if (p.ahead !== undefined) {
        p.until = Records.offsetDay(day, p.ahead)
        delete p.ahead
      }
      for (const r of p.health || [])
        if (r.ago !== undefined) {
          r.date = Records.offsetDay(day, -r.ago)
          r.follow = r.next === undefined ? '' : Records.offsetDay(day, r.next)
          delete r.ago
          delete r.next
        }
    }
    if (slot === 'shelter')
      for (const p of v.pets)
        for (const r of p.health || []) {
          r.date = Records.offsetDay(day, { Allergy: -3, Condition: -2, 'Veterinary visit': -1 }[r.category])
          if (r.follow) r.follow = Records.offsetDay(day, 5)
        }
  } else {
    fields(input, 'name centre kind owner')
    text(input.name, 150)
    text(input.owner, 120)
    check(flag(input.centre) && [0, 1, 2].includes(input.kind))
    v = {
      name: input.name,
      centre: input.centre,
      kind: input.kind,
      demo: false,
      members: [input.owner],
      roles: ['Owner'],
      responsibilities: [],
      inactive: {},
      pets: [],
      tasks: [],
      routines: [],
      messages: [],
      med: [],
    }
  }
  const data = Records.encode(v)
  data.info = { name: v.name, centre: v.centre, demo: v.demo, sitter: !!v.sitter, kind: v.kind }
  data.day = day
  for (const r of data.routines)
    if (r.ago !== undefined) {
      r.last = Records.offsetDay(day, -r.ago)
      delete r.ago
    }
  for (const group of Records.collections) for (const r of data[group]) stamp(group, r, zone, day, now)
  for (const a of data.animals) if (a.unnamed) nameAnimal(data, a)
  labelAnimals(data)
  if (data.block != null) {
    data.blockId = uuid()
    for (const t of data.tasks)
      if (lookup(data.animals, t.animal).i === 0 && meal(t.label) === 'breakfast') t.blockA = true
  }
  for (const r of data.routines) syncRoutine(data, r, zone, now)
  if (/^(family\d|dogs|shelter|wild)$/.test(slot)) data.history = demoHistory(data)
  return refreshAlerts(data, now)
}
// A new demo has no past, so the demos get six fictional days. They are kept apart
// from the real tasks and messages: they only show in the seven-day history.
function demoHistory(d) {
  // One row for each kind of care, with its days inside, so undo copies stay small.
  const rows = new Map(),
    name = (id) => lookup(d.caregivers, id)?.name || ''
  let n = 0
  const add = (r, back, more = {}) => {
    const day = Records.offsetDay(d.day, -back)
    // Nothing is shown from before an animal arrived.
    if (lookup(d.animals, r.animal)?.arrived > day) return
    const [h, m] = r.time.split(':').map(Number),
      at = Math.min(1439, h * 60 + m + ((back * 7 + n++ * 5) % 19)),
      time = String(Math.floor(at / 60)).padStart(2, '0') + ':' + String(at % 60).padStart(2, '0')
    if (!rows.has(r))
      rows.set(r, {
        animal: r.animal,
        label: r.label,
        time: r.time,
        by: name(r.owner),
        routine: r.kind ? r.id : '',
        days: {},
      })
    rows.get(r).days[day] = more.missed ? 'missed' : more.done === false ? '' : time
  }
  const daily = [
    ...d.routines.filter((r) => r.kind !== 'cleaning').map((r) => ({ ...r, label: Records.taskLabel(r) })),
    ...d.tasks.filter((t) => !t.routine),
  ]
  const cleaning = d.routines
    .filter((r) => r.kind === 'cleaning' && r.last)
    .map((r) => ({ ...r, time: r.time || '10:00' }))
  for (let back = 6; back; back--) {
    const day = Records.offsetDay(d.day, -back)
    for (const r of daily)
      add(
        r,
        back,
        r.kind === 'medicine' && back === 2
          ? { done: false, missed: true }
          : (r.label === 'Evening walk' && back === 3) || (r.label === 'Playtime' && back === 4)
            ? { done: false }
            : {}
      )
    for (const r of cleaning) {
      const gap = Records.days(r.last, day),
        due = gap <= 0 ? gap % r.every === 0 : gap >= r.every
      if (due) add(r, back, gap > 0 ? { done: false } : {})
    }
  }
  return [...rows.values()]
}
// Saved care from the six days before today. Only the seven-day history reads it.
function pastCare(d, day) {
  const from = Records.offsetDay(day, -6),
    inside = (x) => x.day >= from && x.day < day
  return [
    ...(d.history || [])
      .flatMap(({ days, ...r }) =>
        // Family demos made on the first day of v1.2.0 have one row for each day.
        days
          ? Object.entries(days).map(([day, at]) => ({
              ...r,
              day,
              done: /:/.test(at),
              missed: at === 'missed',
              at: /:/.test(at) ? at : '',
            }))
          : [r]
      )
      .filter(inside)
      // The sample week was made with the first caregivers, so the first match is the right one.
      .map((r) => ({ ...r, person: d.caregivers.find((c) => c.name === r.by)?.id })),
    ...d.tasks
      .filter((t) => inside(t) && !t.cancelled)
      .map((t) => {
        const m = t.done && lookup(d.messages, t.source)
        return {
          id: t.id,
          animal: t.animal,
          label: t.label,
          time: t.time,
          day: t.day,
          done: t.done,
          by: m ? m.by : lookup(d.caregivers, t.owner)?.name || '',
          person: m ? m.author : t.owner,
          at: m ? m.time : '',
          routine: t.routine || '',
          message: t.source,
        }
      }),
  ]
}
function stamp(group, r, zone, day, now) {
  r.createdAt ??= now
  r.updatedAt = now
  if (group === 'routines') r.since ??= day
  if (group === 'tasks' || group === 'messages') {
    r.day = r.importDay || day
    r.at = r.time === 'Time unknown' ? now : Records.utc(zone, r.day, r.time)
  }
  if (group === 'medical') {
    r.at = Records.utc(zone, r.date, '12:00')
    if (r.follow) r.followAt = Records.utc(zone, r.follow, '12:00')
  }
}
function refreshAlerts(d, now) {
  const prior = d.alerts || []
  d.alerts = []
  function add(source, type) {
    d.alerts.push(
      prior.find((a) => a.source === source && a.type === type) || {
        id: uuid(),
        source,
        type,
        createdAt: now,
      }
    )
  }
  if ([0, 1, 3].includes(d.block)) add(d.blockId, 'block')
  for (const r of d.reports)
    if (!r.outcome || (r.outcome === 'Not given' && !r.followUp))
      add(r.id, r.outcome ? 'missed' : 'unconfirmed')
  for (const r of d.repeats) if (!r.closed) add(r.id, 'repeat')
  for (const c of d.concerns || []) if (c.open) add(c.id, 'concern')
  for (const r of lateCleaning(d)) add(r.id, 'cleaning')
  for (const a of d.animals) if (Records.stayEnded(a, d.day)) add(a.id, 'stay')
  return d
}
// Saved workspaces from before care cards have no cards and only a day count.
function openBody(body) {
  const d = JSON.parse(body)
  d.routines ??= []
  if (d.info.centre)
    for (const a of d.animals)
      a.arrived ??= Records.offsetDay(a.createdAt.slice(0, 10), -Math.min(a.days || 0, 36500))
  return d
}
const present = (d, id) => {
  const a = lookup(d.animals, id)
  return !!a && !a.archived
}
const lateCleaning = (d) =>
  d.routines.filter(
    (r) =>
      r.kind === 'cleaning' &&
      !r.stopped &&
      present(d, r.animal) &&
      Records.cleaning(r, d.day).level === 'warning'
  )
// Keeps today's plan in step with a card. Finished care is never touched.
function syncRoutine(d, r, zone, now) {
  const wanted =
    !r.stopped && present(d, r.animal) && (r.kind !== 'cleaning' || Records.cleaning(r, d.day).late >= 0)
  const label = Records.taskLabel(r),
    time = r.time || '10:00',
    person = lookup(d.caregivers, r.owner),
    owner = person && !person.inactive ? person.id : d.caregivers[0].id
  const today = d.tasks.filter((t) => t.day === d.day && !t.cancelled && t.animal === r.animal)
  let t = today.find((t) => t.routine === r.id)
  if (!wanted) {
    if (t && !t.done && (r.stopped || r.kind === 'cleaning')) {
      t.cancelled = true
      t.updatedAt = now
    }
    return
  }
  if (!t) {
    // The same care already planned by hand becomes the card's task for today.
    const kind = meal(label),
      free = today.filter((t) => !t.routine && !t.exception)
    t =
      free.find((t) => t.label.toLowerCase() === label.toLowerCase()) ||
      (kind &&
        (free.find((t) => meal(t.label) === kind) || free.find((t) => meal(t.label) === 'meal' && !t.done)))
    if (t) t.routine = r.id
  }
  if (t?.done) {
    noteCleaning(d, t, now)
    return
  }
  if (!t) {
    t = {
      id: uuid(),
      animal: r.animal,
      owner,
      label,
      time,
      done: false,
      cancelled: false,
      source: null,
      exception: '',
      routine: r.id,
    }
    d.tasks.push(t)
  } else if (!t.blockA) Object.assign(t, { owner, label, time })
  // A time that a clock change skips still gets a task.
  try {
    stamp('tasks', t, zone, d.day, now)
  } catch {
    t.at = now
    t.day = d.day
  }
}
function noteCleaning(d, t, now) {
  const r = t.done && t.routine && lookup(d.routines, t.routine)
  if (r?.kind === 'cleaning') {
    rememberCleaning(r, r, d.day)
    Object.assign(r, { last: d.day, by: lookup(d.messages, t.source)?.by || '', updatedAt: now })
  }
}
// The date before is kept for the history, once for each day and at most ten.
function rememberCleaning(r, old, last) {
  const past = (old.past || []).filter((x) => x.last !== last && x.last !== old.last)
  if (old.last && old.last !== last) past.push({ last: old.last, by: old.by })
  if (past.length) r.past = past.slice(-10)
  else delete r.past
}
// Numbers are counted per description and never used twice.
function nameAnimal(d, r, old) {
  r.base = Records.describe(r)
  const key = r.base.toLowerCase()
  d.numbers ??= {}
  if (old?.unnamed && old.base?.toLowerCase() === key) r.number = old.number
  else r.number = d.numbers[key] = (Object.hasOwn(d.numbers, key) ? d.numbers[key] : 0) + 1
  r.name = r.base + ' ' + r.number
}
function labelAnimals(d) {
  const taken = new Set(d.animals.filter((a) => !a.unnamed).map((a) => a.name.trim().toLowerCase()))
  for (const a of d.animals)
    if (a.unnamed)
      a.name =
        d.numbers[a.base.toLowerCase()] > 1 || taken.has(a.base.toLowerCase())
          ? a.base + ' ' + a.number
          : a.base
}
function roll(d, day) {
  if (d.day !== day) {
    d.block = null
    d.triedMeal = false
    d.triedMed = false
    d.day = day
  }
  return d
}
function view(row, now) {
  const day = Records.local(row.zone, now).slice(0, 10)
  const data = refreshAlerts(roll(openBody(row.body), day), now)
  data.past = pastCare(data, day)
  delete data.history
  data.tasks = data.tasks.filter((x) => x.day === day)
  data.handovers = (data.handovers || []).filter((x) => x.day === day)
  const who = actor(row, data)
  return {
    id: row.id,
    slot: row.slot,
    zone: row.zone,
    revision: row.revision,
    day,
    data,
    undo: (mayUndo(data, who) && row.undo) || '',
    owner: who.owner,
    me: who.me,
    full: who.full,
    people: row.people || '',
    invited: !!row.invited,
    seen: ages(row, Date.parse(now)),
  }
}
// Seconds since each person last had the workspace open, so clocks need not agree.
function ages(row, now) {
  return Object.fromEntries(
    (row.seen || '')
      .split(',')
      .filter(Boolean)
      .map((x) => x.split(':'))
      .map(([id, at]) => [id, Math.max(0, Math.round((now - at) / 1000))])
  )
}
// The creator always holds the first caregiver. Everyone else holds the
// caregiver stored with their membership. The browser never chooses this.
function actor(row, data) {
  const joined = (row.people || '').split(',').filter(Boolean)
  const owner = !row.claim,
    me = owner ? data.caregivers[0].id : row.claim
  // People who join by invite start with limited access: they view, chat and log care.
  return {
    owner,
    me,
    full: owner || !!lookup(data.caregivers, me)?.full,
    joined,
    shared: joined.length > 0,
    speaks: (id) => id === me || (owner && (!joined.length || (data.info.demo && !joined.includes(id)))),
  }
}
// Undo is for your own change, and only while it is still the latest one.
function mayUndo(data, who) {
  return data.editor === undefined ? who.owner : data.editor === who.me
}
// Care cards start every day again. A demo also repeats its other tasks.
function newDay(d, day, zone, now) {
  const last = d.day
  roll(d, day)
  if (d.info.demo)
    for (const t of d.tasks.filter((t) => t.day === last && !t.cancelled && !t.exception && !t.routine)) {
      const owner = lookup(d.caregivers, t.owner)
      const next = {
        id: uuid(),
        animal: t.animal,
        owner: owner.inactive ? d.caregivers[0].id : owner.id,
        label: t.label,
        time: t.time,
        done: false,
        cancelled: false,
        source: null,
        exception: '',
      }
      stamp('tasks', next, zone, day, now)
      d.tasks.push(next)
    }
  for (const r of d.routines) syncRoutine(d, r, zone, now)
  d.editor = null
  return refreshAlerts(d, now)
}

export {
  actor,
  ages,
  labelAnimals,
  lateCleaning,
  makeWorkspace,
  mayUndo,
  nameAnimal,
  newDay,
  noteCleaning,
  openBody,
  present,
  refreshAlerts,
  rememberCleaning,
  roll,
  stamp,
  syncRoutine,
  view,
}
