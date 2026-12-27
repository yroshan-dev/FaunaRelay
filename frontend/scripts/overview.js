// Care at a glance: one place that works out how an animal is doing today and what
// was recorded this week. Every screen and PDF reads it, so they always agree.
// It has no records of its own, and it never guesses: care nobody logged is "not logged".
const careKinds = {
  meal: 'Feeding',
  medicine: 'Medicine',
  cleaning: 'Cleaning',
  walk: 'Walks and play',
  other: 'Other care',
}
const careKind = (t) =>
  medication(t.label)
    ? 'medicine'
    : meal(t)
      ? 'meal'
      : cleanJob(t)
        ? 'cleaning'
        : /\b(walk\w*|play\w*|enrich\w*|exercise|training)\b/i.test(t.label)
          ? 'walk'
          : 'other'
// Medicine someone already reported waits for a person to check it. Calling it "not logged"
// could lead to a second dose.
const doseReported = (t) => medication(t.label) && s.med.some((r) => r.pet === t.pet && medOpen(r))
const isLate = (t) => !t.done && t.time < clock() && !doseReported(t)
// Confirmed medicine that belongs to no planned task.
const givenAt = (at) =>
  s.med.filter(
    (r) =>
      r.outcome === 'Given' &&
      r.confirmation === at &&
      !s.tasks.some((t) => t.done && t.source === at) &&
      !(s.past || []).some((t) => t.done && t.msg === at)
  )
const listNames = (list) => list.join(', ').replace(/, ([^,]*)$/, ' and $1')
const agoText = (n) => (n < 1 ? 'today' : n === 1 ? 'yesterday' : n + ' days ago')
const leftText = (n) =>
  n < 0
    ? 'was due ' + agoText(-n)
    : n === 0
      ? 'due today'
      : n === 1
        ? 'due tomorrow'
        : 'due in ' + n + ' days'
const gapLength = (n) =>
  n >= 45
    ? Records.count(Math.round(n / 30.44), 'month')
    : n % 7 === 0
      ? Records.count(n / 7, 'week')
      : Records.count(n, 'day')
const visitKinds = ['Routine', 'Urgent', 'Emergency']

// Only the newest record of each vaccine counts.
function vaccineDates(p) {
  const all = vaccinesOf(p),
    day = localDay()
  return all
    .filter((r, n) => all.findIndex((x) => x.title.toLowerCase() === r.title.toLowerCase()) === n)
    .map((r) => ({
      title: r.title,
      last: r.date,
      ago: Records.days(r.date, day),
      next: r.follow || '',
      left: r.follow ? Records.days(day, r.follow) : null,
      span: r.follow ? Records.days(r.date, r.follow) : 0,
    }))
    .sort((a, b) => (a.next || '9').localeCompare(b.next || '9'))
}
// A follow-up is open until a person marks it as done. Another visit may be about something else.
function followUps(p) {
  return (p.health || [])
    .filter((r) => r.follow && !r.followed && r.category !== 'Vaccination')
    .map((r) => ({ uid: r.uid, title: r.title, next: r.follow, left: Records.days(localDay(), r.follow) }))
    .sort((a, b) => a.next.localeCompare(b.next))
}
function vetVisits(p) {
  const list = (p.health || [])
      .filter((r) => r.category === 'Veterinary visit')
      .sort((a, b) => b.date.localeCompare(a.date)),
    last = list[0]
  return {
    total: list.length,
    last: last?.date || '',
    ago: last ? Records.days(last.date, localDay()) : -1,
    kinds: [
      ...visitKinds.map((k) => [k.toLowerCase(), list.filter((r) => r.urgency === k).length]),
      ['no type', list.filter((r) => !r.urgency).length],
    ].filter((x) => x[1]),
  }
}
const followName = (title) => (/follow-?up$/i.test(title.trim()) ? title : title + ' follow-up')
// Vaccines and follow-ups due soon, or whose date has passed.
const dueSoon = (p, within = 7) =>
  [
    ...vaccineDates(p)
      .filter((v) => v.next)
      .map((v) => ({ ...v, title: v.title + ' vaccine' })),
    ...followUps(p).map((v) => ({ ...v, title: followName(v.title) })),
  ]
    .filter((v) => v.left <= within)
    .sort((a, b) => a.left - b.left)

