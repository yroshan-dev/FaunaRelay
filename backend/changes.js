// Every change a person saves is checked here before it reaches the database.
import { check, clock, date, fields, flag, lookup, meal, medication, text, validId } from './helpers.js'
import {
  labelAnimals,
  nameAnimal,
  noteCleaning,
  rememberCleaning,
  present,
  refreshAlerts,
  stamp,
  syncRoutine,
} from './workspace.js'
import { Records } from '../shared/records.js'

function setCaregiver(r, old, d) {
  fields(r, 'id name role duty inactive full kind')
  check(r.kind === undefined || (!!d && Records.accessKinds(!!d.info.centre).includes(r.kind)))
  check(r.full === (Records.fullKind(r.kind) ? true : undefined))
  text(r.name, 120)
  text(r.role, 120, true)
  text(r.duty, 1500, true)
  check(flag(r.inactive) && !old?.inactive && !/^kiko$/i.test(r.name.trim()) && !r.name.includes(' · '))
}
function setAnimal(r, old, d) {
  fields(
    r,
    'id name i type breed age reason days sex notes color tint sample archived arrived until left outcome stays tag skip unnamed base number nophoto bg'
  )
  text(r.type, 150)
  for (const key of ['breed', 'age', 'reason', 'notes', 'color'])
    text(r[key] ?? '', key === 'notes' ? 4000 : 300, true)
  check(Number.isInteger(r.i) && r.i >= 0 && r.i < 18 && ['Unknown', 'Male', 'Female'].includes(r.sex))
  check(Number.isInteger(r.days) && r.days >= 0 && r.days <= 1000000 && !/[-−]\s*\d/.test(r.age))
  check(
    r.sample === undefined || r.sample === '' || (typeof r.sample === 'string' && r.sample === old?.sample)
  )
  check(r.tint === undefined || (Number.isInteger(r.tint) && r.tint >= 0 && r.tint <= 10))
  check(r.bg === undefined || (Number.isInteger(r.bg) && r.bg >= 1 && r.bg <= 6))
  check(r.archived === undefined || flag(r.archived))
  check(r.nophoto === undefined || flag(r.nophoto))
  check(/^(?:(?:meals|vaccines|cleaning)(?: (?!$)|$))*$/.test(r.skip ?? ''))
  if (d.info.centre) checkStay(r, old, d)
  else check(!r.unnamed && !r.arrived && !r.until && !r.left && !r.outcome && !r.stays?.length && !r.tag)
  if (r.unnamed) nameAnimal(d, r, old)
  else {
    text(r.name, 150)
    delete r.unnamed
    delete r.base
    delete r.number
  }
  if (r.archived && !old?.archived) {
    check(
      !d.reports.some(
        (x) => (!x.animal || x.animal === r.id) && (!x.outcome || (x.outcome === 'Not given' && !x.followUp))
      )
    )
    check(!d.repeats.some((x) => !x.closed && x.animal === r.id))
    check(!(d.concerns || []).some((x) => x.open && x.animal === r.id))
    check(![0, 1, 3].includes(d.block) || !d.tasks.some((t) => t.animal === r.id && t.blockA))
  }
}
function checkStay(r, old, d) {
  check(r.unnamed === undefined || flag(r.unnamed))
  text(r.tag ?? '', 60, true)
  r.arrived = r.arrived || old?.arrived || d.day
  check(date(r.arrived) && r.arrived <= d.day)
  check(!r.until || (date(r.until) && r.until >= r.arrived))
  check(!r.left === !r.outcome)
  if (r.left) {
    check(date(r.left) && r.left >= r.arrived && r.left <= d.day && Records.outcomes.includes(r.outcome))
    r.archived = true
  }
  check(r.stays === undefined || (Array.isArray(r.stays) && r.stays.length <= 20))
  for (const x of r.stays || []) {
    fields(x, 'arrived left outcome')
    check(date(x.arrived) && date(x.left) && Records.outcomes.includes(x.outcome))
  }
}
function setRoutine(r, old, d) {
  fields(r, 'id animal owner kind label detail type time every last by stopped')
  check(
    ['meal', 'medicine', 'walk', 'cleaning'].includes(r.kind) &&
      lookup(d.animals, r.animal) &&
      flag(r.stopped) &&
      !old?.stopped
  )
  check(
    old
      ? old.kind === r.kind && old.animal === r.animal
      : !lookup(d.animals, r.animal).archived && d.routines.length < 600
  )
  check(lookup(d.caregivers, r.owner) && (!lookup(d.caregivers, r.owner).inactive || old?.owner === r.owner))
  text(r.label, 100)
  text(r.detail, 300, true)
  text(r.type, 40, true)
  text(r.by, 120, true)
  if (old) {
    r.since = old.since
    // The date before is kept, so cleaning marked on the card stays in the history.
    rememberCleaning(r, old, r.last)
  }
  if (r.kind === 'cleaning') {
    check(
      Number.isInteger(r.every) &&
        r.every >= 1 &&
        r.every <= 365 &&
        (r.last === '' || (date(r.last) && r.last <= d.day)) &&
        (r.time === '' || clock(r.time))
    )
    check(r.by === '' || r.by === old?.by || d.caregivers.some((c) => c.name === r.by))
  } else check(clock(r.time) && r.every === 0 && r.last === '' && r.by === '')
  const other = d.routines.filter(
    (x) => x.id !== r.id && !x.stopped && x.animal === r.animal && x.kind === r.kind
  )
  if (r.kind === 'meal')
    check(
      ['Breakfast', 'Lunch', 'Dinner'].includes(r.label) &&
        (r.stopped || !other.some((x) => x.label === r.label)),
      409
    )
  if (r.kind === 'walk') check(!Records.wild(lookup(d.animals, r.animal).i))
  if (['walk', 'cleaning'].includes(r.kind)) check(!medication(r.label) && !meal(r.label))
}
function addMedicalRecord(r, old, d, who) {
  fields(r, 'id animal category date title clinic details follow by urgency followed')
  check(
    r.urgency === undefined ||
      (r.category === 'Veterinary visit' && ['Routine', 'Urgent', 'Emergency'].includes(r.urgency))
  )
  check(
    r.followed === undefined ||
      (old && r.follow && r.category !== 'Vaccination' && date(r.followed) && r.followed <= d.day)
  )
  // A saved record stays as it is. Only the type of a vet visit can be corrected, and a
  // follow-up marked as done.
  if (old) {
    for (const k of ['animal', 'category', 'date', 'title', 'clinic', 'details', 'follow', 'by'])
      check((r[k] || '') === (old[k] || ''))
    // Once done, a follow-up stays done, and never before the visit itself.
    check(old.followed ? r.followed === old.followed : !r.followed || r.followed >= r.date)
    check(!lookup(d.animals, r.animal)?.archived)
    if (old.author) r.author = old.author
    return
  }
  check(lookup(d.animals, r.animal) && !lookup(d.animals, r.animal).archived)
  check(
    ['Veterinary visit', 'Vaccination', 'Allergy', 'Condition', 'Procedure', 'Lab result', 'Other'].includes(
      r.category
    )
  )
  text(r.title, 250)
  text(r.clinic, 250)
  text(r.by, 120)
  text(r.details, 1500, true)
  check(date(r.date) && r.date <= d.day && (r.follow === '' || (date(r.follow) && r.follow >= r.date)))
  const author = d.caregivers.find((x) => x.name === r.by && !x.inactive)
  check(author)
  check(who.speaks(author.id), 403)
  r.author = author.id
}
function addMessage(r, old, d, who) {
  fields(r, 'id author by text time importDay evidence distinction')
  text(r.evidence ?? '', 500, true)
  text(r.distinction ?? '', 500, true)
  check(!old)
  text(r.by, 150)
  text(r.text, 5500)
  text(r.time, 32)
  check(r.importDay === '' || date(r.importDay))
  check(
    r.time === 'Time unknown' ||
      /^(?:(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?|(?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s*[ap]m)$/i.test(
        r.time
      )
  )
  if (r.author !== null) {
    check(lookup(d.caregivers, r.author)?.name === r.by && !lookup(d.caregivers, r.author).inactive)
    check(who.speaks(r.author), 403)
  } else check(r.by === 'Kiko' || r.by === 'Imported' || r.by.endsWith(' · Imported'))
}
function taskFields(r, d) {
  fields(r, 'id animal owner label time done source cancelled exception')
  check(
    validId(r.id) &&
      lookup(d.animals, r.animal) &&
      lookup(d.caregivers, r.owner) &&
      !lookup(d.caregivers, r.owner).inactive
  )
  text(r.label, 200)
  text(r.exception, 500, true)
  check(clock(r.time) && flag(r.done) && flag(r.cancelled) && !(r.cancelled && r.done))
  check(r.done ? !!lookup(d.messages, r.source) : r.source === null)
}
function completeTask(r, old, d) {
  taskFields(r, d)
  check(!old?.done && !old?.cancelled && (!old || old.day === d.day))
  if (r.done) {
    check(
      old &&
        r.label === old.label &&
        r.animal === old.animal &&
        r.time === old.time &&
        !lookup(d.animals, r.animal).archived
    )
    check(!d.tasks.some((t) => t.done && t.source === r.source))
  }
  if (r.exception && r.exception !== old?.exception)
    check(
      !r.done &&
        r.exception.trim() &&
        d.repeats.some((x) => !x.closed && x.animal === r.animal && x.proposed.label === r.label)
    )
  if (old?.blockA) r.blockA = true
  if (old?.routine) r.routine = old.routine
  if (r.done && medication(r.label)) check(!d.info.sitter)
}
function reviewMedication(r, old, d, who) {
  fields(r, 'id message author animal outcome confirmation followUp')
  const m = lookup(d.messages, r.message)
  check(
    m &&
      (medication(m.text) || m.medicine) &&
      m.author === r.author &&
      (!r.animal || lookup(d.animals, r.animal))
  )
  check(r.animal === null || validId(r.animal))
  check(!d.reports.some((x) => x.message === r.message && x.id !== r.id))
  if (!old) {
    check(!r.outcome && !r.confirmation && !r.followUp)
    const words = (v) =>
      ' ' +
      v
        .toLowerCase()
        .replace(/[^\p{L}\d]+/gu, ' ')
        .trim() +
      ' '
    const matches = d.animals.filter((a) => words(m.text).includes(words(a.name)))
    check(r.animal === (matches.length === 1 ? matches[0].id : null))
  } else {
    check(
      !d.info.sitter &&
        old.message === r.message &&
        old.author === r.author &&
        (!old.animal || old.animal === r.animal)
    )
    if (old.outcome)
      check(
        old.outcome === 'Not given' &&
          !old.followUp &&
          r.followUp &&
          r.outcome === old.outcome &&
          r.confirmation === old.confirmation
      )
  }
  check(['', 'Given', 'Not given', 'Linked to existing record'].includes(r.outcome))
  if (!r.outcome) check(r.confirmation === null && r.followUp === null)
  else {
    const answer = lookup(d.messages, r.confirmation)
    check(r.animal && answer && answer.author && r.confirmation !== r.message)
    if (
      r.outcome !== 'Linked to existing record' &&
      Records.reviewers(d.caregivers, who.joined, !!d.info.demo).some((c) => c.id !== r.author)
    )
      check(answer.author !== r.author)
    if (r.followUp !== null) check(r.outcome === 'Not given' && lookup(d.messages, r.followUp))
  }
}
function mealAlert(r, old, d) {
  fields(r, 'id message animal source existing editingTask proposed label time closed')
  taskFields(r.proposed, d)
  text(r.label, 200)
  check(
    lookup(d.messages, r.message)?.by === 'Kiko' &&
      r.proposed.animal === r.animal &&
      meal(r.label) &&
      clock(r.time) &&
      flag(r.closed)
  )
  if (!old)
    check(
      !r.closed &&
        d.tasks.some(
          (t) =>
            t.day === d.day &&
            t.animal === r.animal &&
            !t.cancelled &&
            t.label === r.label &&
            t.time === r.time
        )
    )
  check(!old?.closed && (!old || (r.message === old.message && r.animal === old.animal)))
  for (const key of ['existing', 'editingTask']) check(r[key] === null || lookup(d.tasks, r[key]))
  check(r.source === null || lookup(d.messages, r.source))
}
function doses(d, animal) {
  return new Set([
    ...d.tasks.filter((t) => t.animal === animal && t.done && medication(t.label)).map((t) => t.source),
    ...d.reports.filter((r) => r.animal === animal && r.outcome === 'Given').map((r) => r.confirmation),
  ])
}
function verifyCompletion(d, before, row, source, zone, now) {
  const m = lookup(d.messages, source),
    animal = row.animal
  const previous = doses(before, animal)
  if (previous.has(source)) {
    check(!row.outcome || row.outcome === 'Linked to existing record')
    return
  }
  check(!lookup(before.messages, source) && m.author && m.day === d.day && m.time !== 'Time unknown')
  if (!row.blockA) check(m.at <= now)
  if (!row.outcome && medication(row.label)) {
    check(
      !d.reports.some(
        (r) =>
          (!r.animal || r.animal === animal) && (!r.outcome || (r.outcome === 'Not given' && !r.followUp))
      ),
      409
    )
  }
  if (row.outcome === 'Not given') {
    check(m.evidence?.trim().length >= 4)
    return
  }
  if (row.outcome || medication(row.label)) {
    check(!d.info.sitter && row.outcome !== 'Linked to existing record')
    check(m.evidence?.trim().length >= 4 && new Set(m.evidence.trim().toLowerCase()).size >= 3)
    const others = [...doses(d, animal)].filter((id) => id !== source && lookup(d.messages, id).day === d.day)
    if (others.length) {
      check(m.distinction?.trim().length > 0 && others.every((id) => previous.has(id)), 409)
      check(
        others.every((id) => lookup(d.messages, id).at !== m.at),
        409
      )
    }
  }
}
// Limited access. Everything else an invited person says goes through the chat,
// where Kiko logs finished care and drafts the rest for someone with full access.
function limitedChange(group, r, old, d, who) {
  if (group === 'messages')
    return check(!old && (r.author === who.me || (r.author === null && r.by === 'Kiko')), 403)
  if (group === 'tasks')
    return check(
      old &&
        r.done &&
        !medication(old.label) &&
        r.owner === old.owner &&
        (r.exception || '') === (old.exception || ''),
      403
    )
  if (group === 'reports') return check(!old, 403)
  if (group === 'repeats') return check(!old || r.closed, 403)
  // "Mark as done" on a cleaning card that is not due today.
  check(group === 'routines' && old && old.kind === 'cleaning' && !old.stopped, 403)
  check(
    r.by === lookup(d.caregivers, who.me).name &&
      date(r.last) &&
      r.last <= d.day &&
      (!old.last || r.last >= old.last),
    403
  )
  for (const k of ['animal', 'owner', 'kind', 'label', 'detail', 'type', 'time', 'every', 'stopped'])
    check((r[k] || '') === (old[k] || ''), 403)
}
function applyChanges(before, changes, zone, now, who) {
  const d = structuredClone(before)
  const handlers = {
    caregivers: setCaregiver,
    animals: setAnimal,
    medical: addMedicalRecord,
    routines: setRoutine,
    messages: addMessage,
    tasks: completeTask,
    reports: reviewMedication,
    repeats: mealAlert,
  }
  const seen = new Set(Records.collections.flatMap((k) => d[k].map((x) => x.id)))
  const changed = new Set()
  check(Array.isArray(changes) && changes.length <= 250)
  for (const item of changes) {
    fields(item, 'group value')
    const { group, value: r } = item
    check(typeof group === 'string')
    if (group === 'block') {
      check(who.owner, 403)
      check((d.block === 0 && r === 1) || (d.block === 1 && [2, 3].includes(r)))
      d.block = r
      continue
    }
    if (group === 'triedMeal' || group === 'triedMed') {
      check(who.full, 403)
      check(r === true)
      d[group] = r
      continue
    }
    check(typeof group === 'string' && Object.hasOwn(handlers, group) && validId(r?.id) && !changed.has(r.id))
    if (group === 'caregivers') check(who.owner, 403)
    if (d.info.sitter) check(['tasks', 'messages', 'reports', 'repeats'].includes(group))
    const rows = d[group],
      old = lookup(rows, r.id)
    check(old || !seen.has(r.id))
    changed.add(r.id)
    if (d.info.sitter && group === 'tasks') check(old && r.done)
    if (!who.full) limitedChange(group, r, old, d, who)
    handlers[group](r, old, d, who)
    if (old) r.createdAt = old.createdAt
    stamp(group, r, zone, d.day, now)
    if (old) rows[rows.indexOf(old)] = r
    else rows.push(r)
  }
  labelAnimals(d)
  for (const t of d.tasks) if (changed.has(t.id)) noteCleaning(d, t, now)
  for (const r of d.routines)
    if (
      changed.has(r.id) ||
      (changed.has(r.animal) && lookup(before.animals, r.animal)?.archived && present(d, r.animal))
    )
      syncRoutine(d, r, zone, now)
  // Kiko speaks only through a repeat-meal review created in the same change.
  for (const m of d.messages)
    if (changed.has(m.id) && m.by === 'Kiko')
      check(
        d.repeats.some((r) => changed.has(r.id) && r.message === m.id),
        403
      )
  for (const group of ['animals', 'caregivers']) {
    const active = d[group].filter((x) => !x.inactive)
    check(active.length === new Set(active.map((x) => x.name.trim().toLowerCase())).size)
  }
  check(!d.caregivers[0].inactive)
  d.editor = who.me
  for (const r of d.reports)
    if (changed.has(r.id) && r.outcome && !lookup(before.reports, r.id)?.outcome) {
      verifyCompletion(d, before, r, r.confirmation, zone, now)
      const linked = d.tasks.find((t) => t.source === r.confirmation)
      if (linked) check(linked.animal === r.animal && medication(linked.label) && r.outcome !== 'Not given')
    }
  for (const t of d.tasks)
    if (changed.has(t.id) && !t.cancelled) {
      if (t.done && t.exception)
        check(
          !before.tasks.some(
            (x) =>
              x.done &&
              x.animal === t.animal &&
              x.day === d.day &&
              meal(x.label) === meal(t.label) &&
              lookup(d.messages, x.source).at === lookup(d.messages, t.source).at
          ),
          409
        )
      if (t.done) verifyCompletion(d, before, t, t.source, zone, now)
      const kind = meal(t.label)
      if (kind && !t.exception) {
        check(
          !d.tasks.some(
            (x) =>
              x.day === d.day &&
              x.id !== t.id &&
              !x.cancelled &&
              x.animal === t.animal &&
              !x.exception &&
              meal(x.label) &&
              (kind === meal(x.label) || kind === 'meal' || meal(x.label) === 'meal')
          ),
          409
        )
      }
      if (t.exception && t.exception !== lookup(before.tasks, t.id)?.exception) {
        const review = d.repeats.find(
          (x) => changed.has(x.id) && x.closed && x.animal === t.animal && x.proposed.label === t.label
        )
        check(review && !lookup(before.repeats, review.id)?.closed && lookup(before.repeats, review.id))
        check((review.editingTask || review.existing || review.proposed.id) === t.id)
      }
    }
  return refreshAlerts(d, now)
}
// A reset demo keeps everyone who joined, under the caregiver they chose.
function keepSeats(before, next, row) {
  const seats = [before.caregivers[0].id, ...(row.people || '').split(',').filter(Boolean)]
  let body = JSON.stringify(next)
  const missing = []
  for (const id of seats) {
    const old = lookup(before.caregivers, id)
    if (!old) continue
    const same = id === seats[0] ? next.caregivers[0] : next.caregivers.find((c) => c.name === old.name)
    if (same) body = body.replaceAll(same.id, id)
    else missing.push(old)
  }
  next = JSON.parse(body)
  next.caregivers.push(...missing)
  for (const id of seats) {
    const was = lookup(before.caregivers, id),
      is = lookup(next.caregivers, id)
    if (was && is) for (const k of ['kind', 'full']) if (was[k]) is[k] = was[k]
  }
  return next
}

export { applyChanges, keepSeats, setCaregiver }
