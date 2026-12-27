// One request at a time: who is asking, what they may do, and what is saved.
import { applyChanges, keepSeats, setCaregiver } from './changes.js'
import { fixtures } from './generated.js'
import { addHandover, asksWork, handoverNote } from './handover.js'
import { DAY, KEEP, check, clip, fields, flag, listOf, lookup, text, uuid, validId } from './helpers.js'
import { applyKiko, cleanIntake } from './kiko/actions.js'
import { bearsOn, careCheck, doseFollowUp, isAsk, pendingList, safeAnswer } from './kiko/answers.js'
import { onlyNewest, onlyNow, think } from './kiko/models.js'
import {
  appGuide,
  askRules,
  askSchema,
  chatRules,
  chatSchema,
  intakeRules,
  intakeSchema,
  kikoContext,
} from './kiko/prompts.js'
import { askRequest, askVet, asksDose, draftFields, nameless, readAgain } from './kiko/requests.js'
import { digest, encoder, invited, limit, limitChecks, limitDay, payload, purge, query } from './storage.js'
import {
  actor,
  ages,
  makeWorkspace,
  mayUndo,
  newDay,
  openBody,
  refreshAlerts,
  roll,
  stamp,
  view,
} from './workspace.js'
import { Records } from '../shared/records.js'

