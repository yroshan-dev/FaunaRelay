const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  vm = require('node:vm'),
  path = require('node:path')
const nodes = {
  app: {},
  modal: { close() {}, showModal() {} },
  paste: {},
  masked: {},
  addNote: {},
  toast: {},
}
const context = vm.createContext({
  document: {
    body: {
      classList: {
        toggle() {},
        contains() {
          return false
        },
      },
    },
    querySelector: () => null,
    getElementById: (k) => nodes[k],
  },
  history: { replaceState() {}, pushState() {} },
  window: { scrollTo() {} },
  location: {},
  setTimeout() {},
  clearTimeout() {},
  setInterval() {},
  addEventListener() {},
  requestAnimationFrame() {},
  sessionStorage: { setItem() {} },
  localStorage: {},
  Crew: { art: () => '' },
  structuredClone,
})
const run = (src) => vm.runInContext(src, context)
for (let name of [
  'records',
  'intake',
  'experience',
  'cards',
  'overview',
  'planner',
  'team',
  'chat',
  'table',
  'app',
])
  run(fs.readFileSync(path.join(__dirname, '../../dist/client/' + name + '.js'), 'utf8'))
run("enterMode('demo');start('shelter');nav(3)")
function paste(v) {
  nodes.paste.value = v
  const n = run('s.messages.length')
  run('mask();importChat()')
  return JSON.parse(run('JSON.stringify(s.messages.slice(' + n + '))'))
}
let input =
  '[25/12, 7:30 am] James Davis: Gave Luna her breakfast\n[7:32 am, 25/12/2026] Olivia Brooks: Oliver not eating\n25/12/26, 7:35 am - Daniel Clark: Cleaned the rabbit area'
let results = paste(input)
assert.equal(nodes.masked.textContent, input)
assert.deepEqual(results, [
  { by: 'James Davis · Imported', time: '7:30 am', text: 'Gave Luna her breakfast' },
  { by: 'Olivia Brooks · Imported', time: '7:32 am', text: 'Oliver not eating' },
  { by: 'Daniel Clark · Imported', time: '7:35 am', text: 'Cleaned the rabbit area' },
])
console.log(results)
run('undo()')
assert.equal(run('s.messages.length'), 5)
for (let date of ['25/12/26', '25/12', '25/12/2026', '2026-12-25', '25.12.2026']) {
  for (let time of ['7:30:12 AM', '7:30 am', '19:30', '19:30:12', '7:30\u202fam']) {
    for (let stamp of [date + ', ' + time, time + ', ' + date]) {
      let x = paste(
        '\u200e[' +
          stamp +
          '] James Davis: First line\r\nAnother line\r\nNote: Harness is blue\r\n7:00: next visit'
      )
      assert.equal(x.length, 1, stamp)
      assert.equal(x[0].time, time)
      assert.equal(x[0].by, 'James Davis · Imported')
      assert.equal(x[0].text, 'First line\nAnother line\nNote: Harness is blue\n7:00: next visit')
    }
  }
}
let x = paste('James Davis: Hi\nNote: Keep this\nOlivia Brooks: OK')
assert.equal(x.length, 2)
assert.equal(x[0].text, 'Hi\nNote: Keep this')
assert(x.every((m) => m.time === 'Time unknown'))
x = paste('[25/12, 27:99] James Davis: Check on Luna')
assert.equal(x[0].time, 'Time unknown')
assert.equal(x[0].by, 'James Davis · Imported')
run('loadSample();mask();importChat()')
assert.equal(run('s.messages.at(-2).by'), '[number hidden] · Imported')
assert.equal(run('s.messages.at(-1).by'), '[number hidden] · Imported')
x = paste('[07:23, 25/12/2026] +1 202 555 0123: test@example.com')
assert.equal(x[0].by, '[number hidden] · Imported')
assert.equal(x[0].text, '[email hidden]')
assert.equal(run('ordered().at(-1).time'), 'Time unknown')
assert(run("minutes('7:30:12 AM') < minutes('7:30:13 AM')"))
run("sendNote('Test live message')")
assert.notEqual(run('s.messages.at(-1).time'), 'Time unknown')
// Too long: nothing is cut off, and nothing can be imported.
const before = run('s.messages.length')
nodes.paste.value = 'James Davis: Hi\n'.repeat(400) + 'Olivia Brooks: The last message'
run('mask()')
assert.equal(nodes.masked.textContent, '')
assert.match(nodes.addNote.innerHTML, /has 6,4\d\d characters. Paste up to 5,000/)
assert.doesNotMatch(nodes.addNote.innerHTML, /importChat/)
assert.equal(run('s.messages.length'), before)
// One chat has one date style, read from its clear dates.
const order = (...dates) => {
  context.dates = dates
  return JSON.parse(run('JSON.stringify(importOrder(dates))'))
}
assert.deepEqual(order('02/03/2026, ', '02/14/2026, '), { order: 'month' })
assert.deepEqual(order('02/03/2026, ', '14/02/2026, ', undefined), { order: 'day' })
assert.deepEqual(order('2026-02-03, '), { order: 'day' })
assert.deepEqual(order('03/03/2026, '), { order: 'day' })
assert.deepEqual(order('02/03/2026, '), { order: 'day', unclear: '02/03/2026' })
assert.deepEqual(order('02/03/2026, ', '14/02/2026, ', '02/14/2026, '), {
  order: 'day',
  unclear: '02/03/2026',
})
for (const [date, style, want] of [
  ['02/03/2026', 'month', '2026-02-03'],
  ['02/03/2026', 'day', '2026-03-02'],
  ['02/14/2026', 'month', '2026-02-14'],
  ['2026-02-03', 'month', '2026-02-03'],
  ['31/02/2026', 'day', ''],
  ['02/31/2026', 'month', ''],
  ['29/02/2028', 'day', '2028-02-29'],
  ['13/14/2026', 'day', ''],
])
  assert.equal(run(`importDate('${date}, ', '${style}')`), want, date)
console.log('50 bracket layouts, multiline, masking, invalid times, sorting, undo and live messages passed.')