// "check" needs a person to look, "late" is planned care nobody logged, "due" is a date coming up.
function careStatus(i) {
  const p = s.pets[i],
    mine = p.archived ? [] : activeTasks().filter((t) => t.pet === i),
    issues = [],
    add = (level, text) => issues.push({ level, text })
  if (!p.archived) {
    for (const c of s.concerns || []) if (c.pet === i) add('check', (c.urgent ? 'Urgent: ' : '') + c.what)
    const doses = s.med.filter((r) => r.pet === i && medOpen(r))
    for (const r of doses) add('check', r.outcome ? 'Dose missed' : 'Medicine not confirmed')
    if ((s.repeats || []).some((r) => !r.closed && r.pet === i)) add('check', 'Possible repeat meal')
    const block = mine.find((t) => t.blockA)
    if (block && ([0, 1].includes(s.block) ? !block.done : s.block === 3))
      add('check', block.label + ' needs checking')
    const overdue = lateCleaning().filter((r) => r.pet === i)
    for (const r of overdue) add('check', r.label + ' is overdue')
    if (Records.stayEnded(p, localDay())) add('check', 'Leaving date passed')
    const dates = dueSoon(p)
    for (const v of dates) if (v.left < 0) add('check', v.title + ' date passed')
    for (const t of mine)
      if (
        isLate(t) &&
        !(t.blockA && s.block != null) &&
        !(doses.length && medication(t.label)) &&
        !overdue.some((r) => r.uid && r.uid === t.routine)
      )
        add('late', t.label + ' not logged')
    for (const v of dates) if (v.left >= 0) add('due', v.title + ' ' + leftText(v.left))
  }
  const done = mine.filter((t) => t.done).length,
    total = mine.length,
    level = issues[0]?.level || (total && done === total ? 'done' : '')
  return {
    done,
    total,
    issues,
    level,
    label: issues.length
      ? issues[0].text
      : !total
        ? 'Nothing planned today'
        : done === total
          ? 'Today’s care logged'
          : total - done + ' still to do today',
  }
}
const needsAttention = (i) => ['check', 'late'].includes(careStatus(i).level)
const statusRank = { check: 0, late: 1 }
const byStatus = (list) => {
  const rank = new Map(list.map((i) => [i, statusRank[careStatus(i).level] ?? 2]))
  return [...list].sort((a, b) => rank.get(a) - rank.get(b) || a - b)
}
const statusMark = { check: '!', late: '○', due: '◷', done: '✓' }
function statusChip(c) {
  return (
    '<span class="status ' +
    (c.level || 'open') +
    '">' +
    (statusMark[c.level] ? '<i aria-hidden=true>' + statusMark[c.level] + '</i>' : '') +
    esc(c.label) +
    (c.issues.length > 1 ? ' <small>+' + (c.issues.length - 1) + '</small>' : '') +
    '</span>'
  )
}
const careCount = (c) => (c.total ? c.done + ' of ' + c.total + ' logged' : '')

