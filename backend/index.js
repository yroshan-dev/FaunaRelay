// Entry point of the Cloudflare Worker.
import { api } from './api.js'
import { setup } from './generated.js'
import { purge, query, trim } from './storage.js'

// Reports whether the database answers. It never returns guest data.
async function health(url, env) {
  const out = {
    ok: false,
    scheme: url.protocol,
    setup: env.SELF_SETUP === '1',
    ai: !!env.GEMINI_API_KEY,
    backup: !!env.AI,
    tables: 0,
  }
  try {
    const count = async () =>
      (
        await env.DB.prepare(
          "SELECT count(*) AS n FROM sqlite_master WHERE type='table' AND name IN ('visitors','workspaces','undo_history','request_limits','members','invites','presence')"
        ).first()
      ).n
    out.tables = await count()
    if (out.setup && out.tables < 7) {
      await env.DB.batch(setup.map((q) => env.DB.prepare(q)))
      out.tables = await count()
    }
    await env.DB.prepare(query).bind(Date.now(), 'health').all()
    out.ok = out.tables === 7
  } catch (e) {
    // The details go to the server log only.
    console.error('Health check failed', e)
    out.error = 'The database is not ready.'
  }
  return new Response(JSON.stringify(out), {
    status: out.ok ? 200 : 503,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (url.pathname === '/api/health' && request.method === 'GET') return health(url, env)
    if (url.pathname !== '/api')
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response(null, { status: 404 })
    const again = env.SELF_SETUP === '1' ? request.clone() : null
    try {
      try {
        return await api(request, env.DB, Date.now(), env)
      } catch (e) {
        // A new database has no tables yet. Create them, then answer the request.
        if (!again || !/no such table/i.test(e?.message || '')) throw e
        await env.DB.batch(setup.map((q) => env.DB.prepare(q)))
        return await api(again, env.DB, Date.now(), env)
      }
    } catch (e) {
      if (!(e instanceof Response)) console.error('request failed', e?.message)
      return new Response(null, {
        status: e instanceof Response ? e.status : 400,
        headers: { 'Cache-Control': 'no-store' },
      })
    }
  },
  async scheduled(event, env) {
    const now = Date.now()
    await purge(env.DB, now)
    await trim(env.DB, now)
  },
}
