const version = '1.2.0'
let env = '',
  tour = null,
  restore = null,
  profileDraft
const namesByMode = { demo: 'Demo', guest: 'Guest', personal: 'Personal preview' }
function badge() {
  return env ? `<span class="badge ${env}">${namesByMode[env]}</span>` : ''
}
function enterMode(key) {
  env = key
  scope = ''
  s = null
  prev = null
  historyStack = []
  go('choose')
}
function yard(where, cast = [], real = false) {
  let house = where === 'home',
    wild = where === 'wild',
    walls = house ? '#ffedbf' : wild ? '#cb9568' : '#fff9e8',
    roof = house ? '#ce7350' : wild ? '#436955' : '#4f8983'
  let tree = `<path d="M0 0V-65" stroke="#906346" stroke-width="7"/>${wild ? '<path d="M-33 -15L-18 -44H-27L0 -106L27 -44H18L33 -15Z" fill="#557f5b"/>' : '<ellipse cy="-58" rx="30" ry="41" fill="#78ab65"/><ellipse cx="-10" cy="-68" rx="20" ry="27" fill="#95c279"/>'}`
  let windowArt = `<rect width="35" height="33" rx="6" fill="#8fbab8" stroke="#fff8df" stroke-width="4"/><path d="M17 0v33M0 16h35" stroke="#fff8df" stroke-width="3"/>`
  let building = `<svg class=yardbg viewBox="0 0 400 214" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><rect width="400" height="214" fill="${wild ? '#c8e0cf' : '#d6eeec'}"/><circle cx="315" cy="43" r="24" fill="#ffe89f"/><path class=cloud d="M15 52q0-16 21-17q20-36 48 0q29 0 29 17Z" fill="#ffffffb0"/><path d="M0 110Q80 66 191 106Q274 52 400 89V214H0Z" fill="#a8c98a"/><path d="M0 132Q260 102 400 123V214H0Z" fill="#d1dda2"/><g transform="translate(59 130)">${tree}</g><g transform="translate(337 127) scale(.86)">${tree}</g>
 ${house || wild ? '' : '<rect x="79" y="74" width="244" height="58" rx="6" fill="#f5dfb8"/><rect x="73" y="65" width="255" height="13" rx="5" fill="#4f8983"/><g transform="translate(92 87)">' + windowArt + '</g><g transform="translate(273 87)">' + windowArt + '</g>'}
 <rect x="137" y="65" width="126" height="68" rx="4" fill="${walls}"/><path d="M137 67L200 21L263 67Z" fill="${walls}"/><path d="M128 68L200 17L272 68" stroke="${roof}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" fill="none"/><g transform="translate(146 80) scale(.82)">${windowArt}</g><g transform="translate(225 80) scale(.82)">${windowArt}</g><path d="M184 133V95a16 16 0 0 1 32 0V133" fill="${roof}"/><circle cx="208" cy="112" r="2" fill="#ffe590"/>
 ${house ? '<path fill="#d6724d" d="M200 64Q178 48 196 46L200 50L204 46Q222 48 200 64"/>' : '<circle cx="200" cy="56" r="17" fill="#fff"/><g fill="#487665"><ellipse cx="200" cy="61" rx="8" ry="5"/><circle cx="191" cy="54" r="3"/><circle cx="197" cy="50" r="3"/><circle cx="204" cy="50" r="3"/><circle cx="209" cy="55" r="3"/></g>'}
 <path d="M183 132L112 214H294L216 132Z" fill="#f1d8ae"/><path d="M0 165Q90 137 185 170T400 159V214H0Z" fill="#bdd490"/><g fill="#fff9dc">${[15, 50, 85, 305, 351, 370].map((x, i) => `<circle cx="${x}" cy="${173 + (i % 3) * 9}" r="4"/>`).join('')}</g></svg>`
  let animals = cast
    .map((item, i) =>
      real
        ? btn(
            picture(item, 95) + `<span>${esc(item.name)}</span>`,
            'profile(' + s.pets.indexOf(item) + ')',
            'yardPet'
          )
        : Crew.art(item, Math.min(119, 360 / cast.length), cast.indexOf(item) === i ? 0 : i)
    )
    .join('')
  return `<div class="yard ${real ? 'actual' : ''}">${building}<div class="residents ${cast.length > 6 ? 'many' : ''}" style="--num:${cast.length || 1}">${animals}</div></div>`
}
function option(where, cast, title, desc, action, fn) {
  return btn(
    yard(where, cast) + `<div class=copy><strong>${title}</strong><p>${desc}</p><b>${action} →</b></div>`,
    fn,
    'tile choice'
  )
}
function hub() {
  if (page === 'modes')
    return (
      titlebar('welcome') +
      `<main class="wrap center"><h1>How would you like to start?</h1><div class=pair>${option('home', [0, 1], 'Explore demo', 'Try animals and care records.', 'Open demo', "enterMode('demo')") + option('home', [], 'Start from scratch', 'Create an empty workspace.', 'Get started', "enterMode('guest')")}</div><p class=foot>Changes are kept for 7 days after you last opened FaunaRelay. Uploads clear on refresh.</p></main>`
    )
  let demo = env === 'demo',
    mine = Object.keys(db.list).filter((key) => belongs(key, env))
  if (page === 'choose')
    return (
      titlebar(env === 'personal' ? 'welcome' : 'modes') +
      `<main class="wrap center"><h1>Choose your workspace</h1><div class=pair>${option('home', [0, 1], 'Family & home pets', 'Care for pets at home.', 'Family', 'pick(false)') + option('centre', [0, 1, 3, 2], 'Animal Centre', 'Coordinate care across shifts.', 'Animal Centre', 'pick(true)')}</div>${mine.length ? '<h2>Continue</h2><div class="tools centered">' + mine.map((k) => btn(esc(db.list[k].name) + ' · ' + db.list[k].pets.filter((p) => !p.archived).length + ' ' + (db.list[k].pets.filter((p) => !p.archived).length === 1 ? 'animal' : 'animals'), "start('" + k + "')")).join('') + '</div>' : ''}</main>`
    )
  let list = kind
    ? [
        ['Single species', 'Five dogs', [0, 0, 0, 0, 0], 'dogs'],
        ['Multiple species', '30 animals · Four species', [0, 1, 3, 2], 'shelter'],
        ['Wildlife rescue', 'Deer, owl, fox and tortoise', [10, 11, 12, 5], 'wild'],
      ]
    : [
        ['One pet', 'One dog', [0], 'family0'],
        ['Same species', 'Three cats', [1, 1, 1], 'family1'],
        ['Mixed species', 'Six pets · Six species', [0, 1, 2, 3, 4, 5], 'family2'],
      ]
  return (
    titlebar('choose') +
    `<main class="wrap center"><h1>${kind ? 'Select a centre type' : 'Select a pet setup'}</h1><div class=grid>${list.map(([label, desc, cast, key], i) => option(!kind ? 'home' : i === 2 ? 'wild' : 'centre', cast, label, demo ? desc : kind ? ['Care for one species.', 'Manage several species.', 'Track rescued wildlife.'][i] : ['Start with one pet.', 'Group similar pets.', 'Care for different animals.'][i], demo ? 'Open demo' : 'Create workspace', demo ? "start('" + key + "')" : 'createSpace(' + i + ')')).join('')}</div>${demo ? (kind ? btn('Open Willow Creek team chat', "start('shelter',3)", 'soft') : btn('Try the sitter demo', 'sitter()', 'soft')) : ''}</main>`
  )
}
function belongs(key, mode) {
  return mode === 'personal'
    ? key.startsWith('local')
    : mode === 'guest'
      ? /^(my|ws)/.test(key)
      : mode === 'demo' && !/^(my|local|ws)/.test(key)
}
function centreDemo(key) {
  let wild = key === 'wild'
  s = model(wild ? 'Cedar Woods Rescue' : 'Oak Hill Dog Shelter', true, true)
  s.kind = wild ? 2 : 0
  s.pets = (wild ? [10, 11, 12, 5] : [0, 0, 0, 0, 0]).map((v, i) =>
    animal(
      v,
      (wild ? ['Willow', 'Piper', 'Rusty', 'Shelby'] : ['Max', 'Cooper', 'Scout', 'Tucker', 'Riley'])[i],
      types[v],
      wild ? '' : 'Mixed breed',
      '',
      wild ? 'Wildlife intake' : 'Transfer',
      i + 2
    )
  )
  s.pets.forEach((p, i) => (p.tint = i % 5))
  seedPhotos()
  msg(team[0], 'I checked the first enclosure. The others still need a check.', '8:00 AM')
  s.tasks = s.pets.map((p, i) => task(i, 'Enclosure check', '08:00', i % team.length, !i, i ? -1 : 0))
  seedCentre(wild)
}
function createSpace(index) {
  form(
    'Name your workspace',
    field(kind ? 'Centre name' : 'Family name', 'name'),
    (d) => {
      let id = (env === 'personal' ? 'local' : 'my') + Date.now(),
        w = model(d.name.trim(), kind)
      w.kind = index
      if (env === 'personal') w.members[0] = account().name
      if (remote)
        return remote.open((env === 'personal' ? 'local' : 'my') + crypto.randomUUID(), 0, {
          name: w.name,
          centre: !!kind,
          kind: index,
          owner: w.members[0],
        })
      db.list[id] = w
      save()
      start(id)
    },
    'Create workspace'
  )
}
function start(key, initialTab = 0) {
  if (!belongs(key, env)) return
  if (remote) return remote.open(key, initialTab)
  historyStack = []
  scope = key
  if (!db.list[key]) {
    if (key === 'shelter') shelter()
    else if (['wild', 'dogs'].includes(key)) centreDemo(key)
    else if (/^family[012]$/.test(key)) family(Number(key.slice(-1)))
    else return go('choose')
    db.list[key] = s
    save()
  }
  s = db.list[key]
  resume()
  nav(initialTab)
  offerTour()
}
function account() {
  return db.user || { name: 'Emily Miller', email: 'emily@example.com', phone: '' }
}
function person(user = account(), size = 38) {
  let demo = env === 'demo' || (page === 'space' && !!s?.team?.shared),
    src =
      env === 'demo' && page === 'space' && s.members[chatRole] === people[0]
        ? 'emily.png'
        : env === 'personal' && uploads.get(user.photo)
  let name = demo && page === 'space' ? s.members[chatRole] : user.name
  let content = src
    ? `<img src="${esc(src)}" alt="">`
    : (env === 'personal' && !s?.team?.shared) || (demo && page === 'space')
      ? esc(
          name
            .trim()
            .split(/\s+/)
            .slice(0, 2)
            .map((n) => n[0])
            .join('')
            .toUpperCase()
        )
      : icon('Team')
  return `<span class=userpic style="--size:${size}px">${content}</span>`
}
function userButton() {
  return btn(person(), 'userMenu()', 'userButton', 'User profile')
}
function userMenu() {
  let personal = env === 'personal',
    demo = env === 'demo',
    inside = page === 'space'
  box(
    personal ? 'Personal preview' : demo ? 'Demo profile' : 'Guest profile',
    `<div class="row identity">${person(account(), 58)}<div><b>${personal ? esc(account().name) : (demo || s?.team?.shared) && inside ? esc(s.members[chatRole]) : demo ? 'Demo visitor' : 'Guest user'}</b><small>${personal ? esc(account().email) : (demo || s?.team?.shared) && inside ? 'Speaking as · ' + esc(s.roles[chatRole]) : 'Temporary session'}</small></div></div>
 <p>Changes are kept for 7 days after you last opened FaunaRelay. Uploads clear on refresh.</p>
 ${personal ? btn('My profile', 'editAccount()', 'full') : ''}
 ${btn('Settings', 'settings()', 'soft full')}
 ${inside ? btn('Take a tour', 'startTour()', 'full') : ''}
 ${btn('Switch workspace', "go('choose')", 'full')}
 ${personal ? btn('Log out of preview', "go('welcome')", 'full') : btn('Log in or sign up', 'accountPreview()', 'full') + btn('End guest session', 'endGuest()', 'full')}
 ${demo && inside && s.members[chatRole] === people[0] ? '<a class=record href="https://unsplash.com/photos/a-woman-smiling-and-posing-VIpzYdCJNgs" target=_blank rel=noopener>Photo on Unsplash</a>' : ''}`
  )
}
function endGuest() {
  box(
    'End guest session?',
    `<p>Clear your demo and blank workspaces for this guest session?</p>${Object.values(db.list).some((w) => w.team?.owner && w.team.shared) ? '<p class=notice>You shared a workspace. Ending the session closes it for everyone.</p>' : ''}${btn('Keep session', 'closeBox()') + btn('End session', 'clearGuests()', 'primary')}`
  )
}
function clearGuests() {
  if (remote) return remote.end()
  for (let k in db.list)
    if (!k.startsWith('local')) {
      histories.delete(k)
      delete db.list[k]
    }
  save()
  go('welcome')
}
function editAccount() {
  profileDraft = { ...account() }
  form(
    'My profile',
    `<div class="center accountPhoto" id=accountPhoto>${person(profileDraft, 86)}</div><label>Upload or replace photo<input type=file accept="image/jpeg,image/png,image/webp" onchange="personalPhoto(this)"><small>JPG, PNG or WebP · 8 MB max</small></label>${btn('Remove photo', 'personalPhoto()', 'soft')}<small>Preview only. Use fictional details.</small>` +
      field('Full name', 'name', profileDraft.name) +
      field('Email', 'email', profileDraft.email, true, 'email') +
      field('Phone (optional)', 'phone', profileDraft.phone, false, 'tel'),
    (d) => {
      if (/^kiko$/i.test(d.name.trim()) || d.name.includes(' · '))
        return rejectInput($('editor').elements.name, 'Use a name other than Kiko, without separators.')
      if (remote) return remote.previewProfile({ ...profileDraft, ...d, name: d.name.trim() })
      db.user = { ...profileDraft, ...d, name: d.name.trim() }
      for (let k in db.list) if (k.startsWith('local')) db.list[k].members[0] = db.user.name
      save()
      closeBox()
      render()
      toast('Profile updated in this tab')
    },
    'Save changes'
  )
}
function personalPhoto(input) {
  let key = input ? chooseFile(input) : ''
  if (input && !key) return
  profileDraft.photo = key
  if (!input) {
    let field = $('editor').querySelector('[type=file]')
    field.value = ''
    field.nextElementSibling.textContent = 'JPG, PNG or WebP · 8 MB max'
  }
  $('accountPhoto').innerHTML = person(profileDraft, 86)
}
let motionMode = 'auto'
try {
  let saved = localStorage.frMotion
  if (['on', 'off', 'auto'].includes(saved)) motionMode = saved
  else if (localStorage.frStill === '1') motionMode = 'off'
} catch {}
function applyMotion() {
  document.body.classList.toggle('still', motionMode === 'off')
  document.body.classList.toggle('motionOn', motionMode === 'on')
}
applyMotion()
function setMotion(mode) {
  motionMode = mode
  applyMotion()
  try {
    localStorage.frMotion = mode
  } catch {}
  Crew.sync()
  settings()
  if (mode === 'on')
    requestAnimationFrame(() => Crew.greet(document.querySelector('dialog .dialogBody .friend')))
}
function motionSettings() {
  let reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  let active = motionMode === 'on' || (motionMode === 'auto' && !reduced)
  return (
    '<div class="row">' +
    av(6, 62) +
    '<div class=grow><b>Character animation · ' +
    (active ? 'On' : 'Off') +
    '</b><small>' +
    (motionMode === 'auto'
      ? reduced
        ? 'Paused by your device setting.'
        : 'Follows your device setting.'
      : 'Saved for this browser.') +
    '</small></div></div>' +
    btn(
      active ? 'Pause animation' : 'Enable animation',
      "setMotion('" + (active ? 'off' : 'on') + "')",
      'full'
    ) +
    (motionMode !== 'auto' ? btn('Use device setting', "setMotion('auto')", 'plain full') : '')
  )
}
function settings() {
  let inside = page === 'space'
  box(
    'Settings',
    `<h3>Appearance</h3>${btn(document.body.classList.contains('dark') ? 'Use light mode' : 'Use dark mode', 'theme();settings()', 'full')}
 ${motionSettings()}
 ${inside ? '<h3>Workspace</h3>' + btn('Take a tour', 'startTour()', 'soft full') + btn(handover(), 'brief()', 'full') + (prev ? btn('Undo last change', 'undo()', 'full') : '') + (guestHere() ? btn('Leave workspace', 'leaveBox()', 'full') : btn(s.demo ? 'Reset demo' : 'Clear workspace', 'resetAsk()', 'full')) : ''}
 ${btn('Back to profile', 'userMenu()', 'plain full')}<small class="version center">FaunaRelay v${version}</small>`
  )
}