// What was recorded for one animal on one day. "n" counts back from today.
function dayCare(i, n) {
  const day = localDay(-n),
    past = s.past || []
  const list = n
    ? past
        .filter((t) => t.pet === i && t.day === day)
        .map((t) => ({
          ...t,
          state: t.done ? 'done' : t.missed ? 'missed' : 'late',
        }))
    : activeTasks()
        .filter((t) => t.pet === i)
        .map((t) => ({
          ...t,
          by: t.done ? saidBy(s.messages[t.source]) : s.members[t.owner],
          at: t.done ? taskTime(t) : '',
          state: t.done ? 'done' : isLate(t) ? 'late' : 'wait',
        }))
  // A cleaning job that stays open is one job, not a new miss every day.
  for (const t of list) {
    const r = t.routine && (s.routines || []).find((r) => r.uid === t.routine)
    if (
      t.state === 'late' &&
      r?.every > 1 &&
      past.some((x) => x.routine === t.routine && !x.done && x.day === localDay(-n - 1))
    )
      t.state = 'open'
  }
  const on = (m) => m && (m.day || localDay()) === day
  for (const r of s.med) {
    if (r.pet !== i) continue
    const told = s.messages[r.id],
      checked = s.messages[r.confirmation]
    if (r.outcome === 'Given') {
      if (on(checked) && !list.some((t) => (n ? t.msg : t.source) === r.confirmation))
        list.push({
          label: 'Medicine, not linked to a task',
          done: true,
          state: 'done',
          by: checked.by,
          at: checked.time,
          extra: true,
        })
    } else if (on(told) && r.outcome !== 'Linked to existing record') {
      const state = r.outcome ? 'missed' : 'check',
        t = list.find((t) => !t.done && !['missed', 'check'].includes(t.state) && medication(t.label))
      if (t) Object.assign(t, { state, by: told.by })
      else list.push({ label: 'Medicine', state, by: told.by, time: told.time })
    }
  }
  // Cleaning marked on its card has a date but no task.
  for (const r of cardRows(i, 'cleaning'))
    for (const x of [...(r.past || []), { last: r.last, by: r.by }])
      if (x.last === day) {
        // The planned job and the date on the card are the same cleaning.
        const same = list.filter((t) => (t.routine && t.routine === r.uid) || t.label === r.label),
          marked = { label: r.label, done: true, state: 'done', by: x.by, at: '', extra: true }
        if (same.some((t) => t.done)) continue
        if (same.length) Object.assign(same[0], marked)
        else list.push(marked)
      }
  return list.sort((a, b) => minutes(a.time || a.at) - minutes(b.time || b.at) || 0)
}
const weekDays = [6, 5, 4, 3, 2, 1, 0]
// One row for each kind of care, seven days. Care that is not due yet is never counted as open.
function weekCare(i) {
  const recorded = (n) => !n || (s.past || []).some((t) => t.day === localDay(-n))
  const days = weekDays.map((n) => ({ n, day: localDay(-n), known: recorded(n), list: dayCare(i, n) }))
  return {
    days,
    rows: Object.keys(careKinds)
      .filter((k) => days.some((d) => d.list.some((t) => careKind(t) === k)))
      .map((k) => {
        const cells = days.map((d) => {
          const list = d.list.filter((t) => careKind(t) === k),
            has = (x) => list.some((t) => t.state === x),
            done = list.filter((t) => t.state === 'done').length,
            total = list.filter((t) => !['wait', 'open'].includes(t.state)).length
          const state = !list.length
            ? d.known
              ? 'none'
              : 'unknown'
            : has('missed')
              ? 'missed'
              : has('check')
                ? 'check'
                : has('late')
                  ? done
                    ? 'part'
                    : 'late'
                  : has('open')
                    ? 'open'
                    : done
                      ? has('wait')
                        ? 'part'
                        : 'done'
                      : 'wait'
          return {
            state,
            done,
            total,
            missed: list.filter((t) => t.state === 'missed').length,
            planned: list.filter((t) => t.state !== 'open').length,
          }
        })
        return {
          kind: k,
          title: careKinds[k],
          cells,
          done: cells.reduce((n, c) => n + c.done, 0),
          total: cells.reduce((n, c) => n + c.total, 0),
        }
      }),
  }
}
const cellWords = {
  done: ['✓', 'Logged'],
  part: ['', 'Partly logged'],
  late: ['○', 'Not logged'],
  missed: ['✕', 'Missed, recorded by a person'],
  check: ['!', 'Not confirmed'],
  wait: ['…', 'Still to do'],
  open: ['○', 'Still open from an earlier day'],
  none: ['–', 'Nothing planned'],
  unknown: ['?', 'No record for this day'],
}
const cellText = (c) =>
  c.state === 'part' || (c.state === 'done' && c.planned > 1)
    ? c.done + '/' + c.planned
    : cellWords[c.state][0]
