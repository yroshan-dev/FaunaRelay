// Care cards: what each animal needs every day, its vaccines, and when its place was last cleaned.
const mealNames = ['Breakfast', 'Lunch', 'Dinner'],
  walkNames = ['Morning walk', 'Afternoon walk', 'Evening walk']
const medKinds = ['Tablet', 'Capsule', 'Liquid', 'Eye drops', 'Ear drops', 'Injection', 'Cream', 'Other']
const cardRows = (i, k) =>
  (s.routines || [])
    .map((r, n) => ({ ...r, n }))
    .filter((r) => r.pet === i && !r.stopped && (!k || r.kind === k))
    .sort((a, b) => (a.time || '').localeCompare(b.time || ''))
const vaccinesOf = (p) =>
  (p.health || []).filter((r) => r.category === 'Vaccination').sort((a, b) => b.date.localeCompare(a.date))
const canEditCards = (p) => !limited() && !p.archived
const gapsOf = (i) =>
  s.pets[i].archived ? [] : Records.gaps(s.pets[i], cardRows(i), vaccinesOf(s.pets[i]).length > 0)
const addWords = {
  meals: ['+ Add meal', 'meal'],
  vaccines: ['+ Add vaccine', 'vaccine'],
  cleaning: ['+ Add cleaning', 'cleaning'],
}
function todayTask(r) {
  return r.uid ? s.tasks.findIndex((t) => isToday(t) && t.routine === r.uid && !t.cancelled) : -1
}
function dailyRow(r, p) {
  const n = todayTask(r),
    t = s.tasks[n],
    done = t?.done
  const state = !t
    ? p.archived
      ? 'Paused'
      : 'Not in today’s plan'
    : done
      ? '✓ ' + pretty(taskTime(t)) + ' · ' + (saidBy(s.messages[t.source]) || '')
      : (t.time < clock() ? 'Not logged yet · ' : 'Waiting · ') + s.members[t.owner]
  return (
    '<div class="item' +
    (done ? ' isDone' : '') +
    '"><div class=grow><b>' +
    esc(r.label) +
    (r.type ? ' · ' + esc(r.type) : '') +
    '</b><small>Every day at ' +
    esc(pretty(r.time)) +
    '</small>' +
    (r.detail ? '<small>' + esc(r.detail) + '</small>' : '') +
    '<small class=cardState>' +
    esc(state) +
    '</small></div>' +
    (p.archived || n < 0 || done
      ? ''
      : btn(s.block != null && t.blockA ? 'Review' : 'Log', 'logTask(' + n + ')')) +
    (canEditCards(p) ? btn('Edit', 'editCard(' + r.n + ')', 'plain', 'Edit ' + esc(r.label)) : '') +
    '</div>'
  )
}
function cleanRow(r, p) {
  const c = Records.cleaning(r, localDay()),
    text = Records.cleaningText(r, localDay(), healthDate)
  return (
    '<div class="item ' +
    (c.level || 'isDone') +
    '"><div class=grow><b>' +
    esc(r.label) +
    '</b><small class=cardState>' +
    esc(text) +
    '</small></div>' +
    (p.archived ? '' : btn('Mark as done', 'logClean(' + r.n + ')', c.level ? 'primary' : '')) +
    (canEditCards(p) ? btn('Edit', 'editCard(' + r.n + ')', 'plain', 'Edit ' + esc(r.label)) : '') +
    '</div>'
  )
}
function vaccineRow(r) {
  const late = r.follow && r.follow < localDay()
  return (
    '<div class="item' +
    (late ? ' notice' : '') +
    '"><div class=grow><b>' +
    esc(r.title) +
    '</b><small>Given ' +
    healthDate(r.date) +
    '</small>' +
    (r.follow
      ? '<small class=cardState>' +
        (late ? 'Next date was ' : 'Next · ') +
        healthDate(r.follow) +
        (late ? '. Check with the vet.' : '') +
        '</small>'
      : '') +
    '</div></div>'
  )
}
// "only" picks the cards for one part of the profile.
function careCards(i, only) {
  const p = s.pets[i],
    edit = canEditCards(p),
    skipped = (p.skip || '').split(' ')
  const card = (title, rows, none, kind, key) =>
    only && !only.includes(title)
      ? ''
      : '<section class=careCard><div class=spread><h3>' +
        title +
        '</h3>' +
        (edit ? btn('+ Add ' + kind, "addCard('" + kind + "'," + i + ')', 'soft') : '') +
        '</div>' +
        (rows.join('') || '<small>' + (key && skipped.includes(key) ? 'Not known' : none) + '</small>') +
        '</section>'
  const walks = cardRows(i, 'walk')
  return (
    '<div class=careCards>' +
    card(
      'Meals',
      cardRows(i, 'meal').map((r) => dailyRow(r, p)),
      'No meal times yet.',
      'meal',
      'meals'
    ) +
    card(
      'Medicine',
      cardRows(i, 'medicine').map((r) => dailyRow(r, p)),
      'No medicine planned.',
      'medicine'
    ) +
    card('Vaccines', vaccinesOf(p).map(vaccineRow), 'No vaccines recorded yet.', 'vaccine', 'vaccines') +
    card(
      'Cleaning',
      cardRows(i, 'cleaning').map((r) => cleanRow(r, p)),
      'No cleaning set yet.',
      'cleaning',
      'cleaning'
    ) +
    (Records.wild(p.i) || (p.i !== 0 && !walks.length && !(edit && only))
      ? ''
      : card(
          'Walks',
          walks.map((r) => dailyRow(r, p)),
          'No walks planned.',
          'walk'
        )) +
    '</div>' +
    (edit && !only && p.i !== 0 && !walks.length && !Records.wild(p.i)
      ? btn('+ Add walk', "addCard('walk'," + i + ')', 'plain')
      : '')
  )
}
function addCard(kind, i) {
  if (kind === 'vaccine') return addVaccine(i)
  cardForm(kind, i)
}
function editCard(n) {
  cardForm(s.routines[n].kind, s.routines[n].pet, n)
}
const longField = (title, key, value, hint) =>
  '<label>' +
  title +
  '<textarea rows=2 maxlength=300 name=' +
  key +
  ' placeholder="' +
  hint +
  '">' +
  esc(value || '') +
  '</textarea></label>'
