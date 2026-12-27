// Prepares what the browser and the Worker need. Run with: npm run build
//   dist/client/          every browser file in one flat folder, as the pages expect it
//   backend/generated.js  demo starter records and the table setup, read by the Worker
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'

process.chdir(path.join(import.meta.dirname, '..'))
const read = (file) => fs.readFileSync(file, 'utf8')
// The browser loads this file as a plain script, so it does not need the export.
const records = read('shared/records.js').replace(/\nexport \{ Records \}\s*$/, '\n')
if (/^export /m.test(records)) throw Error('shared/records.js must end with its only export')

// The demos come from the same functions the screens use. Nothing from the browser runs in the Worker.
const screens = ['intake', 'experience', 'cards', 'overview', 'planner', 'team', 'chat', 'table', 'app'].map(
  (name) => read(`frontend/scripts/${name}.js`)
)
const demos = vm.runInNewContext(
  `
const app = {}, modal = { close() {}, showModal() {} }
const document = {
  body: { classList: { toggle() {}, contains() { return false } } },
  querySelector: () => null,
  getElementById: (id) => (id === 'modal' ? modal : id === 'app' ? app : null),
}
const history = { replaceState() {}, pushState() {} }, window = { scrollTo() {} }, location = {}, localStorage = {}
const addEventListener = () => {}, requestAnimationFrame = () => {}, Crew = { art: () => '' }
${[records, ...screens].join('\n')}
enterMode('demo')
for (const key of ['family0', 'family1', 'family2', 'dogs', 'wild', 'shelter']) start(key)
sitter()
db.list`,
  { structuredClone }
)

// The deploy key cannot create tables, so the Worker creates missing ones on first use.
const migrations = 'database/migrations'
const setup = fs
  .readdirSync(migrations)
  .filter((file) => file.endsWith('.sql'))
  .sort()
  .flatMap((file) => read(`${migrations}/${file}`).split('--> statement-breakpoint'))
  .map((sql) => sql.trim().replace(/^CREATE (TABLE|INDEX|UNIQUE INDEX) /, 'CREATE $1 IF NOT EXISTS '))
  .filter(Boolean)
if (!setup.every((sql) => /^CREATE (TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS /.test(sql)))
  throw Error('Only new tables and indexes can be created automatically')

fs.writeFileSync(
  'backend/generated.js',
  '// Written by tools/build.js. Do not edit.\n' +
    `export const setup = ${JSON.stringify(setup)}\nexport const fixtures = ${JSON.stringify(demos)}\n`
)

fs.rmSync('dist', { recursive: true, force: true })
fs.mkdirSync('dist/client', { recursive: true })
for (const entry of fs.readdirSync('frontend', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const target = path.join('dist/client', entry.name)
  if (fs.existsSync(target)) throw Error(`Two browser files are called ${entry.name}`)
  fs.copyFileSync(path.join(entry.parentPath, entry.name), target)
}
fs.writeFileSync('dist/client/records.js', records)