const dayName = (v, style = 'short') =>
  new Date(v + 'T12:00:00').toLocaleDateString('en-US', { weekday: style })
function weekTable(i) {
  const w = weekCare(i)
  if (!w.rows.length) return '<p class=sub>No care is planned or logged in the past 7 days.</p>'
  const used = new Set(w.rows.flatMap((r) => r.cells.map((c) => c.state)))
  return (
    '<table class=week><thead><tr><th scope=col><span class=hiddenText>Care</span></th>' +
    w.days
      .map(
        (d) =>
          '<th scope=col>' +
          btn(
            '<span>' + dayName(d.day) + '</span><b>' + +d.day.slice(8) + '</b>',
            'showDay(' + i + ',' + d.n + ')',
            'plain',
            'Show ' + dayName(d.day, 'long') + ', ' + healthDate(d.day)
          ) +
          '</th>'
      )
      .join('') +
    '</tr></thead><tbody>' +
    w.rows
      .map(
        (r) =>
          '<tr><th scope=row>' +
          r.title +
          '</th>' +
          r.cells
            .map(
              (c) =>
                '<td><span class="cell ' +
                c.state +
                '" title="' +
                cellWords[c.state][1] +
                '"><span aria-hidden=true>' +
                cellText(c) +
                '</span><i class=hiddenText>' +
                cellWords[c.state][1] +
                (c.planned > 1 ? ', ' + c.done + ' of ' + c.planned : '') +
                '</i></span></td>'
            )
            .join('') +
          '</tr>'
      )
      .join('') +
    '</tbody></table><small class=weekKey>' +
    ['done', 'late', 'missed', 'check', 'wait', 'none', 'unknown']
      .filter((k) => used.has(k) || (k === 'late' && (used.has('open') || used.has('part'))))
      .map((k) => cellWords[k][0] + ' ' + cellWords[k][1])
      .join(' · ') +
    '. Tap a day for details.</small><div id=dayDetails aria-live=polite></div>'
  )
}
function showDay(i, n) {
  const list = dayCare(i, n),
    day = localDay(-n)
  $('dayDetails').innerHTML =
    '<h4>' +
    dayName(day, 'long') +
    ', ' +
    healthDate(day) +
    '</h4>' +
    (list
      .map(
        (t) =>
          '<div class=item><div class=grow><b>' +
          esc(t.label) +
          '</b><small>' +
          esc(
            [
              t.time && !t.done ? 'Planned for ' + pretty(t.time) : '',
              t.done ? 'By ' + (t.by || 'someone') + (t.at ? ' at ' + pretty(t.at) : '') : t.by || '',
            ]
              .filter(Boolean)
              .join(' · ')
          ) +
          '</small></div><span class="status ' +
          ({ done: 'done', wait: 'open', late: 'late', open: 'late' }[t.state] || 'check') +
          '">' +
          cellWords[t.state][1] +
          '</span></div>'
      )
      .join('') ||
      '<p>' +
        (n && !(s.past || []).some((t) => t.day === day)
          ? 'FaunaRelay has no record for this day.'
          : 'Nothing was planned or logged.') +
        '</p>')
}