const everyField = (v) =>
  '<label>Clean every how many days? *<input type=number name=every min=1 max=365 step=1 inputmode=numeric required value="' +
  esc(v || '') +
  '" placeholder="1 is every day, 7 is every week"></label>'
function cardForm(kind, i, n = -1) {
  const p = s.pets[i],
    r = s.routines?.[n],
    open = mealNames.filter((m) => r?.label === m || !cardRows(i, 'meal').some((x) => x.label === m))
  if (kind === 'meal' && !open.length) return toast('Breakfast, lunch and dinner are already on the card.')
  const owner = ownerField('Caregiver', 'owner', r?.owner ?? chatRole)
  const body = {
    meal: () =>
      select('Meal', 'label', open, Math.max(0, open.indexOf(r?.label))) +
      field('Time', 'time', r?.time || '08:00', true, 'time') +
      longField('Food type and amount', 'detail', r?.detail, 'Dry kibble, 1 cup') +
      owner,
    medicine: () =>
      field('Medicine name', 'label', r?.label) +
      select('Type', 'type', medKinds, Math.max(0, medKinds.indexOf(r?.type))) +
      field('Time', 'time', r?.time || '', true, 'time') +
      (r
        ? ''
        : field('Second time, if any', 'time2', '', false, 'time') +
          field('Third time, if any', 'time3', '', false, 'time')) +
      longField('Instructions from the vet', 'detail', r?.detail, 'Copy them from the label') +
      owner +
      '<small>Kiko never marks medicine as given. A person confirms each dose.</small>',
    walk: () =>
      field(
        'Walk',
        'label',
        r?.label || walkNames.find((w) => !cardRows(i, 'walk').some((x) => x.label === w)) || 'Extra walk'
      ) +
      field('Time', 'time', r?.time || '08:30', true, 'time') +
      owner,
    cleaning: () =>
      field('What needs cleaning?', 'label', r?.label || Records.cleaningJob(p.i, s.centre)) +
      everyField(r?.every) +
      field('Last cleaned, if known', 'last', r?.last || '', false, 'date') +
      owner,
  }[kind]()
  form(
    (r ? 'Edit ' : 'Add ') + kind,
    '<p>' +
      esc(p.name) +
      (kind === 'cleaning' ? '' : ' · Every day') +
      '</p>' +
      body +
      (r ? btn('Remove from card', 'stopCard(' + n + ')', 'plain') : ''),
    (d) => {
      const label = kind === 'meal' ? open[+d.label] : d.label.trim(),
        bad = badCard(kind, label)
      if (bad) return rejectInput($('editor').elements.label, bad)
      if (d.last > localDay())
        return rejectInput($('editor').elements.last, 'Enter a date no later than today.')
      const times =
        kind === 'cleaning' ? [r?.time || ''] : [...new Set([d.time, d.time2, d.time3].filter(Boolean))]
      update(() => {
        times.forEach((time, k) => {
          const next = {
            ...(r || {}),
            pet: i,
            owner: +d.owner,
            kind,
            label,
            detail: (d.detail || '').trim(),
            type: kind === 'medicine' ? medKinds[+d.type] : '',
            time,
            every: kind === 'cleaning' ? +d.every : 0,
            last: d.last || '',
            by: kind === 'cleaning' && d.last && d.last === r?.last ? r.by : '',
            stopped: false,
          }
          if (r && !k) s.routines[n] = next
          else (s.routines ??= []).push(next)
        })
        keepSkip(p)
      })
      profile(i)
      toast('Card saved')
    },
    'Save card'
  )
  if ($('editor')?.elements.last) $('editor').elements.last.max = localDay()
}
// Saved words decide how a task is checked, so a card cannot pretend to be something else.
function badCard(kind, label) {
  if (kind === 'walk' || kind === 'cleaning') {
    if (medication(label)) return 'Put medicine on the medicine card.'
    if (meal({ label })) return 'Put meals on the meals card.'
  }
  return ''
}
// Once a detail is filled in, "Not known" no longer applies.
function keepSkip(p) {
  const i = s.pets.indexOf(p),
    has = {
      meals: cardRows(i, 'meal').length,
      cleaning: cardRows(i, 'cleaning').length,
      vaccines: vaccinesOf(p).length,
    }
  if (p.skip)
    p.skip = p.skip
      .split(' ')
      .filter((k) => !has[k])
      .join(' ')
}
function stopCard(n) {
  const r = s.routines[n],
    i = r.pet
  box(
    'Remove ' + esc(r.label) + '?',
    '<p>It stops coming back each day. Earlier records stay.</p>' +
      btn('Keep', 'editCard(' + n + ')') +
      btn('Remove from card', 'stopConfirmed(' + n + ')', 'soft')
  )
}
function stopConfirmed(n) {
  const i = s.routines[n].pet
  update(() => {
    s.routines[n].stopped = true
  })
  profile(i)
  toast('Removed from the card')
}
function skipCard(i, k) {
  update(() => {
    const p = s.pets[i]
    p.skip = [...new Set([...(p.skip || '').split(' ').filter(Boolean), k])].join(' ')
  })
  profile(i)
  toast('Saved as not known')
}
function logClean(n) {
  const r = s.routines[n],
    t = todayTask(r)
  if (t >= 0 && !s.tasks[t].done) return confirmTask(t)
  form(
    'Mark as done',
    '<p>' +
      esc(s.pets[r.pet].name + ' · ' + r.label) +
      '</p>' +
      selfField('Completed by', 'by') +
      field('Date', 'last', localDay(), true, 'date'),
    (d) => {
      if (d.last > localDay())
        return rejectInput($('editor').elements.last, 'Enter a date no later than today.')
      update(() => {
        r.last = d.last
        r.by = s.members[+d.by]
        Object.assign(s.routines[n], { last: r.last, by: r.by })
        if (d.last === localDay()) msg(r.by, r.label + ' completed for ' + s.pets[r.pet].name + '.')
      })
      profile(r.pet)
      toast('Cleaning saved')
    },
    'Save'
  )
  $('editor').elements.last.max = localDay()
}
function addVaccine(i) {
  const p = s.pets[i]
  form(
    'Add vaccine',
    '<p>' +
      esc(p.name) +
      ' · Use fictional details.</p>' +
      field('Vaccine type', 'entry') +
      field('Date given', 'recorded', localDay(), true, 'date') +
      field('Next date, from the vet’s record', 'follow', '', false, 'date') +
      field('Clinic or source', 'clinic', '', false) +
      '<small>Leave the next date empty unless a vet gave one. Kiko never works it out.</small>',
    (d) => {
      update(() => {
        ;(p.health ??= []).push(vaccineRecord(d.entry, d.recorded, d.follow, d.clinic))
        keepSkip(p)
      })
      profile(i)
      toast('Vaccine saved')
    },
    'Save vaccine'
  )
  $('editor').elements.recorded.max = localDay()
}
const vaccineRecord = (title, date, follow, clinic = '') => ({
  category: 'Vaccination',
  title: title.trim(),
  date,
  clinic: clinic.trim() || 'Entered by hand',
  details: '',
  follow: follow || '',
  by: s.members[chatRole],
})

