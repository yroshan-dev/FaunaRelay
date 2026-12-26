const assert = require('node:assert/strict')
const vm = require('node:vm'),
  fs = require('node:fs'),
  path = require('node:path')
const listeners = {},
  frames = new Map(),
  reduce = {
    matches: false,
    addEventListener(k, f) {
      listeners.reduce = f
    },
  }
let seq = 0,
  now = 0,
  still = false
const nodes = ['kiko', 'dog', 'cat', ...Array.from({ length: 16 }, (_, i) => String(i + 2))].map((rig) => {
  const transforms = {}
  return {
    dataset: { rig },
    isConnected: true,
    transforms,
    querySelectorAll: () =>
      ['head', 'face', 'animal', 'wave', 'blink', 'tail', 'nose'].map((part) => ({
        dataset: { part },
        setAttribute: (_, v) => (transforms[part] = v),
      })),
  }
})
const document = {
  hidden: false,
  body: { classList: { contains: () => still } },
  addEventListener(k, f) {
    listeners[k] = f
  },
  querySelectorAll: () => nodes.filter((n) => n.isConnected),
}
const context = {
  document,
  matchMedia: () => reduce,
  performance: { now: () => now },
  MutationObserver: class {
    observe() {}
  },
  IntersectionObserver: class {
    observe() {}
    unobserve() {}
  },
  requestAnimationFrame: (f) => {
    frames.set(++seq, f)
    return seq
  },
  cancelAnimationFrame: (i) => frames.delete(i),
}
const crew = vm.runInNewContext(
  fs.readFileSync(path.join(__dirname, '../../dist/client/friends.js'), 'utf8') + ';Crew',
  context
)
const pose = (n) => JSON.stringify(n.transforms)
function tick() {
  assert.equal(frames.size, 1)
  let [id, fn] = frames.entries().next().value
  frames.delete(id)
  now += 350
  fn(now)
}
function moving() {
  let before = nodes.map(pose)
  tick()
  tick()
  nodes.forEach((n, i) => assert.notEqual(pose(n), before[i], n.dataset.rig + ' froze'))
}
crew.sync()
moving()
nodes.forEach((n) => (n.isConnected = false))
tick()
nodes.forEach((n) => (n.isConnected = true))
crew.sync()
moving()
still = true
crew.sync()
assert.equal(frames.size, 0)
still = false
crew.sync()
moving()
reduce.matches = true
listeners.reduce()
assert.equal(frames.size, 0)
reduce.matches = false
listeners.reduce()
moving()
document.hidden = true
listeners.visibilitychange()
assert.equal(frames.size, 0)
document.hidden = false
listeners.visibilitychange()
moving()
const wave = nodes[0].transforms.wave
crew.greet(nodes[0])
tick()
assert.notEqual(nodes[0].transforms.wave, wave)
console.log(
  'Motion checks passed for all 19 illustrations, reattachment, pause, reduced motion, visibility and Kiko greeting'
)