// Kiko's summary is written from the records with fixed rules. No AI is asked.
function careSummary(i) {
  const p = s.pets[i],
    out = []
  if (p.archived) return ['This profile is archived. Its records are kept.']
  const c = careStatus(i),
    checks = c.issues.filter((x) => x.level === 'check').map((x) => x.text)
  if (checks.length) out.push('Please check: ' + checks.slice(0, 3).join('; ') + '.')
  const counted = weekCare(i).rows.filter((r) => r.total)
  if (counted.length) {
    const words = {
      meal: 'meals',
      medicine: 'medicine doses',
      cleaning: 'cleaning jobs',
      walk: 'walks and play',
    }
    out.push(
      'Logged in the past 7 days: ' +
        listNames(
          counted.slice(0, 3).map((r) => r.done + ' of ' + r.total + ' ' + (words[r.kind] || 'other tasks'))
        ) +
        '.'
    )
    const missed = counted.flatMap((r) => r.cells).reduce((n, x) => n + x.missed, 0)
    if (missed) out.push(Records.count(missed, 'missed dose').replace(/^1 /, 'One ') + ' recorded.')
  }
  const soon = vaccineDates(p).find((v) => v.next && v.left >= 0)
  if (soon) out.push('The next recorded ' + soon.title + ' vaccine is ' + leftText(soon.left) + '.')
  const follow = followUps(p).find((v) => v.left >= 0)
  if (follow) out.push('The ' + followName(follow.title) + ' is ' + leftText(follow.left) + '.')
  const next = cardRows(i, 'cleaning')
    .map((r) => ({ r, c: Records.cleaning(r, localDay()) }))
    .filter((x) => x.c.late <= 0)
    .sort((a, b) => a.c.due.localeCompare(b.c.due))[0]
  if (next && out.length < 4) out.push(next.r.label + ' is ' + leftText(-next.c.late) + '.')
  return out.length ? out.slice(0, 4) : ['Nothing is recorded yet. Add meals or a vet visit to start.']
}
const kikoSays = (title, lines) =>
  '<section class=kikoSays>' +
  Crew.art('k', 52) +
  '<div class=grow><h3>' +
  title +
  '</h3><p>' +
  lines.map(esc).join(' ') +
  '</p></div></section>'

function glanceRows(i) {
  const p = s.pets[i],
    v = vetVisits(p),
    vaccines = vaccineDates(p),
    clean = cardRows(i, 'cleaning').map((r) => ({ r, c: Records.cleaning(r, localDay()) }))
  const visits = {
    title: 'Vet visits',
    big: v.total ? String(v.total) : 'None recorded',
    lines: v.total
      ? [
          'Last visit ' + agoText(v.ago) + ' · ' + healthDate(v.last),
          v.kinds.map(([k, n]) => n + ' ' + k).join(' · '),
        ]
      : [],
  }
  const shots = vaccines.map((x) => ({
    title: x.title + ' vaccine',
    big: x.next ? tidyWord(leftText(x.left)) : 'No next date',
    level: x.next && x.left < 0 ? 'check' : x.next && x.left <= 7 ? 'due' : '',
    bar: x.span > 0 ? Math.min(100, Math.max(0, Math.round((x.ago / x.span) * 100))) : null,
    lines: [
      'Last given ' + healthDate(x.last),
      ...(x.next ? ['Next ' + healthDate(x.next) + ' · Recorded gap ' + gapLength(x.span)] : []),
    ],
  }))
  const follow = followUps(p).map((x) => ({
    title: followName(x.title),
    big: x.left < 0 ? 'Date passed' : tidyWord(leftText(x.left)),
    level: x.left < 0 ? 'check' : x.left <= 7 ? 'due' : '',
    lines: [healthDate(x.next) + (x.left < 0 ? ' · Check whether completed' : '')],
  }))
  const home = clean.map(({ r, c }) => ({
    title: r.label,
    big: tidyWord(leftText(-c.late)),
    level: c.level === 'warning' ? 'check' : c.late >= 0 ? 'due' : '',
    lines: [
      c.ago < 0 ? 'No cleaning recorded yet' : 'Last done ' + agoText(c.ago) + (r.by ? ' by ' + r.by : ''),
      r.every === 1 ? 'Every day' : 'Every ' + r.every + ' days',
    ],
  }))
  return [visits, ...shots, ...follow, ...home]
}
function glanceTiles(i) {
  return (
    '<div class=glance>' +
    glanceRows(i)
      .map(
        (x) =>
          '<div class="glanceTile ' +
          (x.level || '') +
          '"><small>' +
          esc(x.title) +
          '</small><b>' +
          esc(x.big) +
          '</b>' +
          (x.bar == null ? '' : '<progress max=100 value=' + x.bar + ' aria-hidden=true></progress>') +
          x.lines.map((l) => '<small>' + esc(l) + '</small>').join('') +
          '</div>'
      )
      .join('') +
    '</div>'
  )
}
// The same facts for the PDF.
function glancePdf(i) {
  const w = weekCare(i)
  return [
    ['Kiko’s summary', careSummary(i).map((x) => ({ lines: [{ text: x, color: '#123e2e' }] }))],
    [
      'Care at a glance',
      glanceRows(i).map((x) => ({ label: x.title, right: x.big, lines: x.lines.filter(Boolean) })),
    ],
    ...(w.rows.length
      ? [
          [
            'Past 7 days',
            w.rows.map((r) => ({
              label: r.title,
              right: r.total ? r.done + ' of ' + r.total + ' logged' : '',
              lines: [
                r.cells
                  .map((c, n) => {
                    const d = w.days[n].day
                    return (
                      dayName(d) +
                      ' ' +
                      +d.slice(8) +
                      ': ' +
                      (['done', 'part'].includes(c.state)
                        ? c.done + '/' + c.planned
                        : cellWords[c.state][1].replace(/,.*/, '').toLowerCase())
                    )
                  })
                  .join('  ·  '),
              ],
            })),
          ],
        ]
      : []),
  ]
}

