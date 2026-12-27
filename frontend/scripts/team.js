// The team page: today's totals, search and filters, access, and one page for each person.
let teamFind = '',
  teamShow = ''
const ownTasks = (i) => activeTasks().filter((t) => t.owner === i)
const lateOf = (list) => list.filter(isLate).length
const fullAccess = (i) => !i || Records.fullKind(accessOf(i))
// Counts the tasks planned for this person, whoever logged them.
function assigned(i) {
  const list = ownTasks(i),
    late = lateOf(list)
  return list.length
    ? list.filter((t) => t.done).length +
        ' of ' +
        Records.count(list.length, 'assigned task') +
        ' done today' +
        (late ? ' · ' + late + ' not logged on time' : '')
    : 'No tasks assigned today'
}
const teamFilters = () => [
  ['', 'All', () => true],
  ['open', 'Tasks left', (i) => ownTasks(i).some((t) => !t.done)],
  ['free', 'No tasks left', (i) => !ownTasks(i).some((t) => !t.done)],
  ...(s.team?.shared && !s.sitter
    ? [
        ['now', 'Active now', (i) => statusOf(i) === 'Active now'],
        ['full', 'Full access', (i) => joinedHere(i) && fullAccess(i)],
        ['limited', 'Limited access', (i) => joinedHere(i) && !fullAccess(i)],
        ['wait', 'Not joined yet', (i) => !joinedHere(i)],
      ]
    : []),
]
const isMe = (i) => s.team?.shared && i === s.team.me
const personRole = (i) =>
  [
    joinedHere(i) && /^(owner|shift lead)$/i.test(s.roles[i]) && !i && !s.centre ? '' : s.roles[i],
    s.responsibilities[i],
  ]
    .filter(Boolean)
    .join(' · ')
const personActions = (i) =>
  (isMe(i) ? '' : btn('Message', 'mention(' + i + ')')) +
  (!s.sitter && s.team?.owner && s.team.joined.includes(i)
    ? btn('Access', 'accessBox(' + i + ')', 'soft', 'Change access for ' + esc(s.members[i]))
    : '') +
  (!s.sitter && !guestHere() ? btn('Edit', 'member(' + i + ')', 'plain', 'Edit ' + esc(s.members[i])) : '')
