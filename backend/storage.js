// Database queries, request limits and the clean-up of expired guest data.
import { DAY, KEEP, check } from './helpers.js'

const encoder = new TextEncoder()
async function digest(value) {
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value))), (n) =>
    n.toString(16).padStart(2, '0')
  ).join('')
}
async function limit(db, key, now, max) {
  const minute = Math.floor(now / 60000)
  const row = await db
    .prepare(
      'INSERT INTO request_limits(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits'
    )
    .bind(await digest(key + ':' + minute), (minute + 1) * 60000)
    .first()
  check(row.hits <= max, 429)
  return row.hits
}
// Counts for a whole UTC day, for the shared free model allowance.
async function limitDay(db, key, now, max) {
  const day = Math.floor(now / DAY)
  const row = await db
    .prepare(
      'INSERT INTO request_limits(bucket,expires,hits) VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1 RETURNING hits'
    )
    .bind(await digest('day:' + key + ':' + day), (day + 1) * DAY)
    .first()
  check(row.hits <= max, 429)
}
async function purge(db, now) {
  await db.batch([
    db.prepare('DELETE FROM visitors WHERE expires<=?').bind(now),
    db.prepare('DELETE FROM request_limits WHERE expires<=?').bind(now),
  ])
}
// Undo steps are the largest part of the database. A workspace nobody has opened
// for a day keeps its records but not its old versions.
async function trim(db, now) {
  const idle = now + (KEEP - 1) * DAY - 3600000
  await db
    .prepare(
      `DELETE FROM undo_history WHERE workspace IN (SELECT w.id FROM visitors o JOIN workspaces w ON w.visitor=o.id WHERE o.expires<=?1
  AND NOT EXISTS(SELECT 1 FROM members m JOIN visitors v ON v.id=m.visitor WHERE m.workspace=w.id AND v.expires>?1))`
    )
    .bind(idle)
    .run()
}
async function payload(request) {
  check(request.headers.get('content-type')?.split(';')[0] === 'application/json' && request.body)
  const reader = request.body.getReader(),
    decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0,
    s = ''
  for (;;) {
    const chunk = await reader.read()
    if (chunk.done) break
    size += chunk.value.length
    check(size <= 65536, 413)
    s += decoder.decode(chunk.value, { stream: true })
  }
  try {
    return JSON.parse(s + decoder.decode())
  } catch {
    check(false)
  }
}
// Rows this visitor may open: created here, or joined by invite, while the
// creator's session is still live.
const extras = `(SELECT label FROM undo_history WHERE workspace=w.id ORDER BY revision DESC LIMIT 1) AS undo,
 (SELECT group_concat(caregiver) FROM (SELECT caregiver FROM members JOIN visitors v ON v.id=members.visitor AND v.expires>?1 WHERE workspace=w.id ORDER BY joined,caregiver)) AS people,
 (SELECT count(*) FROM invites WHERE workspace=w.id) AS invited,
 (SELECT group_concat(caregiver||':'||seen) FROM presence WHERE workspace=w.id) AS seen`
const query = `SELECT w.*,m.caregiver AS claim,${extras} FROM workspaces w
 JOIN visitors o ON o.id=w.visitor AND o.expires>?1
 LEFT JOIN members m ON m.workspace=w.id AND m.visitor=?2
 WHERE (w.visitor=?2 OR m.visitor IS NOT NULL)`
const invited = `SELECT w.*,'' AS claim,${extras} FROM invites i JOIN workspaces w ON w.id=i.workspace
 JOIN visitors o ON o.id=w.visitor AND o.expires>?1 WHERE i.token=?2`
// Live checks are frequent and must not write to the database, so they use a
// small per-instance counter instead of request_limits.
const checks = new Map()
function limitChecks(key, now) {
  const minute = Math.floor(now / 60000)
  if (checks.minute !== minute) {
    checks.clear()
    checks.minute = minute
  }
  const n = (checks.get(key) || 0) + 1
  check(n <= 80, 429)
  checks.set(key, n)
}

export { digest, encoder, invited, limit, limitChecks, limitDay, payload, purge, query, trim }
