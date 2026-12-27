// The planner's first view: totals, what needs attention, then care by type, species and animal.
// It only groups the tasks that already exist. Logging stays one animal at a time.
// Filters for the overview: whose tasks, which animal, what time, what state, and how to group.
let planBy = {}
const planOpen = new Set()
function keepOpen(el) {
  planOpen[el.open ? 'add' : 'delete'](el.dataset.key)
}
const fold = (key, head, body, cls = '') =>
  '<details class="fold ' +
  cls +
  '" data-key="' +
  esc(key) +
  '" ontoggle="keepOpen(this)"' +
  (planOpen.has(key) ? ' open' : '') +
  '><summary>' +
  head +
  '</summary>' +
  body +
  '</details>'
const foldHead = (title, list) => {
  const done = list.filter((t) => t.done).length,
    late = list.filter(isLate).length
  return (
    '<span class=grow><b>' +
    esc(title) +
    '</b><small>' +
    (done === list.length
      ? 'All logged'
      : list.length - done + ' to do' + (late ? ' · ' + late + ' not logged on time' : '')) +
    '</small></span><b class=foldCount>' +
    done +
    '/' +
    list.length +
    '</b>'
  )
}
const dayParts = [
  ['', 'All day', () => true],
  ['am', 'Morning, before 12 PM', (n) => n < 720],
  ['pm', 'Afternoon, 12 to 5 PM', (n) => n >= 720 && n < 1020],
  ['eve', 'Evening, after 5 PM', (n) => n >= 1020 && n < Infinity],
  ['none', 'No time set', (n) => n === Infinity],
]
const taskStates = [
  ['', 'Any status', () => true],
  ['open', 'Still to do', (t) => !t.done],
  ['late', 'Not logged on time', isLate],
  ['done', 'Logged', (t) => t.done],
]
const groupings = [
  ['', 'Type of care'],
  ['pet', 'Animal'],
  ['who', 'Caregiver'],
  ['time', 'Time of day'],
]
function setPlan(key, value) {
  planBy = { ...planBy, [key]: value }
  render()
}
const pickOf = (list, key) => list.find((x) => x[0] === (planBy[key] || '')) || list[0]
const planPick = (label, key, list) =>
  '<label>' +
  label +
  '<select onchange="setPlan(\'' +
  key +
  '\',this.value)">' +
  list
    .map(
      ([v, name]) =>
        '<option value="' +
        v +
        '"' +
        (String(planBy[key] ?? '') === String(v) ? ' selected' : '') +
        '>' +
        esc(name) +
        '</option>'
    )
    .join('') +
  '</select></label>'
