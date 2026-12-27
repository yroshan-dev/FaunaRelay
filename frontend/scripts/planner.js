// The planner's first view: totals, what needs attention, then care by type, species and animal.
// It only groups the tasks that already exist. Logging stays one animal at a time.
let planMine = false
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
function planSummary() {
  const all = activeTasks()
      .map((t) => ({ ...t, i: s.tasks.indexOf(t) }))
      .filter((t) => !planMine || t.owner === chatRole)
      .sort((a, b) => a.done - b.done || minutes(taskTime(a)) - minutes(taskTime(b))),
    done = all.filter((t) => t.done).length,
    pets = new Set(all.map((t) => t.pet))
  const checks = s.pets
    .map((p, i) => ({ p, i, c: careStatus(i) }))
    .filter((x) => x.c.level === 'check' && (!planMine || pets.has(x.i)))
  const unclear = planMine ? 0 : s.med.filter((r) => r.pet == null && medOpen(r)).length
  const kinds = Object.keys(careKinds)
    .map((k) => [k, all.filter((t) => careKind(t) === k)])
    .filter((x) => x[1].length)
  const due = dueNotice(0)
  return (
    '<div class="tools planWho" role=group aria-label="Whose tasks">' +
    [
      [false, 'Everyone'],
      [true, 'Mine'],
    ]
      .map(([v, label]) =>
        btn(label, 'planMine=' + v + ';render()', planMine === v ? 'active' : '').replace(
          '<button',
          '<button aria-pressed=' + (planMine === v)
        )
      )
      .join('') +
    '</div><div class=stats>' +
    stat('Tasks today', all.length) +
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
    (kinds
      .map(([k, list]) => {
        const species = [...new Set(list.map((t) => s.pets[t.pet].type))]
        return fold(
          k,
          foldHead(careKinds[k], list),
          species.length > 1 && list.length > 6
            ? species
                .map((g) => {
                  const own = list.filter((t) => s.pets[t.pet].type === g)
                  return fold(k + ' ' + g, foldHead(g, own), own.map(taskItem).join(''), 'inner')
                })
                .join('')
            : list.map(taskItem).join('')
        )
      })
      .join('') || '<p>' + (planMine ? 'Nothing is assigned to you today.' : 'No tasks here yet.') + '</p>') +
    '</section>' +
    (due ? '<section><h2>Vaccines and follow-ups this week</h2>' + due + '</section>' : '')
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