// Kiko asks for what is missing. It never blocks saving a profile.
function gapText(i) {
  const p = s.pets[i],
    list = gapsOf(i).map((k) => Records.gapName(k, p.i))
  return (
    p.name +
    '’s card needs ' +
    (list.length === 1 ? '1 detail' : list.length + ' details') +
    ': ' +
    list.join(', ').replace(/, ([^,]*)$/, ' and $1') +
    '.'
  )
}
function kikoAsks(i) {
  const p = s.pets[i],
    list = canEditCards(p) ? gapsOf(i) : []
  return (
    (Records.stayEnded(p, localDay()) ? stayNotice(i) : '') +
    (list.length
      ? '<div class="notice kikoAsk"><h3>' +
        Crew.art('k', 34) +
        'Kiko asks</h3><p>' +
        esc(gapText(i)) +
        '</p>' +
        list
          .map(
            (k) =>
              '<div class=askRow><b>' +
              esc(tidyWord(Records.gapName(k, p.i))) +
              '</b>' +
              btn(addWords[k][0], "addCard('" + addWords[k][1] + "'," + i + ')', 'soft') +
              btn(
                'Not known',
                'skipCard(' + i + ",'" + k + "')",
                'plain',
                'Not known: ' + esc(Records.gapName(k, p.i))
              ) +
              '</div>'
          )
          .join('') +
        '</div>'
      : '')
  )
}
const tidyWord = (x) => x[0].toUpperCase() + x.slice(1)
// The same questions at the top of Ask Kiko, a few at a time.
function askList() {
  if (limited()) return ''
  const late = lateCleaning().map((r) => ({
    pet: r.pet,
    text: s.pets[r.pet].name + ' · ' + r.label + ': ' + Records.cleaningText(r, localDay(), healthDate),
    go: 'Open card',
  }))
  const gone = s.pets
    .map((p, i) => i)
    .filter((i) => Records.stayEnded(s.pets[i], localDay()))
    .map((i) => ({ pet: i, text: stayQuestion(s.pets[i]), go: 'Answer' }))
  const gaps = s.pets
    .map((p, i) => i)
    .filter((i) => gapsOf(i).length)
    .map((i) => ({ pet: i, text: gapText(i), go: 'Complete card' }))
  const all = [...late, ...gone, ...gaps]
  return all.length
    ? '<div class="notice askList"><b>Kiko noticed</b>' +
        all
          .slice(0, 2)
          .map(
            (x) =>
              '<div class=askRow><span>' +
              esc(x.text) +
              '</span>' +
              btn(x.go, 'profile(' + x.pet + ')', 'soft') +
              '</div>'
          )
          .join('') +
        (all.length > 2
          ? '<small>And ' +
            (all.length - 2) +
            ' more on the ' +
            (s.centre ? 'animals' : 'pets') +
            '’ pages.</small>'
          : '') +
        '</div>'
    : ''
}
function lateCleaning() {
  return (s.routines || [])
    .map((r, n) => ({ ...r, n }))
    .filter(
      (r) =>
        r.kind === 'cleaning' &&
        !r.stopped &&
        !s.pets[r.pet]?.archived &&
        Records.cleaning(r, localDay()).level === 'warning'
    )
}
function cleaningWarnings() {
  return lateCleaning()
    .map(
      (r) =>
        '<div class="notice concern"><h3>Cleaning overdue · ' +
        esc(s.pets[r.pet].name) +
        '</h3><p>' +
        esc(r.label + '. ' + Records.cleaningText(r, localDay(), healthDate)) +
        '</p>' +
        btn('Mark as done', 'logClean(' + r.n + ')') +
        '</div>'
    )
    .join('')
}

// Shelter stays: the expected date is a plan. Only a person records that an animal has left.
const they = (p) => (p.sex === 'Female' ? 'she' : p.sex === 'Male' ? 'he' : 'it')
const stayQuestion = (p) =>
  p.name +
  ' was expected to leave on ' +
  healthDate(p.until) +
  '. Has ' +
  they(p) +
  ' left, or is ' +
  they(p) +
  ' staying longer?'
