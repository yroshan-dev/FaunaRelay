// The planner as a table: one row for each animal, today and the next six days.
// It has no records of its own. Everything is read from the same cards and tasks
// as the rest of the app, so a logged task shows here at once.
let planView = 'summary',
  planDay = 0,
  planType = ''
const shortDate = (v) =>
  new Date(v + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const cleanJob = (t) =>
  !medication(t.label) && /\b(clean\w*|litter|wash|scrub|muck|scoop|rinse)\b/i.test(t.label)
// Times and dates stay on one line in a narrow column.
const slot = (kind, text, name = '') => ({
  kind,
  text: text
    .replace(/(\d) (AM|PM)\b/g, '$1\u00a0$2')
    .replace(
      /\b([A-Z][a-z]{2}) (\d{1,2})(?: (\d{4}))?$/,
      (x, m, d, y) => m + '\u00a0' + d + (y ? '\u00a0' + y : '')
    ),
  name,
})
// A done task shows when it was done. A waiting one is late once its time has passed.
function taskSlot(t, name = '') {
  if (t.done) return slot('done', '✓ ' + pretty(taskTime(t)), name)
  return isLate(t) ? slot('late', 'Late · ' + pretty(t.time), name) : slot('', pretty(t.time), name)
}
const missingSlot = (p, i, key) =>
  gapsOf(i).includes(key)
    ? slot('none', 'Not added')
    : (p.skip || '').split(' ').includes(key)
      ? slot('none', 'Not added')
      : slot('none', '–')
const medicineName = (t, r) => r?.label || t.label.replace(/\s*\([^)]*\)$/, '').replace(/ medicine$/i, '')
// Care planned by hand is for today only. The demo repeats its own tasks every day.
function dayTasks(i, kind) {
  const fits = (t) => (kind === 'meal' ? !!meal(t) : kind === 'medicine' ? medication(t.label) : cleanJob(t))
  return s.tasks.filter((t) => t.pet === i && visibleTask(t) && fits(t))
}
function mealSlots(p, i, ahead) {
  const cards = cardRows(i, 'meal'),
    rows = ahead
      ? [
          ...cards,
          ...(s.demo
            ? dayTasks(i, 'meal').filter(
                (t) =>
                  !t.routine &&
                  !t.exception &&
                  !cards.some((r) => r.label.toLowerCase() === t.label.toLowerCase())
              )
            : []),
        ]
      : dayTasks(i, 'meal')
  const list = rows
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((t) => (ahead ? slot('', pretty(t.time), t.label) : taskSlot(t, t.label)))
  return list.length ? list : [missingSlot(p, i, 'meals')]
}
function medicineSlots(p, i, ahead) {
  const card = (t) => (s.routines || []).find((r) => r.uid && r.uid === t.routine)
  const rows = ahead ? cardRows(i, 'medicine') : dayTasks(i, 'medicine')
  const list = rows
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((t) =>
      ahead
        ? slot('', t.label + ' ' + pretty(t.time))
        : ((x) => ({ ...x, text: medicineName(t, card(t)) + ' ' + x.text }))(taskSlot(t))
    )
  if (!ahead)
    for (const r of s.med)
      if (r.pet === i && medOpen(r))
        list.unshift(r.outcome ? slot('late', 'Dose missed') : slot('check', 'Not confirmed'))
  // A dose a person confirmed counts even if it was not planned.
  if (!ahead)
    for (const r of s.med)
      if (
        r.pet === i &&
        r.outcome === 'Given' &&
        isToday(s.messages[r.confirmation]) &&
        !s.tasks.some((t) => t.source === r.confirmation)
      )
        list.push(slot('done', '✓ ' + pretty(s.messages[r.confirmation].time)))
  return list.length ? list : [slot('none', '–')]
}
// After a cleaning that is due or late, the next one is counted from today.
function cleaningSlots(p, i, ahead) {
  const today = localDay(),
    rows = cardRows(i, 'cleaning')
  const list = rows
    .map((r) => {
      const c = Records.cleaning(r, today),
        name = r.label
      if (!ahead)
        return r.last === today
          ? slot('done', '✓ Today', name)
          : c.late > 0
            ? slot('late', Records.count(c.late, 'day') + ' late', name)
            : c.late === 0
              ? slot('due', 'Due today', name)
              : slot('', 'Due ' + shortDate(c.due), name)
      const from = c.late >= 0 ? today : c.due,
        gap = Records.days(from, localDay(ahead))
      return gap >= 0 && gap % r.every === 0 && (gap || c.late < 0) ? slot('due', 'Expected', name) : null
    })
    .filter(Boolean)
  if (!ahead)
    for (const t of dayTasks(i, 'cleaning'))
      if (
        !rows.some((r) => (r.uid && r.uid === t.routine) || r.label.toLowerCase() === t.label.toLowerCase())
      )
        list.push(taskSlot(t, t.label))
  return list.length ? list : [rows.length ? slot('none', '–') : missingSlot(p, i, 'cleaning')]
}
// Only the newest record of each vaccine counts.
function vaccineSlots(p, i, ahead) {
  const all = vaccinesOf(p),
    newest = all.filter(
      (r, n) => all.findIndex((x) => x.title.toLowerCase() === r.title.toLowerCase()) === n
    ),
    day = localDay(ahead)
  const list = newest.filter((r) => r.follow).sort((a, b) => a.follow.localeCompare(b.follow))
  if (!all.length) return [missingSlot(p, i, 'vaccines')]
  if (!list.length) return [slot('none', 'No next date')]
  // Everything due that day, or already late today, is shown. Others only fill the space left.
  const now = (r) => r.follow === day || (!ahead && r.follow < day),
    room = Math.max(0, 2 - list.filter(now).length),
    rest = list.filter((r) => !now(r)).slice(0, room)
  return list
    .filter((r) => now(r) || rest.includes(r))
    .map((r) =>
      r.follow === day
        ? slot('due', r.title + (ahead ? '' : ' today'))
        : r.follow < localDay()
          ? slot('late', r.title + ' was due ' + shortDate(r.follow))
          : slot(
              '',
              r.title +
                ' ' +
                shortDate(r.follow) +
                (r.follow.slice(0, 4) === day.slice(0, 4) ? '' : ' ' + r.follow.slice(0, 4))
            )
    )
}
function tableRow(i) {
  const p = s.pets[i],
    cells = [mealSlots, medicineSlots, cleaningSlots, vaccineSlots].map((f) => f(p, i, planDay)),
    concern = planDay ? null : (s.concerns || []).find((c) => c.pet === i)
  return {
    i,
    p,
    cells,
    concern,
    urgent: planDay
      ? 0
      : (concern ? 4 : 0) +
        (cells.flat().some((x) => x.kind === 'check') ? 2 : 0) +
        (needsAttention(i) || cells.flat().some((x) => x.kind === 'late') ? 1 : 0),
  }
}
function pickType(i) {
  planType = s.pets[i]?.type || ''
  render()
}
const tableHeads = ['Meals', 'Medicine', 'Cleaning', 'Vaccine']
function planTable() {
  const groups = [...new Set(currentPets().map((p) => p.type))]
  if (!groups.includes(planType)) planType = ''
  const rows = s.pets
      .flatMap((p, i) => (p.archived || (planType && p.type !== planType) ? [] : [tableRow(i)]))
      .sort((a, b) => b.urgent - a.urgent || a.i - b.i),
    need = rows.filter((r) => r.urgent).length
  const days = Array.from({ length: 7 }, (_, n) => {
    const d = new Date(localDay(n) + 'T12:00:00')
    return btn(
      '<span>' +
        (n ? d.toLocaleDateString('en-US', { weekday: 'short' }) : 'Today') +
        '</span><b>' +
        d.getDate() +
        '</b>',
      'planDay=' + n + ';render()',
      'day' + (n === planDay ? ' active' : ''),
      d.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    ).replace('<button', '<button aria-pressed=' + (n === planDay))
  }).join('')
  const title = new Date(localDay(planDay) + 'T12:00:00').toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  return (
    '<div class=planDays role=group aria-label="Choose a day">' +
    days +
    '</div>' +
    (groups.length > 1 && currentPets().length > 5
      ? '<div class="tools typeTools">' +
        ['', ...groups]
          .map((g) =>
            btn(
              esc(g || 'All'),
              'pickType(' + s.pets.findIndex((p) => p.type === g) + ')',
              g === planType ? 'active' : ''
            )
          )
          .join('') +
        '</div>'
      : '') +
    '<section class=planTable><h2>' +
    title +
    '</h2><p class=sub>' +
    (planDay
      ? 'Planned from the care cards. Cleaning days are expected and move if someone cleans early or late.'
      : need
        ? need +
          ' of ' +
          rows.length +
          ' need attention, shown first.' +
          (rows.some((r) => r.urgent && !r.cells.flat().some((x) => ['late', 'check'].includes(x.kind)))
            ? ' Walks and other tasks are in List.'
            : '')
        : 'Nothing is late.') +
    '</p>' +
    (rows.length
      ? '<table role=table><thead role=rowgroup><tr role=row><th role=columnheader>' +
        (s.centre ? 'Animal' : 'Pet') +
        '</th>' +
        tableHeads.map((h) => '<th role=columnheader>' + h + '</th>').join('') +
        '</tr></thead><tbody role=rowgroup>' +
        rows
          .map(
            (r) =>
              '<tr role=row class="' +
              (r.urgent ? 'attention' : '') +
              '" onclick="profile(' +
              r.i +
              ')"><th role=rowheader scope=row><button type=button class="plain petLink">' +
              picture(r.p, 34) +
              '<span>' +
              esc(r.p.name) +
              (r.concern ? '<small>⚠ ' + esc(r.concern.what) + '</small>' : '') +
              '</span></button></th>' +
              r.cells
                .map(
                  (list, n) =>
                    '<td role=cell data-head="' +
                    tableHeads[n] +
                    '">' +
                    list
                      .map(
                        (x) =>
                          '<span class="slot ' +
                          x.kind +
                          '"' +
                          (x.name ? ' title="' + esc(x.name) + '"' : '') +
                          '>' +
                          (x.name ? '<i class=hiddenText>' + esc(x.name) + ': </i>' : '') +
                          esc(x.text) +
                          '</span>'
                      )
                      .join('') +
                    '</td>'
                )
                .join('') +
              '</tr>'
          )
          .join('') +
        '</tbody></table><p class=sub>Tap ' +
        (s.centre ? 'an animal' : 'a pet') +
        ' for its full details.</p>'
      : '<p>No ' + (s.centre ? 'animals' : 'pets') + ' yet.</p>') +
    '</section>'
  )
}
function planSwitch() {
  return (
    '<div class=planViews role=group aria-label="Planner view">' +
    [
      ['summary', 'Overview'],
      ['list', 'List'],
      ['table', 'Table'],
    ]
      .map(([k, label]) =>
        btn(label, "planView='" + k + "';render()", planView === k ? 'active' : '').replace(
          '<button',
          '<button aria-pressed=' + (planView === k)
        )
      )
      .join('') +
    '</div>'
  )
}
