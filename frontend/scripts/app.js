const $ = (id) => document.getElementById(id),
  esc = (x) =>
    String(x ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;')
const icons = {
  Home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  Pets: 'M5 13Q1 8 5 8Q8 9 5 13M19 13Q23 8 19 8Q16 9 19 13M9 9Q5 2 9 3Q12 4 9 9M15 9Q19 2 15 3Q12 4 15 9M12 12C8 12 1 23 10 21Q12 20 14 21C23 23 16 12 12 12Z',
  Planner: 'M4 5h16v16H4zM4 10h16M8 3v4M16 3v4M8 15h3',
  Chat: 'M3 4H21V17H9L3 21Z M7 9h10M7 13h6',
  Team: 'M15 20v-2a6 6 0 0 0-12 0v2M9 3a4 4 0 1 0 .1 0M16 4a4 4 0 0 1 0 7M17 13q5 1 5 7',
  moon: 'M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z',
  switch: 'M4 7h15l-4-4M20 17H5l4 4',
  bell: 'M4 17h16l-2-4V9a6 6 0 1 0-12 0v4ZM10 21h4M12 2v1',
}
function icon(i) {
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${icons[i]}"/></svg>`
}
function av(i = 6, w = 50) {
  return Crew.art([6, 7, 8].includes(i) ? 'k' : i, w)
}
const btn = (label, fn, c = '', title = '') =>
    `<button type=button class="${c}" onclick="${fn}" ${title ? 'aria-label="' + title + '" title="' + title + '"' : ''}>${label}</button>`,
  brand = () =>
    `<a class=brand href="./" aria-keyshortcuts="Alt+Shift+L" title="Return to login (Alt+Shift+L)" aria-label="FaunaRelay · Return to login page" style="color:inherit;text-decoration:none" onclick="return brandHome(event)">${av(6, 55)}FaunaRelay</a>`
let s,
  db,
  page = 'welcome',
  tab = 0,
  scope = '',
  filter = '',
  timer,
  kind = false,
  chatRole = 0,
  query = '',
  prev = null,
  lastPart = null,
  petView = '',
  petSort = '',
  petFind = ''
const remote = typeof Relay !== 'undefined' ? Relay : null
try {
  document.body.classList.toggle('dark', localStorage.faunaTheme === 'dark')
  sessionStorage.removeItem('fauna.v4')
} catch {}
const blank = () => ({ until: Date.now() + 7 * 86400000, list: {} })
db = blank()
function save() {
  if (!remote) return
  try {
    const prefs = {
      toured: db.toured,
      later: db.later,
      user: db.user && { name: db.user.name, email: db.user.email, phone: db.user.phone },
    }
    sessionStorage.setItem('frPreview', JSON.stringify(prefs))
  } catch {}
}
function toast(x, stay = 3400) {
  if (remote?.defer(() => toast(x, stay))) return
  const node = ($('modal').open && $('feedback')) || $('toast')
  clearTimeout(timer)
  $('toast').textContent = ''
  node.textContent = x
  timer = setTimeout(() => (node.textContent = ''), stay)
}
// Text typed into Ask Kiko or the import box is not a form, but it should not vanish either.
const typedText = () => !!$('modal').querySelector?.('.send input:not([type=hidden]), #paste')?.value?.trim()
function dismiss() {
  if (($('editor')?.dirty || typedText()) && !confirm('Discard unsaved changes?')) return
  lastPart = null
  closeBox()
}
// Clicking beside a window closes it. The press must start and end outside, so selecting
// text and letting go beside the window does not close it.
let pressedAway = false
const besideBox = (e) => {
  if (e.target !== $('modal')) return false
  const r = $('modal').getBoundingClientRect()
  return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom
}
$('modal').addEventListener?.('pointerdown', (e) => (pressedAway = besideBox(e)))
$('modal').addEventListener?.('click', (e) => {
  const away = pressedAway && besideBox(e)
  pressedAway = false
  if (away) dismiss()
})
$('modal').addEventListener?.('cancel', (e) => {
  e.preventDefault()
  dismiss()
})
function closeBox() {
  $('modal').close()
  $('modal').innerHTML = ''
}
// Every window has the same header, which stays in view while its content scrolls.
function box(title, body, look = '') {
  if (remote?.defer(() => box(title, body, look))) return
  $('modal').className = look
  $('modal').innerHTML =
    `<div class=boxHead><div class="spread loginRow">${brand()}${btn('✕', 'dismiss()', 'plain', 'Close dialog')}</div><h2>${title}</h2></div><div class=dialogBody>${body}</div><div id=feedback role=status></div>`
  if (!$('modal').open) $('modal').showModal()
  $('modal').scrollTop = 0
}
function theme() {
  document.body.classList.toggle('dark')
  try {
    localStorage.faunaTheme = document.body.classList.contains('dark') ? 'dark' : 'light'
  } catch {}
}
const mode = btn(
  '<span class=moon>' + icon('moon') + '</span><span class=sun>☀</span>',
  'theme()',
  'plain',
  'Switch color theme'
)

function state() {
  return { page, env, scope, kind, tab, chatRole }
}
function brandHome(event) {
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return true
  return returnToLogin()
}
addEventListener('keydown', (event) => {
  if (
    event.altKey &&
    event.shiftKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    event.code === 'KeyL' &&
    !event.repeat &&
    !event.isComposing
  ) {
    event.preventDefault()
    returnToLogin()
  }
})
function returnToLogin() {
  if ($('modal').open) {
    dismiss()
    if ($('modal').open) return false
  }
  stopTour()
  if (page === 'welcome') window.scrollTo(0, 0)
  else go('welcome')
  return false
}
function go(x) {
  closeBox()
  if (['modes', 'welcome'].includes(x)) {
    env = ''
    s = null
    scope = ''
    prev = null
    historyStack = []
  }
  page = x
  history.pushState(state(), '')
  render()
  window.scrollTo(0, 0)
}
if (!remote) history.replaceState(state(), '')
window.onpopstate = (e) => {
  stopTour()
  closeBox()
  let d = e.state || {}
  env = d.env || ''
  kind = d.kind
  tab = d.tab || 0
  scope = d.scope
  s = db.list[scope]
  chatRole = 0
  filter = ''
  historyStack = []
  prev = null
  if (s) resume()
  page = d.page === 'space' && !s ? 'choose' : d.page === 'join' ? 'welcome' : d.page || 'welcome'
  render()
}
function titlebar(back) {
  if (!back)
    return `<header class=toolbar>${brand()}<div class=row>${mode}${btn(back ? 'Back' : 'Sign up', back ? `go('${back}')` : 'accountPreview(true)', back ? 'plain' : 'soft')}</div></header>`
  return `<header class="toolbar inside">${brand()}<div class=row>${badge()}${btn('Back', "go('" + back + "')", 'plain')}${env ? userButton() : mode}</div></header>`
}
function accountPreview(register = false) {
  box(
    register ? 'Create account' : 'Log in',
    `<div class=center>${av(7, 100)}<p>Preview only. Sign-in isn’t connected.</p></div><button class=full disabled>Continue with Google</button>${register ? '<label>Name<input disabled placeholder="Emily Miller"></label>' : ''}<label>Email<input disabled placeholder="emily@example.com"></label><label>Password<input disabled placeholder="••••••••"></label>${btn('Preview personal account', "enterMode('personal')", 'soft full') + btn('Explore as guest', "go('modes')", 'primary full') + btn(register ? 'Preview login' : 'Preview sign up', `accountPreview(${!register})`, 'plain full')}`
  )
}
function tile(i, name, desc, link, fn, j, p) {
  return btn(
    `<div class=art>${p ? picture(p, 140) : av(i, 140)}${j === undefined ? '' : av(j, 120)}</div><div class=copy><strong>${name}</strong><p>${desc}</p><b>${link}</b></div>`,
    fn,
    'tile'
  )
}
function pick(k) {
  kind = k
  go('pick')
}
const presets = ['Cooper', 'Bella', 'Rio', 'Mochi', 'Spike', 'Sheldon'],
  types = [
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
  ],
  breeds = [
    'Golden Retriever',
    'Domestic shorthair',
    'African Grey',
    'Holland Lop',
    'Bearded Dragon',
    'Russian tortoise',
  ]
const people = ['Emily Miller', 'James Miller', 'Olivia Miller'],
  team = ['Sarah Mitchell', 'James Davis', 'Olivia Brooks', 'Daniel Clark', 'Jessica Reed']
const photos = {
  cooper: 'https://unsplash.com/photos/a-close-up-of-a-dog-looking-at-the-camera-Fl5EtN4Z-i8',
  bella: 'https://unsplash.com/photos/white-cat-with-yellow-eyes-PHRanJd3BBE',
  mochi: 'https://unsplash.com/photos/a-white-rabbit-is-sitting-in-the-grass-p1dxTbriG6I',
  max: 'https://unsplash.com/fr/photos/un-chien-brun-avec-un-fond-noir-Ni_z8l2ACWI',
  scout: 'https://unsplash.com/photos/a-dog-looking-at-the-camera-ycwymr_AKJw',
}
const uploads = new Map()
function media(p) {
  return uploads.get(p?.photo) || (p?.sample && !p.nophoto ? p.sample + '.png' : '')
}
function picture(p, w) {
  let url = media(p)
  return url
    ? '<img class="portrait' +
        backdrop(p) +
        '" src="' +
        esc(url) +
        '" width="' +
        w +
        '" height="' +
        w +
        '" alt="">'
    : character(p, w)
}
// The colour a person chose to show behind the picture. Without a choice, nothing changes.
const backdrops = ['None', 'Yellow', 'Blue', 'Pink', 'Green', 'Purple', 'Peach']
function backdrop(p) {
  return backdrops[p.bg] && p.bg ? ' backdrop bg' + p.bg : ''
}
function character(p, w) {
  const art = Crew.art(p.i, w, p.tint || 0),
    tone = backdrop(p)
  return tone ? art.replace('class="friend"', 'class="friend' + tone + '"') : art
}
function backdropPicker(p) {
  return (
    '<fieldset class=backdrops><legend>Picture background</legend>' +
    backdrops
      .map(
        (name, i) =>
          `<label title="${name}"><input type=radio name=bg value=${i} aria-label="${name}" onchange="petPreview()" ${i === (p.bg || 0) ? 'checked' : ''}><span class="${i ? 'bg' + i : ''}">${i ? '' : name}</span></label>`
      )
      .join('') +
    '</fieldset>'
  )
}
function seedPhotos() {
  for (let p of s.pets) {
    let key = p.name.toLowerCase()
    if (Object.hasOwn(photos, key) && (!s.centre || ['max', 'scout'].includes(key))) p.sample = key
  }
}
function chooseFile(input) {
  let file = input.files[0]
  if (!file) return ''
  if (file.size > 8 * 1024 * 1024 || !input.accept.split(',').includes(file.type)) {
    input.value = ''
    input.nextElementSibling.textContent = 'Choose a supported file up to 8 MB.'
    return ''
  }
  let key = crypto.randomUUID()
  uploads.set(key, URL.createObjectURL(file))
  input.nextElementSibling.textContent = file.name
  return key
}
function fileField(photo = false) {
  return (
    '<label>' +
    (photo ? 'Photo · optional' : 'Add document') +
    '<input type=file accept="image/jpeg,image/png,image/webp' +
    (photo ? '' : ',application/pdf') +
    '" onchange="' +
    (photo ? 'previewPhoto(this)' : 'draftDocument(this)') +
    '"><small>' +
    (photo ? 'JPG, PNG or WebP' : 'PDF, JPG, PNG or WebP') +
    ' · 8 MB max</small></label>'
  )
}
let draftPhoto = '',
  draftDoc
function previewPhoto(el) {
  let key = chooseFile(el)
  if (key) {
    draftPhoto = key
    petPreview()
  }
}
function draftDocument(el) {
  let key = chooseFile(el)
  draftDoc = key ? { key, name: el.files[0].name } : null
}
function documents(i) {
  let p = s.pets[i],
    entries = (p.docs || []).filter((d) => uploads.has(d.key))
  let links = entries
    .map(
      (d) =>
        '<a class=record href="' +
        uploads.get(d.key) +
        '" download="' +
        esc(d.name) +
        '">Download ' +
        esc(d.name) +
        '</a>'
    )
    .join('')
  if (p.sample)
    links =
      '<a class=record target=_blank rel=noopener href="' +
      p.sample +
      '.pdf">Open sample care record · PDF</a><a class=record href="' +
      p.sample +
      '.pdf" download>Download sample PDF</a>' +
      links
  return (
    '<h3>Documents</h3>' +
    links +
    (limited() ? '' : btn('+ Add document', 'attach(' + i + ')', 'soft')) +
    '<small>Guest uploads disappear on refresh. Sample records are fictional.</small>'
  )
}
function attach(i) {
  draftDoc = null
  form(
    'Add document',
    '<p>' +
      esc(s.pets[i].name) +
      ' · Attachment only. Clears on refresh.</p>' +
      fileField().replace('type=file', 'type=file required') +
      (s.demo ? btn('Use a sample PDF', 'sampleDocument(' + i + ',this)', 'soft full') : ''),
    () => {
      if (!draftDoc) return attach(i)
      update(() => {
        ;(s.pets[i].docs ??= []).push(draftDoc)
      })
      profile(i)
      toast('Document attached')
    },
    'Attach document'
  )
}
async function sampleDocument(i, button) {
  let pet = s.pets[i],
    key = pet.sample || 'sample'
  button.disabled = true
  try {
    let response = await fetch(key + '.pdf')
    if (!response.ok) throw Error()
    let file = new File([await response.blob()], key + '.pdf', { type: 'application/pdf' })
    if (!button.isConnected || pet !== s.pets[i]) return
    let data = new DataTransfer()
    data.items.add(file)
    let input = $('editor').querySelector('input[type=file]')
    input.files = data.files
    draftDocument(input)
  } catch {
    button.textContent = 'Choose a local PDF instead'
  }
}
function model(name, centre, demo = false) {
  return {
    name,
    centre,
    demo,
    pets: [],
    routines: [],
    members: demo ? (centre ? team : people).slice() : ['You'],
    tasks: [],
    messages: [],
    med: [],
    asks: [],
  }
}
function animal(
  i,
  name = presets[i],
  type = types[i],
  breed = breeds[i],
  age = '',
  reason = '',
  days = 0,
  sex = 'Unknown'
) {
  return { i, name, type, breed, age, reason, days, sex }
}
function msg(by, text, time = '') {
  s.messages.push({
    by,
    text,
    time:
      time ||
      remote?.time() ||
      new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
  })
  return s.messages.length - 1
}
function task(pet, label, time, owner, done = false, source = -1) {
  return { pet, label, time, owner, done, source }
}
function family(variant) {
  let a = variant === 1 ? [1, 1, 1] : variant === 0 ? [0] : [0, 1, 2, 3, 4, 5]
  s = model('The Miller Family', false, true)
  s.pets = a.map((v, i) =>
    animal(
      v,
      variant === 1 ? ['Bella', 'Oliver', 'Luna'][i] : presets[v],
      types[v],
      variant === 1 ? ['Domestic shorthair', 'Tabby', 'Ragdoll'][i] : breeds[v],
      ['3 years', '2 years', '5 years', '1 year', '4 years', '8 years'][i]
    )
  )
  let x = s.pets[0].name
  msg(people[0], 'I’ll handle breakfast.', '7:00 AM')
  msg(people[0], 'I got called away. Can someone take over?', '7:07 AM')
  msg(people[1], `I fed ${x} at 7:15.${variant === 1 ? '' : ' The blue harness is by the door.'}`, '7:15 AM')
  s.tasks = [
    task(0, 'Breakfast', '07:15', 1, true, 2),
    task(0, variant === 1 ? 'Playtime' : 'Morning walk', '08:30', 0),
    task(0, 'Dinner', '18:00', 1),
  ]
  s.pets.forEach((p) => (p.sex = ['Bella', 'Luna'].includes(p.name) ? 'Female' : 'Unknown'))
  if (!variant || variant === 2) s.pets[0].notes = 'The blue harness is by the door.'
  s.pets
    .slice(1)
    .forEach((p, i) =>
      s.tasks.push(
        task(
          i + 1,
          variant === 1
            ? ['Fresh water', 'Playtime'][i]
            : ['Fresh water', 'Enrichment', 'Clean enclosure', 'Check lighting', 'Inspect habitat'][i],
          '10:00',
          2
        )
      )
    )
  s.pets.forEach((p, i) => (p.tint = variant === 1 ? i : 0))
  seedFamily(variant)
  seedPhotos()
}
function shelter() {
  s = model('Willow Creek Animal Rescue', true, true)
  let names =
    'Max Cooper Buddy Scout Rocky Bear Duke Tucker Charlie Rosie Finn Bailey Bella Oliver Luna Mia Lucy Leo Lily Teddy Mochi Hazel Clover Daisy Poppy Pepper Rio Sunny Blue Sage'.split(
      ' '
    )
  s.pets = names.map((n, i) => {
    let v = i < 12 ? 0 : i < 20 ? 1 : i < 26 ? 3 : 2
    return animal(
      v,
      n,
      types[v],
      presets.includes(n) ? breeds[v] : 'Unknown',
      '',
      ['Found stray', 'Owner surrender', 'Transfer'][i % 3],
      7 + i * 3,
      ['Male', 'Female', 'Unknown'][i % 3]
    )
  })
  msg(team[1], 'Fed all the dogs in Block A except Max.', '7:10 AM')
  msg(team[2], 'I’ll feed Max.', '7:11 AM')
  msg(team[2], 'I couldn’t get to Max after all.', '7:13 AM')
  msg(team[3], 'Cleaned the rabbit enclosure and replaced the birds’ water.', '7:14 AM')
  msg(team[0], 'Starting breakfast for all dogs.', '7:15 AM')
  s.tasks = names.slice(0, 12).map((x, i) => task(i, 'Breakfast', '07:15', i ? 1 : 0, !!i, i ? 0 : -1))
  s.tasks.push(
    task(20, 'Clean rabbit enclosure', '07:14', 3, true, 3),
    task(26, 'Aviary water', '07:14', 3, true, 3)
  )
  for (let p of s.pets)
    if (['Bella', 'Luna', 'Mia', 'Lily', 'Rosie', 'Lucy', 'Daisy', 'Hazel'].includes(p.name)) p.sex = 'Female'
  s.pets[12].notes = 'Leave the carrier open before travel.'
  const clinic = 'Willow Creek demo clinic'
  function record(name, category, title, days, follow = '') {
    const pet = s.pets.find((p) => p.name === name)
    pet.health = [{ category, title, date: localDay(days), clinic, by: clinic, details: '', follow }]
  }
  record('Bella', 'Allergy', 'Penicillin allergy', -3)
  record('Max', 'Condition', 'Sensitive stomach', -2)
  record('Mochi', 'Veterinary visit', 'Routine check', -1, localDay(5))
  s.pets
    .slice(12)
    .forEach((p, i) =>
      s.tasks.push(task(i + 12, 'Breakfast', i < 8 ? '08:00' : i < 14 ? '08:30' : '09:00', 2))
    )
  s.tasks.filter((t) => s.pets[t.pet].i === 0).forEach((t) => (t.blockA = true))
  s.block = 0
  s.pets.forEach((p, i) => (p.tint = i % 5))
  seedShelter()
  seedPhotos()
}

function nav(n) {
  tab = n
  filter = ''
  planDay = 0
  planBy = {}
  petFind = petSort = teamFind = teamShow = chatFind = chatShow = ''
  chatOpen = false
  chatMore = PAGE
  go('space')
}
function sitter() {
  if (remote) return remote.open('sitter')
  let a = model('Cooper’s care circle', false, true)
  a.pets = [{ ...animal(0), sample: 'cooper', notes: 'The blue harness is by the door.' }]
  a.members = ['Jessica Wilson']
  a.messages = [
    { by: people[1], text: 'I fed Cooper at 7:15. The blue harness is by the door.', time: '7:15 AM' },
  ]
  a.tasks = [task(0, 'Breakfast', '07:15', 0, true, 0), task(0, 'Evening walk', '18:00', 0)]
  a.sitter = true
  a.routines = [
    { pet: 0, kind: 'meal', label: 'Breakfast', time: '07:15', owner: 0, detail: seedFood[0] },
    { pet: 0, kind: 'walk', label: 'Evening walk', time: '18:00', owner: 0 },
  ]
  db.list.sitter ??= a
  start('sitter')
}
function portraitWithAvatar(p) {
  return media(p)
    ? '<div class=portraitPair>' + picture(p, 124) + character(p, 78) + '</div>'
    : picture(p, 144)
}
function screens() {
  if (page === 'welcome')
    return (
      titlebar('') +
      `<main class=hero><article><span class=pill>Family & shelter care</span><h1>Welcome to<br>FaunaRelay</h1><p>Keep meals, walks and care updates in one place. Kiko helps everyone see what’s done and what’s next.</p><div class=actions>${btn('Log in', 'accountPreview()', 'primary') + btn('Explore as guest', `go('modes')`, 'primary')}</div><small>No account needed to try the demo.</small></article><img src="welcome.webp" alt="Kiko greeting Cooper and Bella in a sunny living room"></main>`
    )
  if (page === 'join') return joinScreen()
  if (page !== 'space') return hub()

  return workspace()
}
const drafts = new Map()
let noteScope = ''
function render() {
  if (remote?.defer(render)) return
  // A message that is typed but not sent stays when you visit another screen.
  const typed = noteScope && document.querySelector('#app input[name=note]')
  if (typed) drafts.set(noteScope, typed.value)
  $('app').innerHTML = screens()
  const next = page === 'space' && document.querySelector('#app input[name=note]')
  noteScope = next ? scope : ''
  if (noteScope) next.value = drafts.get(scope) || ''
  const search = page === 'space' && document.querySelector('#app input[type=search]')
  if (search && search.value) searchAgain(search)
  let f = $('feed')
  if (f) f.scrollTop = f.scrollHeight
}
// A new list is drawn without the search, so it is applied again.
const searchAgain = (search) => search.dispatchEvent(new Event('input'))
// Update only what changed, so typed text, focus and scroll position survive.
function refresh() {
  const app = $('app'),
    feed = $('feed'),
    search = document.querySelector('#app input[type=search]')
  const stick = !feed || feed.scrollHeight - feed.scrollTop - feed.clientHeight < 60
  const next = document.createElement('div')
  next.innerHTML = screens()
  const note = document.querySelector('#app input[name=note]'),
    typing = note && document.activeElement === note,
    cursor = note?.selectionStart
  patch(app, next)
  // Whatever else changes on the page, a half-typed message is never lost.
  const box = document.querySelector('#app input[name=note]')
  if (note && box && box !== note) {
    box.value = note.value
    if (typing) {
      box.focus()
      box.setSelectionRange(cursor, cursor)
    }
  }
  const role = document.querySelector('#app select[name=role]')
  if (role && document.activeElement !== role) role.value = String(chatRole)
  if (search?.isConnected && search.value) searchAgain(search)
  if ($('feed') && stick) $('feed').scrollTop = $('feed').scrollHeight
}
// Illustrations get new colour IDs on every render. Ignore those.
function sameView(a, b) {
  const plain = (n) => n.outerHTML.replace(/\bfr\d+_/g, 'fr_').replace(/--delay:[^s]*s/g, '')
  return a.isEqualNode(b) || (a.nodeType === 1 && b.nodeType === 1 && plain(a) === plain(b))
}
function patch(now, next) {
  const a = [...now.childNodes],
    b = [...next.childNodes]
  b.forEach((want, i) => {
    const have = a[i]
    if (!have) return now.append(want)
    if (sameView(have, want)) return
    if (have.nodeType !== 1 || have.nodeName !== want.nodeName || have.classList.contains('friend'))
      return have.replaceWith(want)
    for (const { name } of [...have.attributes])
      if (!want.hasAttribute(name) && name !== 'open' && name !== 'hidden') have.removeAttribute(name)
    for (const { name, value } of [...want.attributes])
      if (have.getAttribute(name) !== value) have.setAttribute(name, value)
    patch(have, want)
  })
  a.slice(b.length).forEach((n) => n.remove())
}
let historyStack = []
const histories = new Map()
function resume() {
  s.asks ??= []
  if (!s.checkedReviews) {
    if (s.demo)
      for (let p of s.pets) {
        if (s.centre && ['bella', 'cooper', 'mochi'].includes(p.sample)) delete p.sample
        if (p.sample === 'bella' && p.breed === 'Persian') p.breed = 'Domestic shorthair'
      }
    for (let r of s.repeats || [])
      if (s.messages[r.id]?.text.startsWith('Possible repeat meal')) s.messages[r.id].by = 'Kiko'
    for (let r of s.med)
      if (r.outcome) {
        const original = s.messages[r.id],
          ids = s.pets.flatMap((p, i) => (mentions(original.text, p.name) ? [i] : []))
        if (ids.length === 1 && ids[0] !== r.pet) {
          r.pet = ids[0]
          r.outcome = null
          r.confirmation = null
        }
      }
    s.checkedReviews = true
  }
  if (!histories.has(scope)) histories.set(scope, [])
  historyStack = histories.get(scope)
  prev = !!historyStack.length
  chatRole = s.members[s.speaker] && !s.inactive?.[s.speaker] ? s.speaker : 0
  if (s.sitter && s.members.length === 1) {
    s.members.push(people[1])
    s.tasks[0].owner = 1
  }
  s.roles ??= s.members.map(
    (n, i) =>
      n.split(' · ')[1] ||
      (s.sitter
        ? i
          ? 'Owner'
          : 'Sitter'
        : s.centre
          ? ['Shift lead', 'Animal care', 'Feeding', 'Enclosures', 'Intake'][i] || 'Caregiver'
          : i
            ? 'Family member'
            : 'Owner')
  )
  s.members = s.members.map((n) => n.split(' · ')[0])
  s.responsibilities ??= []
  s.inactive ??= {}
}
function describeChange(old) {
  if (old.pets.length < s.pets.length) return 'added ' + s.pets.at(-1).name
  let p = s.pets.findIndex((a, i) => JSON.stringify(a) !== JSON.stringify(old.pets[i]))
  if (p >= 0) return 'profile change for ' + s.pets[p].name
  if (old.med.length !== s.med.length) return 'medication message'
  if (JSON.stringify(old.med) !== JSON.stringify(s.med)) return 'medication review'
  if (old.block !== s.block) return 'Block A update'
  let r = (s.routines || []).find((a, i) => JSON.stringify(a) !== JSON.stringify(old.routines?.[i]))
  if (r) return 'care card for ' + s.pets[r.pet].name
  let t = s.tasks.find((a, i) => JSON.stringify(a) !== JSON.stringify(old.tasks[i]))
  if (t) return t.label + ' for ' + s.pets[t.pet].name
  if (old.messages.length !== s.messages.length) return 'chat update'
  if (JSON.stringify(old.kinds) !== JSON.stringify(s.kinds)) return 'access change'
  return 'caregiver update'
}
function update(fn) {
  if (remote) return remote.change(fn)
  const old = structuredClone({ ...s, asks: [] })
  fn()
  historyStack.push({ old, label: describeChange(old) })
  if (historyStack.length > 25) historyStack.shift()
  prev = true
  save()
  closeBox()
  render()
}
function undo() {
  if (remote) return remote.undoOrReset('undo')
  if (!historyStack.length) return
  let { old, label } = historyStack.pop()
  old.speaker = chatRole
  old.asks = []
  db.list[scope] = s = old
  resume()
  save()
  closeBox()
  render()
  toast('Undone · ' + label)
}
function currentPets() {
  return s.pets.filter((p) => !p.archived)
}
function isToday(t) {
  return !remote || !t?.day || t.day === remote.today()
}
function visibleTask(t) {
  return isToday(t) && !t.cancelled && (t.done || !s.pets[t.pet].archived)
}
function blockTasks() {
  return s.tasks.filter((t) => t.blockA && isToday(t))
}
function activeTasks() {
  return s.tasks.filter(visibleTask)
}
function archivePet(i) {
  let p = s.pets[i]
  if (!p.archived && openAlerts(i)) return toast('Review open care alerts before archiving.')
  box(
    (p.archived ? 'Restore ' : 'Archive ') + esc(p.name) + '?',
    '<p>History stays available. Pending tasks pause while archived and resume on restore.</p>' +
      btn('Back', 'profile(' + i + ')') +
      btn(p.archived ? 'Restore' : 'Archive', 'toggleArchive(' + i + ')', 'soft')
  )
}
function toggleArchive(i) {
  let p = s.pets[i]
  update(() => {
    p.archived = !p.archived
    filter = ''
  })
  toast(p.archived ? 'Profile archived' : 'Profile restored')
}

function rejectInput(input, why) {
  input.setCustomValidity(why)
  input.oninput = () => input.setCustomValidity('')
  // The heading stays on top while the form scrolls, so the field is kept clear of it.
  input.scrollIntoView?.({ block: 'center' })
  input.reportValidity()
}
function field(title, key, value = '', required = true, type = 'text') {
  return `<label>${title}${required ? ' *' : ''}<input type="${type}" name="${key}" value="${esc(value)}" maxlength=120 ${required ? 'required' : ''}></label>`
}
function select(title, key, opts, index = 0) {
  return `<label>${title}<select name="${key}">${opts.map((x, i) => `<option value="${i}" ${index === i ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`
}
function form(title, body, submit, label = 'Save') {
  box(title, `<form id=editor>${body}<button class="primary full">${label}</button></form>`)
  $('editor').addEventListener('input', (e) => (e.currentTarget.dirty = true))
  // The browser points at the first empty field. The heading must not cover it.
  $('editor').addEventListener(
    'invalid',
    (e) => {
      if (e.currentTarget.querySelector(':invalid:not(fieldset)') === e.target)
        e.target.scrollIntoView?.({ block: 'center' })
    },
    true
  )
  $('editor').onsubmit = (e) => {
    e.preventDefault()
    if (e.target.busy || Object.keys(e.target.conflicts || {}).length) return
    let d = Object.fromEntries(new FormData(e.target))
    for (let input of e.target.querySelectorAll('input[required]:not([type=file])'))
      if (!input.value.trim()) {
        return rejectInput(input, 'Enter a value.')
      }
    if ('duty' in d && (/^kiko$/i.test(d.name.trim()) || d.name.includes(' · ')))
      return rejectInput(e.target.elements.name, 'Use a caregiver name without separators.')
    if (
      'duty' in d &&
      s.members.some(
        (n, i) =>
          i !== e.target.memberIndex &&
          !s.inactive[i] &&
          n.trim().toLowerCase() === d.name.trim().toLowerCase()
      )
    )
      return rejectInput(e.target.elements.name, 'Use a distinct caregiver name.')
    if (d.type === '') {
      let el = $('speciesCards').previousElementSibling.querySelector('input')
      el.focus()
      return rejectInput(el, 'Choose an animal type below.')
    }
    let issue = validateEntry(d)
    if (issue) return rejectInput(e.target.elements[issue[0]], issue[1])
    if (d.name && (d.age !== undefined || d.notes !== undefined)) {
      d.name = d.name.trim()
      let err = s.pets.some((p, i) => i !== editing && p.name.toLowerCase() === d.name.toLowerCase())
        ? 'Name already used. Add a unique ID.'
        : /[-−] *\d/.test(d.age)
          ? 'Age cannot be negative.'
          : ''
      if (err) {
        let el = e.target.elements[err.startsWith('Age') ? 'age' : 'name']
        el.setCustomValidity(err)
        el.oninput = () => el.setCustomValidity('')
        el.reportValidity()
        return
      }
    }
    if (!remote) closeBox()
    submit(d)
  }
}
function count() {
  return activeTasks().filter((t) => t.done).length
}
function stat(label, value) {
  if (value === 1 && label.endsWith('s')) label = label.slice(0, -1)
  return `<div class=stat><b>${value}</b><small>${label}</small></div>`
}
function alerts() {
  return (
    (s.block === 0 || s.block === 1 || s.block === 3 ? 1 : 0) +
    s.med.filter(medOpen).length +
    (s.repeats || []).filter((r) => !r.closed).length +
    (s.concerns || []).length +
    lateCleaning().length +
    s.pets.filter((p) => Records.stayEnded(p, localDay())).length +
    passedDates().length
  )
}
function workspace() {
  let tabs = ['Home', s.centre ? 'Animals' : 'Pets', 'Planner', 'Chat', s.centre ? 'Team' : 'Household'],
    names = ['Home', 'Pets', 'Planner', 'Chat', 'Team']
  return `<div class=shell><aside>${brand()}${btn(icon('switch') + 'Switch workspace', `go('choose')`, 'soft')}<nav>${tabs.map((t, i) => btn(icon(names[i]) + t, `nav(${i})`, tab === i ? 'active' : '')).join('')}</nav><div class=bottom><p class=sub>${namesByMode[env]} · Kept for 7 days</p>${btn('Settings', 'settings()', 'soft full')}</div></aside><main class=content><div class="loginRow mobileLogin">${brand()}</div><div class="spread top"><div class=row>${btn(icon('switch'), "go('choose')", 'plain mobile', 'Switch workspace')}<div class=spaceName>${badge()}<strong>${esc(s.name)}</strong></div></div><div class=row>${btn(av(6, 36) + '<span class=kikoLabel>Ask Kiko</span>', 'kiko()', 'plain', 'Ask Kiko') + btn(icon('bell') + (alerts() || ''), 'notifications()', 'plain', 'Alerts') + userButton()}</div></div>${[home, animals, planner, chat, members][tab]()}</main></div>`
}

function resetAsk() {
  box(
    'Clear changes?',
    `<p>${s.team?.shared ? (s.demo ? 'Everyone who joined will see the reset.' : 'This closes the workspace for everyone who joined.') : 'Only this workspace will change.'}</p>${btn('Confirm reset', remote ? "Relay.undoOrReset('reset')" : "histories.delete(scope);delete db.list[scope];save();if(scope==='sitter')sitter();else if(s.demo)start(scope);else go('choose')", 'primary full')}`
  )
}
function notifications() {
  box('Alerts', '<div class=center>' + av(8, 82) + '</div>' + (warnings() || '<p>No alerts.</p>'))
}

function warnings() {
  let b = s.block
  return (
    concernWarnings() +
    ([0, 1, 3].includes(b)
      ? `<div class=notice><h3>${b === 1 ? 'Only Max or all of Block A?' : b === 3 ? 'Check 11 possible repeat meals' : '11 dogs already had breakfast'}</h3><p>${b === 0 ? 'Max is the only dog without a breakfast record. Check with Sarah.' : b === 1 ? 'Sarah wrote “Just fed Max. All done.” Confirm before updating the count.' : 'Sarah reported feeding the entire block. Follow up with the shift lead.'}</p>${s.team && !s.team.owner ? btn('Message ' + esc(s.members[0].split(' ')[0]), 'mention(0)') : b === 0 ? btn('Ask Sarah', 'clarify()') : b === 1 ? btn('Only Max', 'resolveFeed(false)') + ' ' + btn('All of Block A', 'resolveFeed(true)') : btn('View source', 'sources()')}</div>`
      : '') +
    s.med
      .map((m, i) =>
        !medOpen(m)
          ? ''
          : `<div class=notice><h3>${m.outcome ? 'Dose missed' : 'Medication unconfirmed'}</h3><p>${esc(s.messages[m.outcome ? m.confirmation : m.id].text)}</p>${btn('Review message', `reviewMed(${i})`)}</div>`
      )
      .join('') +
    repeatWarnings() +
    cleaningWarnings() +
    stayWarnings() +
    passedWarnings()
  )
}
function home() {
  let a = currentPets(),
    n = activeTasks().length,
    due = dueNotice(0),
    alert = warnings() + lateNotice(activeTasks())
  const today =
    '<section><div class=spread><h2>' +
    (s.sitter ? 'Today’s care' : 'Coming up today') +
    '</h2>' +
    (limited() ? '' : btn('+ Task', 'newTask()', 'plain')) +
    `</div><progress max="${n || 1}" value="${count()}" aria-label="Tasks logged today"></progress>` +
    tasks('home') +
    btn('Open planner', 'nav(2)', 'soft full') +
    '</section>'
  const attention = s.sitter
    ? warnings()
    : '<section class=attention><h2>Needs attention</h2>' +
      (alert || '<p>No open alerts, and nothing planned is waiting to be logged.</p>') +
      (due ? '<h3>Vaccines and follow-ups</h3>' + due : '') +
      '</section>'
  return `<div class=spread><h1>${s.centre ? 'Centre overview' : s.sitter ? 'Sitter visit' : s.demo ? 'Hello, ' + esc(s.members[chatRole].split(' ')[0]) : 'Your pet room'}</h1><div class=row>${btn(s.centre ? 'Shift handover' : 'Sitter brief', 'brief()', 'soft briefBtn') + btn('Take a tour', 'startTour()', 'plain')}</div></div><div class=stats>${stat(s.centre ? 'Animals' : 'Pets', a.length) + stat('Caregivers', activeMembers().length) + stat('Tasks done', count() + '/' + n) + stat('Alerts', alerts())}</div><div class="columns homeColumns"><div>${(a.length ? attention : '') + (s.sitter ? '' : kikoSays('Kiko’s daily brief', dailyBrief())) + (a.length ? today : '')}</div><div>${yard(s.centre ? (+s.kind === 2 ? 'wild' : 'centre') : 'home', a, true)}${!a.length && !limited() ? btn(s.centre ? 'Add your first animal' : 'Add your first pet', 'chooseAnimal()', 'primary full') : ''}<div class=tools>${btn('View ' + (s.centre ? 'animals' : 'pets'), 'nav(1)') + (!limited() && a.length ? btn('+ Add ' + (s.centre ? 'animal' : 'pet'), 'chooseAnimal()') : '') + btn('Open chat', 'nav(3)')}</div>${a.length && !s.sitter ? (s.centre ? population() : petList()) : ''}<section><div class=spread><h2>Latest updates</h2>${btn('Reply', 'nav(3)', 'plain')}</div>${ordered().slice(-2).map(bubble).join('') || '<p>No updates yet.</p>'}</section></div></div>`
}
// Each pet with today's progress. Large families see the ones that need attention first.
function petList() {
  const list = byStatus(s.pets.map((p, i) => i).filter((i) => !s.pets[i].archived))
  return `<section><h2>Your pets</h2>${list
    .slice(0, 6)
    .map((i) => {
      const c = careStatus(i)
      return `<div class="item petLine">${picture(s.pets[i], 44)}<div class=grow><b>${esc(s.pets[i].name)}</b><small>${careCount(c)}</small>${statusChip(c)}</div>${btn('View', `profile(${i})`, 'plain', 'View ' + esc(s.pets[i].name))}</div>`
    })
    .join('')}${list.length > 6 ? btn('View all ' + list.length, 'nav(1)', 'soft full') : ''}</section>`
}
function groupProgress(g) {
  const list = activeTasks().filter((t) => s.pets[t.pet].type === g)
  return list.length
    ? list.filter((t) => t.done).length + ' of ' + list.length + ' tasks logged'
    : 'Nothing planned today'
}
function population() {
  let groups = Array.from(new Set(currentPets().map((p) => p.type)))
  return `<section><h2>Animal population</h2>${groups.map((g) => `<div class=item><div class=grow><b>${esc(g)} · ${currentPets().filter((p) => p.type === g).length}</b><small>${groupProgress(g)}</small></div>${btn('View', `nav(1);setFilter(${s.pets.findIndex((p) => p.type === g)})`, 'soft')}</div>`).join('') || '<p>Add an arrival to start the registry.</p>'}${s.block != null ? `<h3>Block A · Breakfast</h3><p>${blockTasks().filter((t) => t.done).length} of 12 dogs fed</p>` : ''}</section>`
}
function setFilter(i) {
  filter = s.pets[i].type
  render()
}
function registryCount(n) {
  return n + ' ' + (s.centre ? 'animal' : 'pet') + (n === 1 ? '' : 's')
}
function detailsFor(p) {
  return [p.type, p.breed === p.type ? '' : p.breed, p.sex, p.age]
    .filter((v) => v && v.trim() && !/^unknown$/i.test(v.trim()))
    .join(' · ')
}
function cardName(p, i) {
  return esc(p.name) + '<small class=profileId>FR-' + String(i + 1).padStart(4, '0') + '</small>'
}
function stay(p) {
  return (
    (p.reason || 'New arrival') + ' · ' + Records.count(Records.stayDays(p, localDay()), 'day') + ' in care'
  )
}
// Shelters with many animals start with the compact list. Anyone can switch.
const asList = () => (petView || (s.centre && currentPets().length > 12 ? 'list' : 'grid')) === 'list'
function petRow(i) {
  const p = s.pets[i],
    c = careStatus(i)
  return btn(
    `${picture(p, 46)}<span class=petRowName><b>${esc(p.name)}</b><small>FR-${String(i + 1).padStart(4, '0')}${p.tag ? ' · ' + esc(p.tag) : ''}</small><small>${esc(detailsFor(p))}</small></span><span class=petRowStay>${s.centre ? `<small>${esc(Records.count(Records.stayDays(p, localDay()), 'day'))} in care</small>` : ''}${p.until ? `<small>Leaves ${esc(healthDate(p.until))}</small>` : ''}</span><span class=petRowCare><small>${careCount(c)}</small>${statusChip(c)}</span>`,
    `profile(${i})`,
    'petRow'
  )
}
function petCard(i) {
  const p = s.pets[i]
  if (p.archived)
    return tile(
      p.i,
      cardName(p, i),
      p.left ? esc(p.outcome + ' · ' + healthDate(p.left)) : 'Archived',
      'View profile',
      `profile(${i})`,
      undefined,
      p
    )
  if (asList()) return petRow(i)
  const c = careStatus(i)
  return tile(
    p.i,
    cardName(p, i),
    esc(detailsFor(p) + (p.tag ? ' · ' + p.tag : '') + (s.centre ? ' · ' + stay(p) : '')) +
      `<span class=tileCare>${c.total ? `<progress max=${c.total} value=${c.done} aria-hidden=true></progress><small>Today: ${careCount(c)}</small>` : ''}${statusChip(c)}</span>`,
    'View profile',
    `profile(${i})`,
    undefined,
    p
  )
}
const petSorts = () => [
  ['', 'Needs attention first'],
  ['name', 'Name, A to Z'],
  ['new', s.centre ? 'Newest arrival' : 'Newest profile'],
  ['old', s.centre ? 'Longest stay' : 'Oldest profile'],
  ...(s.centre ? [['leaving', 'Leaving soonest']] : []),
]
const sortField = () =>
  '<label class=sortBy>Sort by<select onchange="petSort=this.value;render()">' +
  petSorts()
    .map(
      ([k, label]) =>
        '<option value="' + k + '"' + (petSort === k ? ' selected' : '') + '>' + label + '</option>'
    )
    .join('') +
  '</select></label>'
function sortPets(list) {
  const p = (i) => s.pets[i],
    days = (i) => (s.centre ? Records.stayDays(p(i), localDay()) || 0 : -i)
  const by = {
    name: (a, b) => p(a).name.localeCompare(p(b).name, undefined, { numeric: true }),
    new: (a, b) => days(a) - days(b),
    old: (a, b) => days(b) - days(a),
    leaving: (a, b) => (p(a).until || '9').localeCompare(p(b).until || '9'),
  }[petSort]
  return by ? [...list].sort((a, b) => by(a, b) || a - b) : byStatus(list)
}
function animals() {
  const groups = Array.from(new Set(currentPets().map((p) => p.type))),
    word = s.centre ? 'animals' : 'pets',
    live = s.pets.map((p, i) => i).filter((i) => !s.pets[i].archived),
    urgent = live.filter(needsAttention),
    gone = s.pets.map((p, i) => i).filter((i) => s.pets[i].archived),
    leaving = live.filter((i) => {
      const left = s.pets[i].until ? Records.days(localDay(), s.pets[i].until) : -1
      return left >= 0 && left <= 7
    }).length
  const list =
    filter === ':archived'
      ? gone
      : sortPets(filter === ':attention' ? urgent : live.filter((i) => !filter || s.pets[i].type === filter))
  return `<div class=spread><h1>${s.centre ? 'Animal registry' : 'My pets'}</h1>${!limited() ? btn('+ Add profile', 'chooseAnimal()', 'primary') : ''}</div>${live.length ? `<div class=stats>${stat(s.centre ? 'In care' : 'Pets', live.length) + stat(urgent.length === 1 ? 'Needs attention' : 'Need attention', urgent.length) + (s.centre ? stat('Leaving this week', leaving) : '')}</div>` : ''}<div class=tools>${btn('All', "filter='';render()", filter ? '' : 'active') + (urgent.length || filter === ':attention' ? btn('Needs attention', "filter=':attention';render()", filter === ':attention' ? 'active' : '') : '') + groups.map((g) => btn(esc(g) + ' · ' + live.filter((i) => s.pets[i].type === g).length, `setFilter(${s.pets.findIndex((p) => p.type === g)})`, filter === g ? 'active' : '')).join('') + (gone.length ? btn(s.centre ? 'Left' : 'Archived', "filter=':archived';render()", filter === ':archived' ? 'active' : '') : '')}</div><input style="width:100%" type=search placeholder="Search by name, ID${s.centre ? ', tag' : ''} or species" aria-label="Search animals" value="${esc(petFind)}" oninput="findPets(this.value)"><div class="spread registryBar"><p id=matches>${registryCount(list.length)}</p>${live.length > 1 && filter !== ':archived' ? sortField() : ''}<div class="planViews viewSwitch" role=group aria-label="Layout">${[
    ['grid', 'Grid'],
    ['list', 'List'],
  ]
    .map(([k, label]) =>
      btn(label, `petView='${k}';render()`, asList() === (k === 'list') ? 'active' : '').replace(
        '<button',
        '<button aria-pressed=' + (asList() === (k === 'list'))
      )
    )
    .join(
      ''
    )}</div></div>${!live.length && filter !== ':archived' ? '<section><h2>No active ' + word + '</h2><p>' + (s.pets.length ? 'Choose ' + (s.centre ? 'Left' : 'Archived') + ' to view or restore a profile.' : 'Choose Add profile to get started.') + '</p></section>' : filter === ':attention' && !list.length ? '<section><p>Nothing needs attention now.</p></section>' : ''}<div class="deck ${asList() && filter !== ':archived' ? 'registry' : ''}" id=cards>${list.map(petCard).join('')}</div><p id=empty hidden>No matching profiles.</p>`
}
function findPets(q) {
  petFind = q
  let n = 0
  for (let x of $('cards').children) {
    x.hidden = !x.textContent.toLowerCase().includes(q.trim().toLowerCase())
    if (!x.hidden) n++
  }
  $('matches').textContent = registryCount(n)
  $('empty').hidden = n > 0
}
let editing = -1
function addPet(i = -1, mode = 'manual', draft = '') {
  if (limited()) return needsAccess()
  editing = i
  draftPhoto = ''
  draftDoc = null
  let p = s.pets[i] || { i: 9, sex: 'Unknown' },
    opts = types
  form(
    i < 0 ? 'Add profile' : 'Edit profile',
    intakeUI(mode) +
      `<div class=center id=preview>${picture(p, 108)}</div><details id=petPhoto><summary>Add a photo (optional)</summary>${fileField(true)}</details><button id=dropPhoto type=button class=soft onclick="removePetPhoto()" ${media(p) ? '' : 'hidden'}>Remove photo</button><small>Uploads clear on refresh.</small>${backdropPicker(p)}${typePicker(i < 0 ? -1 : p.i)}<input type=hidden name=type value="${i < 0 ? '' : p.i}"><div id=carePreview>${i < 0 ? '' : careGuide(p)}</div>` +
      field(
        'Name or intake ID' + (s.centre ? ' (optional)' : ''),
        'name',
        p.unnamed ? '' : p.name,
        !s.centre
      ) +
      (s.centre ? '<small id=nameHint></small>' : '') +
      field('Breed / species', 'breed', p.breed, false) +
      field('Age', 'age', p.age, false) +
      field('Color', 'color', p.color, false) +
      select('Sex', 'sex', ['Unknown', 'Female', 'Male'], ['Unknown', 'Female', 'Male'].indexOf(p.sex)) +
      (s.centre
        ? field('Admission reason', 'reason', p.reason, false) +
          field('Arrival date', 'arrived', p.arrived || localDay(), true, 'date') +
          field('Expected end date (optional)', 'until', p.until, false, 'date') +
          field('Cage or collar tag (optional)', 'tag', p.tag, false)
        : '') +
      (i < 0 ? careIntake() : '') +
      '<label>Care notes<textarea rows=4 name=notes>' +
      esc(p.notes) +
      '</textarea></label>' +
      '<details><summary>Attach a separate file</summary>' +
      fileField().replace('Add document', 'Save a file without filling fields') +
      '</details>',
    (d) => {
      let index = i < 0 ? s.pets.length : i,
        found = foundRecords(f),
        care = i < 0 ? collectCare(f) : { rows: [], vaccines: [] }
      if (care.error) return rejectInput(...care.error)
      update(() => {
        let v = +d.type,
          a = animal(
            v,
            d.name,
            opts[v],
            d.breed,
            d.age,
            d.reason,
            d.days === '' ? (p.days ?? 0) : Number(d.days ?? 0),
            ['Unknown', 'Female', 'Male'][+d.sex]
          )
        if (v === 9 && d.breed.trim()) a.type = d.breed.trim()
        a.uid = p.uid
        a.archived = p.archived
        for (const k of ['left', 'outcome', 'stays', 'skip', 'unnamed', 'base', 'number'])
          if (p[k] !== undefined) a[k] = p[k]
        if (s.centre) {
          a.arrived = d.arrived
          a.until = d.until
          a.tag = d.tag.trim()
        }
        a.name = d.name.trim()
        a.unnamed = (s.centre && !a.name) || undefined
        a.color = d.color
        if (a.unnamed) a.name = Records.describe(a)
        if (care.skip) a.skip = care.skip
        a.notes = d.notes
        a.color = d.color
        a.photo = draftPhoto || (!f.noPhoto ? p.photo : '')
        a.sample = p.i === v ? p.sample : ''
        a.nophoto = f.noPhoto || p.nophoto || undefined
        a.tint = p.tint
        a.bg = +d.bg || undefined
        a.health = [...(p.health || []), ...found, ...care.vaccines]
        a.docs = [...(p.docs || []), ...f.pdfs]
        if (draftDoc) a.docs.push(draftDoc)
        if (i === -1) {
          s.pets.push(a)
          for (const r of care.rows) (s.routines ??= []).push({ ...r, pet: index })
        } else s.pets[i] = a
        filter = ''
        if (!draft) tab = 1
      })
      if (typeof draft === 'string' && draft) settleDraft(draft)
      if (draft?.fields) draft.fields.saved = true
      profile(index)
      toast('Profile saved')
      requestAnimationFrame(() => Crew.greet(document.querySelector('dialog .dialogBody .friend')))
    },
    'Save profile'
  )
  let f = $('editor')
  f.conflicts = {}
  f.origins = {}
  f.pdfs = []
  f.found = []
  careSpecies()
  nameHint()
  if (s.centre) {
    f.elements.arrived.max = localDay()
    f.addEventListener('input', nameHint)
  }
  f.original = p
  f.elements.type.onchange = petPreview
  f.elements.name.addEventListener('input', () => Crew.greet(document.querySelector('#preview .friend')))
  f.addEventListener('input', (e) => {
    let k = e.target.name
    if (!k || !labels[k]) return
    f.origins[k] = 'Manual entry'
    if (f.conflicts[k] && e.target.value.trim()) {
      delete f.conflicts[k]
      drawChoices()
    }
  })
  drawChoices()
}
// Shows what an animal without a name will be called.
function nameHint() {
  const f = $('editor'),
    el = $('nameHint')
  if (!f || !el) return
  const e = f.elements,
    v = e.type.value
  if (e.name.value.trim() || v === '') {
    el.textContent = v === '' ? 'Leave it empty if the animal has no name.' : ''
    return
  }
  const a = {
    type: (+v === 9 && e.breed.value.trim()) || types[v],
    breed: e.breed.value,
    color: e.color.value,
    sex: genders[e.sex.value],
  }
  const base = Records.describe(a),
    same = s.pets.filter((p, i) => i !== editing && p.unnamed && p.base?.toLowerCase() === base.toLowerCase())
  const mine =
    editing >= 0 && s.pets[editing].unnamed && s.pets[editing].base?.toLowerCase() === base.toLowerCase()
      ? s.pets[editing].name
      : ''
  el.textContent =
    'No name? It will be called “' +
    (mine || base + (same.length ? ' ' + (Math.max(...same.map((p) => p.number || 1)) + 1) : '')) +
    '”.'
}
// Recorded history is independent of chat interpretation and preventive guidance.
const healthTypes = [
  'Veterinary visit',
  'Vaccination',
  'Allergy',
  'Condition',
  'Procedure',
  'Lab result',
  'Other',
]
function localDay(offset = 0) {
  if (remote) return Records.offsetDay(remote.today(), offset)
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, '0'),
    String(d.getDate()).padStart(2, '0'),
  ].join('-')
}
function healthDate(v) {
  return new Date(v + 'T12:00:00').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}
function addHealth(i, draft = '') {
  if (limited()) return needsAccess()
  const p = s.pets[i]
  if (!p || p.archived || limited()) return
  form(
    'Add medical record',
    '<p>' +
      esc(p.name) +
      ' · Use fictional details.</p>' +
      select('Record type', 'category', healthTypes) +
      visitField() +
      field('Date recorded', 'recorded', localDay(), true, 'date') +
      field('Record title', 'entry') +
      field('Clinic or source', 'clinic') +
      '<label>Details<textarea rows=3 maxlength=1500 name=details></textarea></label>' +
      field('Vet-provided follow-up date', 'follow', '', false, 'date') +
      '<small>Leave the follow-up blank unless it appears in the original record. Attach supporting files under Documents.</small>',
    (d) => {
      update(() => {
        ;(p.health ??= []).push({
          category: healthTypes[+d.category],
          title: d.entry.trim(),
          date: d.recorded,
          clinic: d.clinic.trim(),
          details: d.details.trim(),
          follow: d.follow,
          by: s.members[chatRole],
          ...(healthTypes[+d.category] === 'Veterinary visit' && +d.urgency
            ? { urgency: visitKinds[d.urgency - 1] }
            : {}),
        })
      })
      if (draft) settleDraft(draft)
      profile(i)
      toast('Medical record saved')
    },
    'Save medical record'
  )
  const f = $('editor').elements,
    kind = () => (f.urgency.closest('label').hidden = healthTypes[+f.category.value] !== 'Veterinary visit')
  f.category.addEventListener('change', kind)
  kind()
  f.recorded.max = localDay()
  f.follow.min = f.recorded.value
  f.recorded.onchange = () => (f.follow.min = f.recorded.value)
}
const visitField = (v = '') =>
  select('Type of visit', 'urgency', ['Not recorded', ...visitKinds], visitKinds.indexOf(v) + 1)
// The type is the only part of a saved record that can be corrected.
function visitType(i, uid) {
  if (limited()) return needsAccess()
  const r = s.pets[i].health.find((x) => x.uid === uid)
  if (!r) return
  form(
    'Type of visit',
    '<p>' + esc(r.title + ' · ' + healthDate(r.date)) + '</p>' + visitField(r.urgency),
    (d) => {
      update(() => {
        const now = s.pets[i].health.find((x) => x.uid === uid)
        if (+d.urgency) now.urgency = visitKinds[d.urgency - 1]
        else delete now.urgency
      })
      profile(i)
      toast('Visit type saved')
    }
  )
}
const followButton = (i, uid) =>
  limited() || s.pets[i].archived ? '' : btn('Follow-up done', 'followDone(' + i + ",'" + uid + "')", 'soft')
function followDone(i, uid) {
  if (limited()) return needsAccess()
  update(() => {
    const r = s.pets[i].health.find((x) => x.uid === uid)
    if (r) r.followed = localDay()
  })
  profile(i)
  toast('Follow-up marked as done')
}
// A follow-up date that has passed asks a person whether it happened.
const followNotice = (i) =>
  followUps(s.pets[i])
    .filter((x) => x.left < 0)
    .map(
      (x) =>
        '<div class=notice><h3>Follow-up date passed</h3><p>' +
        esc(x.title) +
        ' · ' +
        healthDate(x.next) +
        '. Check whether it is done.</p>' +
        followButton(i, x.uid) +
        '</div>'
    )
    .join('')
function profileAllergies(p) {
  return (p.health || [])
    .filter((r) => r.category === 'Allergy')
    .map((r) => '<div class=notice><strong>Allergy</strong> · ' + esc(r.title) + '</div>')
    .join('')
}
function historyPanel(i) {
  const p = s.pets[i],
    records = [...(p.health || [])].reverse().sort((a, b) => b.date.localeCompare(a.date))
  const reports = medHistory(i)
  const other = s.tasks.filter(
    (t) => t.pet === i && t.done && medication(t.label) && !s.med.some((r) => r.confirmation === t.source)
  )
  const entries = records
    .map(
      (r) =>
        '<details class=healthRow><summary><small>' +
        esc(r.category + (r.urgency ? ' · ' + r.urgency : '')) +
        ' · ' +
        healthDate(r.date) +
        '</small><span>' +
        esc(r.title) +
        '</span></summary><small>Source · ' +
        esc(r.clinic) +
        '<br>Entered by ' +
        esc(r.by) +
        '</small><p>' +
        esc(r.details) +
        '</p>' +
        (r.follow
          ? '<b>Follow-up · ' +
            healthDate(r.follow) +
            '</b>' +
            (r.followed ? '<small>Marked as done · ' + healthDate(r.followed) + '</small>' : '')
          : '') +
        (followUps(p).some((x) => x.uid && x.uid === r.uid) ? followButton(i, r.uid) : '') +
        (r.category === 'Veterinary visit' && r.uid && !limited() && !p.archived
          ? btn(
              r.urgency ? 'Change visit type' : 'Set visit type',
              'visitType(' + i + ",'" + r.uid + "')",
              'soft'
            )
          : '') +
        '</details>'
    )
    .join('')
  return (
    '<div class=medical><div class=spread><h3>Medical history</h3>' +
    (!limited() && !p.archived ? btn('+ Add record', 'addHealth(' + i + ')', 'soft') : '') +
    '</div>' +
    (entries || '<small>No clinical records entered yet.</small>') +
    (reports || other.length
      ? '<h4>Medication reports</h4>' + reports + other.map((t) => bubble(s.messages[t.source])).join('')
      : '') +
    '</div>'
  )
}
// The saved advice for a species: health checks, hygiene and where they come from.
function careRules(p) {
  const cdc = 'https://www.cdc.gov/healthy-pets/about/'
  const msd = 'https://www.msdvetmanual.com/'
  const clean = cdc + 'cleaning-and-disinfecting-pet-supplies.html'
  const basics = [
    'Ask a veterinarian familiar with this species about preventive care and what changes to track.',
    'Keep care equipment separate from food preparation. Wash hands after handling supplies.',
    clean,
  ]
  const reptile = [
    'Review habitat temperature, humidity and lighting with an exotic-animal veterinarian.',
    'Keep habitat equipment out of the kitchen. Wash hands after contact with the animal or its enclosure.',
    cdc + 'reptiles-and-amphibians.html',
  ]
  const wild = [
    'Follow the treating wildlife team’s medical plan. Report changes to the assigned specialist.',
    'Avoid direct contact. Only trained staff should clean the enclosure using the facility protocol.',
    cdc + 'wildlife.html',
  ]
  const mammal = [
    'Track changes in appetite and droppings. Discuss concerns with a small-mammal veterinarian.',
    'Replace soiled bedding and wash hands after handling habitat supplies.',
    cdc + 'small-mammals.html',
  ]
  const plans = {
    0: [
      'Review vaccination records, lifestyle and parasite prevention at the next vet visit.',
      'Wash food and water bowls regularly and clean bedding when soiled.',
      'https://www.aaha.org/resources/2022-aaha-canine-vaccination%20guidelines/',
    ],
    1: [
      'Review vaccination history and parasite prevention with your veterinarian. Report changes in appetite or litter box habits.',
      'Scoop litter daily. Keep the box away from food areas and wash hands afterward.',
      cdc + 'cats.html',
    ],
    2: [
      'Record changes in appetite, activity and droppings. Contact an avian veterinarian if these change.',
      'Dampen cage debris before cleanup to reduce dust. Clean food and water dishes regularly.',
      cdc + 'birds.html',
    ],
    3: mammal,
    4: reptile,
    5: reptile,
    6: [
      'Keep a water quality log. Ask an aquatic veterinarian about species-specific targets and changes in swimming or feeding.',
      'Keep tank tools separate. Never put household cleaners in the aquarium.',
      msd + 'all-other-pets/fish/providing-a-home-for-fish',
    ],
    7: [
      'Review dental care, hoof care and vaccination history with an equine veterinarian.',
      'Arrange routine grooming and hoof checks with an experienced handler. Keep grooming tools clean.',
      msd + 'horse-owners/routine-care-of-horses/routine-health-care-of-horses',
    ],
    8: mammal,
    10: wild,
    11: wild,
    12: wild,
    13: reptile,
    14: [
      'Confirm the species and its habitat requirements with an exotic-animal specialist.',
      'Use dedicated enclosure tools and wash hands after habitat care.',
      clean,
    ],
    15: reptile,
    16: wild,
    17: wild,
  }
  const [review, hygiene, source] = plans[p.i] || basics
  return {
    review,
    hygiene,
    sources: [...new Set([source, clean])].map((h) => [
      h,
      h === clean
        ? 'CDC · Cleaning supplies'
        : h.startsWith(msd)
          ? 'MSD Veterinary Manual'
          : h.startsWith(cdc)
            ? 'CDC · Animal care'
            : 'AAHA · Canine vaccination',
    ]),
  }
}
function carePlan(p) {
  const { review, hygiene, sources } = careRules(p)
  const links = sources
    .map(
      ([h, name]) =>
        '<a class=record href="' + h + '" target=_blank rel="noopener noreferrer">' + name + '</a>'
    )
    .join('')
  const dates = (p.health || [])
    .filter((r) => r.follow && !r.followed)
    .sort((a, b) => a.follow.localeCompare(b.follow))
  const follow = dates
    .map(
      (r) =>
        '<li>' +
        esc(r.title) +
        ' · ' +
        healthDate(r.follow) +
        (r.follow < localDay() ? ' · Check whether completed' : '') +
        '</li>'
    )
    .join('')
  const i = s.pets.indexOf(p),
    unresolved = i >= 0 && s.med.some((r) => medOpen(r) && r.pet === i)
  return (
    '<div class=careBody><small>' +
    esc(p.type || types[p.i] || 'General') +
    ' · General guidance from saved rules</small>' +
    (unresolved ? '<p class=notice>Open medication report. Review the source in Medical history.</p>' : '') +
    (follow ? '<h4>Recorded follow-ups</h4><ul>' + follow + '</ul>' : '') +
    '<h4>Health checks</h4><p>' +
    esc(review) +
    '</p><h4>Hygiene</h4><p>' +
    esc(hygiene) +
    '</p>' +
    '<small>For symptoms, treatment or medication decisions, contact a veterinarian. Kiko cannot diagnose or prescribe.</small>' +
    links +
    '</div>'
  )
}
function careGuide(p, open = false) {
  return (
    '<details class=careGuide ' +
    (open ? 'open' : '') +
    '><summary>' +
    Crew.art('k', 46) +
    '<span>Kiko’s care guide<small>Health checks and hygiene</small></span></summary>' +
    carePlan(p) +
    '</details>'
  )
}
function chooseGuide() {
  box(
    'Care and hygiene',
    '<p>Choose a profile for recorded follow-ups or preview a species.</p><div class=tools>' +
      s.pets.map((p, i) => (p.archived ? '' : btn(esc(p.name), 'openGuide(' + i + ')', 'soft'))).join('') +
      '</div><h3>Browse species</h3><div class=tools>' +
      types.map((n, i) => btn(esc(n), 'openGuide(' + i + ',true)')).join('') +
      '</div>'
  )
}
function openGuide(i, preview = false) {
  const p = preview ? { i, type: types[i] } : s.pets[i]
  box(
    esc(p.name || p.type),
    careGuide(p, true) +
      (preview ? '' : btn('Open medical history', 'profile(' + i + ",'medical')", 'soft full')) +
      btn('Choose another', 'chooseGuide()', 'full')
  )
}

const profileParts = [
  ['overview', 'Overview'],
  ['medical', 'Medical'],
  ['routine', 'Routine'],
  ['documents', 'Documents'],
]
// The layout rule for every animal: photo and facts, four parts, then the actions.
// Overview opens first. After saving something, the part that was open comes back.
function profile(i, part) {
  if (remote?.defer(() => profile(i, part))) return
  const p = s.pets[i],
    same = lastPart?.scope === scope && lastPart.pet === (p.uid || i)
  part ??= same ? lastPart.part : 'overview'
  lastPart = { scope, pet: p.uid || i, part }
  const id = 'FR-' + String(i + 1).padStart(4, '0'),
    pdf =
      typeof Sheet === 'undefined'
        ? ''
        : btn(
            pdfIcon + 'Care report · PDF',
            'downloadCards([' + i + '],this)',
            'soft pdfBtn',
            'Download the care report as a PDF'
          ),
    notes = p.fields
      ? p.fields.map((x) => esc(x) + ' · No entry yet').join('<br>')
      : esc(p.notes || 'No care notes yet.'),
    stays = p.stays?.length
      ? `<small>Earlier stays · ${esc(p.stays.map((x) => healthDate(x.arrived) + ' to ' + healthDate(x.left) + ', ' + x.outcome).join('; '))}</small>`
      : '',
    open = s.med.some((r) => r.pet === i && medOpen(r))
  const bodies = {
    overview: `${concernWarnings(i)}${repeatWarnings(i)}${s.pets[i].archived ? '' : followNotice(i)}${open ? '<div class=notice><h3>Medicine needs checking</h3>' + btn('Open medical', "showPart('medical')") + '</div>' : ''}${profileAllergies(p)}${kikoSays('Kiko’s summary', careSummary(i))}<h3>Care at a glance</h3>${glanceTiles(i)}${p.archived ? '' : '<h3>Past 7 days</h3>' + weekTable(i)}<h3>Care notes</h3><p>${notes}</p>${kikoAsks(i)}`,
    medical: `${careCards(i, ['Vaccines'])}${historyPanel(i)}${careGuide(p)}`,
    routine: `${careCards(i, ['Meals', 'Medicine', 'Cleaning', 'Walks'])}<h3>Today’s tasks</h3>${tasks(i)}`,
    documents: `${documents(i)}<h3>Care report</h3><p>One PDF with the overview, care cards and medical history. It is made on this device.</p>${pdf}`,
  }
  box(
    esc(p.name),
    `<div class=profileTop>${portraitWithAvatar(p)}<div class=grow><div class=eyebrow>${id}</div><p>${esc(detailsFor(p) + (p.color ? ' / ' + p.color : ''))}</p>${s.centre ? `<p>${esc(stayLine(p))}</p>` : ''}${p.tag ? `<p><b>Tag · ${esc(p.tag)}</b></p>` : ''}${p.archived ? '' : `<p>${statusChip(careStatus(i))}</p>`}${p.sample && !p.nophoto && !uploads.has(p.photo) ? '<a class=record target=_blank rel=noopener href="' + photos[p.sample] + '">Photo on Unsplash</a>' : ''}</div>${pdf}</div><div class=parts role=tablist aria-label="Profile sections">${profileParts
      .map(
        ([k, label]) =>
          `<button type=button role=tab id=tab-${k} data-part=${k} aria-controls=part-${k} aria-selected=${k === part} tabindex=${k === part ? 0 : -1} class="${k === part ? 'active' : ''}" onclick="showPart('${k}')" onkeydown="stepPart(event)">${label}</button>`
      )
      .join('')}</div>${profileParts
      .map(
        ([k]) =>
          `<div class=part id=part-${k} role=tabpanel aria-labelledby=tab-${k} ${k === part ? '' : 'hidden'}>${bodies[k]}</div>`
      )
      .join(
        ''
      )}<div class="tools profileTools">${stays}${p.archived ? (limited() ? '' : btn(p.left ? 'Bring back' : 'Restore profile', p.left ? `bringBack(${i})` : `archivePet(${i})`)) : (!limited() ? btn('Add task', `newTask(${i})`, 'primary') + btn('Edit profile', `addPet(${i})`) : '') + btn('Care chat', `careChat(${i})`, limited() ? 'primary' : '') + (!limited() ? (s.centre ? btn('Leaving the shelter', `leaveShelter(${i})`, 'plain') : btn('Archive', `archivePet(${i})`, 'plain')) : '')}</div>`,
    'profileBox'
  )
}
function showPart(k) {
  if (lastPart) lastPart.part = k
  for (const x of $('modal').querySelectorAll('.parts button')) {
    const on = x.dataset.part === k
    x.classList.toggle('active', on)
    x.setAttribute('aria-selected', on)
    x.tabIndex = on ? 0 : -1
  }
  for (const x of $('modal').querySelectorAll('.part')) x.hidden = x.id !== 'part-' + k
}
// Arrow keys move between the parts, as in any tab list.
function stepPart(e) {
  const keys = profileParts.map((x) => x[0]),
    at = keys.indexOf(e.currentTarget.dataset.part),
    to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: keys.length - 1 }[e.key]
  if (to === undefined) return
  e.preventDefault()
  const k = keys[(to + keys.length) % keys.length]
  showPart(k)
  $('tab-' + k).focus()
}
function planner() {
  return `<div class=spread><h1>Care planner</h1><div class=row>${currentPets().length && typeof Sheet !== 'undefined' ? btn(pdfIcon + 'Planner report · PDF', 'downloadPlan(this)', 'soft', 'Download the planner report as a PDF') : ''}${limited() ? '' : btn('+ New task', 'newTask()', 'primary')}</div></div>${planSwitch()}${planView === 'table' ? planTable() : planView === 'summary' ? planSummary() : `<div class=tools>${['All', 'Pending', 'Done', 'Mine'].map((n) => btn(n, `filter='${n}';render()`, (filter || 'All') === n ? 'active' : '')).join('')}</div><section><h2>${filter && filter !== 'All' ? filter : 'Today'} · ${filtered().length} task${filtered().length === 1 ? '' : 's'}</h2>${tasks()}</section>`}`
}
function filtered(view) {
  return s.tasks
    .map((t, i) => ({ ...t, i }))
    .filter((t) =>
      typeof view === 'number'
        ? isToday(t) && t.pet === view
        : visibleTask(t) &&
          (view === 'home' ||
            !filter ||
            filter === 'All' ||
            (filter === 'Mine' ? t.owner === chatRole : t.done === (filter === 'Done')))
    )
    .sort((a, b) => a.done - b.done || minutes(taskTime(a)) - minutes(taskTime(b)))
}
function taskTime(t) {
  return t.done ? s.messages[t.source]?.time : t.time
}
function pretty(v) {
  let n = minutes(v)
  if (!Number.isFinite(n)) return v || 'Time unknown'
  let h = Math.floor(n / 60),
    m = Math.floor(n % 60)
  return (h % 12 || 12) + ':' + String(m).padStart(2, '0') + (h >= 12 ? ' PM' : ' AM')
}
function taskItem(t) {
  return `<div class=item>${picture(s.pets[t.pet], 46)}<div class=grow><b>${esc(t.label)}</b><small>${esc(s.pets[t.pet].name)} · ${esc(pretty(taskTime(t)))}</small><small>${esc(t.done ? saidBy(s.messages[t.source]) : s.members[t.owner])}</small></div>${t.cancelled ? 'Cancelled' : s.pets[t.pet].archived && !t.done ? 'Paused' : btn(t.done ? '✓ Done' : s.block != null && t.blockA ? 'Review' : 'Log', `logTask(${t.i})`, t.done ? 'check' : '') + (!t.done && !limited() && !(s.block != null && t.blockA) ? btn('Edit', `editTask(${t.i})`, 'plain', 'Edit ' + esc(t.label) + ' for ' + esc(s.pets[t.pet].name)) : '')}</div>`
}
function tasks(view) {
  let list = filtered(view)
  if (view === 'home') list = list.sort((a, b) => a.done - b.done).slice(0, 4)
  return list.map(taskItem).join('') || '<p>No tasks here yet.</p>'
}
function activeMembers() {
  return s.members.filter((_, i) => !s.inactive[i])
}
function choices(title, key, items, selected, skip) {
  return (
    '<label>' +
    title +
    '<select name="' +
    key +
    '">' +
    items
      .map((v, i) =>
        skip(i)
          ? ''
          : '<option value="' + i + '" ' + (i === selected ? 'selected' : '') + '>' + esc(v) + '</option>'
      )
      .join('') +
    '</select></label>'
  )
}
function ownerField(title, key, i) {
  return choices(title, key, s.members, i, (j) => s.inactive[j] || (s.sitter && j !== 0))
}
// In a shared workspace you act only as yourself. The server checks this too.
function speaks(i) {
  return !s.team || !remote || remote.speaks(i)
}
function selfField(title, key) {
  return choices(title, key, s.members, chatRole, (j) => s.inactive[j] || (s.sitter && j !== 0) || !speaks(j))
}
function speakField() {
  if (s.members.filter((_, j) => !s.inactive[j] && speaks(j)).length < 2)
    return '<p class=speaker><small>Chatting as <b>' + esc(s.members[chatRole]) + '</b></small></p>'
  return selfField('Speak as', 'role').replace('<select', '<select onchange="switchRole(+this.value)"')
}
function newTask(p = 0, i = -1) {
  if (limited()) return needsAccess()
  if (!currentPets().length) {
    chooseAnimal()
    return toast('Create a profile first')
  }
  let t = s.tasks[i]
  form(
    t ? 'Edit task' : 'Plan for today',
    choices(
      'Animal',
      'pet',
      s.pets.map((a) => a.name),
      p,
      (j) => s.pets[j].archived
    ) +
      field('Activity', 'label', t?.label) +
      field('Time', 'time', t?.time || '12:00', true, 'time') +
      ownerField('Caregiver', 'owner', t?.owner ?? chatRole) +
      (t?.routine
        ? '<small>This changes today only. To change every day, edit the card on the profile.</small>'
        : '') +
      (t ? btn('Cancel task', 'cancelTask(' + i + ')', 'plain') : ''),
    (d) => {
      let next = task(+d.pet, d.label.trim(), d.time, +d.owner)
      if (!t) return plan(next)
      let other = conflict(next, i)
      if (other && !(t.pet === next.pet && t.exception && t.label === next.label))
        return repeat(next, other, i)
      if (t.pet === next.pet && t.label === next.label) next.exception = t.exception
      next.uid = t.uid
      update(() => (s.tasks[i] = next))
      savedTask(next)
    }
  )
}
function editTask(i) {
  newTask(s.tasks[i].pet, i)
}
function cancelTask(i) {
  box(
    'Cancel ' + esc(s.tasks[i].label) + '?',
    btn('Keep task', 'editTask(' + i + ')') +
      btn('Confirm cancellation', 'cancelConfirmed(' + i + ')', 'soft')
  )
}
function cancelConfirmed(i) {
  update(() => {
    s.tasks[i].cancelled = true
  })
  toast('Task cancelled')
}
function savedTask(t) {
  toast(
    'Task saved · ' +
      s.members[t.owner] +
      (filtered().some((x) => s.tasks[x.i] === t) ? '' : ' · See All in Planner')
  )
}

function logTask(i) {
  let t = s.tasks[i]
  if (t.done)
    return box(
      'Activity record',
      bubble(s.messages[t.source]) + (prev ? btn('Undo last change', 'undo()') : '')
    )
  if (s.block != null && t.blockA) return notifications()
  return confirmTask(i)
}
function meal(t) {
  if (medication(t.label)) return ''
  if (/^\s*(clean|wash|scrub|rinse|scoop)/i.test(t.label)) return ''
  let v = t.label.toLowerCase()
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
function conflict(t, ignore = -1) {
  if (t.exception) return
  return s.tasks.find(
    (a, j) =>
      isToday(a) &&
      j !== ignore &&
      !a.cancelled &&
      a !== t &&
      a.pet === t.pet &&
      meal(t) &&
      meal(a) &&
      (meal(t) === meal(a) || meal(t) === 'meal' || meal(a) === 'meal') &&
      (a.done || !s.tasks.includes(t))
  )
}
function plan(t) {
  let a = conflict(t)
  if (a) return repeat(t, a)
  update(() => s.tasks.push(t))
  savedTask(t)
}
function repeat(t, a, editingTask = -1, scenario = false) {
  let id
  update(() => {
    if (scenario) s.triedMeal = true
    msg(s.members[chatRole], 'Another ' + t.label.toLowerCase() + ' for ' + s.pets[t.pet].name + '?')
    id = msg(
      'Kiko',
      'Possible repeat meal for ' +
        s.pets[t.pet].name +
        ' · ' +
        t.label +
        ' at ' +
        pretty(t.time) +
        '. Extra entry blocked.'
    )
    ;(s.repeats ??= []).push({
      id,
      editingTask,
      proposed: { ...t, uid: undefined },
      existing: s.tasks.indexOf(t),
      pet: t.pet,
      source: a.source,
      label: a.label,
      time: a.time,
    })
  })
  repeatDetail(s.repeats.length - 1)
}
function repeatWarnings(p) {
  return (s.repeats || [])
    .map((r, i) =>
      r.closed || (p != null && p !== r.pet)
        ? ''
        : '<div class=notice><h3>Possible repeat meal · ' +
          esc(s.pets[r.pet].name) +
          '</h3>' +
          btn('Review meal', 'repeatDetail(' + i + ')') +
          '</div>'
    )
    .join('')
}
function repeatDetail(i) {
  if (remote?.defer(() => repeatDetail(i))) return
  let r = s.repeats[i]
  box(
    'Possible repeat meal',
    bubble(s.messages[r.id]) +
      (r.source >= 0
        ? bubble(s.messages[r.source])
        : '<p>Already planned · ' + esc(r.label) + ' · ' + pretty(r.time) + '</p>') +
      btn('Skip extra meal', 'skipMeal(' + i + ')', 'primary') +
      btn('Keep open', 'closeBox()') +
      (r.proposed && !limited() ? btn('Plan an intentional extra meal', 'extraMeal(' + i + ')') : '')
  )
}
function extraMeal(i) {
  let r = s.repeats[i]
  form(
    'Confirm extra meal',
    bubble(s.messages[r.id]) + field('Why is an extra meal needed?', 'reason'),
    (d) => {
      if (r.closed) return
      if (
        s.pets[r.pet].archived ||
        [r.existing, r.editingTask].some((k) => k >= 0 && (s.tasks[k].done || s.tasks[k].cancelled))
      )
        return toast('This task has changed. Review the planner first.')
      update(() => {
        r.closed = true
        let t = r.existing >= 0 ? s.tasks[r.existing] : { ...r.proposed, done: false, source: -1 }
        t.exception = d.reason.trim()
        if (r.editingTask >= 0) {
          t.uid = s.tasks[r.editingTask].uid
          s.tasks[r.editingTask] = t
        } else if (r.existing < 0) s.tasks.push(t)
        msg(s.members[chatRole], 'Extra meal planned for ' + s.pets[t.pet].name + ' · ' + t.exception)
      })
      toast('Extra meal planned')
    },
    'Confirm extra meal'
  )
}
function skipMeal(i) {
  update(() => {
    let r = s.repeats[i]
    r.closed = true
    msg(s.members[chatRole], 'Skipped the extra meal for ' + s.pets[r.pet].name + '.')
  })
}
function clock() {
  if (remote) return remote.time()
  let dt = new Date()
  return [dt.getHours(), dt.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
}
function minutes(time) {
  let digits = time?.match(/\d+/g)
  if (!digits || digits.length < 2) return Infinity
  let [h, m, sec = 0] = digits.map(Number)
  return (/am|pm/i.test(time) ? (h % 12) + (/pm/i.test(time) ? 12 : 0) : h) * 60 + m + sec / 60
}
function ordered(all = false) {
  return s.messages
    .filter((m) => all || isToday(m))
    .sort((a, b) => (a.day || '').localeCompare(b.day || '') || minutes(a.time) - minutes(b.time))
}
function mention(i) {
  nav(3)
  let el = document.querySelector('input[name=note]')
  el.value = ('@' + s.members[i] + ' ' + el.value).slice(0, 500)
  el.focus()
}
function switchRole(i) {
  let el = document.querySelector('input[name=note]'),
    draft = el.value
  chatRole = s.speaker = i
  save()
  render()
  document.querySelector('input[name=note]').value = draft
}
function board() {
  if (s.block == null) return ''
  let n = blockTasks().filter((t) => t.done).length
  return (
    '<section class=live><b>Block A · Breakfast · ' +
    n +
    '/12 dogs fed</b><progress max=12 value="' +
    n +
    '"></progress></section>'
  )
}
// A message index identifies one administration across chat and the planner.
function medication(label) {
  return /\b(?:meds?|medications?|medicines?|pills?|tablets?|doses?|vaccines?|injections?|insulin|capsules?|prescriptions?|inhaler|eye drops?|ear drops?|administered)\b/i.test(
    label
  )
}
function pendingMeds(pet) {
  return s.tasks.flatMap((t, i) =>
    isToday(t) && t.pet === pet && !t.done && !t.cancelled && medication(t.label) ? [i] : []
  )
}
function doseSources(pet) {
  const sources = new Set()
  for (let r of s.med)
    if (r.pet === pet && r.outcome === 'Given' && isToday(s.messages[r.confirmation]))
      sources.add(r.confirmation)
  for (let t of s.tasks)
    if (isToday(t) && t.pet === pet && t.done && medication(t.label)) sources.add(t.source)
  return [...sources].filter((id) => s.messages[id]).sort((a, b) => b - a)
}
function matchDose(pet) {
  const ids = pendingMeds(pet)
  if (!ids.length) return ''
  const auto =
    ids.length === 1 && /^(meds?|medication|medicine|tablet|pill|dose)$/i.test(s.tasks[ids[0]].label.trim())
  return (
    '<label>Matching planner task *<select required name=scheduled><option value="">Choose the matching task</option>' +
    ids
      .map((i) => {
        let t = s.tasks[i]
        return (
          '<option value="' +
          i +
          '" ' +
          (auto ? 'selected' : '') +
          '>' +
          esc(pretty(t.time) + ' · ' + t.label) +
          '</option>'
        )
      })
      .join('') +
    '<option value="none">No matching task</option></select></label><small>Only the selected task will be marked done.</small>'
  )
}
function completeDose(index, pet, source) {
  if (index == null || index === 'none' || index === '') return
  if (!pendingMeds(pet).includes(+index)) return
  Object.assign(s.tasks[index], { done: true, source })
}
function checkRepeat(pet, chatIndex, taskIndex, proceed) {
  const ids = doseSources(pet)
  if (!ids.length) return false
  const choices = ids
    .map((id) => {
      const linked = s.tasks.some((t) => t.done && t.source === id)
      const canLink = chatIndex != null || !linked
      return (
        '<section>' +
        bubble(s.messages[id]) +
        (canLink
          ? btn(
              'Use this record',
              'linkDose(' + pet + ',' + chatIndex + ',' + taskIndex + ',' + id + ')',
              'soft'
            )
          : '<small>Already linked to a completed task.</small>') +
        '</section>'
      )
    })
    .join('')
  form(
    'Possible repeat dose',
    '<div class=notice><b>' +
      esc(s.pets[pet].name) +
      ' already has a medication record.</b><p>Check the time and source. No new dose has been saved.</p></div>' +
      btn('Go back without recording', 'closeBox()', 'soft full') +
      choices +
      '<details><summary>Document a separate dose</summary>' +
      field('What makes this a different record?', 'distinction') +
      '<label class=consent><input type=checkbox required name=separate> I verified a separate administration.</label></details>',
    (d) => {
      if (d.separate && d.distinction.trim()) proceed(d.distinction.trim())
    },
    'Continue with separate record'
  )
  const editor = $('editor')
  if (editor) {
    const details = editor.querySelector('details'),
      button = editor.querySelector('button:not([type])')
    button.hidden = true
    details.ontoggle = () => (button.hidden = !details.open)
  }
  return true
}
function linkDose(pet, chatIndex, taskIndex, id) {
  if (!doseSources(pet).includes(id)) return
  const r = s.med[chatIndex],
    linked = s.tasks.some((t) => t.done && t.source === id)
  if (chatIndex != null && (!r || r.outcome || r.pet !== pet)) return
  if (taskIndex != null && (linked || !pendingMeds(pet).includes(taskIndex))) return
  form(
    'Use existing record',
    bubble(s.messages[id]) +
      '<p>No new dose will be added.</p>' +
      (taskIndex == null && !linked ? matchDose(pet) : ''),
    (d) => {
      update(() => {
        if (r) {
          r.outcome = 'Linked to existing record'
          r.confirmation = id
        }
        completeDose(taskIndex ?? d.scheduled, pet, id)
      })
      toast('Existing record linked')
    },
    'Confirm link'
  )
}
// Care logged inside a profile goes back to that profile, on the same section.
const inProfile = () => !!$('modal').open && !!$('modal').querySelector?.('.profileTop')
function confirmTask(i, distinction = '', back = inProfile()) {
  let t = s.tasks[i],
    a = conflict(t)
  if (t.done || t.cancelled) return
  if (a) return repeat(t, a)
  let med = medication(t.label)
  if (med) {
    if (limited()) return reportDose(i)
    let pending = s.med.findIndex((r) => medOpen(r) && (r.pet === t.pet || r.pet == null))
    if (pending >= 0) return reviewMed(pending)
    if (!distinction && checkRepeat(t.pet, null, i, (reason) => confirmTask(i, reason, back))) return
  }
  form(
    'Confirm record',
    '<p>' +
      esc(s.pets[t.pet].name + ' · ' + t.label) +
      '</p>' +
      selfField('Completed by', 'by') +
      field('Time completed', 'when', clock(), true, 'time') +
      (med ? '<p>Confirm only a documented administration.</p>' + field('Record checked', 'source') : ''),
    (d) => {
      if (t.done || t.cancelled) return
      if (!validTime(d.when)) return toast('Choose a time no later than now.')
      update(() => {
        t.done = true
        t.source = msg(
          s.members[+d.by],
          t.label +
            ' completed for ' +
            s.pets[t.pet].name +
            '.' +
            (d.source ? ' Record · ' + d.source : '') +
            (distinction ? ' · Separate record · ' + distinction : ''),
          d.when
        )
        if (med) Object.assign(s.messages[t.source], { evidence: d.source, distinction })
      })
      if (back) profile(t.pet)
      toast('Saved in chat and planner')
    },
    med ? 'Confirm given' : 'Confirm completion'
  )
}

function guestHere() {
  return !!s.team && !s.team.owner
}
// Limited access: view everything, chat, and log meals, walks and cleaning.
function guestLimited() {
  return guestHere() && !s.team.full
}
function limited() {
  return !!s && (!!s.sitter || guestLimited())
}
function bossName() {
  return s.sitter || /^(you|me|owner)$/i.test(s.members[0].trim()) ? 'The owner' : s.members[0]
}
function needsAccess() {
  toast(bossName() + ' can change that. Tell the chat and Kiko will draft it.', 6000)
}
// The words go to the chat. Someone with full access confirms the medicine.
const doseWords = (i) => 'I gave ' + s.pets[s.tasks[i].pet].name + ' ' + s.tasks[i].label + '.'
function reportDose(i) {
  const t = s.tasks[i]
  if (s.med.some((r) => medOpen(r) && r.pet === t.pet))
    return box(
      'Waiting for confirmation',
      '<p>' +
        esc(s.pets[t.pet].name) +
        ' already has a medicine message waiting. ' +
        esc(bossName()) +
        ' can confirm it in Alerts.</p>'
    )
  box(
    'Did you give this medicine?',
    '<p>' +
      esc(bossName()) +
      ' confirms medicine. Send this to the chat so they can check it.</p><div class="bubble mine"><div>' +
      esc(doseWords(i)) +
      '</div></div>' +
      btn('Not yet', 'closeBox()') +
      btn('Send to chat', 'sendDose(' + i + ')', 'primary')
  )
}
function sendDose(i) {
  sendNote(doseWords(i))
  toast('Sent. ' + bossName() + ' can confirm it.', 5000)
}
// The name says who someone is. Behind it there are only two levels: full and limited.
const accessTypes = {
  owner: ['Owner', 'Everything, and the only one who can invite or remove people.'],
  head: ['Head', 'Everything, and the only one who can invite or remove people.'],
  family: ['Family', 'Adds and edits pets, cards, records and tasks, and confirms medicine.'],
  guest: ['Sitter or guest', 'Views everything, chats, and logs meals, walks and cleaning.'],
  employee: ['Employee', 'Adds and edits animals, cards, records and tasks, and confirms medicine.'],
  trainer: ['Trainer', 'Views everything, chats, and logs meals, walks and cleaning.'],
  temporary: ['Temporary', 'For volunteers and short stays. Views everything, chats and logs care.'],
}
const joinedHere = (i) => !!s.team?.shared && (i === 0 || s.team.joined.includes(i))
function accessOf(i) {
  return i === 0 ? (s.centre ? 'head' : 'owner') : s.kinds?.[i] || Records.accessKinds(s.centre).at(-1)
}
function accessChip(i) {
  if (s.sitter || !joinedHere(i)) return ''
  const k = accessOf(i),
    full = !i || Records.fullKind(k)
  return (
    '<span class="badge ' +
    (full ? '' : 'limitedBadge') +
    '">' +
    accessTypes[k][0] +
    (i ? (full ? ' · Full access' : ' · Limited access') : '') +
    '</span>'
  )
}
// Shown as words as well as a dot, so it never depends on colour.
function statusOf(i) {
  if (s.sitter || !s.team) return ''
  if (!joinedHere(i)) return (s.demo && !s.team.shared) || i === 0 ? '' : 'Not joined yet'
  if (i === s.team.me) return 'Active now'
  const at = s.seen?.[s.memberIds[i]],
    age = at ? Math.max(0, Date.now() - at) / 1000 : Infinity
  if (age < 120) return 'Active now'
  if (age === Infinity) return 'Not active yet'
  if (age < 3600) return 'Active ' + Math.round(age / 60) + ' min ago'
  const when = Records.local(s.zone, at),
    day = when.slice(0, 10)
  return (
    'Last active ' +
    (day === localDay()
      ? pretty(when.slice(11, 16))
      : day === localDay(-1)
        ? 'yesterday, ' + pretty(when.slice(11, 16))
        : healthDate(day))
  )
}
const activeCount = () => s.members.filter((_, i) => !s.inactive[i] && statusOf(i) === 'Active now').length
const statusHtml = (i) => {
  const t = statusOf(i)
  return t
    ? '<small class="seen' +
        (t === 'Active now' ? ' on' : '') +
        '" data-seen=' +
        i +
        '>' +
        esc(t) +
        '</small>'
    : ''
}
const sharedWords = () => s.team.joined.length + 1 + ' joined · ' + activeCount() + ' active now'
function paintSeen() {
  for (const el of document.querySelectorAll('#app [data-seen]')) {
    const t = statusOf(+el.dataset.seen)
    if (el.textContent !== t) {
      el.textContent = t
      el.classList.toggle('on', t === 'Active now')
    }
  }
  for (const el of document.querySelectorAll('#app [data-shared]')) {
    const t = sharedWords()
    if (el.textContent !== t) el.textContent = t
  }
}
function accessBox(i) {
  const now = accessOf(i),
    name = esc(s.members[i])
  box(
    'Access for ' + name,
    '<p>Choose what ' +
      name +
      ' can do. You can change it at any time.</p>' +
      Records.accessKinds(s.centre)
        .map(
          (k) =>
            '<button type=button class="entry' +
            (k === now ? ' chosen' : '') +
            '" ' +
            (k === now ? 'aria-pressed=true ' : '') +
            'onclick="setAccess(' +
            i +
            ",'" +
            k +
            '\')"><b>' +
            accessTypes[k][0] +
            (k === now ? ' · Now' : '') +
            '</b><span class="badge ' +
            (Records.fullKind(k) ? '' : 'limitedBadge') +
            '">' +
            (Records.fullKind(k) ? 'Full access' : 'Limited access') +
            '</span><small>' +
            accessTypes[k][1] +
            '</small></button>'
        )
        .join('') +
      btn('Remove from this workspace', 'dropBox(' + i + ')', 'plain full')
  )
}
function setAccess(i, k) {
  const name = s.members[i]
  if (accessOf(i) === k && s.kinds?.[i]) return closeBox()
  update(() => {
    ;(s.kinds ??= [])[i] = k
  })
  toast(name + ' · ' + accessTypes[k][0] + (Records.fullKind(k) ? ' · Full access' : ' · Limited access'))
}
function canInvite() {
  return !!s.team?.owner && !s.sitter
}
function sharedNote(link = false) {
  if (!s.team?.shared) return ''
  const words = '<span data-shared>' + sharedWords() + '</span>'
  return (
    '<p class=sharing><span class="badge shared">Shared</span> ' +
    (link ? btn(words, 'nav(4)', 'plain membersLink', 'See who is here') : '<small>' + words + '</small>') +
    '</p>'
  )
}
function joinedList() {
  return (
    s.team.joined
      .filter((i) => i >= 0)
      .map(
        (i) =>
          '<div class=item><b class=grow>' +
          esc(s.members[i]) +
          '</b>' +
          btn('Remove access', 'dropBox(' + i + ')', 'plain') +
          '</div>'
      )
      .join('') || '<p>Nobody has joined yet.</p>'
  )
}
// After "Turn off link", only a person can make a new one. Opening this window does not.
let linkOff = ''
// Other people need to know who "You" is before they join.
function nameBeforeInvite(create) {
  form(
    'What’s your name?',
    '<p>The people you invite will see it next to your messages and care.</p>' +
      field('Your name', 'name') +
      '<input type=hidden name=duty>',
    (d) => {
      update(() => (s.members[0] = d.name.trim()))
      inviteBox(create)
    },
    'Continue'
  )
  $('editor').memberIndex = 0
}
function inviteBox(create = false) {
  if (remote.defer(() => inviteBox(create))) return
  if (s.members[0] === 'You') return nameBeforeInvite(create)
  if (linkOff && linkOff === scope && !create)
    return box(
      'Invite your ' + (s.centre ? 'team' : 'family'),
      `<p>The invite link is off. People who already joined keep their access.</p>${btn('Create new link', 'inviteBox(true)', 'primary full')}<h3>Joined</h3><div id=joinedList role=status>${joinedList()}</div>`
    )
  remote.share((link) => {
    linkOff = ''
    box(
      'Invite your ' + (s.centre ? 'team' : 'family'),
      `<p>Anyone with this link can see these records, chat, and log meals, walks and cleaning. Change their access in ${s.centre ? 'Team' : 'Household'}. No account needed. Use fictional details.</p>${inviteCode(link)}<label>Or send the link<input id=inviteLink readonly value="${esc(link)}" onfocus="this.select()"></label><div class="row inviteSend">${btn('Copy link', 'copyInvite()', 'primary full')}${navigator.share ? btn('Share', 'shareInvite()', 'soft full') : ''}</div><h3>Joined</h3><div id=joinedList role=status>${joinedList()}</div>${btn('Turn off link', "Relay.manage('uninvite',{},()=>{linkOff=scope;toast('Invite link turned off.')})", 'full')}<small>The workspace is kept for 7 days after you last opened FaunaRelay.</small>`
    )
  })
}
async function copyInvite() {
  const el = $('inviteLink')
  try {
    await navigator.clipboard.writeText(el.value)
    toast('Link copied')
  } catch {
    el.focus()
    el.select()
    toast('Selected for copying')
  }
}
function shareInvite() {
  navigator
    .share({ title: 'FaunaRelay', text: 'Join ' + s.name + ' on FaunaRelay', url: $('inviteLink').value })
    .catch(() => {})
}
function dropBox(i) {
  box(
    'Remove ' + esc(s.members[i]) + '?',
    '<p>They lose access now. The current invite link also stops working. Their earlier messages stay.</p>' +
      btn('Keep', 'closeBox()') +
      btn(
        'Remove access',
        "Relay.manage('remove',{caregiver:'" + s.memberIds[i] + "'},()=>toast('Access removed.'))",
        'soft'
      )
  )
}
function leaveBox() {
  box(
    'Leave ' + esc(s.name) + '?',
    '<p>Your messages and records stay for the others. You need an active link to join again.</p>' +
      btn('Stay', 'closeBox()') +
      btn('Leave', "Relay.manage('leave',{})", 'soft')
  )
}
function joinScreen() {
  const v = remote?.invite()
  if (!v)
    return (
      titlebar('') +
      '<main class="wrap center"><div>' +
      av(7, 120) +
      '</div><h1>Opening your invite</h1><p>One moment…</p></main>'
    )
  if (!v.token)
    return (
      titlebar('') +
      '<main class="wrap center"><div>' +
      av(8, 120) +
      '</div><h1>' +
      (v.off ? 'This invite link is off' : 'The invite didn’t open') +
      '</h1><p>' +
      (v.off
        ? 'It may have expired or been turned off. Ask for a new one.'
        : 'Check your connection and try again.') +
      '</p>' +
      (v.off ? '' : btn('Try again', 'Relay.peek()', 'primary')) +
      btn('Explore the demo', 'leaveInvite()', 'soft') +
      '</main>'
    )
  const open = v.people.filter((p) => !p.taken)
  return (
    titlebar('') +
    '<main class="wrap center joining"><div>' +
    av(7, 110) +
    '</div><h1>Join ' +
    esc(v.name) +
    '</h1><p>' +
    (v.host === 'You' ? 'You’re invited to the ' : esc(v.host) + ' invited you to the ') +
    (v.centre ? 'team' : 'family') +
    ' chat. You can see the care cards, chat and log care. No account needed.</p><section><form class=send onsubmit="event.preventDefault();joinAs(this)"><input name=who required maxlength=60 aria-label="Your name" placeholder="Your name" autocomplete="off"><button class=primary>Join chat</button></form>' +
    (open.length
      ? '<h3>Or join as someone on the team</h3><div class="tools centered">' +
        open
          .map((p) =>
            btn(
              esc(p.name) + (p.role ? '<small>' + esc(p.role) + '</small>' : ''),
              "Relay.join({caregiver:'" + p.id + "'})",
              'seatPick'
            )
          )
          .join('') +
        '</div>'
      : '') +
    '<small>Everyone here can see what you post. Use fictional details.</small></section></main>'
  )
}
function joinAs(form) {
  const el = form.who,
    name = el.value.trim()
  if (!name) return rejectInput(el, 'Enter your name.')
  if (/^kiko$/i.test(name) || name.includes(' · '))
    return rejectInput(el, 'Use a caregiver name without separators.')
  if (remote.invite().people.some((p) => p.name.trim().toLowerCase() === name.toLowerCase()))
    return rejectInput(el, 'That name is on the team. Choose it below or use another.')
  remote.join({ name })
}
function leaveInvite() {
  history.replaceState(state(), '', location.pathname)
  go('modes')
}
function member(i = -1) {
  form(
    i < 0 ? 'Add caregiver' : 'Edit caregiver',
    field('Full name', 'name', s.members[i]) +
      field('Role or relationship', 'role', s.roles[i], false) +
      field('Responsibilities', 'duty', s.responsibilities[i], false) +
      '<small>' +
      (s.team?.joined.includes(i)
        ? 'This person joined by invite. Removing them also ends their access.'
        : canInvite()
          ? 'This adds a name only. Use Invite to share the workspace.'
          : 'No invitation will be sent.') +
      '</small>' +
      (i > 0 ? btn('Remove caregiver', 'removeMember(' + i + ')', 'plain') : ''),
    (d) => {
      update(() => {
        let j = i < 0 ? s.members.length : i
        s.members[j] = d.name.trim()
        s.roles[j] = d.role.trim()
        s.responsibilities[j] = d.duty.trim()
      })
      toast('Caregiver saved')
    }
  )
  $('editor').memberIndex = i
}
function removeMember(i) {
  box(
    'Remove ' + esc(s.members[i]) + '?',
    '<p>Open tasks go to ' +
      esc(s.members[0]) +
      '. Earlier messages keep their original author.</p>' +
      btn('Keep', 'closeBox()') +
      btn('Remove', 'confirmRemoval(' + i + ')', 'soft')
  )
}
function confirmRemoval(i) {
  if (i <= 0) return
  update(() => {
    s.inactive[i] = true
    if (chatRole === i) chatRole = s.speaker = 0
    for (let t of s.tasks) if (!t.done && t.owner === i) t.owner = 0
    for (let r of s.repeats || []) if (r.proposed?.owner === i) r.proposed.owner = 0
  })
  toast('Caregiver removed')
}

function bubble(m) {
  return m
    ? `<div class="bubble ${m.by !== 'Kiko' && wrote(m, chatRole) ? 'mine' : m.by === 'Kiko' ? 'fromKiko' : ''}"><small>${esc(saidBy(m))} · ${esc(pretty(m.time))}</small><div>${esc(m.text)}</div></div>`
    : ''
}
// Drafts from Kiko stay under its message until a person saves or dismisses them.
function chatBubble(m) {
  const drafts = (s.proposals || []).filter((p) => s.messages[p.msg] === m)
  return (
    bubble(m) +
    savedLine(m) +
    (drafts.length && !limited()
      ? '<div class=drafts>' +
        drafts
          .map(
            (p) =>
              btn(
                p.kind === 'animal'
                  ? 'Review ' + esc(p.fields.name) + '’s profile'
                  : 'Add to medical history',
                "openDraft('" + p.id + "')",
                'soft'
              ) +
              btn(
                'Dismiss',
                "settleDraft('" + p.id + "')",
                'plain',
                'Dismiss ' + esc(p.fields.name || p.fields.title)
              )
          )
          .join('') +
        '</div>'
      : '')
  )
}
function settleDraft(id) {
  if (remote?.defer(() => settleDraft(id))) return
  remote.settleDraft(id)
}
function openDraft(id) {
  const p = s.proposals.find((x) => x.id === id)
  if (!p) return
  if (p.kind === 'record') {
    addHealth(p.pet, id)
    const f = $('editor')?.elements
    if (!f) return
    f.category.value = String(healthTypes.indexOf(p.fields.category))
    f.entry.value = p.fields.title
    f.details.value = p.fields.details
    f.clinic.value = s.messages[p.msg] ? 'Reported in chat' : ''
  } else {
    addPet(-1, 'manual', id)
    fillAll(entriesOf(p.fields), 'Chat', p.fields.records, p.fields.care)
  }
}
function concernBox(i) {
  const c = s.concerns[i]
  form(
    'Health concern checked',
    bubble(s.messages[c.msg]) +
      '<p>' +
      esc(s.pets[c.pet].name) +
      ' · ' +
      esc(c.what) +
      '</p>' +
      field('What was checked, and by whom?', 'source') +
      '<small>This closes the alert and adds a message to the chat. It is not a diagnosis.</small>',
    (d) => remote.settle('concern', c.id, d.source.trim(), () => toast('Alert closed')),
    'Close alert'
  )
}
function concernWarnings(p) {
  return (s.concerns || [])
    .map((c, i) =>
      (p != null && c.pet !== p) || !s.pets[c.pet]
        ? ''
        : '<div class="notice concern"><h3>' +
          (c.urgent ? 'Urgent · ' : 'Health concern · ') +
          esc(s.pets[c.pet].name) +
          '</h3><p>' +
          esc(c.what) +
          (c.urgent ? '. Call a vet now.' : '') +
          '</p>' +
          (limited()
            ? '<small>' + esc(bossName()) + ' can close this alert.</small>'
            : btn('Mark as checked', 'concernBox(' + i + ')')) +
          '</div>'
    )
    .join('')
}
function summaryRows(list) {
  const groups = new Map()
  for (let t of list) {
    let who = t.done ? saidBy(s.messages[t.source]) : s.members[t.owner],
      key = JSON.stringify([who, t.label])
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(t)
  }
  return [...groups.values()].map((group) => {
    let t = group[0],
      who = t.done ? saidBy(s.messages[t.source]) : s.members[t.owner]
    let times = [...new Set(group.map((a) => pretty(taskTime(a))))]
    if (group.length < 3)
      return group.map((a) => [pretty(taskTime(a)), s.pets[a.pet].name, a.label, who].join(' · ')).join('\n')
    return [
      group.length + ' × ' + t.label + ' ' + (t.done ? 'done' : 'pending'),
      who,
      times.join(', '),
      group.map((a) => s.pets[a.pet].name).join(', '),
    ].join(' · ')
  })
}
function handover() {
  return s.centre ? 'Shift handover' : 'Sitter brief'
}
function healthToKnow() {
  const allergies = [],
    conditions = [],
    dates = [],
    today = localDay()
  for (const p of s.pets) {
    if (p.archived) continue
    for (const r of p.health || []) {
      const line = (type) =>
        [p.name, type, r.title, r.clinic].map((x) => String(x ?? '').replace(/[\r\n]+/g, ' ')).join(' · ')
      if (r.category === 'Allergy') allergies.push(line(r.category))
      if (r.category === 'Condition') conditions.push(line(r.category))
      if (r.follow && !r.followed) {
        const label =
          'Follow-up ' + healthDate(r.follow) + (r.follow < today ? ' (Check whether completed)' : '')
        dates.push({ date: r.follow, text: line(label) })
      }
    }
  }
  dates.sort((a, b) => a.date.localeCompare(b.date))
  return [...allergies, ...conditions, ...dates.map((d) => d.text)]
}
// Handing over: the server lists what this person did, and they check it before it is posted.
const finishAs = () => (s.team?.shared ? s.team.me : chatRole)
function finishLabel(i = finishAs()) {
  return s.centre
    ? 'Finish my shift'
    : s.sitter || (i && joinedHere(i) && accessOf(i) === 'guest')
      ? 'Finish my visit'
      : 'Hand over'
}
async function finishBox(i = finishAs()) {
  if (remote?.defer(() => finishBox(i))) return
  const title = finishLabel(i),
    can = s.members.map((_, j) => j).filter((j) => !s.inactive[j] && !(s.sitter && j) && remote.speaks(j))
  box(title, '<div id=finishing><p>Checking what was logged…</p></div>')
  // Someone else may have been chosen, or the window closed, before the answer came.
  const view = $('finishing'),
    note = await remote.handover(i)
  if (!view.isConnected) return
  if (!note) {
    view.innerHTML =
      '<p>Couldn’t load this. Check your connection and try again.</p>' +
      btn('Try again', 'finishBox(' + i + ')', 'soft')
    return
  }
  view.innerHTML =
    (can.length > 1
      ? '<label>Who is handing over?<select onchange="finishBox(+this.value)">' +
        can
          .map(
            (j) => '<option value=' + j + (j === i ? ' selected' : '') + '>' + esc(s.members[j]) + '</option>'
          )
          .join('') +
        '</select></label>'
      : '') +
    (note.nothing
      ? '<p>Nothing new was logged since the handover at ' +
        esc(pretty(note.last)) +
        '.</p>' +
        btn('Close', 'closeBox()')
      : '<p>This is posted in the chat for everyone. If something is missing, log it first.</p><div class="bubble fromKiko handoverNote"><div>' +
        esc(note.text) +
        '</div></div>' +
        '<div class=row>' +
        btn('Not yet', 'brief()') +
        btn(title, 'finishNow(' + i + ')', 'primary') +
        '</div>')
}
function finishNow(i) {
  remote.finish(i, (nothing) => {
    nav(3)
    toast(nothing ? 'Nothing new to hand over.' : 'Handover posted in the chat')
  })
}
function brief() {
  let list = filtered('home'),
    done = list.filter((t) => t.done),
    open = list.filter((t) => !t.done)
  let lines = [
    s.name,
    alerts() ? alerts() + ' unresolved · Review before handover' : 'No outstanding alerts',
    open.length + ' scheduled task' + (open.length === 1 ? '' : 's') + ' pending',
  ]
  if (s.handovers?.length)
    lines.push(
      'Handed over today: ' +
        s.handovers.map((h) => s.members[s.memberIds.indexOf(h.person)] + ' ' + pretty(h.time)).join(', ')
    )
  if (s.block != null)
    lines.push(
      'Block A · ' + blockTasks().filter((t) => t.done).length + '/12 dogs fed',
      ...(s.block === 3
        ? ['Review 11 possible repeat meals']
        : s.block === 2
          ? []
          : ['Check breakfast with Sarah'])
    )
  for (let c of s.concerns || [])
    lines.push(
      (c.urgent ? 'Urgent · ' : 'Health concern · ') +
        s.pets[c.pet].name +
        ' · ' +
        c.what +
        ' · Reported by ' +
        saidBy(s.messages[c.msg])
    )
  for (let r of s.repeats || []) if (!r.closed) lines.push(s.messages[r.id].text)
  for (let r of s.med) {
    if (
      r.outcome === 'Linked to existing record' ||
      (r.outcome === 'Given' && done.some((t) => t.source === r.confirmation))
    )
      continue
    lines.push(
      (r.outcome === 'Not given' ? 'Dose missed · ' : 'Medication · ') +
        s.messages[r.confirmation ?? r.id].text
    )
    if (r.followUp != null) lines.push(s.messages[r.followUp].text)
  }
  const health = healthToKnow()
  if (health.length) lines.push('\nHealth to know', ...health)
  lines.push(
    '\nStill open',
    ...(open.length ? summaryRows(open) : ['Nothing left to do today']),
    '\nCompleted care',
    ...(done.length ? summaryRows(done) : ['Nothing logged yet today'])
  )

  const cards = s.pets.flatMap((p, i) =>
    p.archived
      ? []
      : cardRows(i).map((r) =>
          [
            p.name,
            r.label,
            r.kind === 'cleaning'
              ? Records.cleaningText(r, localDay(), healthDate)
              : 'every day at ' + pretty(r.time),
            r.type,
            r.detail,
          ]
            .filter(Boolean)
            .join(' · ')
        )
  )
  if (cards.length) lines.push('\nCare cards', ...cards)
  const notes = s.pets.filter((p) => p.notes && !p.archived).map((p) => p.name + ' · ' + p.notes)
  if (notes.length) lines.push('\nCare notes', ...notes)
  box(
    s.centre ? 'Shift handover' : 'Sitter brief',
    '<div class=tools>' +
      (remote ? btn(finishLabel(), 'finishBox()', 'primary') : '') +
      btn('Copy brief', 'copyBrief()', 'soft') +
      (typeof Sheet !== 'undefined' && currentPets().length
        ? btn(
            pdfIcon +
              (currentPets().length === 1
                ? 'Download care card'
                : 'Download all ' + currentPets().length + ' care cards') +
              ' · PDF',
            'downloadCards(s.pets.flatMap((p,i)=>p.archived?[]:[i]),this)',
            'soft',
            'Download care cards as a PDF'
          )
        : '') +
      '</div><div id=summary style="white-space:pre-wrap">' +
      esc(lines.join('\n')) +
      '</div>' +
      warnings() +
      '<details><summary>View original messages</summary>' +
      ordered().map(bubble).join('') +
      '</details>'
  )
}
async function copyBrief() {
  try {
    await navigator.clipboard.writeText($('summary').textContent)
    toast('Brief copied')
  } catch {
    let r = document.createRange()
    r.selectNodeContents($('summary'))
    getSelection().removeAllRanges()
    getSelection().addRange(r)
    toast('Selected for copying')
  }
}

function clarify() {
  update(() => {
    s.block = 1
    msg(team[0], 'Just fed Max. All done.', '7:16 AM')
  })
}
function resolveFeed(all) {
  update(() => {
    s.block = all ? 3 : 2
    const task = blockTasks().find((t) => !t.done)
    task.done = true
    task.source = msg(team[0], all ? 'I fed all of Block A.' : 'Only Max.', '7:17 AM')
  })
}
function sources() {
  box('Original messages', ordered().map(bubble).join(''))
}
function medOpen(r) {
  return !r.outcome || (r.outcome === 'Not given' && !r.followUp)
}
function medHistory(p) {
  return s.med
    .map((r, i) =>
      p != null && r.pet !== p
        ? ''
        : '<div class=notice><b>' +
          (!r.outcome
            ? 'Medication unconfirmed'
            : r.outcome === 'Given'
              ? 'Medication given'
              : r.outcome === 'Linked to existing record'
                ? 'Existing record linked'
                : r.followUp
                  ? 'Missed dose · Follow-up recorded'
                  : 'Dose missed') +
          '</b>' +
          (r.outcome
            ? '<details><summary>Original message</summary>' + bubble(s.messages[r.id]) + '</details>'
            : bubble(s.messages[r.id])) +
          bubble(s.messages[r.confirmation]) +
          bubble(s.messages[r.followUp]) +
          (medOpen(r) ? btn('Review message', 'reviewMed(' + i + ')') : '') +
          '</div>'
    )
    .join('')
}
function reviewMed(i) {
  let r = s.med[i]
  if (!medOpen(r)) return
  if (limited())
    return box(
      'Waiting for confirmation',
      bubble(s.messages[r.confirmation ?? r.id]) +
        '<p>' +
        esc(bossName()) +
        ' can confirm this record. It stays open until then.</p>'
    )
  if (r.outcome)
    return form(
      'Dose missed',
      bubble(s.messages[r.confirmation]) +
        field('Document the follow-up', 'source') +
        '<small>Record who followed up and what happened. The original missed dose stays on file.</small>',
      (d) => {
        if (d.source.trim().length < 6) return toast('Describe the follow-up in more detail.')
        update(() => {
          r.followUp = msg(
            s.members[chatRole],
            s.pets[r.pet].name + ' · Missed dose follow-up · ' + d.source.trim()
          )
        })
      },
      'Close after follow-up'
    )
  box(
    'Review medication',
    bubble(s.messages[r.id]) +
      '<p>' +
      (r.pet == null
        ? 'Link this message to an animal first.'
        : esc(s.pets[r.pet].name) + ' · Check the original record.') +
      '</p><div class=decisions>' +
      btn('Keep unconfirmed', 'closeBox()', 'soft') +
      btn('Not given', 'verified(' + i + ',false)') +
      btn('Given', 'verified(' + i + ',true)') +
      '</div>'
  )
}
function verified(i, given, distinction = '') {
  if (remote?.defer(() => verified(i, given, distinction))) return
  let r = s.med[i],
    original = s.messages[r.id],
    locked = r.pet
  if (!s.pets.length) return toast('Add a profile first')
  if (r.outcome || limited()) return
  if (locked == null)
    return form(
      'Identify the animal',
      bubble(original) +
        select(
          'Animal',
          'pet',
          s.pets.map((p) => p.name),
          -1
        ).replace(
          '<select name="pet">',
          '<select name="pet" required><option value="">Select animal</option>'
        ),
      (d) => {
        if (!d.pet || !s.pets[d.pet]) return
        update(() => (r.pet = +d.pet))
        verified(i, given)
      },
      'Link animal and review'
    )
  if (given && !distinction && checkRepeat(locked, i, null, (reason) => verified(i, true, reason))) return
  let solo = !Records.reviewers(
      s.members.map((_, j) => ({ id: j, inactive: s.inactive[j], full: Records.fullKind(s.kinds?.[j]) })),
      s.team?.joined || [],
      !!s.demo
    ).some((c) => c.id !== r.author),
    author = original.by.replace(/ · Imported$/, '').toLowerCase()
  let allowed = s.members
    .map((name, j) => ({ name, j }))
    .filter(
      (a) =>
        !s.inactive[a.j] && speaks(a.j) && (solo || (a.name.toLowerCase() !== author && a.j !== r.author))
    )
  let reviewer = allowed.find((a) => a.j === chatRole)
  if (!allowed.length) return toast('Another caregiver must verify this record.', 6000)
  let animalField = '<h3>' + esc(s.pets[locked].name) + '</h3>' + (given ? matchDose(locked) : '')
  form(
    given ? 'Confirm given' : 'Confirm not given',
    bubble(original) +
      animalField +
      '<label>Verified by *<select name=by required>' +
      (reviewer ? '' : '<option value="">Select a different caregiver</option>') +
      allowed
        .map(
          (a) =>
            '<option value="' +
            a.j +
            '" ' +
            (a === reviewer ? 'selected' : '') +
            '>' +
            esc(a.name) +
            '</option>'
        )
        .join('') +
      '</select></label><small>' +
      (solo ? 'Document the original record you checked.' : 'A different caregiver must check the record.') +
      '</small>' +
      field(given ? 'Time given' : 'Time checked', 'when', clock(), true, 'time') +
      field('Record or caregiver checked', 'source') +
      '<label class=consent><input type=checkbox required name=checked> I checked the source and confirm this outcome.</label>',
    (d) => {
      let pet = locked
      if (
        r.outcome ||
        d.by === '' ||
        !s.pets[pet] ||
        !allowed.some((a) => a.j === +d.by) ||
        !d.checked ||
        !validTime(d.when) ||
        !validSource(d.source)
      )
        return toast('Check the animal, verifier, source and time.')
      update(() => {
        r.pet = pet
        r.outcome = given ? 'Given' : 'Not given'
        r.confirmation = msg(
          s.members[+d.by],
          s.pets[pet].name +
            ' · Medication · ' +
            r.outcome +
            ' · Checked with ' +
            d.source.trim() +
            (distinction ? ' · Separate record · ' + distinction : ''),
          d.when
        )
        Object.assign(s.messages[r.confirmation], { evidence: d.source, distinction })
        if (given) completeDose(d.scheduled, pet, r.confirmation)
      })
      toast(given ? 'Outcome recorded' : 'Dose missed · Follow-up needed')
    },
    'Save outcome'
  )
}
function validTime(time) {
  return /^\d{2}:[0-5]\d$/.test(time) && time <= clock()
}
function validSource(v) {
  return (v?.match(/[\p{L}\d]/gu) || []).length >= 4 && new Set(v.trim().toLowerCase()).size >= 3
}
function validateEntry(d) {
  if (d.arrived > localDay()) return ['arrived', 'Enter a date no later than today.']
  if (d.until && d.until < d.arrived) return ['until', 'Choose a date on or after arrival.']
  if (d.recorded > localDay()) return ['recorded', 'Enter a date no later than today.']
  if (d.follow && d.follow < d.recorded) return ['follow', 'Choose a date on or after the record.']
  if ('when' in d && !validTime(d.when)) return ['when', 'Choose a time no later than now.']
  if ('source' in d && (!validSource(d.source) || (!d.when && d.source.trim().length < 6)))
    return ['source', 'Enter a specific name or record reference.']
  if (d.days !== undefined && d.days !== '' && (!/^\d+$/.test(d.days) || !Number.isSafeInteger(+d.days)))
    return ['days', 'Enter zero or a positive whole number.']
  if (d.age && /[-−]\s*\d/.test(d.age)) return ['age', 'Age cannot be negative.']
}

function careChat(i) {
  nav(3)
  filter = 'pet:' + i
  render()
}
function duplicate() {
  if (s.triedMeal) return
  let t = s.tasks.find((a) => isToday(a) && meal(a) === 'breakfast')
  if (!t || t.cancelled || s.pets[t.pet].archived) return toast('This breakfast is no longer active.')
  repeat({ ...t, time: clock() }, t, -1, true)
  if (!remote) {
    s.triedMeal = true
    save()
    render()
  }
}
function tryMed() {
  if (s.triedMed) return
  sendNote(
    'I think ' +
      (currentPets().find((p) => p.name === 'Bella') || currentPets()[0]).name +
      ' had the tablet.',
    -1,
    true
  )
  if (!remote) {
    s.triedMed = true
    save()
    render()
  }
}
function mentions(text, name) {
  const norm = (v) =>
    ' ' +
    v
      .toLowerCase()
      .replace(/[^\p{L}\d]+/gu, ' ')
      .trim() +
    ' '
  return norm(text).includes(norm(name))
}
function record(by, text, time, importDay) {
  let id = msg(by, text, time)
  if (importDay) s.messages[id].importDay = importDay
  if (importDay ? medication(text) : Records.doseNews(text)) {
    let matches = s.pets.flatMap((p, i) => (mentions(text, p.name) ? [i] : []))
    s.med.push({ id, author: Records.memberNamed(s, by), pet: matches.length === 1 ? matches[0] : null })
  }
}
function readBack(m) {
  remote?.expect(m)
  if (remote?.defer(() => readBack(m))) return
  remote?.read(m)
}
// The chat box stays usable while a message is saved. One sent meanwhile waits its turn.
let outbox = []
function postNote(form, id) {
  const text = form.note.value
  if (!text.trim()) return
  form.note.value = ''
  outbox.push({ text, id })
  if (!remote?.busy()) nextNote()
}
function nextNote() {
  const note = outbox.shift()
  if (!note) return
  const key = scope
  if (!remote) return sendNote(note.text, note.id)
  remote.chatting(
    () => sendNote(note.text, note.id),
    (saved) => {
      if (saved && scope === key) return nextNote()
      // Nothing typed is lost when a save fails.
      const box = document.querySelector('#app input[name=note]'),
        back = [note, ...outbox].map((x) => x.text).join(' ')
      outbox = []
      if (box && scope === key) box.value = (back + ' ' + box.value).trim().slice(0, 500)
      else drafts.set(key, (back + ' ' + (drafts.get(key) || '')).trim().slice(0, 500))
    }
  )
}
function sendNote(text, id = -1, scenario = false) {
  if (!text.trim()) return
  let sent
  if (s.pets[id] && !mentions(text, s.pets[id].name)) text = s.pets[id].name + ' · ' + text
  update(() => {
    if (scenario) s.triedMed = true
    record(s.members[chatRole], text.trim())
    sent = s.messages.at(-1)
  })
  if (remote && sent) readBack(sent)
}
function pasteChat() {
  box(
    'Chat import preview',
    `<p>Use fictional messages. Check the preview for names.</p><textarea id=paste rows=5 aria-label="Paste sample messages"></textarea>${(s.demo ? btn('Load sample', 'loadSample()') : '') + btn('Preview masked text', 'mask()', 'primary')}<p id=masked style="white-space:pre-line"></p><div id=addNote></div>`
  )
}
function loadSample() {
  $('paste').value =
    '+1 202 555 0123: I checked the water bowls.\\n+1 202 555 0144: Thanks, I’ll check again later.'.replace(
      '\\n',
      '\n'
    )
}
// Consume a complete timestamp before looking for the sender's colon.
const pasteLimit = 5000
const chatDate = String.raw`\d{1,4}[/.-]\d{1,2}(?:[/.-]\d{1,4})?`
const chatClock = String.raw`(?:(?:0?[1-9]|1[0-2]):[0-5]\d(?::[0-5]\d)?\s*[ap]m|(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?)`
const stampPattern = new RegExp(
  String.raw`^(?:(?:${chatDate})[,\s]+(${chatClock})|(${chatClock})(?:[,\s]+${chatDate})?)$`,
  'i'
)
const exportPattern = new RegExp(
  String.raw`^((?:${chatDate}[,\s]+)?(${chatClock}))\s+(?:[-–—]\s*)?(.+)$`,
  'i'
)
function chatHeader(line) {
  const clean = line.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').trimStart()
  const bracket = clean.match(/^\[([^\]]+)\]\s*(?:[-–—]\s*)?(.+)$/)
  if (bracket && /^\s*\d/.test(bracket[1])) {
    const time = bracket[1].trim().match(stampPattern)
    return {
      prefix: clean.slice(0, -bracket[2].length),
      rest: bracket[2],
      time: time?.[1] || time?.[2] || 'Time unknown',
      valid: !!time,
    }
  }
  const exported = clean.match(exportPattern)
  if (exported)
    return { prefix: clean.slice(0, -exported[3].length), rest: exported[3], time: exported[2], valid: true }
  return null
}
function mask() {
  const hide = (text) =>
    text
      .replace(/[\w.+%-]+@[\w.-]+\.[a-z]{2,}/gi, '[email hidden]')
      .replace(/\+?\d[\d ().-]{6,}\d/g, '[number hidden]')
  const pasted = $('paste').value.trim()
  if (!pasted) {
    $('masked').textContent = 'Paste some messages first.'
    return $('paste').focus()
  }
  $('paste').oninput = () => {
    $('masked').textContent = $('addNote').innerHTML = ''
  }
  // A cut-off chat would lose messages without anyone noticing.
  if (pasted.length > pasteLimit) {
    $('masked').textContent = ''
    $('addNote').innerHTML =
      '<p class=notice>This chat has ' +
      pasted.length.toLocaleString('en') +
      ' characters. Paste up to ' +
      pasteLimit.toLocaleString('en') +
      ' at a time, so no message is lost.</p>'
    return
  }
  const v = pasted
    .split(/\r?\n/)
    .map((line) => {
      const h = chatHeader(line)
      return h?.valid ? h.prefix + hide(h.rest) : hide(line)
    })
    .join('\n')
    .trim()
  $('masked').textContent = v
  const unclear = remote && importOrder(v.split('\n').map((line) => chatHeader(line)?.prefix)).unclear
  $('addNote').innerHTML = v
    ? (unclear
        ? '<label>How is ' +
          esc(unclear) +
          ' written?<select id=dateOrder><option value="">Choose</option><option value=day>Day first: ' +
          shortDate(importDate(unclear, 'day')) +
          '</option><option value=month>Month first: ' +
          shortDate(importDate(unclear, 'month')) +
          '</option></select></label>'
        : '') + btn('Import messages', 'importChat()')
    : ''
}
const dateParts = (prefix) =>
  prefix
    ?.match(new RegExp(chatDate))?.[0]
    .split(/[/.\-]/)
    .map(Number)
// One chat uses one date style, so a clear date such as 14/02 settles the others.
function importOrder(prefixes) {
  const all = prefixes.filter((x) => dateParts(x) && dateParts(x)[0] <= 31),
    day = all.some((x) => dateParts(x)[0] > 12),
    month = all.some((x) => dateParts(x)[1] > 12)
  if (day !== month) return { order: day ? 'day' : 'month' }
  const either = all.find((x) => {
    const [a, b] = dateParts(x)
    return a <= 12 && b <= 12 && a !== b
  })
  return { order: 'day', unclear: either?.match(new RegExp(chatDate))[0] }
}
function importDate(prefix, order = 'day') {
  const parts = dateParts(prefix)
  if (!parts) return ''
  let [a, b, c] = parts
  let year = Number(localDay().slice(0, 4))
  if (a > 31) [a, c] = [c, a]
  else if (b > 12 || (order === 'month' && a <= 12)) [a, b] = [b, a]
  const day = [
    c === undefined ? year : c < 100 ? 2000 + c : c,
    String(b).padStart(2, '0'),
    String(a).padStart(2, '0'),
  ].join('-')
  // 31 February is not a date. The message is still imported.
  const at = new Date(day + 'T00:00:00Z')
  return !isNaN(at) && at.toISOString().slice(0, 10) === day ? day : ''
}
function importChat() {
  const choice = $('dateOrder')
  if (choice && !choice.value) return toast('Choose how the dates are written first.')
  const lines = $('masked').textContent.split(/\r?\n/)
  const headers = lines.map(chatHeader),
    stamped = headers.some(Boolean),
    order = choice?.value || importOrder(headers.map((h) => h?.prefix)).order,
    rows = []
  let undated = 0
  lines.forEach((line, i) => {
    const h = headers[i]
    // A timestamped export needs a new header to start a new message.
    const sender = (h?.rest ?? line).match(/^([^:]{1,70}):\s*(.*)$/)
    const name = sender?.[1].trim()
    const plain =
      !stamped &&
      name &&
      !/^(?:notes?|time|update|reminder|details|ps|\d+|https?)$/i.test(name) &&
      !/^\s/.test(line) &&
      !/^\[?\d/.test(name)
    if (h || plain) {
      const importDay = remote ? importDate(h?.prefix, order) : ''
      if (remote && !importDay && dateParts(h?.prefix)) undated++
      rows.push({
        importDay,
        by: name ? name + ' · Imported' : 'Imported',
        text: name ? sender[2] : line,
        time: h?.time || 'Time unknown',
      })
    } else if (rows.length) rows.at(-1).text += '\n' + line
    else if (line.trim()) rows.push({ by: 'Imported', text: line, time: 'Time unknown' })
  })
  if (rows.length) update(() => rows.forEach((r) => record(r.by, r.text, r.time, r.importDay)))
  if (undated)
    toast(
      undated === 1
        ? 'One message had an impossible date, so it is under today.'
        : undated + ' messages had impossible dates, so they are under today.',
      5000
    )
}
function showAnswers() {
  let el = $('response')
  el.innerHTML = (s.asks || [])
    .map(
      (entry, i) =>
        '<div class="bubble mine">' +
        esc(entry.question) +
        '</div><div class=bubble><b>Kiko</b>' +
        entry.answer +
        '</div>' +
        (entry.chat
          ? '<div class=drafts>' + btn('Send to Chat', 'sendAsk(' + i + ')', 'soft') + '</div>'
          : '') +
        (entry.drafts?.length
          ? '<div class=drafts>' +
            entry.drafts
              .map((f, j) =>
                (
                  f.unnamed
                    ? f.saved
                    : s.pets.some((p) => !p.archived && p.name.toLowerCase() === f.name.toLowerCase())
                )
                  ? '<small>✓ ' + esc(f.name) + ' is saved.</small>'
                  : btn('Review ' + esc(f.name) + '’s profile', 'reviewAsk(' + i + ',' + j + ')', 'soft')
              )
              .join('') +
            '</div>'
          : '')
    )
    .join('')
  el.scrollTop = el.scrollHeight
  // On a short screen the question box floats over the last lines, so move them above it.
  const over = el.getBoundingClientRect().bottom - el.nextElementSibling.getBoundingClientRect().top
  if (over > 0) el.closest('dialog').scrollTop += over
}
function kiko() {
  requestAnimationFrame(() => Crew.greet(document.querySelector('dialog .dialogBody .friend')))
  box(
    'Ask Kiko',
    `<div class=center>${av(8, 105)}<p>${remote?.ai() ? 'Ask anything about today’s care or your records.' : 'Ask about tasks, meals or alerts.'}</p></div><div class=tools>${btn('Care and hygiene', 'chooseGuide()') + btn('What’s left today?', `ask('pending')`) + btn('Who fed them?', `ask('fed')`) + btn('Any alerts?', `ask('alerts')`)}</div>${askList()}<div id=response></div><form class=send onsubmit="event.preventDefault();ask(this.q.value)"><input name=q maxlength=300 placeholder="Ask about today’s care" aria-label="Question"><button class=primary>Ask</button></form>${btn('Take a tour', 'startTour()', 'full') + btn(handover(), 'brief()', 'soft full')}`
  )
  showAnswers()
}
// Kiko sees the last few questions, so a follow-up like "and Leo?" makes sense.
function earlierAsks() {
  return (s.asks || [])
    .slice(-4)
    .map((x) => ({
      question: x.question.slice(0, 400),
      answer: new DOMParser()
        .parseFromString(x.answer.replace(/<br>|<\/p>|<\/h3>/g, '$&\n'), 'text/html')
        .body.textContent.trim()
        .slice(0, 1000),
      ...(x.chat && !x.post ? { unsent: true } : {}),
    }))
    .filter((x) => x.question && x.answer)
}
// Posts a request from Ask Kiko in Chat, in the person's own words. Kiko acts on it there.
function sendAsk(i) {
  const entry = s.asks[i]
  if (!entry?.chat) return
  let sent
  update(() => {
    record(s.members[chatRole], entry.post || entry.question)
    sent = s.messages.at(-1)
  })
  const show = () => {
    if (remote.defer(show)) return
    entry.chat = false
    entry.answer = '<p>✓ Sent to Chat.</p>'
    nav(3)
    remote.read(sent)
  }
  if (sent) remote.expect(sent)
  if (sent) show()
}
// Opens the profile Kiko drafted from a request here. Saving it stays the person's choice.
function reviewAsk(i, j) {
  const f = s.asks[i]?.drafts?.[j]
  if (!f) return
  addPet(-1, 'manual', { fields: f })
  if ($('editor')) fillAll(entriesOf(f), 'Ask Kiko', f.records || [], f.care)
}
async function askKiko(q) {
  const form = document.querySelector('dialog .send'),
    where = s
  if (form.busy) return
  const before = earlierAsks()
  form.busy = true
  const entry = { question: q, answer: '<p>Kiko is checking the records…</p>' }
  ;(s.asks ??= []).push(entry)
  s.asks = s.asks.slice(-12)
  showAnswers()
  form.q.value = ''
  const { answer, chat, post, drafts } = await remote.ask(q, before)
  form.busy = false
  where.asks = where.asks.filter((x) => x !== entry)
  if (s !== where) s.asks = (s.asks || []).filter((x) => x !== entry)
  if (answer)
    (s.asks ??= []).push({
      question: q,
      answer: '<p>' + esc(answer).replaceAll('\n', '<br>') + '</p>',
      chat: !!chat,
      post,
      drafts,
    })
  if (!form.isConnected) return
  if (answer) showAnswers()
  else {
    ask(q, true)
    toast('Kiko is busy. This answer uses simple rules.', 6000)
  }
}
function ask(q, simple = false) {
  q = q.trim()
  if (!q) return toast('Enter a question.')
  if (
    !simple &&
    remote?.ai() &&
    !['pending', 'fed', 'alerts'].includes(q) &&
    !/\btour\b|show me around/i.test(q)
  )
    return askKiko(q)
  if (/\btour\b|show me around|how (do|can) i use|walk me through/i.test(q)) return startTour()
  let feed = /fed|feed|breakfast|meal/i.test(q),
    pet = s.pets.findIndex((p) => q.toLowerCase().includes(p.name.toLowerCase()))
  if (
    /hygiene|groom|cleaning|preventive|medical care|care guide|health check|vaccin|medical history|care for/i.test(
      q
    )
  ) {
    const matches = s.pets.flatMap((p, i) => (!p.archived && mentions(q, p.name) ? [i] : []))
    if (matches.length === 1)
      return /history/i.test(q) ? profile(matches[0], 'medical') : openGuide(matches[0])
    const kind = types.findIndex((n) => mentions(q, n))
    return kind >= 0 ? openGuide(kind, true) : chooseGuide()
  }
  let list = activeTasks().filter(
    (t) =>
      (pet < 0 || t.pet === pet) && (feed ? t.done && /breakfast|feed|dinner|meal/i.test(t.label) : !t.done)
  )
  let answer = /alert|medic|tablet/i.test(q)
    ? warnings() || 'No alerts.'
    : feed || /pending|task|open|next|today|left/i.test(q)
      ? (!feed ? warnings() : '') +
        list
          .map(
            (t) =>
              `<p>${esc(s.pets[t.pet].name + ' · ' + t.label + ' · ' + (t.done ? saidBy(s.messages[t.source]) : s.members[t.owner]))} · ${esc(pretty(taskTime(t)))}</p>`
          )
          .join('') +
        btn('View source', 'sources()') +
        (list.length
          ? ''
          : `<p>${feed ? 'No meals are logged today yet.' : 'Nothing is left to do today.'}</p>`)
      : '<p>Try one of the sample questions above.</p>'
  let question =
    new Map([
      ['fed', 'Who fed them?'],
      ['alerts', 'Any alerts?'],
      ['pending', 'What’s left today?'],
    ]).get(q) || q
  ;(s.asks ??= []).push({ question, answer: answer.replace(/<button[^>]*>[^<]*<\/button>/g, '') })
  s.asks = s.asks.slice(-12)
  showAnswers()
  document.querySelector('input[name=q]').value = ''
}
if (remote?.joinToken()) page = 'join'
render()
if (remote) {
  remote.init()
  setInterval(remote.tick, 3000)
  // A waiting task becomes late as time passes, even when nobody saves anything.
  setInterval(() => {
    if (page === 'space' && s && tab === 2 && planView === 'table' && !$('modal').open && !tour) refresh()
  }, 60000)
  addEventListener('hashchange', () => {
    if (remote.joinToken()) {
      closeBox()
      page = 'join'
      render()
      remote.peek()
    }
  })
  addEventListener('focus', () => {
    remote.active()
    remote.tick()
  })
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, remote.active, { passive: true })
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      remote.active()
      remote.tick()
    }
  })
} else if (location.hash === '#shelter') {
  env = 'demo'
  start('shelter')
}