function stayNotice(i) {
  return (
    '<div class=notice><h3>Stay date passed · ' +
    esc(s.pets[i].name) +
    '</h3><p>' +
    esc(stayQuestion(s.pets[i])) +
    '</p>' +
    (limited()
      ? ''
      : btn('Has left', 'leaveShelter(' + i + ')') + btn('Staying longer', 'stayLonger(' + i + ')')) +
    '</div>'
  )
}
function stayWarnings() {
  return s.pets.map((p, i) => (Records.stayEnded(p, localDay()) ? stayNotice(i) : '')).join('')
}
function stayLonger(i) {
  const p = s.pets[i]
  form(
    'Staying longer',
    '<p>' +
      esc(p.name) +
      ' · Arrived ' +
      healthDate(p.arrived) +
      '</p>' +
      field('New expected end date', 'until', '', false, 'date') +
      '<small>Leave it empty if nobody knows yet.</small>',
    (d) => {
      if (d.until && d.until < localDay())
        return rejectInput($('editor').elements.until, 'Choose today or a later date.')
      update(() => {
        p.until = d.until
      })
      profile(i)
      toast('Stay updated')
    }
  )
  $('editor').elements.until.min = localDay()
}
function openAlerts(i) {
  return (
    s.med.some((m) => medOpen(m) && (m.pet === i || m.pet == null)) ||
    s.repeats?.some((r) => !r.closed && r.pet === i) ||
    s.concerns?.some((c) => c.pet === i) ||
    (blockTasks().some((t) => t.pet === i) && [0, 1, 3].includes(s.block))
  )
}
function leaveShelter(i) {
  const p = s.pets[i]
  if (openAlerts(i)) return toast('Review open care alerts first.')
  form(
    'Leaving the shelter',
    '<p>' +
      esc(p.name) +
      ' · ' +
      Records.count(Records.stayDays(p, localDay()), 'day') +
      ' in care</p>' +
      field('Date', 'left', localDay(), true, 'date') +
      select('Reason', 'outcome', Records.outcomes) +
      '<small>Daily cards stop. The whole history is kept, and you can bring the animal back later.</small>',
    (d) => {
      if (d.left > localDay() || d.left < p.arrived)
        return rejectInput($('editor').elements.left, 'Choose a date between arrival and today.')
      update(() => {
        Object.assign(p, { left: d.left, outcome: Records.outcomes[+d.outcome], archived: true })
        filter = ''
      })
      toast(p.name + ' · ' + Records.outcomes[+d.outcome])
    },
    'Save'
  )
  Object.assign($('editor').elements.left, { max: localDay(), min: p.arrived })
}
function bringBack(i) {
  const p = s.pets[i]
  box(
    'Back in the shelter?',
    '<p>' +
      esc(p.name) +
      ' starts a new stay today. The earlier stay is kept.</p>' +
      btn('Back', 'profile(' + i + ')') +
      btn('Bring back', 'backConfirmed(' + i + ')', 'primary')
  )
}
function backConfirmed(i) {
  const p = s.pets[i]
  update(() => {
    p.stays = [...(p.stays || []), { arrived: p.arrived, left: p.left, outcome: p.outcome }]
    Object.assign(p, { arrived: localDay(), until: '', left: '', outcome: '', archived: false })
    filter = ''
  })
  profile(i)
  toast('New stay started')
}
function stayLine(p) {
  if (!p.arrived) return stay(p)
  const now = p.left
    ? p.outcome + ' on ' + healthDate(p.left) + ' · Arrived ' + healthDate(p.arrived)
    : (p.reason || 'New arrival') + ' · Arrived ' + healthDate(p.arrived)
  return (
    now +
    ' · ' +
    Records.count(Records.stayDays(p, localDay()), 'day') +
    ' in care' +
    (!p.left && p.until ? ' · Expected to leave ' + healthDate(p.until) : '')
  )
}

// The same cards while adding an animal. Everything here is optional.
const cardLine = (cls, body) =>
  '<div class="cardLine ' +
  cls +
  '">' +
  body +
  btn('✕', 'this.parentElement.remove()', 'plain', 'Remove this row') +
  '</div>'
const lineField = (key, hint, value = '', type = 'text', more = '') =>
  '<label><small>' +
  hint +
  '</small><input type="' +
  type +
  '" data-k=' +
  key +
  ' value="' +
  esc(value) +
  '" maxlength=120 ' +
  more +
  '></label>'
const medLine = (m = {}) =>
  cardLine(
    'medLine',
    lineField('label', 'Medicine', m.label) +
      '<label><small>Type</small><select data-k=type>' +
      medKinds.map((k) => '<option ' + (k === m.type ? 'selected' : '') + '>' + k + '</option>').join('') +
      '</select></label>' +
      lineField('time', 'Time', m.time, 'time') +
      lineField('detail', 'Vet’s instructions', m.detail)
  )
const vacLine = (v = {}) =>
  cardLine(
    'vacLine',
    lineField('title', 'Vaccine type', v.title) +
      lineField('date', 'Date given', v.date, 'date', 'max="' + localDay() + '"') +
      lineField('follow', 'Next date, if on record', v.follow, 'date')
  )