// Planned care that is past its time, one line for each task name.
function lateGroups(list) {
  const groups = new Map()
  for (const t of list) {
    if (!isLate(t) || (t.blockA && s.block != null)) continue
    if (lateCleaning().some((r) => r.uid && r.uid === t.routine)) continue
    if (!groups.has(t.label)) groups.set(t.label, [])
    groups.get(t.label).push(s.pets[t.pet].name)
  }
  return [...groups].map(([label, names]) => ({
    label,
    names,
    text: names.length > 3 ? Records.count(names.length, s.centre ? 'animal' : 'pet') : listNames(names),
  }))
}
function lateNotice(list) {
  const groups = lateGroups(list)
  return groups.length
    ? '<div class="notice lateCare"><h3>Not logged yet</h3><ul>' +
        groups
          .slice(0, 5)
          .map((g) => '<li><b>' + esc(g.label) + '</b> · ' + esc(g.text) + '</li>')
          .join('') +
        '</ul>' +
        (groups.length > 5 ? '<p>And ' + (groups.length - 5) + ' more.</p>' : '') +
        (tab === 2 ? '' : btn('Open planner', 'nav(2)')) +
        '</div>'
    : ''
}
// Animals with a vaccine or follow-up whose date has passed.
const passedDates = () =>
  s.pets.map((p, i) => ({ p, i, list: p.archived ? [] : dueSoon(p, -1) })).filter((x) => x.list.length)
const passedWarnings = () =>
  passedDates()
    .map(
      ({ p, i, list }) =>
        '<div class=notice><h3>Date passed · ' +
        esc(p.name) +
        '</h3><p>' +
        list.map((v) => esc(v.title + ' ' + leftText(v.left)) + '.').join(' ') +
        ' Check whether ' +
        (list.length > 1 ? 'they were' : 'it was') +
        ' done.</p>' +
        btn('View', 'profile(' + i + ')', '', 'View ' + esc(p.name)) +
        '</div>'
    )
    .join('')
