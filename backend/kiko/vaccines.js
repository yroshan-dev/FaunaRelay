// Vaccine dates written in a description. The model sometimes leaves one out, so a missing
// date is read from the person's own words. Nothing is guessed, and nothing it found is changed.
import { date, tidy } from '../helpers.js'

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const month =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?'
const forms = [
  [/\b(\d{4})-(\d\d)-(\d\d)\b/g, (m) => [m[1], m[2], m[3]]],
  [
    new RegExp('\\b(\\d{1,2})(?:st|nd|rd|th)?[ -](?:of )?' + month + ',?[ -](\\d{4})\\b', 'gi'),
    (m) => [m[3], number(m[2]), m[1]],
  ],
  [
    new RegExp('\\b' + month + ' (\\d{1,2})(?:st|nd|rd|th)?,? (\\d{4})\\b', 'gi'),
    (m) => [m[3], number(m[1]), m[2]],
  ],
  // 03/10/2026 is March or October, so it is read only when one order is possible.
  [
    /\b(\d{1,2})[/.](\d{1,2})[/.](\d{4})\b/g,
    (m) => (+m[1] > 12 || m[1] === m[2] ? [m[3], m[2], m[1]] : +m[2] > 12 ? [m[3], m[1], m[2]] : []),
  ],
]
const number = (name) => months.indexOf(name.slice(0, 3).toLowerCase()) + 1
function datesIn(text) {
  const out = []
  for (const [form, parts] of forms)
    for (const m of text.matchAll(form)) {
      const [y, mo, d] = parts(m),
        day = [y, String(mo).padStart(2, '0'), String(d).padStart(2, '0')].join('-')
      if (date(day)) out.push({ day, at: m.index, end: m.index + m[0].length })
    }
  return out.sort((a, b) => a.at - b.at)
}
const kinds = [
  'rabies',
  'dhpp',
  'dapp',
  'da2pp',
  'dhlpp',
  'distemper',
  'parvo',
  'parvovirus',
  'leptospirosis',
  'bordetella',
  'kennel cough',
  'lyme',
  'fvrcp',
  'felv',
  'myxomatosis',
  'rhdv2?',
  'tetanus',
]
const shotWord = /\b(?:vaccin\w*|shots?|jabs?|boosters?)\b/i,
  shotEnd = /\s+(?:vaccin\w*|shots?|jabs?|boosters?)$/i,
  coming = /\b(?:next|due|again|until|expir\w*|renew\w*|needs?|booked|scheduled)\b/i,
  notGiven = /\b(?:not|never|no|hasn.?t|haven.?t|wasn.?t|didn.?t|missed|skipped)\b/i,
  other = /\b(?:born|birth\w*|adopted|arrived|rescued|found|weigh\w*|clean\w*|vet visit|surgery)\b/i
const plain = (title) => tidy(title.trim().replace(shotEnd, ''))
const named = (title) =>
  new RegExp(
    '(?<![\\p{L}\\p{N}])' +
      plain(title)
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\s+/g, '\\s+') +
      '(?![\\p{L}\\p{N}])',
    'giu'
  )
// "Rabies and DHPP given on ..." is one date for both.
function sharing(line, names, near) {
  const out = []
  let i = names.findLastIndex((n) => n.t === near)
  for (; i > 0; i--) {
    const before = names[i - 1]
    if (
      !/^(?:\s*vaccin\w*|\s*shots?)?\s*(?:,|&|and|,\s*and)\s*(?:the\s+)?$/i.test(
        line.slice(before.end, names[i].at)
      )
    )
      break
    out.push(before.t)
  }
  return out
}
// Which dates belong to which vaccine: the one named last before the date in that sentence,
// or the only one in the sentence before when this one just goes on, as in "The next is due on".
function saidDates(text, titles, today) {
  const found = new Map(titles.map((t) => [t, { date: '', next: '' }]))
  let last = null
  for (const line of text.split(
    /[!?\n;]+|\.(?=\s|$)(?<!\b(?:Dr|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sept?|Oct|Nov|Dec)\.)/i
  )) {
    if (!line.trim()) continue
    const names = titles
      .flatMap((t) =>
        [...line.matchAll(named(t))].map((m) => ({ t, at: m.index, end: m.index + m[0].length }))
      )
      .sort((a, b) => a.at - b.at)
    const only = new Set(names.map((n) => n.t)).size === 1 ? names[0].t : null,
      goesOn = !names.length && !other.test(line) && (shotWord.test(line) || coming.test(line)) ? last : null
    let from = 0
    for (const { day, at, end } of datesIn(line)) {
      const cue = line.slice(from, at),
        near = names.filter((n) => n.at < at).at(-1)?.t || only || goesOn
      from = end
      if (!near || other.test(cue) || notGiven.test(cue)) continue
      const k = coming.test(cue) || day > today ? 'next' : 'date'
      for (const t of [near, ...sharing(line, names, near)]) {
        const f = found.get(t)
        if (!f[k]) f[k] = day
        else if (f[k] !== day) f[k + 'Unclear'] = true
      }
    }
    last = names.length ? only : goesOn
  }
  for (const f of found.values()) for (const k of ['date', 'next']) if (f[k + 'Unclear']) f[k] = ''
  return found
}
// Fills the gaps in the vaccines the model listed, joins doubles, and adds one it left out.
function vaccinesFrom(list, text, today) {
  const out = []
  for (const v of list) {
    const r = { ...v, title: plain(v.title) },
      old = out.find(
        (x) => x.title.toLowerCase() === r.title.toLowerCase() && (!x.date || !r.date || x.date === r.date)
      )
    if (!r.title) continue
    if (!old) out.push(r)
    else for (const k of ['date', 'follow', 'clinic', 'details']) old[k] ||= r[k]
  }
  for (const m of text.matchAll(new RegExp('\\b(?:' + kinds.join('|') + ')\\b', 'gi')))
    if (shotWord.test(text) && !out.some((x) => x.title.toLowerCase().includes(m[0].toLowerCase())))
      out.push({
        category: 'Vaccination',
        title: /\d|^(?:dhpp|dapp|dhlpp|fvrcp|felv|rhdv)$/i.test(m[0]) ? m[0].toUpperCase() : tidy(m[0]),
        date: '',
        clinic: '',
        details: '',
        follow: '',
        extra: true,
      })
  const said = saidDates(text, [...new Set(out.map((x) => x.title))], today)
  return out
    .filter((x) => !x.extra || said.get(x.title).date || said.get(x.title).next)
    .map(({ extra, ...x }) => {
      // Two doses of one vaccine keep their own dates.
      if (out.filter((y) => y.title === x.title).length > 1) return x
      const f = said.get(x.title),
        given = x.date || f.date,
        next = x.follow || f.next
      return { ...x, date: given, follow: next && next >= (given || today) ? next : '' }
    })
}
export { vaccinesFrom }