function careIntake() {
  return (
    '<section id=careIntake><h3>Care cards</h3><p>Add what you know. Kiko asks for the rest later.</p>' +
    '<details class=careStep><summary>Meals</summary>' +
    mealNames
      .map(
        (m) =>
          '<div class="cardLine mealLine" data-meal="' +
          m +
          '"><b>' +
          m +
          '</b>' +
          lineField('time', 'Time', '', 'time') +
          lineField('detail', 'Food type and amount') +
          '</div>'
      )
      .join('') +
    '</details>' +
    '<details class=careStep><summary>Medicine</summary><div id=medLines></div>' +
    btn('+ Add medicine', "$('medLines').insertAdjacentHTML('beforeend',medLine())", 'soft') +
    '<small>Kiko never marks medicine as given. A person confirms each dose.</small></details>' +
    '<details class=careStep open><summary>Vaccines</summary><div id=vacLines>' +
    vacLine() +
    '</div>' +
    btn('+ Add vaccine', "$('vacLines').insertAdjacentHTML('beforeend',vacLine())", 'soft') +
    '<label class=consent><input type=checkbox name=skipvaccines> Not known</label></details>' +
    '<details class=careStep open><summary>Cleaning</summary><div class="cardLine cleanLine">' +
    lineField('label', 'What needs cleaning?') +
    lineField('every', 'Every how many days?', '', 'number', 'min=1 max=365 step=1 inputmode=numeric') +
    lineField('last', 'Last cleaned, if known', '', 'date', 'max="' + localDay() + '"') +
    '</div><label class=consent><input type=checkbox name=skipcleaning> Not known</label></details>' +
    '<details class=careStep id=walkStep hidden><summary>Walks</summary>' +
    [walkNames[0], walkNames[2]]
      .map(
        (w) =>
          '<div class="cardLine walkLine" data-walk="' +
          w +
          '"><b>' +
          w +
          '</b>' +
          lineField('time', 'Time', '', 'time') +
          '</div>'
      )
      .join('') +
    '</details></section>'
  )
}
// Follows the chosen animal type: the usual cleaning job, and walks for dogs.
function careSpecies() {
  const f = $('editor'),
    box = $('careIntake')
  if (!f || !box) return
  const v = f.elements.type.value,
    job = box.querySelector('.cleanLine [data-k=label]')
  if (!job.value || job.value === box.job)
    job.value = box.job = v === '' ? '' : Records.cleaningJob(+v, s.centre)
  $('walkStep').hidden = v !== '0'
}
// Vaccines from a document go straight to the vaccine rows, where a missing date is asked for.
function fillVaccines(list) {
  const box = $('vacLines')
  for (const v of list) {
    const rows = [...box.querySelectorAll('.vacLine')],
      at = (r, k) => r.querySelector('[data-k=' + k + ']')
    if (
      rows.some(
        (r) =>
          at(r, 'title').value.trim().toLowerCase() === v.title.toLowerCase() &&
          (!v.date || at(r, 'date').value === v.date)
      )
    )
      continue
    const free = rows.find((r) => !at(r, 'title').value && !at(r, 'date').value)
    if (free) free.remove()
    box.insertAdjacentHTML('beforeend', vacLine(v))
    box.lastElementChild.dataset.clinic = v.clinic || v.src || ''
  }
}
// "Clean her litter" is the usual job in other words, so the usual name stays.
const sameJob = (a, b) =>
  ['litter', 'tank', 'cage', 'enclosure', 'kennel', 'hutch', 'stable', 'bedding', 'pool'].some(
    (w) => a.toLowerCase().includes(w) && b.toLowerCase().includes(w)
  )
function fillCare(care = {}) {
  const box = $('careIntake')
  if (!box || !care) return []
  const seen = [],
    set = (row, k, v) => {
      const el = row.querySelector('[data-k=' + k + ']')
      if (v && !el.value) el.value = v
    }
  for (const m of care.meals || []) {
    const row = box.querySelector('[data-meal="' + m.label + '"]')
    set(row, 'time', m.time)
    set(row, 'detail', m.detail)
    row.closest('details').open = true
    if (!seen.includes('meals')) seen.push('meals')
  }
  for (const m of care.medicine || [])
    if (
      ![...box.querySelectorAll('.medLine')].some(
        (r) =>
          r.querySelector('[data-k=label]').value.toLowerCase() === m.label.toLowerCase() &&
          r.querySelector('[data-k=time]').value === m.time
      )
    ) {
      $('medLines').insertAdjacentHTML('beforeend', medLine(m))
      $('medLines').closest('details').open = true
      if (!seen.includes('medicine')) seen.push('medicine')
    }
  for (const w of care.walks || []) {
    const rows = [...box.querySelectorAll('.walkLine')],
      row =
        rows.find((r) => r.dataset.walk.toLowerCase() === w.label.toLowerCase()) || rows[+(w.time >= '12:00')]
    set(row, 'time', w.time)
    $('walkStep').open = true
    if (!seen.includes('walks')) seen.push('walks')
  }
  if (care.cleaning) {
    const row = box.querySelector('.cleanLine'),
      c = care.cleaning
    if (
      c.label &&
      row.querySelector('[data-k=label]').value === (box.job || '') &&
      !sameJob(c.label, box.job || '')
    )
      row.querySelector('[data-k=label]').value = c.label
    set(row, 'every', c.every ? String(c.every) : '')
    set(row, 'last', c.last)
    seen.push('cleaning')
  }
  return seen
}
// Reads the care section. Returns the first problem instead of dropping anything quietly.
function collectCare(f) {
  const box = $('careIntake'),
    rows = [],
    vaccines = []
  if (!box) return { rows, vaccines, skip: '' }
  const at = (row, k) => row.querySelector('[data-k=' + k + ']'),
    val = (row, k) => at(row, k).value.trim()
  const base = { owner: chatRole, detail: '', type: '', every: 0, last: '', by: '', stopped: false }
  const fail = (row, k, why) => {
    row.closest('details').open = true
    return { error: [at(row, k), why] }
  }
  for (const row of box.querySelectorAll('.mealLine')) {
    if (!val(row, 'time') && val(row, 'detail')) return fail(row, 'time', 'Add the meal time.')
    if (val(row, 'time'))
      rows.push({
        ...base,
        kind: 'meal',
        label: row.dataset.meal,
        time: val(row, 'time'),
        detail: val(row, 'detail'),
      })
  }
  for (const row of box.querySelectorAll('.medLine')) {
    if (!val(row, 'label') && !val(row, 'time') && !val(row, 'detail')) continue
    if (!val(row, 'label')) return fail(row, 'label', 'Add the medicine name.')
    if (!val(row, 'time')) return fail(row, 'time', 'Add the time, or remove this row.')
    rows.push({
      ...base,
      kind: 'medicine',
      label: val(row, 'label'),
      type: at(row, 'type').value,
      time: val(row, 'time'),
      detail: val(row, 'detail'),
    })
  }
  if (f.elements.type.value === '0')
    for (const row of box.querySelectorAll('.walkLine'))
      if (val(row, 'time'))
        rows.push({ ...base, kind: 'walk', label: row.dataset.walk, time: val(row, 'time') })
  for (const row of box.querySelectorAll('.vacLine')) {
    if (!val(row, 'title') && !val(row, 'date') && !val(row, 'follow')) continue
    if (!val(row, 'title')) return fail(row, 'title', 'Add the vaccine type.')
    if (!val(row, 'date') || val(row, 'date') > localDay())
      return fail(
        row,
        'date',
        'Add the date ' + val(row, 'title') + ' was given (today or earlier), or remove this vaccine.'
      )
    if (val(row, 'follow') && val(row, 'follow') < val(row, 'date'))
      return fail(row, 'follow', 'Choose a date after it was given.')
    vaccines.push(vaccineRecord(val(row, 'title'), val(row, 'date'), val(row, 'follow'), row.dataset.clinic))
  }
  const c = box.querySelector('.cleanLine'),
    every = val(c, 'every')
  if (every) {
    if (!/^\d+$/.test(every) || +every < 1 || +every > 365)
      return fail(c, 'every', 'Enter a whole number from 1 to 365.')
    if (!val(c, 'label')) return fail(c, 'label', 'Add what needs cleaning.')
    const bad = badCard('cleaning', val(c, 'label'))
    if (bad) return fail(c, 'label', bad)
    if (val(c, 'last') > localDay()) return fail(c, 'last', 'Enter a date no later than today.')
    rows.push({
      ...base,
      kind: 'cleaning',
      label: val(c, 'label'),
      time: '',
      every: +every,
      last: val(c, 'last'),
    })
  } else if (val(c, 'last')) return fail(c, 'every', 'Add how often it needs cleaning.')
  const skip = [
    f.elements.skipvaccines.checked && !vaccines.length ? 'vaccines' : '',
    f.elements.skipcleaning.checked && !every ? 'cleaning' : '',
  ]
    .filter(Boolean)
    .join(' ')
  return { rows, vaccines, skip }
}

