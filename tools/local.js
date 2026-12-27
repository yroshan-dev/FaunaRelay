// Runs the app on this computer with a small SQLite database in .local/. Production uses Cloudflare D1.
// Run with: npm run dev
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, readdirSync, mkdirSync } from 'node:fs'
import http from 'node:http'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const root = join(import.meta.dirname, '..')
const migrationsFolder = join(root, 'database/migrations')
export function database(path = ':memory:') {
  const sql = new DatabaseSync(path)
  sql.exec('PRAGMA foreign_keys = ON')
  const migrations = readdirSync(migrationsFolder)
    .filter((x) => x.endsWith('.sql'))
    .sort()
  for (let i = sql.prepare('PRAGMA user_version').get().user_version; i < migrations.length; i++) {
    sql.exec(
      'BEGIN;' +
        readFileSync(join(migrationsFolder, migrations[i]), 'utf8') +
        '; PRAGMA user_version=' +
        (i + 1) +
        ';COMMIT;'
    )
  }
  return {
    sql,
    prepare(q) {
      const statement = sql.prepare(q)
      const bind = (...args) => ({
        first: () => statement.get(...args),
        run: () => ({ meta: statement.run(...args) }),
        all: () => ({ results: statement.all(...args) }),
      })
      // Like Cloudflare D1, a query without values can run without bind.
      return { bind, ...bind() }
    },
    batch(list) {
      sql.exec('BEGIN IMMEDIATE')
      try {
        const result = list.map((o) => o.run())
        sql.exec('COMMIT')
        return result
      } catch (e) {
        sql.exec('ROLLBACK')
        throw e
      }
    },
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await import('./build.js')
  const worker = (await import('../backend/index.js')).default
  mkdirSync('.local', { recursive: true })
  const DB = database('.local/demo.sqlite')
  const assets = new Set(readdirSync('dist/client'))
  const types = {
    js: 'text/javascript',
    mjs: 'text/javascript',
    css: 'text/css',
    html: 'text/html',
    pdf: 'application/pdf',
    webp: 'image/webp',
    png: 'image/png',
    svg: 'image/svg+xml',
    ttf: 'font/ttf',
  }
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://' + req.headers.host)
      const file = url.pathname.slice(1) || 'index.html'
      if (assets.has(file)) {
        res.setHeader('content-type', types[file.split('.').pop()] || 'text/plain')
        return res.end(readFileSync('dist/client/' + file))
      }
      const reply = await worker.fetch(
        new Request(url, {
          method: req.method,
          headers: req.headers,
          ...(req.method === 'POST' ? { body: req, duplex: 'half' } : {}),
        }),
        { DB }
      )
      res.writeHead(reply.status, Object.fromEntries(reply.headers))
      res.end(Buffer.from(await reply.arrayBuffer()))
    } catch {
      res.writeHead(500)
      res.end()
    }
  })
  const position = process.argv.indexOf('--port')
  const port =
    process.argv.find((x) => x.startsWith('--port='))?.split('=')[1] ||
    (position >= 0 && process.argv[position + 1]) ||
    process.env.PORT ||
    4173
  server.listen(Number(port), '127.0.0.1', () => console.log('Local: http://127.0.0.1:' + port + '/'))
}