function planFilters() {
  const on = ['who', 'pet', 'time', 'state', 'group'].filter((k) => (planBy[k] ?? '') !== '').length
  return fold(
    'filters',
    '<b class=grow>Filter and group' + (on ? ' · ' + on + ' on' : '') + '</b>',
    '<div class=planFilters>' +
      planPick('Caregiver', 'who', [
        ['', 'Everyone'],
        ...s.members.map((n, i) => [i, n]).filter(([i]) => !s.inactive[i]),
      ]) +
      planPick(s.centre ? 'Animal' : 'Pet', 'pet', [
        ['', s.centre ? 'All animals' : 'All pets'],
        ...s.pets
          .map((p, i) => [i, p.name + (p.tag ? ' · ' + p.tag : '')])
          .filter(([i]) => !s.pets[i].archived),
      ]) +
      planPick(
        'Time',
        'time',
        dayParts.filter(([k]) => k !== 'none' || activeTasks().some((t) => minutes(t.time) === Infinity))
      ) +
      planPick('Status', 'state', taskStates) +
      planPick('Group by', 'group', groupings) +
      '</div>' +
      (on ? btn('Clear filters', 'planBy={};render()', 'soft') : ''),
    'filterFold'
  )
}
// The groups for today's care: a name and its tasks. Type of care also splits by species.
function planGroups(all) {
  const make = (keys, name, of) =>
    keys.map((k) => [k, name(k), all.filter((t) => of(t) === k)]).filter((x) => x[2].length)
  if (planBy.group === 'pet')
    return make(
      byStatus([...new Set(all.map((t) => t.pet))]),
      (i) => s.pets[i].name,
      (t) => t.pet
    )
  if (planBy.group === 'who')
    return make(
      [...new Set(all.map((t) => t.owner))].sort((a, b) => a - b),
      (i) => s.members[i],
      (t) => t.owner
    )
  if (planBy.group === 'time')
    return dayParts
      .slice(1)
      .map(([k, name, fits]) => [k, name, all.filter((t) => fits(minutes(t.time)))])
      .filter((x) => x[2].length)
  return make(Object.keys(careKinds), (k) => careKinds[k], careKind)
}
function planSummary() {
  // Someone who was removed, or an animal that was archived, is no longer in the filter lists.
  if ((planBy.who ?? '') !== '' && (!s.members[planBy.who] || s.inactive[planBy.who])) planBy.who = ''
  if ((planBy.pet ?? '') !== '' && (!s.pets[planBy.pet] || s.pets[planBy.pet].archived)) planBy.pet = ''
  const who = planBy.who ?? '',
    mine = who !== '' && +who === chatRole,
    fits = pickOf(dayParts, 'time')[2],
    state = pickOf(taskStates, 'state')[2],
    narrowed = ['who', 'pet', 'time', 'state'].some((k) => (planBy[k] ?? '') !== '')
  const all = activeTasks()
      .map((t) => ({ ...t, i: s.tasks.indexOf(t) }))
      .filter(
        (t) =>
          (who === '' || t.owner === +who) &&
          ((planBy.pet ?? '') === '' || t.pet === +planBy.pet) &&
          fits(minutes(t.time)) &&
          state(t)
      )
      .sort((a, b) => a.done - b.done || minutes(taskTime(a)) - minutes(taskTime(b))),
    done = all.filter((t) => t.done).length,
    pets = new Set(all.map((t) => t.pet))
  if ((planBy.pet ?? '') !== '') pets.add(+planBy.pet)
  const checks = s.pets
    .map((p, i) => ({ p, i, c: careStatus(i) }))
    .filter((x) => x.c.level === 'check' && (!narrowed || pets.has(x.i)))
  const unclear = narrowed ? 0 : s.med.filter((r) => r.pet == null && medOpen(r)).length
  const due = dueNotice(0)
  return (
    '<div class="tools planWho" role=group aria-label="Whose tasks">' +
    [
      ['', 'Everyone', who === ''],
      [chatRole, 'Mine', mine],
    ]
      .map(([v, label, on]) =>
        btn(label, "setPlan('who','" + v + "')", on ? 'active' : '').replace(
          '<button',
          '<button aria-pressed=' + on
        )
      )
      .join('') +
    '</div>' +
    planFilters() +
    '<div class=stats>' +
    stat(narrowed ? 'Tasks shown' : 'Tasks today', all.length) +
    stat('Logged', done) +
    stat('Still to do', all.length - done) +
    '</div>' +
    (all.length
      ? '<progress max=' + all.length + ' value=' + done + ' aria-label="Tasks logged today"></progress>'
      : '') +
    (checks.length || unclear || lateGroups(all).length
      ? '<section><h2>Needs attention</h2>' +
        checks
          .map(
            ({ p, i, c }) =>
              '<div class=item>' +
              picture(p, 40) +
              '<div class=grow><b>' +
              esc(p.name) +
              '</b><small>' +
              esc(
                c.issues
                  .filter((x) => x.level === 'check')
                  .map((x) => x.text)
                  .join(' · ')
              ) +
              '</small></div>' +
              btn('Review', 'profile(' + i + ')', '', 'Review ' + esc(p.name)) +
              '</div>'
          )
          .join('') +
        (unclear
          ? '<div class=item><div class=grow><b>Medicine</b><small>' +
            Records.count(unclear, 'report') +
            ' without a clear animal</small></div>' +
            btn('Review', 'notifications()') +
            '</div>'
          : '') +
        lateNotice(all) +
        '</section>'
      : '') +
    '<section><h2>Today’s care</h2>' +
    (planGroups(all)
      .map(([k, name, list]) => {
        const species = planBy.group ? [] : [...new Set(list.map((t) => s.pets[t.pet].type))],
          key = (planBy.group || 'kind') + ' ' + k
        return fold(
          key,
          foldHead(name, list),
          species.length > 1 && list.length > 6
            ? species
                .map((g) => {
                  const own = list.filter((t) => s.pets[t.pet].type === g)
                  return fold(key + ' ' + g, foldHead(g, own), own.map(taskItem).join(''), 'inner')
                })
                .join('')
            : list.map(taskItem).join('')
        )
      })
      .join('') ||
      '<p>' +
        (!narrowed
          ? 'No tasks here yet.'
          : mine
            ? 'Nothing here is assigned to you today.'
            : 'No tasks match these filters.') +
        '</p>') +
    '</section>' +
    (due && !narrowed ? '<section><h2>Vaccines and follow-ups this week</h2>' + due + '</section>' : '')
  )
}
// One PDF with a short line for every animal, grouped by species.
function planReport() {
  const list = s.pets.map((p, i) => i).filter((i) => !s.pets[i].archived),
    all = activeTasks()
  const row = (i) => {
    const p = s.pets[i],
      c = careStatus(i),
      next = cardRows(i, 'cleaning')
        .map((r) => ({ r, c: Records.cleaning(r, localDay()) }))
        .sort((a, b) => a.c.due.localeCompare(b.c.due))[0],
      shot = vaccineDates(p).find((v) => v.next),
      open = all.filter((t) => t.pet === i && !t.done)
    return {
      label: p.name + (p.tag ? ' · ' + p.tag : ''),
      right: careCount(c) || 'Nothing planned',
      lines: [
        ...c.issues
          .filter((x) => x.level === 'check')
          .map((x) => ({ text: 'Check: ' + x.text, color: '#85420b' })),
        ...(open.length
          ? [
              'To do: ' +
                open
                  .map((t) => t.label + ' ' + pretty(t.time) + (isLate(t) ? ' (not logged)' : ''))
                  .join(', '),
            ]
          : []),
        [
          next ? next.r.label + ' ' + leftText(-next.c.late) : '',
          shot ? shot.title + ' vaccine ' + leftText(shot.left) : '',
        ]
          .filter(Boolean)
          .join(' · '),
      ].filter(Boolean),
    }
  }
  const kinds = Object.keys(careKinds)
    .map((k) => [careKinds[k], all.filter((t) => careKind(t) === k)])
    .filter((x) => x[1].length)
  return {
    report: true,
    name: 'Planner report',
    facts: [
      Records.count(list.length, s.centre ? 'animal' : 'pet') +
        ' · ' +
        activeMembers().length +
        ' caregivers',
      count() + ' of ' + all.length + ' tasks logged today',
    ],
    sections: [
      ['Kiko’s daily brief', dailyBrief().map((x) => ({ lines: [{ text: x, color: '#123e2e' }] }))],
      ...(kinds.length
        ? [
            [
              'Care by type',
              kinds.map(([title, x]) => ({
                label: title,
                right: x.filter((t) => t.done).length + ' of ' + x.length + ' logged',
              })),
            ],
          ]
        : []),
      ...[...new Set(list.map((i) => s.pets[i].type))].map((g) => [
        g,
        byStatus(list.filter((i) => s.pets[i].type === g)).map(row),
      ]),
    ],
  }
}
