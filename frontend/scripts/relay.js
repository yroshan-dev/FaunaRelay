// Transport only. The browser does not receive or persist the guest credential.
const Relay = (() => {
  let pending = false,
    queue = null,
    loaded = false,
    checking = false,
    waiting = null,
    invite = null,
    quiet = 0,
    ai = false,
    reading = ''
  const snapshots = new Map()
  const zone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  async function api(payload, wait = 20000) {
    const body = JSON.stringify(payload)
    const response = await fetch('/api', {
      method: 'POST',
      cache: 'no-store',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Fauna': '1' },
      body,
      // A small change is still saved when the page is closed or refreshed right after it.
      keepalive: payload.op === 'change' && body.length < 15000,
      signal: AbortSignal.timeout(wait),
    })
    if (!response.ok) throw Object.assign(new Error('save'), { status: response.status })
    return response.json()
  }
  function defer(action) {
    if (!queue) return false
    queue.push(action)
    return true
  }
  // Sends a chat message without taking the keyboard away. "done" hears if it was saved.
  let typing = null
  function chatting(send, done) {
    typing = done
    send()
    if (!pending && typing === done) typing = null
  }
  function settled(saved) {
    const done = typing
    typing = null
    done?.(saved)
  }
  function lock(value) {
    pending = value
    // While a chat message is saved, only the chat box can be used.
    const box = value && typing && !tour && document.querySelector('#app input[name=note]')?.form
    $('app').inert = (value && !box) || !!tour
    for (const x of document.querySelectorAll('#app [inert]')) x.inert = false
    for (let x = box; x && x !== $('app'); x = x.parentElement)
      for (const y of x.parentElement.children) if (y !== x) y.inert = true
    $('modal').inert = value
  }
  async function run(request, success, rollback = () => {}, explain = () => false) {
    if (pending) return
    lock(true)
    let data
    try {
      data = await request()
    } catch (e) {
      lock(false)
      queue = null
      rollback()
      if (e.status === 401) loaded = false
      if (e.status === 404 && scope && snapshots.has(scope)) {
        typing = null
        closed()
        return
      }
      if (!explain(e))
        toast(
          e.status === 413
            ? 'Not saved. This workspace is full. Create a new one to continue.'
            : e.status === 429
              ? 'Too many changes at once. Wait a minute and try again.'
              : 'Not saved. Try again.',
          e.status === 413 || e.status === 429 ? 7000 : undefined
        )
      settled(false)
      return
    }
    lock(false)
    success(data)
    settled(true)
  }
  // Your own workspaces keep their names. Joined ones use the workspace ID, so a
  // shared Willow Creek never mixes with your own demo.
  function keyOf(row) {
    return row.owner ? row.slot : 'ws' + row.id
  }
  function speaksIn(v, i) {
    const t = v.team
    return !t || i === t.me || (t.owner && !v.inactive[i] && (!t.shared || (v.demo && !t.joined.includes(i))))
  }
  // The server sends how many seconds ago each person was here.
  const heard = (x) =>
    Object.fromEntries(Object.entries(x || {}).map(([id, ago]) => [id, Date.now() - ago * 1000]))
  function install(row, prior) {
    const key = keyOf(row)
    const value = Records.view(row.data, row.zone, row.day, prior)
    const joined = (row.people || '').split(',').filter(Boolean)
    value.team = {
      owner: row.owner,
      full: row.full,
      shared: joined.length > 0,
      invited: row.invited,
      me: value.memberIds.indexOf(row.me),
      joined: joined.map((id) => value.memberIds.indexOf(id)),
    }
    value.seen = heard(row.seen)
    if (!speaksIn(value, value.speaker)) value.speaker = value.team.me
    snapshots.set(key, row)
    db.list[key] = value
    histories.set(key, row.undo ? [{ label: row.undo }] : [])
    return value
  }
  function enter(row, initialTab, showTour = true) {
    scope = keyOf(row)
    waiting = null
    s = install(row, db.list[scope])
    resume()
    nav(initialTab)
    if (showTour) offerTour()
  }
  function init(next) {
    const stateBefore = history.state
    run(
      () => api({ op: 'load' }),
      (data) => {
        db = { ...blank(), until: data.until }
        ai = !!data.ai
        try {
          const prefs = JSON.parse(sessionStorage.getItem('frPreview') || '{}')
          Object.assign(db, { user: prefs.user, toured: prefs.toured, later: prefs.later })
        } catch {}
        snapshots.clear()
        histories.clear()
        for (const row of data.list) install(row)
        loaded = true
        if (next) return next()
        if (joinToken()) return peek()
        if (stateBefore?.scope && db.list[stateBefore.scope]) {
          env = stateBefore.env
          kind = stateBefore.kind
          scope = stateBefore.scope
          s = db.list[scope]
          resume()
          tab = stateBefore.tab || 0
          page = 'space'
          render()
          readUnread()
        } else if (location.hash === '#shelter') {
          env = 'demo'
          open('shelter', 0)
        } else {
          history.replaceState(state(), '')
          render()
        }
      },
      undefined,
      (e) => {
        toast('Couldn’t connect' + (e.status ? ' (' + e.status + ')' : '') + '. Reload to try again.', 8000)
        return true
      }
    )
  }
  function open(key, initialTab = 0, input) {
    if (!loaded) return init(() => open(key, initialTab, input))
    const row = snapshots.get(key)
    run(
      () => api(row ? { op: 'read', id: row.id } : { op: 'create', slot: key, zone: zone(), input }),
      (value) => enter(value, initialTab)
    )
  }
  function command(op, row = snapshots.get(scope)) {
    return { op, id: row.id, revision: row.revision, day: row.day }
  }
  function undoOrReset(op) {
    const label = snapshots.get(scope).undo,
      key = scope
    run(
      async () => {
        try {
          return await api(command(op))
        } catch (e) {
          if (e.status !== 409) throw e
          const latest = await api({ op: 'read', id: snapshots.get(key).id })
          if (op === 'undo' || latest.revision === snapshots.get(key).revision)
            throw Object.assign(e, { latest })
          return api({ op, id: latest.id, revision: latest.revision, day: latest.day })
        }
      },
      (row) => {
        closeBox()
        waiting = null
        if (row.deleted) {
          forget(scope)
          return go('choose')
        }
        s = install(row, op === 'reset' ? null : s)
        resume()
        if (op === 'reset') {
          nav(0)
          offerTour()
        } else {
          render()
          toast('Undone · ' + label)
        }
      },
      undefined,
      (e) => {
        if (!e.latest) return false
        adopt(e.latest)
        toast('Someone saved after you, so this can’t be undone.', 6000)
        return true
      }
    )
  }
  function forget(key) {
    delete db.list[key]
    histories.delete(key)
    snapshots.delete(key)
    if (scope === key) {
      s = null
      scope = ''
    }
  }
  function closed() {
    stopTour()
    waiting = null
    forget(scope)
    env = env === 'demo' ? '' : env
    go(env ? 'choose' : 'modes')
    toast('This workspace was closed or your access ended.', 7000)
  }
  // Show the latest saved version now, closing anything that points at the old one.
  function adopt(row) {
    waiting = null
    closeBox()
    s = install(row, db.list[keyOf(row)])
    resume()
    render()
  }
  // Restore objects in place, including references held by the form callbacks.
  function restore(target, copy) {
    for (const k of Object.keys(target)) if (!(k in copy)) delete target[k]
    for (const [k, v] of Object.entries(copy)) {
      if (v && typeof v === 'object' && target[k] && typeof target[k] === 'object') restore(target[k], v)
      else target[k] = v
    }
    if (Array.isArray(copy)) target.length = copy.length
  }
  function change(fn) {
    if (pending) return
    const old = structuredClone(s),
      before = Records.encode(old),
      key = scope
    const ui = { tab, filter, chatRole }
    const backup = [...s.tasks],
      animals = [...s.pets]
    queue = []
    fn()
    const label = describeChange(old)
    const row = snapshots.get(key)
    const after = Records.encode(s)
    const changes = Records.diff(before, after)
    const draft = s
    function rollback() {
      draft.tasks.splice(0, draft.tasks.length, ...backup)
      draft.pets.splice(0, draft.pets.length, ...animals)
      restore(draft, old)
      tab = ui.tab
      filter = ui.filter
      chatRole = ui.chatRole
    }
    const action = command('change', row)
    // A new, independent message may be sent after midnight. Existing task
    // confirmations keep their original day and cannot cross the boundary.
    if (changes.every((x) => onlyNew(x, before))) action.day = today()
    const form = $('editor')
    run(
      () => submit(action, changes, label, before, form),
      (result) => {
        const deferred = queue
        queue = null
        if (waiting && (keyOf(waiting) !== key || waiting.revision <= result.revision)) waiting = null
        const next = install(result, draft)
        if (scope !== key) return
        s = next
        resume()
        closeBox()
        if (typing) {
          refresh()
          if ($('feed')) $('feed').scrollTop = $('feed').scrollHeight
        } else render()
        for (const effect of deferred) effect()
      },
      rollback,
      (e) => {
        if (e.clash) {
          if (e.clash.handled) {
            adopt(e.latest)
            toast(e.clash.text, 8000)
          } else toast(e.clash.text, 12000)
          return true
        }
        if (e.status === 403 && s.team && !s.team.owner) {
          closeBox()
          toast('Not saved. ' + bossName() + ' can change that.', 6000)
          return true
        }
        if (e.latest) {
          adopt(e.latest)
          toast('Not saved. A matching meal or dose is already recorded.', 8000)
          return true
        }
      }
    )
  }
  const onlyNew = (x, base) =>
    ['messages', 'reports'].includes(x.group) && !base[x.group].some((y) => y.id === x.value.id)
  // Someone else may save first. Fetch their version, replay this change on top
  // of it, and let the server run every meal and dose check again.
  async function submit(action, changes, label, base, form) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await api({ ...action, changes, label })
      } catch (e) {
        if (e.status !== 409 || attempt > 7) throw e
        const latest = await api({ op: 'read', id: action.id })
        if (latest.revision === action.revision && latest.day === action.day)
          throw Object.assign(e, { latest })
        const fresh = Records.encode(Records.view(latest.data, latest.zone, latest.day))
        const newDay = latest.day !== action.day && !changes.every((x) => onlyNew(x, base))
        const merged = newDay
          ? { clash: { handled: true, text: 'A new day started. Check today’s tasks and try again.' } }
          : merge(changes, base, fresh, form?.reviewed)
        if (merged.clash) {
          if (form) form.reviewed = { ...form.reviewed, ...merged.seen }
          throw Object.assign(e, { latest, clash: merged.clash })
        }
        changes = merged.changes
        base = fresh
        action = { ...action, revision: latest.revision, day: latest.day }
        await new Promise((done) => setTimeout(done, 40 + Math.random() * 160 * (attempt + 1)))
      }
    }
  }
  // Different fields merge. The same field needs a person to decide.
  function merge(changes, base, fresh, reviewed = {}) {
    const out = [],
      seen = {}
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
    // Saving a form turns a missing field into a blank one. That is not an edit.
    const equal = (a, b) => same(a ?? '', b ?? '')
    let clash = null
    for (const { group, value } of changes) {
      if (!Array.isArray(base[group])) {
        if (!same(base[group], fresh[group]))
          return { clash: { handled: true, text: 'Someone else already answered this.' } }
        out.push({ group, value })
        continue
      }
      const old = base[group].find((x) => x.id === value.id),
        now = fresh[group].find((x) => x.id === value.id)
      if (!old) {
        out.push({ group, value })
        continue
      }
      if (!now)
        return {
          clash: { handled: true, text: 'This record was removed or replaced. Check the latest version.' },
        }
      if (same(old, now)) {
        out.push({ group, value })
        continue
      }
      if (group === 'tasks' && (now.done || now.cancelled)) {
        const by = now.done && fresh.messages.find((m) => m.id === now.source)
        return {
          clash: {
            handled: true,
            text: by
              ? by.by +
                ' already logged ' +
                now.label.toLowerCase() +
                ' for ' +
                fresh.animals.find((a) => a.id === now.animal).name +
                ' at ' +
                pretty(by.time) +
                '. Nothing was added twice.'
              : 'This task was cancelled by someone else.',
          },
        }
      }
      if (group === 'reports' || group === 'repeats')
        return { clash: { handled: true, text: 'Someone else already reviewed this.' } }
      const mixed = { ...now }
      for (const k of Object.keys(value))
        if (!equal(value[k], old[k])) {
          if (
            !equal(now[k], old[k]) &&
            !equal(now[k], value[k]) &&
            reviewed[value.id] !== JSON.stringify(now)
          ) {
            clash = {
              text: 'Someone else just changed this too. Your text is still here. Save again to use your version.',
            }
            seen[value.id] = JSON.stringify(now)
          }
          mixed[k] = value[k]
        }
      out.push({ group, value: mixed })
    }
    return clash ? { clash, seen } : { changes: out }
  }
  function previewProfile(profile) {
    const keys = Object.keys(db.list).filter((key) => key.startsWith('local'))
    run(
      async () => {
        for (const key of keys) {
          const row = snapshots.get(key)
          const owner = Records.encode(db.list[key]).caregivers[0]
          if (owner.name === profile.name) continue
          const updated = await api({
            ...command('change', row),
            label: 'caregiver update',
            changes: [{ group: 'caregivers', value: { ...owner, name: profile.name } }],
          })
          const saved = install(updated, db.list[key])
          if (key === scope) {
            s = saved
            resume()
          }
        }
      },
      () => {
        db.user = profile
        save()
        closeBox()
        render()
        toast('Profile updated in this tab')
      }
    )
  }
  function end() {
    run(
      () => api({ op: 'end' }),
      () => {
        for (const url of uploads.values()) URL.revokeObjectURL(url)
        uploads.clear()
        snapshots.clear()
        histories.clear()
        waiting = null
        db = blank()
        save()
        loaded = false
        go('welcome')
      }
    )
  }
  function tick() {
    if (pending) return
    if (loaded && db.until <= Date.now()) {
      stopTour()
      db = blank()
      save()
      snapshots.clear()
      histories.clear()
      loaded = false
      waiting = null
      go('welcome')
      toast('The guest session expired.')
      init()
      return
    }
    if (page === 'space' && s && s.day !== today()) {
      if ($('editor')?.dirty || $('paste')?.value || document.querySelector('input[name=note]')?.value) {
        // Never re-date an open draft. The server rejects a stale workspace day.
        renderDayChange()
        return
      }
      if (!tour)
        run(
          () => api({ op: 'read', id: snapshots.get(scope).id }),
          (row) => enter(row, tab, false)
        )
      return
    }
    check()
  }
  // Ask for news about a shared workspace. Nothing is saved by asking.
  async function check() {
    if (waiting && free()) return apply()
    const t = s?.team,
      key = scope,
      row = snapshots.get(key)
    if (checking || document.hidden || page !== 'space' || !row || !t || !(t.shared || t.invited || !t.owner))
      return
    // After about two quiet minutes, ask every 12 seconds until someone acts.
    if (++quiet > 40 && quiet % 4) return
    checking = true
    try {
      const news = await api({ op: 'sync', id: row.id, revision: row.revision, people: row.people })
      if (!news.same) quiet = 0
      else if (scope === key && s && news.seen) {
        s.seen = heard(news.seen)
        paintSeen()
      }
      if (!news.same && !pending && scope === key && snapshots.get(key) === row) {
        waiting = news
        if (free()) apply()
      }
    } catch (e) {
      if (!pending && scope === key && e.status === 404) closed()
      else if (e.status === 401) loaded = false
    } finally {
      checking = false
    }
  }
  // An open window or tour keeps the version it was opened with. Saving from it
  // still merges with the latest one. The invite window stays live, to show who joins.
  function free() {
    return (!$('modal').open || !!$('joinedList')) && !tour && !pending
  }
  function apply() {
    const row = waiting
    waiting = null
    if (!row || keyOf(row) !== scope || row.revision < snapshots.get(scope).revision) return
    const old = s
    s = install(row, old)
    resume()
    refresh()
    if ($('modal').open && $('joinedList')) $('joinedList').innerHTML = joinedList()
    if (old.team && !s.team.owner && old.team.full !== s.team.full)
      return toast(
        s.team.full
          ? 'You now have full access.'
          : 'Your access is now limited. You can view, chat and log care.',
        7000
      )
    const last = s.messages.at(-1)
    if (tab !== 3 && last && s.messages.length > old.messages.length && last.by !== s.members[chatRole])
      toast(last.by + ' · ' + last.text.slice(0, 80))
  }
  // Kiko reads messages one at a time, in the order they were sent, so a short second
  // message never overtakes the one it belongs to. The chat stays usable while it thinks.
  let reads = Promise.resolve()
  function read(message, key = scope) {
    if (!ai || !message?.uid || !snapshots.has(key)) return
    expect(message, key)
    reads = reads
      .then(() => readOne(key, message))
      .catch(() => {})
      .then(() => leaving || keepUnread(unread().filter((x) => x.message !== message.uid)))
  }
  // A refresh can stop Kiko halfway. This tab remembers what is still unread, so the
  // message is read once the page is back. The server never handles one twice.
  let leaving = false
  addEventListener('pagehide', () => (leaving = true))
  addEventListener('pageshow', () => (leaving = false))
  function unread() {
    try {
      const list = JSON.parse(sessionStorage.getItem('frUnread') || '[]')
      return Array.isArray(list) ? list : []
    } catch {
      return []
    }
  }
  function keepUnread(list) {
    try {
      sessionStorage.setItem('frUnread', JSON.stringify(list))
    } catch {}
  }
  // Called as soon as a message is sent, because a refresh can come before it is saved.
  function expect(message, key = scope) {
    if (!ai || !message?.uid || !snapshots.has(key)) return
    const list = unread()
    if (!list.some((x) => x.message === message.uid))
      keepUnread([...list, { id: snapshots.get(key).id, message: message.uid, at: Date.now() }])
  }
  function readUnread(tries = 0, only = null) {
    keepUnread(unread().filter((x) => Date.now() - x.at < 540000))
    const late = []
    for (const x of unread().filter((x) => !only || only.includes(x.message))) {
      const key = [...snapshots.keys()].find((k) => snapshots.get(k).id === x.id)
      if (key && saved(key, x.message)) read({ uid: x.message }, key)
      else late.push(x.message)
    }
    // A message that was still on its way arrives with one of the next updates.
    if (!late.length) return
    if (tries < 4) setTimeout(() => readUnread(tries + 1, late), 3000)
    else keepUnread(unread().filter((x) => !late.includes(x.message)))
  }
  const saved = (key, uid) => snapshots.get(key).data.messages.some((m) => m.id === uid)
  async function readOne(key, message) {
    const row = snapshots.get(key)
    if (!row) return
    reading = key
    if (scope === key && page === 'space' && !pending) refresh()
    let news
    try {
      news = await api({ op: 'kiko', id: row.id, message: message.uid }, 45000)
      if (news.busy) toast('Kiko is busy. Add this in Planner if needed.', 6000)
    } catch (e) {
      toast(
        e.status === 429
          ? 'Kiko has reached today’s limit. Everything else still works.'
          : 'Kiko couldn’t read that message. It is still saved.',
        6000
      )
    }
    reading = ''
    if (scope !== key || page !== 'space') return
    if (news?.row && news.row.revision >= snapshots.get(key).revision) {
      waiting = news.row
      quiet = 0
    }
    if (waiting && free()) apply()
    else if (!pending) refresh()
  }
  async function ask(question, before = []) {
    const row = snapshots.get(scope)
    try {
      return await api({ op: 'ask', id: row.id, question, ...(before.length ? { before } : {}) }, 45000)
    } catch {
      return {}
    }
  }
  const intakeLimit = 20000
  async function intake(text) {
    const row = snapshots.get(scope)
    if (!ai || !row) return null
    try {
      return (await api({ op: 'intake', id: row.id, text: text.slice(0, intakeLimit) }, 45000)).fields || null
    } catch {
      return null
    }
  }
  // A handled draft disappears at once. The saved version follows quietly, so
  // an open profile is not closed.
  async function settleDraft(item) {
    const key = scope
    s.proposals = s.proposals.filter((p) => p.id !== item)
    refresh()
    try {
      const { row } = await api({ op: 'settle', id: snapshots.get(key).id, kind: 'proposal', item })
      if (scope !== key || page !== 'space' || row.revision < snapshots.get(key).revision) return
      waiting = row
      if (free()) apply()
    } catch {
      toast('Not saved. Try again.')
    }
  }
  function settle(kind, item, note, done = () => {}) {
    run(
      () => api({ op: 'settle', id: snapshots.get(scope).id, kind, item, ...(note ? { note } : {}) }),
      (data) => {
        waiting = null
        s = install(data.row, s)
        resume()
        closeBox()
        render()
        done()
      }
    )
  }
  // Shows what a handover will say, then posts it.
  async function handover(i) {
    try {
      return await api({ op: 'finish', id: snapshots.get(scope).id, person: s.memberIds[i], preview: true })
    } catch {
      return null
    }
  }
  function finish(i, done) {
    run(
      () => api({ op: 'finish', id: snapshots.get(scope).id, person: s.memberIds[i] }),
      (data) => {
        waiting = null
        s = install(data.row, s)
        resume()
        closeBox()
        render()
        done(data.nothing)
      }
    )
  }
  // Inviting and joining
  function joinToken() {
    return (/^#join=([0-9a-f]{32})$/.exec(location.hash || '') || [])[1]
  }
  function peek() {
    const token = joinToken()
    if (!loaded) return init()
    run(
      () => api({ op: 'peek', token }),
      (data) => {
        if (data.id) {
          clearLink()
          return run(
            () => api({ op: 'read', id: data.id }),
            (row) => {
              arrive(row)
              toast('You are already in this workspace.')
            }
          )
        }
        invite = { token, ...data }
        page = 'join'
        render()
      },
      undefined,
      (e) => {
        invite = { off: e.status === 404 }
        page = 'join'
        render()
        return e.status === 404
      }
    )
  }
  function clearLink() {
    history.replaceState(state(), '', location.pathname + location.search)
  }
  function arrive(row) {
    env = row.owner
      ? row.slot.startsWith('local')
        ? 'personal'
        : row.slot.startsWith('my')
          ? 'guest'
          : 'demo'
      : 'guest'
    invite = null
    enter(row, 3, false)
  }
  function join(choice) {
    if (!invite?.token) return
    run(
      () => api({ op: 'join', token: invite.token, ...choice }),
      (row) => {
        clearLink()
        arrive(row)
        toast('You joined as ' + s.members[s.team.me] + '.')
      },
      undefined,
      (e) => {
        if (e.status === 409) {
          toast('That name isn’t available now. Choose another.', 6000)
          peek()
          return true
        }
        if (e.status === 404) {
          invite = { off: true }
          render()
          return true
        }
      }
    )
  }
  function share(then) {
    const key = scope,
      id = snapshots.get(key).id
    run(
      () => api({ op: 'invite', id }),
      (data) => {
        s = install(data.row, s)
        resume()
        render()
        then(location.origin + location.pathname + '#join=' + data.token)
      }
    )
  }
  function manage(op, extra, then) {
    run(
      () => api({ op, id: snapshots.get(scope).id, ...extra }),
      (data) => {
        if (data.deleted) {
          closeBox()
          forget(scope)
          env = 'guest'
          go('choose')
          return toast('You left the workspace.')
        }
        s = install(data.row, s)
        resume()
        closeBox()
        render()
        then()
      }
    )
  }
  function renderDayChange() {
    const row = snapshots.get(scope)
    if (!row) return
    const day = today()
    if (row.day === day || s.draftDay === day) return
    s.draftDay = day
    s.block = undefined
    if (!$('modal').open) {
      const input = document.querySelector('input[name=note]'),
        draft = input?.value
      render()
      if (draft) document.querySelector('input[name=note]').value = draft
    }
  }
  function today() {
    return Records.local(s?.zone || zone()).slice(0, 10)
  }
  function time() {
    return Records.local(s?.zone || zone()).slice(11, 16)
  }
  return {
    init,
    open,
    change,
    end,
    previewProfile,
    defer,
    undoOrReset,
    tick,
    today,
    time,
    peek,
    join,
    share,
    manage,
    joinToken,
    invite: () => invite,
    active: () => {
      quiet = 0
    },
    read,
    expect,
    ask,
    intake,
    intakeLimit,
    settle,
    settleDraft,
    handover,
    finish,
    ai: () => ai,
    reading: () => reading === scope && !!scope,
    speaks: (i) => !s || speaksIn(s, i),
    busy: () => pending,
    chatting,
  }
})()