function memberRow(i) {
  const list = ownTasks(i),
    n = s.members[i]
  return (
    '<div class="item memberRow"><span class=pill>' +
    esc([...n][0]) +
    '</span><div class=grow><b>' +
    esc(n) +
    (isMe(i) ? ' <span class=you>You</span>' : '') +
    '</b>' +
    accessChip(i) +
    statusHtml(i) +
    '<small>' +
    esc(personRole(i)) +
    '</small>' +
    (list.length
      ? '<progress max=' +
        list.length +
        ' value=' +
        list.filter((t) => t.done).length +
        ' aria-hidden=true></progress>'
      : '') +
    '<small>' +
    assigned(i) +
    '</small></div><div class=memberActions>' +
    btn('View', 'personPage(' + i + ')', 'soft', 'View ' + esc(n)) +
    personActions(i) +
    '</div></div>'
  )
}
function members() {
  const all = activeTasks(),
    people = s.members.map((_, i) => i).filter((i) => !s.inactive[i]),
    filters = teamFilters(),
    keep = (filters.find((x) => x[0] === teamShow) || filters[0])[2],
    list = people
      .filter(keep)
      .sort((a, b) => (s.team?.shared ? !joinedHere(a) - !joinedHere(b) : 0) || a - b),
    last = s.handovers?.at(-1),
    who = last && s.members[s.memberIds?.indexOf(last.person)]
  return (
    '<div class=spread><h1>' +
    (s.centre ? 'Care team' : 'Household') +
    '</h1><div class=row>' +
    (canInvite() ? btn('Invite', 'inviteBox()', 'soft') : '') +
    (s.sitter || guestHere() ? '' : btn('+ Caregiver', 'member()', 'primary')) +
    (guestHere() ? btn('Leave workspace', 'leaveBox()') : '') +
    '</div></div>' +
    sharedNote() +
    '<div class=stats>' +
    stat(people.length === 1 ? 'Person' : 'People', people.length) +
    stat('Tasks done', count() + '/' + all.length) +
    stat('Not logged on time', lateOf(all)) +
    '</div><section class="handoverCard spread"><div class=grow><h2>' +
    (s.centre ? 'Shift handover' : 'Sitter brief') +
    '</h2><p>' +
    (who
      ? 'Last handover: ' + esc(who) + ' at ' + pretty(last.time) + '.'
      : 'Check what’s done and what the next caregiver needs to know.') +
    '</p></div>' +
    btn('Prepare brief', 'brief()', 'primary') +
    '</section>' +
    (people.length > 2
      ? '<input class=teamSearch type=search placeholder="Search by name, role or duty" aria-label="Search people" value="' +
        esc(teamFind) +
        '" oninput="findPeople(this.value)"><div class=tools>' +
        filters
          .filter((x) => !x[0] || x[0] === teamShow || people.some(x[2]))
          .map(([k, label]) =>
            btn(label, "teamShow='" + k + "';render()", teamShow === k ? 'active' : '').replace(
              '<button',
              '<button aria-pressed=' + (teamShow === k)
            )
          )
          .join('') +
        '</div>'
      : '') +
    '<div class=columns><section id=people>' +
    list.map(memberRow).join('') +
    '<p id=noPeople ' +
    (list.length ? 'hidden' : '') +
    '>Nobody matches.</p></section>' +
    accessGuide() +
    '</div>'
  )
}
function findPeople(q) {
  teamFind = q
  const word = q.trim().toLowerCase()
  let n = 0
  for (const x of $('people').querySelectorAll('.memberRow')) {
    x.hidden = !x.querySelector('.grow').textContent.toLowerCase().includes(word)
    if (!x.hidden) n++
  }
  $('noPeople').hidden = n > 0
}
// What each kind of access allows, with the people who have it.
function accessGuide() {
  if (s.sitter) return ''
  if (!s.team?.shared)
    return (
      '<section><h2>Access</h2><p>' +
      (canInvite()
        ? 'Only you use this workspace now. People you invite start with limited access, and you can change it at any time.'
        : 'Nobody has joined this workspace yet.') +
      '</p></section>'
    )
  const row = (title, text, keep) => {
    const names = s.members.filter((_, i) => !s.inactive[i] && joinedHere(i) && keep(i))
    return (
      '<div class=item><div class=grow><b>' +
      title +
      ' · ' +
      names.length +
      '</b><small>' +
      text +
      '</small><small>' +
      esc(names.length ? listNames(names) : 'Nobody') +
      '</small></div></div>'
    )
  }
  return (
    '<section><h2>Access</h2>' +
    row(
      'Full access',
      'Adds and edits animals, care cards, records and tasks, and confirms medicine.',
      fullAccess
    ) +
    row(
      'Limited access',
      'Views everything, chats, and logs meals, walks and cleaning.',
      (i) => !fullAccess(i)
    ) +
    '</section>'
  )
}
// One person: what they have to do, what they did and which animals they look after today.
// An owner starts as "You". Records written before they gave a name show the name they use now.
const saidBy = (m) => (m?.by === 'You' && m.authorId && wrote(m, 0) ? s.members[0] : m?.by)
const wrote = (m, i) => (m.authorId ? m.authorId === s.memberIds?.[i] : m.by === s.members[i])
function personPage(i) {
  if (remote?.defer(() => personPage(i))) return
  const name = s.members[i],
    list = ownTasks(i).map((t) => ({ ...t, i: s.tasks.indexOf(t) })),
    left = list.filter((t) => !t.done).sort((a, b) => minutes(a.time) - minutes(b.time)),
    did = activeTasks()
      .map((t) => ({ ...t, i: s.tasks.indexOf(t) }))
      .filter((t) => t.done && s.messages[t.source] && wrote(s.messages[t.source], i))
      .sort((a, b) => minutes(taskTime(a)) - minutes(taskTime(b))),
    // Cleaning marked on a card and confirmed medicine count too. They have no task.
    extra = s.pets.flatMap((p, pet) =>
      p.archived || s.members.indexOf(name) !== i
        ? []
        : weekDays.flatMap((n) =>
            dayCare(pet, n)
              .filter((t) => t.extra && t.by === name)
              .map((t) => ({ ...t, pet, n }))
          )
    ),
    also = extra.filter((t) => !t.n),
    animals = [...new Set([...list, ...did, ...also].map((t) => t.pet))],
    week =
      (s.past || []).filter((t) => t.done && (t.person >= 0 ? t.person === i : t.by === name)).length +
      did.length +
      extra.length,
    notes = (s.handovers || []).filter((h) => h.person === s.memberIds?.[i])
  box(
    esc(name),
    '<div class=personTop>' +
      accessChip(i) +
      statusHtml(i) +
      '<p>' +
      esc(personRole(i) || 'No role added') +
      '</p></div><div class=stats>' +
      stat('Assigned today', list.length) +
      stat('Still to do', left.length) +
      stat('Logged today', did.length + also.length) +
      stat('Logged in 7 days', week) +
      '</div><h3>' +
      (s.centre ? 'Animals' : 'Pets') +
      ' today</h3>' +
      (animals.length
        ? '<div class=tools>' +
          animals
            .slice(0, 12)
            .map((p) => btn(picture(s.pets[p], 26) + esc(s.pets[p].name), 'profile(' + p + ')'))
            .join('') +
          (animals.length > 12 ? '<small>And ' + (animals.length - 12) + ' more</small>' : '') +
          '</div>'
        : '<p>None assigned.</p>') +
      '<h3>Still to do</h3>' +
      (left.map(taskItem).join('') || '<p>Nothing left today.</p>') +
      '<h3>Logged by ' +
      esc(name) +
      ' today</h3>' +
      (did.map(taskItem).join('') +
        also
          .map(
            (t) =>
              '<div class=item>' +
              picture(s.pets[t.pet], 46) +
              '<div class=grow><b>' +
              esc(t.label) +
              '</b><small>' +
              esc(s.pets[t.pet].name + (t.at ? ' · ' + pretty(t.at) : '')) +
              '</small></div>✓ Done</div>'
          )
          .join('') || '<p>Nothing logged yet.</p>') +
      '<h3>Handovers today</h3><p>' +
      (notes.length ? notes.map((h) => 'Handed over at ' + pretty(h.time)).join('<br>') : 'None yet.') +
      '</p><div class="tools profileTools">' +
      personActions(i) +
      '</div>'
  )
}