function tourKey() {
  return 'frTour4'
}
function remember(v) {
  if (['done', 'skip'].includes(v)) {
    db.toured = true
    save()
  }
  if (v === 'later') {
    ;(db.later ??= {})[tourKey()] = true
    save()
  }
  try {
    localStorage.setItem(tourKey(), v)
  } catch {}
}
function offerTour() {
  if (db.toured) return
  let saved
  try {
    saved = localStorage.getItem(tourKey())
  } catch {}
  if (['done', 'skip'].includes(saved) || (saved === 'later' && db.later?.[tourKey()])) return
  let index = Number(saved) || 0
  if (saved === 'later') saved = null
  box(
    'Hi, I’m Kiko!',
    `<div class=center>${av(7, 108)}<p>${saved ? 'Continue your tour?' : 'Want a quick tour?'}</p></div>${btn(saved ? 'Resume tour' : 'Start tour', 'startTour(' + index + ')', 'primary full') + btn('Maybe later', "remember('later');closeBox()", 'soft full') + btn('Skip tour', "remember('skip');closeBox()", 'plain full')}`
  )
  requestAnimationFrame(() => Crew.greet(document.querySelector('dialog .dialogBody .friend')))
}
function startTour(step = 0) {
  closeBox()
  let c = s.centre,
    d = s.demo,
    a = c ? 'animals' : 'pets'
  restore = { tab, filter, planView, planDay, scroll: scrollY, markup: $('app').firstElementChild }
  restore.markup.remove()
  const steps = [
    [
      0,
      '.stats',
      'Home',
      d
        ? c
          ? 'See the population and open alerts.'
          : 'Check today’s tasks and alerts.'
        : 'Your totals update as you add ' + a + '.',
    ],
    [
      1,
      'nav button:nth-child(2)',
      c ? 'Animals' : 'Pets',
      s.sitter
        ? 'Open Cooper’s profile.'
        : limited()
          ? 'Open a profile to see its care card.'
          : d
            ? c
              ? 'Filter by species and open a care record.'
              : 'Open a pet to see notes and routines.'
            : 'Choose Add profile to register your first ' + (c ? 'animal.' : 'pet.'),
    ],
    [
      1,
      '.content h1',
      'Care cards',
      'Each profile keeps meals, medicine, vaccines and cleaning. Download the full card as a PDF.',
    ],
    [1, '.content h1', 'Health records', 'Open a profile to see documents and medication reports.'],
    [
      2,
      'nav button:nth-child(3)',
      'Planner',
      c ? 'Assign each task to a caregiver.' : 'Plan meals, walks and appointments.',
    ],
    [
      2,
      '.planViews',
      'Planner table',
      'See meals, medicine, cleaning and vaccines for every ' +
        (c ? 'animal' : 'pet') +
        ', today and the next 6 days.',
      'table',
    ],
    [
      3,
      'nav button:nth-child(4)',
      c ? 'Team chat' : 'Family chat',
      s.block === 0
        ? 'Ask Sarah who still needs breakfast.'
        : 'Share updates and review alerts here. Kiko logs finished care for you.',
    ],
    ...(canInvite()
      ? [
          [
            3,
            '[onclick="inviteBox()"]',
            'Invite',
            'Share a link or QR code. People join without an account and start with limited access.',
          ],
        ]
      : []),
    [
      4,
      'nav button:nth-child(5)',
      c ? 'Care team' : 'Household',
      s.sitter
        ? 'Review your responsibilities.'
        : limited()
          ? 'See who is on the team and who is active now.'
          : c
            ? 'See who is active now and choose each person’s access.'
            : 'See who is active now and choose access for family and sitters.',
    ],
    [
      0,
      '.briefBtn',
      c ? 'Shift handover' : 'Sitter brief',
      'Copy a summary, or tap “' + finishLabel() + '” to post what you did in the chat.',
    ],
    [
      0,
      '[aria-label="Ask Kiko"]',
      'Ask Kiko',
      'Ask what’s left, or what someone did today. Type “Show me around” to replay.',
    ],
  ]
  tour = { step: Math.min(step, steps.length - 1), steps }
  tourStep(0)
}
function tourStep(dir) {
  tour.step += dir
  if (tour.step >= tour.steps.length) return stopTour('done')
  let [n, selector, title, body, view] = tour.steps[tour.step]
  tab = n
  filter = ''
  planView = view || 'list'
  planDay = 0
  render()
  remember(String(tour.step))
  let overlay = $('tour')
  $('app').inert = true
  overlay.hidden = false
  overlay.innerHTML = `<div id=focusRing></div><section id=guide role=dialog aria-modal=true aria-label="Kiko tour"><div class="spread loginRow">${brand()}${btn('Skip', "stopTour('skip')", 'plain')}</div><small>${tour.step + 1} of ${tour.steps.length}</small><h2>${title}</h2><p>${body}</p><div class=spread>${tour.step ? btn('Back', 'tourStep(-1)') : '<span></span>'}${btn(tour.step === tour.steps.length - 1 ? 'Finish' : 'Next', 'tourStep(1)', 'primary')}</div></section>`
  window.scrollTo(0, 0)
  placeTour()
  overlay.querySelector('.primary').focus({ preventScroll: true })
  requestAnimationFrame(() => Crew.greet(document.querySelector('#guide .friend')))
}
function placeTour() {
  if (!tour) return
  let target = document.querySelector(tour.steps[tour.step][1]) || document.querySelector('.content h1'),
    r = target.getBoundingClientRect(),
    ring = $('focusRing'),
    guide = $('guide')
  if (r.bottom > innerHeight) {
    target.scrollIntoView({ block: 'center' })
    r = target.getBoundingClientRect()
  }
  Object.assign(ring.style, {
    left: r.x - 3 + 'px',
    top: r.y - 4 + 'px',
    width: r.width + 6 + 'px',
    height: r.height + 8 + 'px',
  })
  let w = guide.offsetWidth,
    h = guide.offsetHeight
  let x = r.right + w + 28 < innerWidth && r.left < 230 ? r.right + 16 : (innerWidth - w) / 2
  let y = r.bottom + 16 + h < innerHeight ? r.bottom + 16 : r.y - h - 18
  guide.style.left = Math.max(8, x) + 'px'
  guide.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px'
}
function stopTour(result) {
  if (!tour) return
  if (result) remember(result)
  $('tour').hidden = true
  $('tour').innerHTML = ''
  $('app').inert = false
  tab = restore.tab
  filter = restore.filter
  planView = restore.planView
  planDay = restore.planDay
  $('app').replaceChildren(restore.markup)
  window.scrollTo(0, restore.scroll)
  tour = restore = null
  if (result === 'done') {
    toast('Tour complete. Replay from Settings.')
    requestAnimationFrame(() => Crew.greet(document.querySelector('.top .friend')))
  }
}
addEventListener('resize', placeTour)
addEventListener('keydown', (e) => {
  if (!tour) return
  if (e.key === 'Escape') stopTour('skip')
  if (e.key === 'Tab') {
    let b = [...$('guide').querySelectorAll('a,button')]
    e.preventDefault()
    b[(b.indexOf(document.activeElement) + (e.shiftKey ? -1 : 1) + b.length) % b.length].focus()
  }
})
function typePicker(selected) {
  let options = types.map((v, i) => [i, v]).sort((a, b) => (a[0] === 9) - (b[0] === 9))
  return `<div class=speciesBox><label>Animal type *<input type=search placeholder="Dog, fish, horse…" oninput="searchSpecies(this.value)"></label><div id=speciesCards>${options.map(([i, n]) => btn(Crew.art(i, 58) + esc(n), 'setSpecies(' + i + ')', i === selected ? 'active' : '')).join('')}</div><small id=noSpecies hidden>Choose Other and enter the species below.</small></div>`
}
function searchSpecies(q) {
  let count = 0
  let synonyms = {
    Dog: 'puppy canine',
    Cat: 'kitten feline',
    Bird: 'parrot budgie',
    Rabbit: 'bunny',
    Lizard: 'gecko reptile',
    Tortoise: 'reptile',
    Fish: 'aquatic goldfish',
    Frog: 'amphibian',
    Horse: 'pony equine',
    Hamster: 'rodent',
    Snake: 'reptile',
    Dolphin: 'aquatic',
    Other: 'custom exotic wildlife',
  }
  for (let b of $('speciesCards').children) {
    b.hidden = !(b.textContent + ' ' + (synonyms[b.textContent] || ''))
      .toLowerCase()
      .includes(q.trim().toLowerCase())
    if (!b.hidden) count++
  }
  $('noSpecies').hidden = count > 0
  if (!count) $('speciesCards').lastElementChild.hidden = false
}
function setSpecies(i) {
  let el = $('editor').elements.type
  if (i === 9 && !$('editor').elements.breed.value)
    $('editor').elements.breed.value = $('speciesCards')
      .previousElementSibling.querySelector('input')
      .value.trim()
      .slice(0, 120)
  el.value = i
  el.dispatchEvent(new Event('input', { bubbles: true }))
  el.onchange()
}
function petPreview() {
  let f = $('editor'),
    v = f.elements.type.value
  $('speciesCards').previousElementSibling.querySelector('input').setCustomValidity('')
  let temp = {
    i: v === '' ? 9 : +v,
    photo: draftPhoto || (!f.noPhoto && f.original.photo),
    sample: f.original.sample,
    nophoto: f.noPhoto || f.original.nophoto,
    bg: +f.elements.bg.value,
  }
  $('preview').innerHTML = picture(temp, 108)
  $('carePreview').innerHTML = v === '' ? '' : careGuide({ i: +v, type: types[v] })
  $('dropPhoto').hidden = !media(temp)
  careSpecies()
  if (s.centre) nameHint()
  for (let b of $('speciesCards').children) b.classList.toggle('active', b.textContent === types[v])
  requestAnimationFrame(() => Crew.greet(document.querySelector('#preview .friend')))
}
function removePetPhoto() {
  let f = $('editor')
  f.dirty = true
  f.noPhoto = true
  draftPhoto = ''
  f.querySelector('#petPhoto input').value = ''
  f.querySelector('#petPhoto small').textContent = 'JPG, PNG or WebP · 8 MB max'
  petPreview()
}