function dueNotice(from = -Infinity) {
  const list = s.pets
    .flatMap((p, i) => (p.archived ? [] : dueSoon(p).map((v) => ({ ...v, i, name: p.name }))))
    .filter((v) => v.left >= from)
    .sort((a, b) => a.left - b.left)
  const more = list.length - 3
  return (
    list
      .slice(0, 3)
      .map(
        (v) =>
          '<div class="item dueItem">' +
          picture(s.pets[v.i], 40) +
          '<div class=grow><b>' +
          esc(v.name) +
          '</b><small>' +
          esc(v.title + ' ' + leftText(v.left)) +
          '</small></div>' +
          btn('View', 'profile(' + v.i + ')', '', 'View ' + esc(v.name)) +
          '</div>'
      )
      .join('') + (more > 0 ? '<p>And ' + more + ' more in ' + (s.centre ? 'Animals' : 'Pets') + '.</p>' : '')
  )
}
// Kiko's daily brief for the whole workspace, from the same records.
function dailyBrief() {
  const pets = currentPets(),
    all = activeTasks(),
    out = []
  if (!pets.length)
    return [limited() ? 'No animals yet.' : 'Add your first ' + (s.centre ? 'animal' : 'pet') + ' to begin.']
  out.push(
    all.length
      ? count() === all.length
        ? 'All ' + all.length + ' planned tasks are logged today.'
        : count() +
          ' of ' +
          all.length +
          ' planned tasks ' +
          (count() === 1 ? 'is' : 'are') +
          ' logged today.'
      : 'Nothing is planned for today yet.'
  )
  if (s.block === 0)
    out.push('Eleven of twelve dogs in Block A have breakfast logged. Max still needs checking.')
  const late = lateGroups(all)
  if (late.length)
    out.push(
      'Not logged yet: ' +
        late
          .slice(0, 2)
          .map((g) => g.label + ' for ' + g.text)
          .join('; ') +
        (late.length > 2 ? ' and ' + (late.length - 2) + ' more' : '') +
        '.'
    )
  const doses = s.med.filter((r) => !r.outcome).length
  if (doses) out.push(Records.count(doses, 'medicine report') + ' must be confirmed by a person.')
  const dirty = lateCleaning()
  if (dirty.length)
    out.push(
      'Cleaning is overdue for ' +
        listNames([...new Set(dirty.map((r) => s.pets[r.pet].name))].slice(0, 4)) +
        '.'
    )
  const passed = passedDates().flatMap(({ p, list }) => list.map((v) => p.name + '’s ' + v.title))
  if (passed.length)
    out.push(
      'The date has passed for ' +
        listNames([...passed.slice(0, 3), ...(passed.length > 3 ? [passed.length - 3 + ' more'] : [])]) +
        '.'
    )
  const next = pets
    .flatMap((p) => dueSoon(p).map((v) => ({ ...v, name: p.name })))
    .filter((v) => v.left >= 0)
    .sort((a, b) => a.left - b.left)[0]
  if (next && out.length < 5) out.push(next.name + '’s ' + next.title + ' is ' + leftText(next.left) + '.')
  const last = s.handovers?.at(-1),
    who = last && s.members[s.memberIds?.indexOf(last.person)]
  if (who && out.length < 5) out.push(who + ' handed over at ' + pretty(last.time) + '.')
  return out
}
// What a chat message changed, read from the records it was saved with, never from Kiko's words.
function savedLine(m) {
  const at = s.messages.indexOf(m),
    done = [
      ...s.tasks.filter((t) => t.done && t.source === at),
      ...(s.past || []).filter((t) => t.done && t.msg === at),
    ],
    out = []
  const groups = new Map()
  for (const t of done) {
    if (!groups.has(t.label)) groups.set(t.label, [])
    groups.get(t.label).push(s.pets[t.pet]?.name || '')
  }
  for (const r of givenAt(at))
    groups.set('Medicine', [...(groups.get('Medicine') || []), s.pets[r.pet]?.name || ''])
  for (const [label, names] of groups)
    out.push(
      '<span class="status done"' +
        (names.length > 3 ? ' title="' + esc(names.join(', ')) + '"' : '') +
        '><i aria-hidden=true>✓</i>Saved: ' +
        esc((names.length > 3 ? names.length + ' animals' : listNames(names)) + ' · ' + label) +
        '</span>'
    )
  s.med.forEach((r, i) => {
    if (r.id === at && medOpen(r))
      out.push(
        '<span class="status check"><i aria-hidden=true>!</i>' +
          (r.outcome ? 'Dose missed' : 'Medicine not confirmed') +
          '</span>' +
          btn('Review', 'reviewMed(' + i + ')', 'plain')
      )
  })
  for (const c of s.concerns || [])
    if (c.msg === at)
      out.push(
        '<span class="status check"><i aria-hidden=true>!</i>Health alert: ' +
          esc((s.pets[c.pet]?.name || '') + ' · ' + c.what) +
          '</span>'
      )
  return out.length
    ? '<div class="savedLine ' + (wrote(m, chatRole) ? 'mine' : '') + '">' + out.join('') + '</div>'
    : ''
}