async function api(request, db, now, env) {
  const origin = new URL(request.url).origin
  check(
    request.method === 'POST' &&
      request.headers.get('origin') === origin &&
      request.headers.get('x-fauna') === '1',
    403
  )
  const local = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
  const cookie = local ? 'frDev' : '__Host-frGuest'
  const raw = request.headers
    .get('cookie')
    ?.split(/; */)
    .find((x) => x.startsWith(cookie + '='))
    ?.slice(cookie.length + 1)
  const ip = request.headers.get('CF-Connecting-IP') || 'local'
  const b = await payload(request)
  fields(
    b,
    'op id slot zone input revision day changes label token caregiver name people message question before text kind item note person preview'
  )
  const live = b.op === 'sync'
  if (!live && (await limit(db, 'address:' + ip, now, 240)) === 1) await purge(db, now)
  const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json' }
  const send = (value) => new Response(JSON.stringify(value), { headers })
  const setCookie = (value, age) =>
    (headers['Set-Cookie'] =
      cookie +
      '=' +
      value +
      '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' +
      age +
      (local ? '' : '; Secure'))
  const iso = new Date(now).toISOString()
  let secret = raw && /^[0-9a-f-]{72}$/.test(raw) ? raw : ''
  let visitor = await digest(secret)
  let guest =
    secret &&
    (await db.prepare('SELECT expires FROM visitors WHERE id=? AND expires>?').bind(visitor, now).first())
  if (!guest && b.op === 'load') {
    await limit(db, 'new:' + ip, now, 30)
    secret = uuid() + uuid()
    visitor = await digest(secret)
    guest = { expires: now + KEEP * DAY }
    await db.prepare('INSERT INTO visitors VALUES (?,?)').bind(visitor, guest.expires).run()
    setCookie(secret, (KEEP * DAY) / 1000)
  } else if (guest && b.op === 'load' && guest.expires < now + KEEP * DAY - 3600000) {
    // Opening the app starts the 7 days again. This writes at most once an hour.
    guest.expires = now + KEEP * DAY
    await db.prepare('UPDATE visitors SET expires=? WHERE id=?').bind(guest.expires, visitor).run()
    setCookie(secret, (KEEP * DAY) / 1000)
  }
  if (!guest && !live) await purge(db, now)
  check(guest, 401)
  if (live) limitChecks(visitor, now)
  else await limit(db, visitor, now, 90)
  // Each workspace capability is derived from the private random cookie and
  // workspace UUID. Only the verifier is persisted. No token is returned in JSON.
  const access = (id) => digest('workspace:' + id + ':' + secret)
  const allowed = async (r) => (r && (r.claim || r.access === (await access(r.id))) ? r : null)
  const find = async (id) =>
    allowed(
      await db
        .prepare(query + ' AND w.id=?3')
        .bind(now, visitor, id)
        .first()
    )
  // Saves the start of a new day once, so task IDs are the same for everyone.
  async function today(row) {
    const day = Records.local(row.zone, now).slice(0, 10),
      d = openBody(row.body)
    if (d.day >= day || (!d.info.demo && !d.routines.some((r) => !r.stopped))) return row
    const body = JSON.stringify(newDay(d, day, row.zone, iso))
    const saved = await db
      .prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE id=? AND revision=?')
      .bind(body, row.id, row.revision)
      .run()
    if (saved.meta.changes === 1) return { ...row, revision: row.revision + 1, body }
    return {
      ...row,
      ...(await db.prepare('SELECT revision,body FROM workspaces WHERE id=?').bind(row.id).first()),
    }
  }
  // Notes that this person has a shared workspace open, at most once a minute.
  async function touch(row) {
    if (!row.people && !row.claim) return
    const me = row.claim || JSON.parse(row.body).caregivers[0].id,
      rest = (row.seen || '').split(',').filter((x) => x && !x.startsWith(me + ':'))
    const last = (row.seen || '').split(',').find((x) => x.startsWith(me + ':'))
    if (last && now - last.split(':')[1] < 60000) return
    // A status that cannot be saved must never stop the real request.
    try {
      await db
        .prepare(
          'INSERT INTO presence(workspace,caregiver,seen) SELECT id,?,? FROM workspaces WHERE id=? ON CONFLICT(workspace,caregiver) DO UPDATE SET seen=excluded.seen'
        )
        .bind(me, now, row.id)
        .run()
    } catch {
      return
    }
    row.seen = [...rest, me + ':' + now].join(',')
  }
  if (b.op === 'load' || b.op === 'end') {
    fields(b, 'op')
    if (b.op === 'end') {
      await db.prepare('DELETE FROM visitors WHERE id=?').bind(visitor).run()
      setCookie('', 0)
      return send({})
    }
    const rows = (await db.prepare(query).bind(now, visitor).all()).results
    const list = []
    for (const r of rows) if (await allowed(r)) list.push(view(await today(r), iso))
    return send({ until: guest.expires, list, ai: !!(env.GEMINI_API_KEY || env.AI) })
  }
  if (b.op === 'create') {
    fields(b, 'op slot zone input')
    text(b.zone, 70)
    text(b.slot, 55)
    check(Object.hasOwn(fixtures, b.slot) || /^(my|local)[0-9a-f-]{10,40}$/.test(b.slot))
    if (Object.hasOwn(fixtures, b.slot)) check(b.input === undefined)
    try {
      Records.local(b.zone, now)
    } catch {
      check(false)
    }
    const id = uuid(),
      data = makeWorkspace(b.slot, b.input, b.zone, iso)
    const insert = await db
      .prepare(
        'INSERT OR IGNORE INTO workspaces(id,visitor,slot,access,zone,created,revision,body) SELECT ?,?,?,?,?,?,1,? WHERE (SELECT count(*) FROM workspaces WHERE visitor=?)<24'
      )
      .bind(id, visitor, b.slot, await access(id), b.zone, iso, JSON.stringify(data), visitor)
      .run()
    check(insert.meta.changes, 409)
    return send(view({ id, slot: b.slot, zone: b.zone, revision: 1, body: JSON.stringify(data) }, iso))
  }
  if (b.op === 'peek' || b.op === 'join') {
    fields(b, b.op === 'peek' ? 'op token' : 'op token caregiver name')
    check(typeof b.token === 'string' && /^[0-9a-f]{32}$/.test(b.token), 404)
    const token = await digest('invite:' + b.token)
    for (let attempt = 0; attempt < 6; attempt++) {
      let target = await db.prepare(invited).bind(now, token).first()
      check(target, 404)
      const mine = await find(target.id)
      if (mine) return send(b.op === 'peek' ? { id: mine.id } : view(await today(mine), iso))
      target = await today(target)
      const d = openBody(target.body),
        taken = [d.caregivers[0].id, ...(target.people || '').split(',')]
      if (b.op === 'peek')
        return send({
          name: d.info.name,
          centre: !!d.info.centre,
          demo: !!d.info.demo,
          host: d.caregivers[0].name,
          people: d.caregivers
            .filter((c) => !c.inactive)
            .map((c) => ({ id: c.id, name: c.name, role: c.role, taken: taken.includes(c.id) })),
        })
      check(taken.length <= 20, 409)
      check((b.caregiver === undefined) !== (b.name === undefined))
      let c
      if (b.caregiver !== undefined) {
        c = lookup(d.caregivers, b.caregiver)
        check(c && !c.inactive && !taken.includes(c.id), 409)
        // Access given to someone who had this name before does not carry over.
        delete c.full
        delete c.kind
      } else {
        text(b.name, 60)
        c = { id: uuid(), name: b.name.trim(), role: '', duty: '', inactive: false }
        setCaregiver(c)
        check(
          !d.caregivers.some((x) => !x.inactive && x.name.trim().toLowerCase() === c.name.toLowerCase()),
          409
        )
        stamp('caregivers', c, target.zone, d.day, iso)
        d.caregivers.push(c)
      }
      const day = Records.local(target.zone, now).slice(0, 10)
      const hello = {
        id: uuid(),
        author: c.id,
        by: c.name,
        text: 'Joined the chat.',
        time: Records.local(target.zone, now).slice(11, 16),
        importDay: '',
        evidence: '',
        distinction: '',
      }
      stamp('messages', hello, target.zone, day, iso)
      d.messages.push(hello)
      d.editor = null
      const body = JSON.stringify(d)
      check(encoder.encode(body).length <= 750000, 413)
      const saved = await db.batch([
        db
          .prepare(
            'UPDATE workspaces SET revision=revision+1,body=? WHERE id=? AND revision=? AND EXISTS(SELECT 1 FROM invites WHERE token=? AND workspace=workspaces.id)'
          )
          .bind(body, target.id, target.revision, token),
        db
          .prepare(
            'INSERT INTO members(workspace,visitor,caregiver,joined) SELECT id,?,?,? FROM workspaces WHERE id=? AND revision=? AND body=?'
          )
          .bind(visitor, c.id, now, target.id, target.revision + 1, body),
      ])
      if (saved[0].meta.changes === 1) {
        const fresh = await find(target.id)
        await touch(fresh)
        return send(view(fresh, iso))
      }
    }
    check(false, 409)
  }
  check(validId(b.id))
  let row = await find(b.id)
  check(row, 404)
  row = await today(row)
  await touch(row)
  if (live) {
    fields(b, 'op id revision people')
    return send(
      b.revision === row.revision && b.people === (row.people || '')
        ? { same: true, seen: ages(row, now) }
        : view(row, iso)
    )
  }
  if (b.op === 'read') {
    fields(b, 'op id')
    return send(view(row, iso))
  }
  // Saves one server-made change on the latest version, with undo.
  async function mutate(label, edit) {
    for (let attempt = 0; attempt < 8; attempt++) {
      let r = await find(b.id)
      check(r, 404)
      r = await today(r)
      const d = openBody(r.body)
      roll(d, Records.local(r.zone, iso).slice(0, 10))
      const who = actor(r, d)
      if (!edit(d, who, r)) return null
      d.editor = who.me
      refreshAlerts(d, iso)
      const body = JSON.stringify(d)
      check(encoder.encode(body).length <= 750000, 413)
      const saved = await db.batch([
        db
          .prepare(
            'INSERT INTO undo_history(workspace,revision,label,body) SELECT id,revision,?,body FROM workspaces WHERE id=? AND revision=?'
          )
          .bind(label, r.id, r.revision),
        db
          .prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE id=? AND revision=?')
          .bind(body, r.id, r.revision),
        db
          .prepare(
            'DELETE FROM undo_history WHERE workspace=? AND revision NOT IN (SELECT revision FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 25)'
          )
          .bind(r.id, r.id),
      ])
      if (saved[1].meta.changes === 1) return view(await find(r.id), iso)
    }
    check(false, 409)
  }
  if (['kiko', 'ask', 'intake'].includes(b.op)) {
    const d = roll(openBody(row.body), Records.local(row.zone, iso).slice(0, 10)),
      who = actor(row, d)
    let message
    if (b.op === 'kiko') {
      fields(b, 'op id message')
      check(validId(b.message))
      message = lookup(d.messages, b.message)
      check(
        message &&
          message.author &&
          who.speaks(message.author) &&
          message.day === d.day &&
          now - Date.parse(message.createdAt) < 600000
      )
      if (message.kiko) return send({ row: view(row, iso) })
    } else if (b.op === 'ask') {
      fields(b, 'op id question before')
      text(b.question, 400)
      check(b.before === undefined || (Array.isArray(b.before) && b.before.length <= 4))
      for (const x of b.before || []) {
        fields(x, 'question answer unsent')
        text(x.question, 400)
        text(x.answer, 1000)
        check(x.unsent === undefined || flag(x.unsent))
      }
    } else {
      fields(b, 'op id text')
      text(b.text, 20000)
      check(!d.info.sitter && who.full, 403)
    }
    if (!env.GEMINI_API_KEY && !env.AI) return send({ busy: true })
    await limitDay(db, 'ai:' + visitor, now, 60)
    await limitDay(db, 'ai-address:' + ip, now, 200)
    if (b.op === 'intake') {
      const found = await think(env, intakeRules, '<text>\n' + b.text + '\n</text>', intakeSchema)
      return send(found ? { fields: cleanIntake(found, d.day, b.text) } : { busy: true })
    }
    d.limited = b.op === 'ask' && !who.full
    const { ids, about } = kikoContext(d, row.zone, now, b.message)
    if (b.op === 'ask') {
      const earlier = (b.before || []).map((x) => ({ question: x.question, answer: x.answer })),
        last = earlier.at(-1)?.question || ''
      const asked = doseFollowUp(last, b.question) ? last + ' ' + b.question : b.question
      const said = await think(
        env,
        askRules + appGuide(d, who),
        JSON.stringify({
          ...about,
          ...(earlier.length ? { earlier } : {}),
          question: { from: lookup(d.caregivers, who.me)?.name, text: b.question },
        }),
        askSchema
      )
      const answer = said
        ? safeAnswer(clip(said.answer, 900), asked, JSON.stringify(about))
        : asksDose(asked)
          ? safeAnswer('', asked, '')
          : ''
      const checked = asksDose(asked) ? '' : careCheck(d, said, b.question, ids, row.zone, now, who)
      // Answering "What is the name?" still belongs to the request before it.
      const words = /^What (?:is the name|kind of animal)\b/.test(earlier.at(-1)?.answer || '')
        ? last + '\n' + b.question
        : b.question
      const act =
        asksDose(asked) ||
        answer === askVet ||
        (checked && asksWork(b.question)) ||
        (checked &&
          b.question
            .split(/[.!?\n]+/)
            .filter((x) => x.trim())
            .every(isAsk))
          ? null
          : askRequest(d, said, b.question, words)
      if (act?.drafts?.length === 1) {
        const f = (act.drafts[0] = await readAgain(env, act.drafts[0], words, d.day))
        if (f.unnamed) f.name = nameless(d, f) || f.name
      }
      for (const f of act?.drafts || []) delete f.read
      const status = checked || pendingList(d, said)
      // Something they told Kiko here but never sent is not in the records yet.
      const unsent = status
        ? (b.before || [])
            .filter(
              (x) =>
                x.unsent &&
                bearsOn(x.question, b.question, said) &&
                !d.messages.some((m) => m.day === d.day && m.text === x.question)
            )
            .slice(-2)
        : []
      const full = [
        status,
        ...unsent.map(
          (x) =>
            'You told me “' + x.question + '”, but it isn’t saved yet. Tap “Send to Chat” under that message.'
        ),
        checked && (asksWork(b.question) || said?.check === 'person')
          ? ''
          : checked || act
            ? /\bvet/i.test(answer)
              ? answer
              : ''
            : answer,
        act?.text,
      ]
        .filter(Boolean)
        .join('\n')
      return send(
        full
          ? {
              answer: full,
              ...(act?.chat ? { chat: true } : {}),
              ...(act?.post ? { post: act.post } : {}),
              ...(act?.drafts?.length ? { drafts: act.drafts } : {}),
            }
          : { busy: true }
      )
    }
    let plan = await think(
      env,
      chatRules + appGuide(d, who),
      JSON.stringify({ ...about, newest_message: { from: message.by, text: clip(message.text, 2000) } }),
      chatSchema
    )
    if (!plan && !asksDose(message.text)) return send({ busy: true })
    if (plan?.backup) plan = onlyNewest(d, plan, ids, message.text)
    if (plan) plan = onlyNow(plan, message.text, about.recent_messages.map((m) => m.text).join('\n'))
    const fresh = listOf(plan?.new_animals)
    if (fresh.length === 1 && !d.info.sitter)
      plan.readNew = await readAgain(env, draftFields(fresh[0], '', d.day, message.text), message.text, d.day)
    const records = JSON.stringify({ ...about, recent_messages: undefined })
    // Someone may have saved while the model was thinking. Check against the latest.
    const saved = await mutate('Kiko’s update', (latest, me, r) => {
      const m = lookup(latest.messages, b.message)
      return (
        m &&
        !m.kiko &&
        m.day === latest.day &&
        applyKiko(latest, plan || {}, ids, m, me, r.zone, iso, records)
      )
    })
    return send(saved ? { row: saved } : { quiet: true })
  }
  // Handing over. The preview and the saved message come from the same records.
  if (b.op === 'finish') {
    fields(b, 'op id person preview')
    check(validId(b.person) && (b.preview === undefined || b.preview === true))
    const may = (d, who) => {
      const c = lookup(d.caregivers, b.person)
      check(c && !c.inactive)
      check(who.speaks(b.person), 403)
      // In the sitter demo only the sitter hands over.
      check(!d.info.sitter || c.id === d.caregivers[0].id, 403)
    }
    if (b.preview) {
      const d = roll(openBody(row.body), Records.local(row.zone, iso).slice(0, 10)),
        who = actor(row, d)
      may(d, who)
      return send(handoverNote(d, who, b.person, row.zone, iso))
    }
    const saved = await mutate('handover', (d, who, r) => {
      may(d, who)
      return addHandover(d, who, b.person, r.zone, iso)
    })
    return send({ row: saved || view(await find(b.id), iso), nothing: !saved })
  }
  if (b.op === 'settle') {
    fields(b, 'op id kind item note')
    check(validId(b.item) && ['concern', 'proposal'].includes(b.kind))
    if (b.kind === 'concern') text(b.note, 300)
    const saved = await mutate(b.kind === 'concern' ? 'health concern' : 'Kiko’s suggestion', (d, me, r) => {
      check(me.full, 403)
      const x = lookup(d[b.kind + 's'] || [], b.item)
      if (!x?.open) return false
      x.open = false
      if (b.kind === 'concern') {
        const by = lookup(d.caregivers, me.me)
        const m = {
          id: uuid(),
          author: by.id,
          by: by.name,
          text: (lookup(d.animals, x.animal)?.name || '') + ' · ' + x.what + ' · Checked: ' + b.note.trim(),
          time: Records.local(r.zone, now).slice(11, 16),
          importDay: '',
          evidence: '',
          distinction: '',
        }
        stamp('messages', m, r.zone, d.day, iso)
        d.messages.push(m)
        x.closedBy = m.id
      }
      return true
    })
    return send({ row: saved || view(await find(b.id), iso) })
  }
  if (b.op === 'leave') {
    fields(b, 'op id')
    check(row.claim, 403)
    await db.batch([
      db.prepare('DELETE FROM members WHERE workspace=? AND visitor=?').bind(row.id, visitor),
      db.prepare('DELETE FROM presence WHERE workspace=? AND caregiver=?').bind(row.id, row.claim),
    ])
    return send({ deleted: true })
  }
  const makeToken = async (nonce) =>
    (await digest('invite:' + row.id + ':' + nonce + ':' + secret)).slice(0, 32)
  if (['invite', 'uninvite', 'remove'].includes(b.op)) {
    fields(b, b.op === 'remove' ? 'op id caregiver' : 'op id')
    check(!row.claim && !JSON.parse(row.body).info.sitter, 403)
    if (b.op === 'invite') {
      const nonce = uuid(),
        token = await makeToken(nonce)
      await db
        .prepare(
          'INSERT INTO invites(token,workspace,nonce,created) VALUES(?,?,?,?) ON CONFLICT(workspace) DO NOTHING'
        )
        .bind(await digest('invite:' + token), row.id, nonce, now)
        .run()
      const live = await db.prepare('SELECT nonce FROM invites WHERE workspace=?').bind(row.id).first()
      check(live, 409)
      return send({ token: await makeToken(live.nonce), row: view(await find(row.id), iso) })
    }
    const work = [db.prepare('DELETE FROM invites WHERE workspace=?').bind(row.id)]
    if (b.op === 'remove') {
      check(validId(b.caregiver))
      work.push(db.prepare('DELETE FROM members WHERE workspace=? AND caregiver=?').bind(row.id, b.caregiver))
      work.push(
        db.prepare('DELETE FROM presence WHERE workspace=? AND caregiver=?').bind(row.id, b.caregiver)
      )
    }
    await db.batch(work)
    return send({ row: view(await find(row.id), iso) })
  }
  check(b.revision === row.revision && b.day === Records.local(row.zone, iso).slice(0, 10), 409)
  const guard = 'id=? AND visitor=? AND revision=? AND access=?'
  const params = [row.id, row.visitor, row.revision, row.access]
  const before = roll(openBody(row.body), b.day)
  const who = actor(row, before)
  const operations = [],
    after = []
  let next,
    label = row.undo
  if (b.op === 'reset') {
    fields(b, 'op id day revision')
    check(who.owner, 403)
    if (!before.info.demo) {
      const result = await db
        .prepare('DELETE FROM workspaces WHERE ' + guard)
        .bind(...params)
        .run()
      check(result.meta.changes === 1, 409)
      return send({ deleted: true })
    }
    next = keepSeats(before, makeWorkspace(row.slot, undefined, row.zone, iso), row)
    label = ''
    operations.push(
      db
        .prepare(
          'DELETE FROM undo_history WHERE workspace IN (SELECT id FROM workspaces WHERE ' + guard + ')'
        )
        .bind(...params)
    )
  } else if (b.op === 'undo') {
    fields(b, 'op id day revision')
    check(mayUndo(before, who), 409)
    const history = (
      await db
        .prepare('SELECT * FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 2')
        .bind(row.id)
        .all()
    ).results
    check(history.length, 409)
    next = refreshAlerts(roll(openBody(history[0].body), b.day), iso)
    label = history[1]?.label || ''
    operations.push(
      db
        .prepare(
          'DELETE FROM undo_history WHERE revision=? AND workspace IN (SELECT id FROM workspaces WHERE ' +
            guard +
            ')'
        )
        .bind(history[0].revision, ...params)
    )
  } else {
    check(b.op === 'change')
    fields(b, 'op id day revision changes label')
    text(b.label, 500)
    next = applyChanges(before, b.changes, row.zone, iso, who)
    label = b.label
    operations.push(
      db
        .prepare('INSERT INTO undo_history SELECT id,revision,?,body FROM workspaces WHERE ' + guard)
        .bind(label, ...params)
    )
    // Removing a caregiver also ends that person's access.
    for (const c of next.caregivers)
      if (c.inactive && !lookup(before.caregivers, c.id)?.inactive)
        for (const t of ['members', 'presence'])
          after.push(
            db
              .prepare(
                'DELETE FROM ' +
                  t +
                  ' WHERE workspace=? AND caregiver=? AND EXISTS(SELECT 1 FROM workspaces WHERE id=? AND revision=?)'
              )
              .bind(row.id, c.id, row.id, row.revision + 1)
          )
  }
  const body = JSON.stringify(next)
  check(encoder.encode(body).length <= 750000, 413)
  // The guard on every statement binds the checks above to exactly the
  // version written. D1 commits the whole batch or rolls it back.
  operations.push(
    db.prepare('UPDATE workspaces SET revision=revision+1,body=? WHERE ' + guard).bind(body, ...params)
  )
  operations.push(
    db
      .prepare(
        'DELETE FROM undo_history WHERE workspace=? AND revision NOT IN (SELECT revision FROM undo_history WHERE workspace=? ORDER BY revision DESC LIMIT 25)'
      )
      .bind(row.id, row.id)
  )
  const results = await db.batch([...operations, ...after])
  check(results[1].meta.changes === 1, 409)
  return send(
    view(after.length ? await find(row.id) : { ...row, revision: row.revision + 1, body, undo: label }, iso)
  )
}

export { api }
