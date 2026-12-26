// Small checks and lookups that every part of the backend uses.
import { Records } from '../shared/records.js'

// A guest workspace is kept until nobody who made it has opened it for KEEP days.
const uuid = Records.uid,
  DAY = 86400000,
  KEEP = 7
const validId = (x) =>
  typeof x === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(x)
const check = (ok, status = 400) => {
  if (!ok) throw new Response(null, { status })
}
function fields(o, keys) {
  check(
    o &&
      typeof o === 'object' &&
      !Array.isArray(o) &&
      Object.keys(o).every((k) => keys.split(' ').includes(k))
  )
}
function text(x, max, optional = false) {
  check(
    typeof x === 'string' &&
      x.length <= max &&
      (optional || x.trim().length) &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(x)
  )
}
const date = (x) =>
  typeof x === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  !isNaN(Date.parse(x)) &&
  Records.offsetDay(x, 0) === x
const flag = (x) => typeof x === 'boolean'
const clock = (x) => typeof x === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(x)
const medication = (x) =>
  /\b(?:meds?|medications?|medicines?|pills?|tablets?|doses?|vaccines?|injections?|insulin|capsules?|prescriptions?|inhaler|eye drops?|ear drops?|administered)\b/i.test(
    x
  )
// Medicine words in Hindi and Spanish, so an uncertain dose is never passed over.
const foreignMedicine = (x) => /दवा|गोली|\bdawaa?i?\b|\bgoli\b|\bmedicina\b|\bpastillas?\b/i.test(x)
function meal(label) {
  if (medication(label)) return ''
  if (/^\s*(clean|wash|scrub|rinse|scoop)/i.test(label)) return ''
  const v = label.toLowerCase()
  return /breakfast|morning (meal|feed)/.test(v)
    ? 'breakfast'
    : /lunch|midday (meal|feed)/.test(v)
      ? 'lunch'
      : /dinner|supper|evening (meal|feed)/.test(v)
        ? 'dinner'
        : /\b(feed|fed|feeding|meal|food)\b/.test(v)
          ? 'meal'
          : ''
}
const lookup = (rows, id) => rows.find((r) => r.id === id)
const species = [
  'Dog',
  'Cat',
  'Bird',
  'Rabbit',
  'Lizard',
  'Tortoise',
  'Fish',
  'Horse',
  'Hamster',
  'Other',
  'Deer',
  'Owl',
  'Fox',
  'Frog',
  'Hermit crab',
  'Snake',
  'Elephant',
  'Dolphin',
]
const healthKinds = [
  'Veterinary visit',
  'Vaccination',
  'Allergy',
  'Condition',
  'Procedure',
  'Lab result',
  'Other',
]
const clip = (x, n) =>
  typeof x === 'string'
    ? x
        .replace(/[\x00-\x09\x0b-\x1f]/g, ' ')
        .trim()
        .slice(0, n)
    : ''
const listOf = (x) => (Array.isArray(x) ? x.filter((v) => v && typeof v === 'object') : [])
const tidy = (x) => (x ? x[0].toUpperCase() + x.slice(1) : '')
const hour = (t) => {
  const m = /^(\d\d?):(\d\d)(?::\d\d)?\s*([ap]m)?$/i.exec(t || '')
  if (!m) return ''
  let h = +m[1]
  if (m[3]) h = (h % 12) + (/p/i.test(m[3]) ? 12 : 0)
  return String(h).padStart(2, '0') + ':' + m[2]
}
const spoken = (t) => {
  const v = hour(t)
  if (!v) return t
  const h = +v.slice(0, 2)
  return (h % 12 || 12) + v.slice(2) + (h > 11 ? ' PM' : ' AM')
}
// The person who can approve things, as others would call them.
const ownerOf = (d) =>
  /^(you|me|owner)$/i.test(d.caregivers[0].name.trim()) ? 'the owner' : d.caregivers[0].name
const names = (list) =>
  list.length < 2 ? list.join('') : list.slice(0, -1).join(', ') + ' and ' + list.at(-1)

export {
  foreignMedicine,
  DAY,
  KEEP,
  check,
  clip,
  clock,
  date,
  fields,
  flag,
  healthKinds,
  hour,
  listOf,
  lookup,
  meal,
  medication,
  names,
  ownerOf,
  species,
  spoken,
  text,
  tidy,
  uuid,
  validId,
}
