// The chat page: messages with what they saved, search, filters and older messages.
const PAGE = 40
let chatFind = '',
  chatShow = '',
  chatOpen = false,
  chatMore = PAGE
const panelShut = new Set()
function keepPanel(el) {
  panelShut[el.open ? 'delete' : 'add'](el.dataset.panel)
}
const foldPanel = (key, title, body) =>
  '<details class="fold sidePanel" data-panel=' +
  key +
  ' ontoggle="keepPanel(this)"' +
  (panelShut.has(key) ? '' : ' open') +
  '><summary><b class=grow>' +
  title +
  '</b></summary>' +
  body +
  '</details>'
// A message needs review while something it reported is still open.
function needsReview(m) {
  const at = s.messages.indexOf(m)
  return (
    s.med.some((r) => r.id === at && medOpen(r)) ||
    (s.concerns || []).some((c) => c.msg === at) ||
    (s.repeats || []).some((r) => !r.closed && r.id === at) ||
    (!limited() && (s.proposals || []).some((p) => p.msg === at))
  )
}
const savedCare = (m) => {
  const at = s.messages.indexOf(m)
  return (
    s.tasks.some((t) => t.done && t.source === at) ||
    (s.past || []).some((t) => t.done && t.msg === at) ||
    givenAt(at).length > 0
  )
}
const chatFilters = [
  ['', 'All', () => true],
  ['care', 'Care saved', savedCare],
  ['review', 'Needs review', needsReview],
]
// Messages from different days are separated by the date.
function withDays(list) {
  return list
    .map(
      (m, n) =>
        (m.day && m.day !== list[n - 1]?.day
          ? `<div class=dayLine><span>${m.day === localDay() ? 'Today' : m.day === localDay(-1) ? 'Yesterday' : dayName(m.day, 'long')} · ${healthDate(m.day)}</span></div>`
          : '') +
        '<div class=msg>' +
        chatBubble(m) +
        '</div>'
    )
    .join('')
}
function findMessages(q) {
  const first = !chatFind.trim() && q.trim() && chatMore < s.messages.length
  chatFind = q
  // Search looks through every message, not only the newest ones on the page.
  if (first) {
    chatMore = Infinity
    refresh()
  }
  const word = q.trim().toLowerCase()
  let n = 0,
    line = null
  for (const x of $('feed').children) {
    if (x.className === 'dayLine') {
      line = x
      x.hidden = true
    } else if (x.className === 'msg') {
      x.hidden = !x.textContent.toLowerCase().includes(word)
      if (!x.hidden) {
        n++
        if (line) line.hidden = false
      }
    }
  }
  $('noMessages').hidden = n > 0 || !word
}
function showOlder() {
  const feed = $('feed'),
    below = feed.scrollHeight - feed.scrollTop
  chatMore += PAGE
  render()
  $('feed').scrollTop = $('feed').scrollHeight - below
}
// Ready-made words for the care that is due next. They go in the box and are never sent by themselves.
function quickNotes(id) {
  const now = minutes(clock()),
    open = activeTasks()
      .filter(
        (t) =>
          !t.done &&
          !medication(t.label) &&
          (id < 0 || t.pet === id) &&
          (t.blockA || minutes(t.time) <= now + 60) &&
          (t.blockA || t.owner === chatRole)
      )
      .sort((a, b) => !!b.blockA - !!a.blockA || minutes(a.time) - minutes(b.time))
  const words = (t) =>
    ['breakfast', 'lunch', 'dinner'].includes(t.label.toLowerCase())
      ? 'I fed ' + s.pets[t.pet].name + ' ' + t.label.toLowerCase() + '.'
      : t.label + ' is done for ' + s.pets[t.pet].name + '.'
  return [...open.slice(0, 2).map(words), ...(activeTasks().length ? ['What is left today?'] : [])]
}
function fillNote(button) {
  const box = document.querySelector('#app input[name=note]')
  box.value = button.textContent
  box.focus()
}
function chat() {
  let id = filter?.startsWith('pet:') ? +filter.slice(4) : -1,
    p = s.pets[id]
  const everything = ordered(true),
    keep = chatFilters.find((x) => x[0] === chatShow)[2],
    all = (
      p
        ? everything.filter(
            (m) =>
              mentions(m.text, p.name) ||
              s.tasks.some((t) => t.pet === id && s.messages[t.source] === m) ||
              s.med.some((r) => r.pet === id && s.messages[r.id] === m)
          )
        : everything
    ).filter(keep),
    shown = all.slice(-chatMore),
    alertHtml = warnings(),
    waiting = everything.filter(needsReview).length
  const tools =
    everything.length > 3
      ? `<details class="fold chatTools"${chatOpen ? ' open' : ''} ontoggle="chatOpen=this.open"><summary><b class=grow>Search and filter${waiting ? ' · ' + waiting + ' to review' : ''}</b></summary><input type=search placeholder="Search messages" aria-label="Search messages" value="${esc(chatFind)}" oninput="findMessages(this.value)"><div class=tools>${chatFilters
          .map(([k, label]) =>
            btn(
              label + (k === 'review' && waiting ? ' · ' + waiting : ''),
              `chatShow='${k}';render()`,
              chatShow === k ? 'active' : ''
            ).replace('<button', '<button aria-pressed=' + (chatShow === k))
          )
          .join('')}</div></details>`
      : ''
  const nothing = chatShow
    ? '<p>No messages here.</p>'
    : remote?.ai() && !s.pets.length
      ? '<p>Tell Kiko about your animals. For example: “Luna is a 3-year-old cat. She is allergic to fish.”</p>'
      : '<p>Write your first update.</p>'
  const actions = `${s.demo && !guestLimited() && currentPets().length && !s.triedMed ? btn('Check medication', 'tryMed()', 'soft full') : ''}${s.demo && !limited() && !s.centre && !s.triedMeal ? btn('Another breakfast?', 'duplicate()', 'soft full') : ''}${btn(handover(), 'brief()', 'full') + btn('View source', 'sources()', 'full') + (prev ? btn('Undo last change', 'undo()', 'full') : '')}<p class=foot>Log completed care in the planner.</p>`
  return `<div class=spread><h1>${s.centre ? 'Team' : 'Family'} chat</h1><div class=row>${canInvite() ? btn('Invite', 'inviteBox()', 'soft') : ''}${limited() ? '' : btn('Paste chat', 'pasteChat()')}</div></div><div class=sharedSlot>${sharedNote(true)}</div><div class="columns chatColumns"><section>${p ? '<div class=spread><h3>' + esc(p.name) + '</h3>' + btn('All messages', 'nav(3)', 'soft') + '</div>' : ''}<div class=chatToolsSlot>${tools}</div><div id=feed class=feed>${all.length > shown.length ? btn('Show older messages', 'showOlder()', 'soft full') : ''}${withDays(shown) || nothing}<p id=noMessages hidden>No matching messages.</p>${remote?.reading() ? '<div class="bubble fromKiko thinking" role=status><small>Kiko</small><div>Kiko is reading your message<span class=dots><i>.</i><i>.</i><i>.</i></span></div></div>' : ''}</div><div class=composer><div class=quickNotes>${quickNotes(
    p ? id : -1
  )
    .map((x) => btn(esc(x), 'fillNote(this)'))
    .join(
      ''
    )}</div><form class=send onsubmit="event.preventDefault();postNote(this,${id})"><input name=note required maxlength=500 aria-label="Message" placeholder="Message the ${s.centre ? 'team' : 'family'}"><button class=primary>Send</button></form></div>${speakField()}<small>Messages are kept for 7 days after the owner last opened FaunaRelay.${remote?.ai() ? ' Kiko reads new messages with Google Gemini, or Cloudflare AI as a backup, so use fictional details.' : ''}</small></section><div>${board()}${alertHtml ? foldPanel('alerts', 'Alerts · ' + alerts(), alertHtml) : ''}${foldPanel('actions', s.demo && !guestLimited() && (!s.triedMed || (!s.centre && !s.sitter && !s.triedMeal)) ? 'Try a scenario' : 'Care records', actions)}</div></div>`
}
