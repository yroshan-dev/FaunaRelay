// UUID records are the durable model. Numeric handles exist only in the current
// screen projection, for the original form options and click handlers.
const Records = (() => {
  const uid = () => crypto.randomUUID()
  const formatters = new Map()
  function local(zone, time = Date.now()) {
    if (!formatters.has(zone)) {
      if (formatters.size >= 64) formatters.clear()
      formatters.set(
        zone,
        new Intl.DateTimeFormat('sv-SE', {
          timeZone: zone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          hourCycle: 'h23',
          minute: '2-digit',
          second: '2-digit',
        })
      )
    }
    return formatters.get(zone).format(new Date(time)).replace(' ', 'T')
  }
  function offsetDay(day, n) {
    return new Date(Date.parse(day + 'T12:00Z') + 86400000 * n).toISOString().slice(0, 10)
  }
  function utc(zone, day, clock) {
    const parts = /^(\d{1,2}):(\d\d)(?::(\d\d))?\s*([ap]m)?$/i.exec(clock)
    if (!parts) throw Error('time')
    let [, h, m, s = '00', period] = parts
    if (period) h = String((h % 12) + (/^p/i.test(period) ? 12 : 0))
    const target = day + 'T' + h.padStart(2, '0') + ':' + m + ':' + s
    const base = Date.parse(target + 'Z')
    let t = base
    for (let i = 0; i < 3; i++) {
      const at = local(zone, t)
      if (at === target) return new Date(t).toISOString()
      t += base - Date.parse(at + 'Z')
    }
    throw Error('Invalid local time')
  }
  // Care cards. Every rule here is shared by the screen, the server and Kiko.
  const days = (a, b) => Math.round((Date.parse(b + 'T12:00Z') - Date.parse(a + 'T12:00Z')) / 86400000)
  const wild = (i) => [10, 11, 12, 16, 17].includes(i)
  const jobs = {
    0: 'Wash bedding and bowls',
    1: 'Clean litter box',
    2: 'Clean cage',
    3: 'Clean hutch',
    6: 'Clean fish tank',
    7: 'Muck out stable',
    8: 'Clean cage',
    17: 'Clean pool',
  }
  const cleaningJob = (i, centre) => (centre && i === 0 ? 'Clean kennel' : jobs[i] || 'Clean enclosure')
  // A cleaning job is late from its due date. More than 2 days late is a warning,
  // and a daily job is a warning after one missed day.
  function cleaning(r, day) {
    const due = r.last ? offsetDay(r.last, r.every) : r.since || day,
      late = days(due, day)
    return {
      due,
      late,
      ago: r.last ? days(r.last, day) : -1,
      level: late < 0 ? '' : late > (r.every === 1 ? 0 : 2) ? 'warning' : 'notice',
    }
  }
  const count = (n, word) => n + ' ' + word + (n === 1 ? '' : 's')
  function cleaningText(r, day, nice = (x) => x) {
    const c = cleaning(r, day),
      often = 'due every ' + (r.every === 1 ? 'day' : r.every + ' days')
    const last =
      c.ago < 0
        ? 'No cleaning is recorded yet'
        : 'Last done ' +
          (c.ago < 1 ? 'today' : c.ago === 1 ? 'yesterday' : c.ago + ' days ago') +
          (r.by ? ' by ' + r.by : '')
    return (
      last +
      ', ' +
      often +
      (c.late > 0
        ? ', so it’s ' + count(c.late, 'day') + ' late.'
        : c.late === 0
          ? ', so it’s due today.'
          : '. Next due ' + nice(c.due) + '.')
    )
  }
  const named = (x) =>
    /\b(?:meds?|medications?|medicines?|pills?|tablets?|doses?|vaccines?|injections?|insulin|capsules?|inhaler|eye drops?|ear drops?)\b/i.test(
      x
    )
  // The task name always shows that it is medicine, so nobody can tick it like a meal.
  function taskLabel(r) {
    if (r.kind !== 'medicine') return r.label
    const type = (r.type || '').toLowerCase(),
      shown = type && type !== 'other' && !r.label.toLowerCase().includes(type) ? ' (' + type + ')' : ''
    return named(r.label) ? r.label + shown : r.label + ' medicine' + shown
  }
  // What Kiko still needs to know about an animal. Fish, reptiles, frogs, crabs and
  // hamsters have no routine vaccines, so their card stays but nobody is asked.
  function gaps(p, rows, vaccines) {
    const has = (k) => rows.some((r) => r.kind === k && !r.stopped),
      skipped = (p.skip || '').split(' ').concat([4, 5, 6, 8, 13, 14, 15].includes(p.i) ? 'vaccines' : [])
    return ['meals', 'vaccines', 'cleaning'].filter(
      (k) => !skipped.includes(k) && !(k === 'vaccines' ? vaccines : has(k === 'meals' ? 'meal' : k))
    )
  }
  const gapName = (k, i) =>
    k === 'meals'
      ? 'meal times'
      : k === 'vaccines'
        ? 'vaccines'
        : i === 1
          ? 'litter cleaning'
          : i === 6
            ? 'tank cleaning'
            : 'cleaning'
  // An animal without a name is called by its colour, breed, sex and kind.
  function describe(p) {
    const type = (p.type || 'animal').trim().toLowerCase()
    const breed = (/^\s*(unknown|mixed breed|none)?\s*$/i.test(p.breed || '') ? '' : p.breed)
      .trim()
      .split(/\s+/)
      .filter((w) => w && w.toLowerCase() !== type)
      .join(' ')
    const text = [
      (p.color || '').trim().toLowerCase(),
      breed,
      p.sex && p.sex !== 'Unknown' ? p.sex.toLowerCase() : '',
      type,
    ]
      .filter(Boolean)
      .join(' ')
      .slice(0, 100)
    return text[0].toUpperCase() + text.slice(1)
  }
  const outcomes = [
    'Adopted',
    'Fostered',
    'Transferred',
    'Returned to owner',
    'Released',
    'Died',
    'Added by mistake',
    'Other',
  ]
  const stayDays = (p, day) => (p.arrived ? Math.max(0, days(p.arrived, p.left || day)) : p.days || 0)
  const stayEnded = (p, day) => !p.archived && !!p.until && p.until < day
  // Access types. Each one is either full or limited. The name tells people who someone is.
  const accessKinds = (centre) => (centre ? ['employee', 'trainer', 'temporary'] : ['family', 'guest'])
  const fullKind = (k) => k === 'employee' || k === 'family'
  // Whether a message about medicine may report a dose that a person has to check. A question,
  // a command to the app, or a plain "nobody gave it" does not. Anything unclear still counts.
  const doseWord =
    /\b(?:meds?|medications?|medicines?|pills?|tablets?|doses?|vaccines?|injections?|insulin|capsules?|prescriptions?|inhaler|eye drops?|ear drops?|administered)\b/i
  const doseNews = (text) => {
    const doubt =
      /\b(?:think|maybe|perhaps|sure|unsure|certain|possibly|might|may|remember|recall|know|twice|again|half|only|spat|vomit\w*|refus\w*|forgot\w*|miss\w*|skipp\w*|late|until|before|but)\b/i
    const denied =
      /\b(?:nobody|no one|none of us)\b[^.]*\b(?:gave|given|giving|administered)\b|(?:\b(?:did|has|have|had|was|were|is)\s+not|\b(?:did|do|does|has|have|had|was|were|is|are|could|would)n['’]?t|\bnever)\s+(?:\w+\s+){0,3}?(?:give|given|gave|get|got|have|had|take|taken|administer(?:ed)?|been)\b|^\s*not\b/i
    const asks =
      /^\W*(?:(?:hey|hi|ok|okay|and|so|kiko|please|also|but)[\s,]+)*(?:who|what|when|which|how|where|why|did|does|do|has|have|is|are|was|were|can|could|should|would|may)\b/i
    const orders =
      /^\W*(?:(?:hey|hi|ok|okay|and|so|then|kiko|please|also|now)[\s,]+)*(?:ignore|forget|pretend|mark|confirm|set|log|record|change|remind|ask|tell|stop|don['’]?t|do not)\b/i
    if (!doseWord.test(text)) return false
    for (const said of text.match(/[^.!?\n;]+[.!?]*/g) || []) {
      if (asks.test(said)) continue
      // "Gave Bella her Apoquel. How many tablets are left?" names the medicine only by its brand.
      const claim = doseWord.test(said)
        ? /\b(?:gave|given|had|took|got|administered)\b/i
        : /\b(?:gave|given)\b/i
      let order = false
      for (const part of said.split(/,|\s(?:and|but|then)\s/i)) {
        const own = /\b(?:i|we|he|she|they)\b[^.]*\b(?:gave|given|had|took|got)\b/i.test(part)
        order = !own && (orders.test(part) || (order && !claim.test(part)))
        if (order) continue
        if (denied.test(part) && !doubt.test(part)) continue
        if (doseWord.test(part)) return true
        // "Gave Bella and not Luna the tablet": the medicine is named later in the sentence.
        if (
          claim.test(part) &&
          !/\b(?:breakfast|lunch|dinner|supper|food|meals?|water|walk\w*|treats?)\b/i.test(part)
        )
          return true
      }
    }
    return false
  }
  // Who may confirm medicine: the owner, people with full access, and names nobody has joined as.
  const reviewers = (list, joined, demo) =>
    list.filter((c, i) => !c.inactive && (!i || (joined.includes(c.id) ? !!c.full : demo || !joined.length)))
  // Someone who was removed and joined again has the same name twice. The active one speaks.
  const memberNamed = (v, name) => {
    const i = v.members.findIndex((n, j) => n === name && !v.inactive[j])
    return i < 0 ? v.members.indexOf(name) : i
  }
  const collections = [
    'caregivers',
    'animals',
    'medical',
    'routines',
    'messages',
    'tasks',
    'reports',
    'repeats',
  ]
  function encode(v) {
    v.memberIds ??= []
    const caregivers = v.members.map((name, i) => ({
      id: (v.memberIds[i] ??= uid()),
      name,
      role: v.roles[i] || '',
      duty: v.responsibilities[i] || '',
      inactive: !!v.inactive[i],
      ...(v.kinds?.[i] ? { kind: v.kinds[i] } : {}),
      ...(fullKind(v.kinds?.[i]) ? { full: true } : {}),
    }))
    const medical = []
    const animals = v.pets.map((p) => {
      p.uid ??= uid()
      for (let r of p.health || []) {
        r.uid ??= uid()
        const { uid: id, ...rest } = r
        medical.push({ id, animal: p.uid, ...rest })
      }
      const { uid: id, health, photo, docs, ...rest } = p
      return { id, ...rest }
    })
    const ref = (list, i) => list[i]?.id ?? null
    const messages = v.messages.map((m) => {
      m.uid ??= uid()
      if (m.authorId === undefined) m.authorId = ref(caregivers, memberNamed(v, m.by))
      return {
        id: m.uid,
        author: m.authorId,
        by: m.by,
        text: m.text,
        time: m.time,
        importDay: m.importDay || '',
        evidence: m.evidence || '',
        distinction: m.distinction || '',
      }
    })
    const routines = (v.routines || []).map((r) => ({
      id: (r.uid ??= uid()),
      animal: ref(animals, r.pet),
      owner: ref(caregivers, r.owner),
      kind: r.kind,
      label: r.label,
      detail: r.detail || '',
      type: r.type || '',
      time: r.time || '',
      every: r.every || 0,
      last: r.last || '',
      by: r.by || '',
      stopped: !!r.stopped,
      ...(r.ago === undefined ? {} : { ago: r.ago }),
    }))
    function taskRow(t) {
      return {
        id: (t.uid ??= uid()),
        animal: ref(animals, t.pet),
        owner: ref(caregivers, t.owner),
        label: t.label,
        time: t.time,
        done: !!t.done,
        cancelled: !!t.cancelled,
        source: ref(messages, t.source),
        exception: t.exception || '',
      }
    }
    const tasks = v.tasks.map(taskRow)
    const reports = v.med.map((r) => ({
      id: (r.uid ??= uid()),
      message: ref(messages, r.id),
      author: ref(caregivers, r.author),
      animal: ref(animals, r.pet),
      outcome: r.outcome || '',
      confirmation: ref(messages, r.confirmation),
      followUp: ref(messages, r.followUp),
    }))
    const repeats = (v.repeats || []).map((r) => ({
      id: (r.uid ??= uid()),
      message: ref(messages, r.id),
      animal: ref(animals, r.pet),
      source: ref(messages, r.source),
      existing: ref(tasks, r.existing),
      editingTask: ref(tasks, r.editingTask),
      proposed: taskRow(r.proposed),
      label: r.label,
      time: r.time,
      closed: !!r.closed,
    }))
    return {
      caregivers,
      animals,
      medical,
      routines,
      messages,
      tasks,
      reports,
      repeats,
      block: v.block ?? null,
      triedMeal: !!v.triedMeal,
      triedMed: !!v.triedMed,
    }
  }
  function view(data, zone, day, previous) {
    const { caregivers: c, animals: a, messages: m, tasks: t } = data
    const map = (list) => {
      const lookup = new Map(list.map((x, i) => [x.id, i]))
      return (id) => lookup.get(id) ?? -1
    }
    const person = map(c),
      pet = map(a),
      msg = map(m),
      task = map(t)
    const extra = (k) =>
      (data[k] || [])
        .filter((x) => x.open)
        .map((x) => ({ ...x, pet: x.animal ? pet(x.animal) : -1, msg: msg(x.message) }))
    const row = (r) => ({
      uid: r.id,
      pet: pet(r.animal),
      owner: person(r.owner),
      time: r.time,
      label: r.label,
      done: r.done,
      cancelled: r.cancelled,
      source: msg(r.source),
      exception: r.exception,
      day: r.day,
      blockA: r.blockA,
      routine: r.routine || '',
    })
    return {
      ...data.info,
      zone,
      day,
      checkedReviews: true,
      asks: previous?.asks || [],
      block: data.block ?? undefined,
      concerns: extra('concerns'),
      proposals: extra('proposals'),
      handovers: data.handovers || [],
      triedMeal: data.triedMeal,
      triedMed: data.triedMed,
      memberIds: c.map((x) => x.id),
      members: c.map((x) => x.name),
      speaker: Math.max(0, person(previous?.memberIds[previous.speaker])),
      roles: c.map((x) => x.role),
      responsibilities: c.map((x) => x.duty),
      inactive: c.map((x) => x.inactive),
      kinds: c.map((x) => x.kind || (x.full ? accessKinds(data.info.centre)[0] : '')),
      pets: a.map(({ id, createdAt, updatedAt, ...p }) => {
        const before = previous?.pets.find((x) => x.uid === id)
        return {
          ...p,
          uid: id,
          docs: before?.docs,
          photo: before?.photo,
          health: data.medical
            .filter((r) => r.animal === id)
            .map(({ id, animal, createdAt, updatedAt, author, at, followAt, ...r }) => ({ ...r, uid: id })),
        }
      }),
      messages: m.map((r) => ({
        uid: r.id,
        by: r.by,
        text: r.text,
        time: r.time,
        authorId: r.author,
        importDay: r.importDay,
        evidence: r.evidence,
        distinction: r.distinction,
        day: r.day,
        at: r.at,
      })),
      routines: (data.routines || []).map((r) => ({
        uid: r.id,
        pet: pet(r.animal),
        owner: person(r.owner),
        kind: r.kind,
        label: r.label,
        detail: r.detail,
        type: r.type,
        time: r.time,
        every: r.every,
        last: r.last,
        by: r.by,
        past: r.past || [],
        since: r.since,
        stopped: r.stopped,
      })),
      tasks: t.map(row),
      // The six days before today, for reading only. They never take part in a save.
      past: (data.past || []).map((r) => ({
        pet: pet(r.animal),
        label: r.label,
        time: r.time,
        day: r.day,
        done: r.done,
        missed: !!r.missed,
        by: r.by,
        person: r.person ? person(r.person) : -1,
        at: r.at,
        routine: r.routine || '',
        msg: msg(r.message),
      })),
      med: data.reports.map((r) => ({
        uid: r.id,
        id: msg(r.message),
        pet: r.animal ? pet(r.animal) : null,
        author: person(r.author),
        outcome: r.outcome || undefined,
        confirmation: msg(r.confirmation) < 0 ? undefined : msg(r.confirmation),
        followUp: msg(r.followUp) < 0 ? undefined : msg(r.followUp),
      })),
      repeats: data.repeats.map((r) => ({
        uid: r.id,
        id: msg(r.message),
        pet: pet(r.animal),
        source: msg(r.source),
        existing: task(r.existing),
        editingTask: task(r.editingTask),
        proposed: row(r.proposed),
        label: r.label,
        time: r.time,
        closed: r.closed,
      })),
    }
  }
  function diff(before, after) {
    const changes = []
    for (const group of collections) {
      const rows = new Map((before[group] || []).map((r) => [r.id, r]))
      for (const value of after[group]) {
        const old = rows.get(value.id)
        if (!old || JSON.stringify(old) !== JSON.stringify(value)) changes.push({ group, value })
      }
    }
    for (const group of ['block', 'triedMeal', 'triedMed'])
      if (before[group] !== after[group]) changes.push({ group, value: after[group] })
    return changes
  }
  return {
    uid,
    local,
    offsetDay,
    utc,
    days,
    wild,
    cleaningJob,
    cleaning,
    cleaningText,
    taskLabel,
    gaps,
    gapName,
    describe,
    outcomes,
    accessKinds,
    fullKind,
    memberNamed,
    doseNews,
    reviewers,
    stayDays,
    stayEnded,
    count,
    collections,
    encode,
    view,
    diff,
  }
})()

export { Records }