// Fictional cards for the demos. "ago" and "next" are days, so the dates always fit today.
function seedCard(pet, kind, label, time = '', more = {}) {
  ;(s.routines ??= []).push({ pet, kind, label, time, owner: 0, ...more })
}
function seedVaccine(pet, title, ago, next) {
  ;(s.pets[pet].health ??= []).push({
    category: 'Vaccination',
    title,
    date: localDay(-ago),
    ago,
    ...(next ? { next } : {}),
    clinic: 'Demo vet clinic',
    by: s.members[0],
    details: '',
    follow: next ? localDay(next) : '',
  })
}
function seedVisit(pet, title, ago, urgency, details, next) {
  ;(s.pets[pet].health ??= []).push({
    category: 'Veterinary visit',
    title,
    date: localDay(-ago),
    ago,
    ...(next ? { next } : {}),
    clinic: 'Demo vet clinic',
    by: s.members[0],
    details,
    follow: next ? localDay(next) : '',
    ...(urgency ? { urgency } : {}),
  })
}
function seedClean(pet, label, every, ago, by) {
  seedCard(pet, 'cleaning', label, '', { every, ago, last: localDay(-ago), by: s.members[by], owner: by })
}
const seedFood = [
  'Dry kibble, 1 cup',
  'Wet food, half a tin',
  'Seed mix and fruit',
  'Hay and leafy greens',
  'Greens and insects',
  'Leafy greens',
]
function seedFamily(variant) {
  const meals = (i, am, pm, food) => {
    if (am) seedCard(i, 'meal', 'Breakfast', am, { owner: i ? 2 : 1, detail: food })
    if (pm) seedCard(i, 'meal', 'Dinner', pm, { owner: i ? 2 : 1, detail: food })
  }
  if (variant === 1) {
    s.pets.forEach((p, i) => {
      meals(i, '07:15', '18:00', seedFood[1])
      if (i) p.skip = 'cleaning'
    })
    seedClean(0, 'Clean litter box', 1, 1, 2)
    seedCard(1, 'medicine', 'Ear drops', '12:00', {
      type: 'Ear drops',
      detail: 'As written on the vet’s label',
    })
    seedVaccine(0, 'Rabies', 150, 215)
    seedVaccine(1, 'Rabies', 340, 25)
    seedVisit(0, 'Yearly check', 64, 'Routine', 'Weight and teeth checked.')
    seedVisit(1, 'Ear infection', 9, 'Urgent', 'Ear drops started.', 5)
    seedVisit(1, 'Yearly check', 190, 'Routine', '')
    seedVisit(2, 'Swallowed a ribbon', 130, 'Emergency', 'Kept overnight, then sent home.')
    return
  }
  meals(0, '07:15', '18:00', seedFood[0])
  seedCard(0, 'walk', 'Morning walk', '08:30')
  seedCard(0, 'walk', 'Evening walk', '19:00', { owner: 2 })
  seedClean(0, 'Wash bedding and bowls', 7, 7, 1)
  seedVaccine(0, 'Rabies', 200, 165)
  seedVaccine(0, 'Kennel cough', 362, 3)
  seedVisit(0, 'Yearly check', 42, 'Routine', 'Weight and teeth checked.')
  seedVisit(0, 'Upset stomach', 118, 'Urgent', 'Bland food for three days.')
  seedVisit(0, 'Cut paw', 210, 'Emergency', 'Cleaned and bandaged.')
  if (!variant) return
  for (const i of [1, 2, 3]) meals(i, '08:00', '18:00', seedFood[i])
  meals(4, '10:30', '', seedFood[4])
  meals(5, '10:30', '', seedFood[5])
  seedClean(1, 'Clean litter box', 1, 1, 2)
  seedClean(2, 'Clean cage', 7, 3, 0)
  seedClean(3, 'Clean enclosure', 3, 3, 2)
  seedClean(4, 'Clean enclosure', 7, 11, 1)
  seedClean(5, 'Clean enclosure', 14, 6, 0)
  seedVaccine(1, 'Rabies', 150, 215)
  seedVisit(1, 'Yearly check', 64, 'Routine', '')
  seedVisit(5, 'Shell check', 80, 'Routine', 'Shell and weight checked.', 12)
  for (const i of [2, 4, 5]) s.pets[i].skip = 'vaccines'
}
function seedCentre(wild) {
  if (!wild)
    return s.pets.forEach((p, i) => {
      seedCard(i, 'meal', 'Breakfast', '07:30', { owner: 2, detail: seedFood[0] })
      seedCard(i, 'meal', 'Dinner', '17:30', { owner: 2, detail: seedFood[0] })
      seedCard(i, 'walk', 'Afternoon walk', '16:00', { owner: 1 })
      seedClean(i, 'Clean kennel', 1, 1, 3)
      if (i % 2) p.skip = 'vaccines'
      else seedVaccine(i, 'Rabies', 30 + i, 335 - i)
    })
  const [willow, piper, rusty, shelby] = [0, 1, 2, 3],
    food = ['Browse and hay', 'Whole prey, prepared by staff', 'Fresh food mix', 'Leafy greens']
  for (const i of [willow, rusty]) seedCard(i, 'meal', 'Breakfast', '08:00', { owner: 1, detail: food[i] })
  seedCard(shelby, 'meal', 'Breakfast', '09:00', { owner: 1, detail: food[shelby] })
  for (const i of [willow, piper, rusty])
    seedCard(i, 'meal', 'Dinner', i === piper ? '19:00' : '17:00', { owner: 2, detail: food[i] })
  seedClean(willow, 'Clean enclosure', 3, 1, 3)
  seedClean(piper, 'Clean enclosure', 3, 3, 3)
  seedClean(rusty, 'Clean enclosure', 3, 2, 3)
  seedClean(shelby, 'Clean enclosure', 7, 10, 3)
  const fed = msg(team[1], 'Willow and Rusty had breakfast.', '8:05 AM')
  for (const i of [willow, rusty]) s.tasks.push(task(i, 'Breakfast', '08:00', 1, true, fed))
  s.pets[willow].ahead = 12
  s.pets[rusty].ahead = -1
  s.pets.forEach((p) => (p.skip = 'vaccines'))
}
// Every animal in the large shelter has a breakfast card that matches its planned task.
function seedShelter() {
  for (const t of s.tasks)
    if (t.label === 'Breakfast')
      seedCard(t.pet, 'meal', 'Breakfast', t.time, { owner: t.owner, detail: seedFood[s.pets[t.pet].i] })
  s.pets.forEach((p, i) => (p.skip = i === 20 ? 'vaccines' : 'vaccines cleaning'))
  seedClean(20, 'Clean rabbit enclosure', 1, 1, 3)
  // Kennels, litter boxes and cages were cleaned lately, so nothing here is due today.
  s.pets.forEach((p, i) => {
    if (i < 20 || i > 25) {
      p.skip = 'vaccines'
      seedClean(
        i,
        i < 12 ? 'Clean kennel' : i < 20 ? 'Clean litter box' : 'Clean cage',
        i < 12 ? 3 : i < 20 ? 2 : 7,
        i < 12 ? 1 + (i % 2) : i < 20 ? 1 : 1 + (i % 5),
        3
      )
    }
  })
  // One cat arrived without a name, so it goes by its description.
  Object.assign(s.pets[18], {
    color: 'White',
    breed: '',
    unnamed: true,
    name: 'White female cat',
    tag: 'Cage 4',
  })
}

// The whole details card as a PDF in the app's colours. It is made on this device.
const pdfIcon =
  '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/></svg>'
function sheetData(i) {
  const p = s.pets[i],
    day = localDay(),
    skipped = (p.skip || '').split(' '),
    health = [...(p.health || [])].sort((a, b) => b.date.localeCompare(a.date))
  const said = (n) =>
    s.messages[n]
      ? [
          '“' + s.messages[n].text + '”',
          saidBy(s.messages[n]) +
            ' · ' +
            (s.messages[n].day ? healthDate(s.messages[n].day) + ', ' : '') +
            pretty(s.messages[n].time),
        ]
      : []
  const daily = (r) => ({
    label: r.label + (r.type ? ' · ' + r.type : ''),
    right: pretty(r.time),
    lines: [...(r.detail ? [r.detail] : []), 'Every day · ' + s.members[r.owner]],
  })
  const list = (title, rows, none, key) => [
    title,
    rows.length ? rows : [{ lines: [key && skipped.includes(key) ? 'Not known' : none] }],
  ]
  const follow = (r) =>
    r.followed
      ? ['Follow-up · ' + healthDate(r.follow) + ' · Marked as done ' + healthDate(r.followed)]
      : r.follow
        ? ['Follow-up · ' + healthDate(r.follow) + (r.follow < day ? ' · Check whether completed' : '')]
        : []
  const med = s.med.filter((r) => r.pet === i),
    logged = s.tasks.filter(
      (t) => t.pet === i && t.done && medication(t.label) && !s.med.some((r) => r.confirmation === t.source)
    )
  const walks = cardRows(i, 'walk').map(daily),
    rules = careRules(p)
  const alerts = [
    ...(s.concerns || [])
      .filter((c) => c.pet === i)
      .map((c) => ({
        label: (c.urgent ? 'Urgent · ' : 'Health concern · ') + c.what,
        lines: c.urgent
          ? ['Call a vet now.']
          : ['Reported by ' + (saidBy(s.messages[c.msg]) || 'a caregiver')],
      })),
    ...med.filter(medOpen).map((r) => ({
      label: r.outcome ? 'Dose missed, no follow-up yet' : 'Medication unconfirmed',
      lines: said(r.confirmation ?? r.id),
    })),
    ...(s.repeats || [])
      .filter((r) => !r.closed && r.pet === i)
      .map((r) => ({ label: 'Possible repeat meal', lines: said(r.id) })),
    ...lateCleaning()
      .filter((r) => r.pet === i)
      .map((r) => ({
        label: 'Cleaning overdue · ' + r.label,
        lines: [Records.cleaningText(r, day, healthDate)],
      })),
    ...(Records.stayEnded(p, day) ? [{ label: 'Stay date passed', lines: [stayQuestion(p)] }] : []),
  ]
  return {
    name: p.name,
    id: 'FR-' + String(i + 1).padStart(4, '0'),
    kind: p.i,
    tint: p.tint || 0,
    photo: media(p),
    facts: [
      detailsFor(p),
      p.color && 'Color · ' + p.color,
      s.centre && stayLine(p),
      p.tag && 'Tag · ' + p.tag,
      p.stays?.length &&
        'Earlier stays · ' +
          p.stays
            .map((x) => healthDate(x.arrived) + ' to ' + healthDate(x.left) + ', ' + x.outcome)
            .join('; '),
    ].filter(Boolean),
    alerts,
    glance: glancePdf(i),
    notes: p.notes || '',
    allergies: health
      .filter((r) => r.category === 'Allergy')
      .map((r) => ({
        label: r.title,
        right: healthDate(r.date),
        lines: [...(r.details ? [r.details] : []), 'Source · ' + r.clinic],
      })),
    care: [
      list('Meals', cardRows(i, 'meal').map(daily), 'No meal times yet.', 'meals'),
      list('Medicine', cardRows(i, 'medicine').map(daily), 'No medicine planned.'),
      list(
        'Vaccines',
        vaccinesOf(p).map((r) => ({
          label: r.title,
          right: 'Given ' + healthDate(r.date),
          lines: [
            ...(r.follow
              ? [
                  (r.follow < day ? 'Next date was ' : 'Next · ') +
                    healthDate(r.follow) +
                    (r.follow < day ? '. Check with the vet.' : ''),
                ]
              : []),
            ...(r.details ? [r.details] : []),
            'Source · ' + r.clinic,
          ],
        })),
        'No vaccines recorded yet.',
        'vaccines'
      ),
      list(
        'Cleaning',
        cardRows(i, 'cleaning').map((r) => ({
          label: r.label,
          lines: [Records.cleaningText(r, day, healthDate)],
        })),
        'No cleaning set yet.',
        'cleaning'
      ),
      ...(walks.length || p.i === 0 ? [list('Walks', walks, 'No walks planned.')] : []),
    ],
    history: list(
      '',
      [
        ...health
          .filter((r) => !['Vaccination', 'Allergy'].includes(r.category))
          .map((r) => ({
            label: r.title,
            right: healthDate(r.date),
            lines: [
              r.category +
                (r.urgency ? ' (' + r.urgency.toLowerCase() + ')' : '') +
                ' · ' +
                r.clinic +
                ' · Entered by ' +
                r.by,
              ...(r.details ? [r.details] : []),
              ...follow(r),
            ],
          })),
        ...med
          .filter((r) => !medOpen(r))
          .map((r) => ({
            label:
              r.outcome === 'Given'
                ? 'Medication given'
                : r.outcome === 'Linked to existing record'
                  ? 'Existing record linked'
                  : 'Missed dose, follow-up recorded',
            lines: [...said(r.confirmation ?? r.id), ...said(r.followUp)],
          })),
        ...logged.map((t) => ({ label: t.label + ' given', lines: said(t.source) })),
      ],
      'No other clinical records entered yet.'
    )[1],
    today: filtered(i)
      .filter((t) => !t.cancelled)
      .map((t) => ({
        label: t.label,
        right: pretty(taskTime(t)),
        lines: [
          t.done
            ? 'Done by ' + (saidBy(s.messages[t.source]) || '')
            : p.archived
              ? 'Paused'
              : t.time < clock()
                ? { text: 'Late · Not logged yet · ' + s.members[t.owner], color: '#85420b' }
                : 'Not done yet · ' + s.members[t.owner],
        ],
      })),
    guide: [
      { label: 'Health checks', lines: [rules.review] },
      { label: 'Hygiene', lines: [rules.hygiene] },
      { lines: rules.sources.map(([link, text]) => ({ text, link, color: '#145538' })) },
    ],
  }
}
function downloadCards(list, button) {
  const one = list.length === 1,
    pet = s.pets[list[0]]
  return savePdf(
    () => list.map(sheetData),
    one ? pet.name : s.name,
    'care report' + (one ? '' : 's'),
    button,
    one ? 'FR-' + String(list[0] + 1).padStart(4, '0') : ''
  )
}
function downloadPlan(button) {
  return savePdf(() => [planReport()], s.name, 'planner report', button)
}
async function savePdf(cards, name, what, button, id = '') {
  const before = button?.innerHTML
  if (button) {
    button.disabled = true
    button.textContent = 'Making the PDF…'
  }
  try {
    const file = await Sheet.make(cards(), {
      space: s.name,
      date: healthDate(localDay()),
      time: pretty(clock()),
      title: name + ' · FaunaRelay ' + what,
      site: location.host,
      url: location.origin + '/',
      note:
        (s.demo ? 'Fictional demo record. ' : '') +
        'This is a summary, not a veterinary certificate. For symptoms, treatment or doses, contact a vet.',
    })
    const url = URL.createObjectURL(file),
      a = document.createElement('a')
    a.href = url
    const safe =
      name
        .replace(/[^\p{L}\p{M}\p{N} ._-]/gu, ' ')
        .trim()
        .replace(/ +/g, '-')
        .slice(0, 60) || 'Pet'
    a.download =
      ['FaunaRelay', safe, id, tidyWord(what).replace(/ /g, '-'), localDay()].filter(Boolean).join('-') +
      '.pdf'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 60000)
    toast(tidyWord(what) + ' saved as a PDF')
  } catch (e) {
    console.error('pdf', e?.message)
    toast('The PDF could not be made. Try again.')
  }
  if (button?.isConnected) {
    button.disabled = false
    button.innerHTML = before
  }
}
// A code to scan, always dark on white so every camera reads it.
function inviteCode(link) {
  if (typeof qrcode === 'undefined') return ''
  const q = qrcode(0, 'M')
  q.addData(link)
  q.make()
  const n = q.getModuleCount(),
    box = n + 8
  let d = ''
  for (let r = 0; r < n; r++)
    for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + 4) + ' ' + (r + 4) + 'h1v1h-1z'
  return (
    '<figure class=qr><svg viewBox="0 0 ' +
    box +
    ' ' +
    box +
    '" role=img aria-label="QR code for the invite link" shape-rendering=crispEdges><rect width=' +
    box +
    ' height=' +
    box +
    ' fill="#fff"/><path d="' +
    d +
    '" fill="#123e2e"/></svg><figcaption>Scan with a phone camera to join ' +
    esc(s.name) +
    '</figcaption></figure>'
  )
}
