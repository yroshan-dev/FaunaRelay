const Crew = (() => {
  const ellipse = (x, y, w, h, c, extra = '') =>
    `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${h}" fill="${c}" ${extra}/>`
  const path = (d, c, extra = '') => `<path d="${d}" fill="${c}" ${extra}/>`
  const line = (d, c = '#563529', w = 3) =>
    path(d, 'none', `stroke="${c}" stroke-width="${w}" stroke-linecap="round"`)
  const g = (key, html) => `<g data-part="${key}">${html}</g>`
  const templates = {},
    actors = new Set()
  function friend(name, kind, colors, message) {
    const dog = kind === 'dog',
      cat = kind === 'cat',
      k = !dog && !cat
    let defs = '',
      part = {}
    for (let [i, palette] of colors.entries()) {
      let id = kind + i
      defs += `<radialGradient id="${id}" cx="36%" cy="24%" r="82%"><stop stop-color="${palette[0]}"/><stop offset=".66" stop-color="${palette[1]}"/><stop offset="1" stop-color="${palette[2]}"/></radialGradient>`
      part[i] = 'url(#' + id + ')'
    }
    const { 0: fur, 1: accent, 2: light } = part
    let shadow = ellipse(150, 268, 105, 13, '#312016', 'opacity=".23" style="filter:blur(4px)"')
    let tail = dog
      ? path(
          'M191 247C254 251 299 196 263 146Q256 172 232 175Q241 167 234 150C211 179 243 211 178 209Z',
          fur
        ) + path('M235 222Q265 218 272 179Q276 226 221 238Z', light)
      : cat
        ? path('M184 260C251 271 298 236 268 211C252 197 235 211 218 222L174 235Z', accent) +
          ellipse(244, 238, 30, 20, fur)
        : ''
    let body = k
      ? ellipse(125, 248, 19, 23, accent) + ellipse(175, 248, 19, 23, accent)
      : ellipse(150, 229, 78, 38, accent)
    let arm = ''
    let trunk = k
      ? ellipse(150, 207, 52, 48, fur) +
        path('M150 182Q153 200 169 201Q153 205 150 221Q147 205 131 201Q147 200 150 182', '#ffd676')
      : path('M100 159C63 234 99 256 150 260C228 261 223 199 201 154Z', fur) +
        ellipse(150, 206, 38, 43, light)
    for (let side of [-1, 1]) {
      if (!k) {
        let x = 150 + side * 31
        trunk +=
          ellipse(x, 230, 20, 36, fur) +
          ellipse(x, 255, 24, 14, light) +
          line(`M${x - 6} 265v-6m11 6v-6`, '#ae795c77', 2)
      } else if (side === 1)
        arm = g(
          'wave',
          path('M181 191C183 175 207 174 228 176C254 178 254 208 229 210C201 213 183 207 181 191Z', fur)
        )
      else trunk += ellipse(99, 195, 17, 31, fur, 'transform="rotate(32 99 195)"')
    }

    let ears = '',
      features = ''
    for (let side of [-1, 1]) {
      let ear = k
        ? side < 0
          ? path('M124 77Q71 8 40 71Q25 110 6 101Q17 146 62 122Q78 100 124 77', accent) +
            line('M16 108C56 109 38 31 103 72', '#d0e99f', 5)
          : path('M165 66Q166 28 202 25Q231 24 226 4C272 40 231 91 165 66', accent) +
            line('M183 53Q186 40 211 39Q231 38 233 22', '#d0e99f', 5)
        : cat
          ? path('M70 113Q62 70 78 39Q110 45 131 77Z', fur) +
            path('M82 95Q77 69 83 53Q108 65 113 80Z', '#edac9f')
          : path('M101 64Q60 56 42 113C26 175 75 191 87 152Q92 101 101 64', accent) +
            path('M73 75Q47 104 56 143Q38 124 59 91Z', '#ffe7a777')
      ears += g(
        side < 0 ? 'left' : 'right',
        !k && side > 0 ? `<g transform="translate(300 0) scale(-1 1)">${ear}</g>` : ear
      )
      let x = 150 + side * (k ? 34 : 33),
        y = k ? 114 : 122
      let eyeColor = k ? '#214321' : cat ? '#477779' : '#603822'
      features += g(
        'blink',
        ellipse(x, y, cat ? 14 : 11, k ? 18 : 14, eyeColor) +
          g(
            'look',
            ellipse(x, y + 1, cat ? 10 : 9, 12, k ? '#18331b' : '#271f1c') +
              ellipse(x - 4, y - 5, 4.4, 5, '#fff') +
              ellipse(x + 4, y + 6, 2, 2, '#fff9de')
          )
      )
      if (cat) features += g('lid', line(`M${x - 12} 122q12 8 24 0`, '#513f36', 3.5))
      features += ellipse(x + side * 9, y + 24, 13, 6, '#ef9374', 'opacity=".36" style="filter:blur(2px)"')
      if (dog) features += line(`M${x - 8} 99q7 -6 15 -2`, '#aa6734', 4)
      if (cat)
        for (let i = 0; i < 3; i++)
          features += line(
            `M${150 + side * 45} ${151 + i * 5}l${side * 46} ${-12 + i * 11}`,
            '#99725c88',
            1.7
          )
    }
    let face = k
      ? ellipse(150, 116, 84, 68, fur) +
        path('M150 78C110 45 77 91 83 128C88 189 213 189 217 128C223 91 190 45 150 78Z', light)
      : path('M68 128C67 65 122 45 149 51C200 48 232 87 232 128Q248 184 150 192Q53 184 68 128', fur)
    if (dog)
      face +=
        path('M120 70Q126 45 148 43L142 52Q165 38 178 61L157 66Z', fur) + ellipse(150, 157, 40, 29, light)
    if (cat)
      face +=
        path('M125 58L139 76L143 52L153 80L164 55L171 78L184 57Q153 39 125 58', '#c6b3a065') +
        ellipse(150, 156, 33, 23, light)
    let mouth = k
      ? line('M140 137Q150 152 160 137', '#2a4424', 4)
      : cat
        ? path('M142 145Q150 140 158 145Q150 159 142 145', '#d98280') +
          line('M150 151q-5 12 -15 6M150 151q5 12 15 6', '#774331', 2.6)
        : path('M132 157Q150 164 168 157C165 187 136 187 132 157', '#572f26') +
          g(
            'tongue',
            path('M140 167Q150 163 160 167L159 178Q150 192 141 178Z', '#f58486') +
              line('M150 167v7', '#cf6769', 2)
          ) +
          path('M136 144C136 135 164 135 164 144Q150 166 136 144', '#432927') +
          ellipse(146, 142, 5, 2, '#986b5b')
    let head = g('head', (!dog ? ears : '') + face + (dog ? ears : '') + features + mouth)
    let star = path('M0 -12Q2 -2 10 0Q2 2 0 12Q-2 2 -10 0Q-2 -2 0 -12', '#f6ba44')
    templates[kind] =
      `<svg viewBox="0 0 300 285" aria-hidden="true"><defs>${defs}</defs>${shadow + g('jump', g('tail', tail) + body + g('breathe', trunk) + head + arm) + g('spark', star)}</svg>`
  }
  friend(
    'Cooper',
    'dog',
    [
      ['#fff0bd', '#f5bf6b', '#ce823a'],
      ['#f6c171', '#d78c41', '#aa5b26'],
      ['#fff6d8', '#ffdea3', '#edb168'],
    ],
    'Cooper spotted you. That tail gives him away!'
  )
  friend(
    'Bella',
    'cat',
    [
      ['#fffff9', '#f8ebdd', '#d4ba9f'],
      ['#fff7eb', '#e4ceb8', '#bba089'],
      ['#fff', '#fff9ef', '#e9d6c6'],
    ],
    'Bella sends you a slow blink.'
  )
  friend(
    'Kiko',
    'kiko',
    [
      ['#d8f6a5', '#8bc56b', '#478448'],
      ['#bbe683', '#69ac52', '#306b3d'],
      ['#fffdeb', '#fff0cf', '#f0c892'],
    ],
    'Kiko waves hello. Welcome to FaunaRelay!'
  )
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  let paused = false,
    frame,
    point = null,
    serial = 0,
    lastFrame = 0
  function track(e) {
    point = [e.clientX, e.clientY, performance.now()]
  }
  document.addEventListener('pointermove', track)
  document.addEventListener('pointerdown', track)
  function ease(start, end, time) {
    let u = Math.min(1, Math.max(0, (time - start) / (end - start)))
    return u * u * (3 - 2 * u)
  }
  function animate(now) {
    lastFrame = now
    let t = now / 1000
    for (let a of actors) {
      if (!a.el.isConnected) {
        detach(a)
        continue
      }
      if (!a.visible && !paused) continue
      let { set, k, cat, dog } = a,
        dt = (now - a.last) / 1000,
        active = dt >= 0 && dt < 1.65 && !paused,
        phase = active ? Math.sin((dt * Math.PI) / 1.65) : 0
      let settle = active ? phase * phase : 0
      let wave = paused ? 0 : Math.sin(t * 2 + a.offset),
        bob = paused ? 0 : Math.sin(t * 1.9 + a.offset)
      let dx = 0,
        dy = 0
      if (point && now - point[2] < 2400 && !paused) {
        let r = a.el.getBoundingClientRect()
        dx = Math.tanh((point[0] - r.x - r.width / 2) / 145)
        dy = Math.tanh((point[1] - r.y - r.height * 0.42) / 120)
      }
      a.x = paused ? 0 : a.x + (dx - a.x) * 0.12
      a.y = paused ? 0 : a.y + (dy - a.y) * 0.12
      let close = 1
      if (!paused) {
        let elapsed = t - a.blink,
          len = cat ? 0.34 : 0.18
        if (elapsed > len) a.blink = t + 2.2 + Math.random() * 4
        else if (elapsed > 0) close = 1 - Math.sin((elapsed / len) * Math.PI)
        if (cat && active) close = 1 - ease(0.12, 0.57, dt) + ease(0.8, 1.38, dt)
      }
      if (a.species >= 2) {
        moveAnimal(a.species, set, wave, bob, settle, close, a.x, a.y)
        continue
      }
      let y = k ? 114 : 122
      set('blink', `translate(0 ${y}) scale(1 ${Math.max(0.08, close)}) translate(0 -${y})`)
      if (cat) {
        set('lid', `translate(0 122) scale(1 ${1 - ease(0.05, 0.35, close)}) translate(0 -122)`)
        set('blink', `translate(0 122) scale(1 ${close * ease(0.15, 0.36, close)}) translate(0 -122)`)
      }
      set('look', `translate(${a.x * 3} ${a.y * 2})`)
      set('jump', `translate(0 ${k ? -2 * settle : 0})`)
      set('breathe', `translate(0 252) scale(1 ${1 + bob * (dog ? 0.024 : 0.013)}) translate(0 -252)`)
      if (dog) {
        set(
          'head',
          `translate(${a.x * 3} ${bob * 2 + 2 * a.y}) rotate(${wave * 1.6 + a.x * 4 + phase * 16} 150 160)`
        )
        set('left', `rotate(${wave * 3 + phase * 6} 96 79)`)
        set('right', `rotate(${-wave * 3 - phase * 12} 205 79)`)
        set('tail', `rotate(${wave * 5 + phase * 22 * Math.sin(dt * 17)} 194 244)`)
      } else {
        // Ears and leaves follow the skull as a single shape.
        set(
          'head',
          `translate(${a.x * 1.6} ${bob + 1.1 * a.y + (cat ? 3 : 1) * settle}) rotate(${a.x * 2 + settle * (k ? -3 : 1.5)} 150 160)`
        )
        if (cat) set('tail', `rotate(${wave * 0.7 - settle * 4} 194 244)`)
        if (k) {
          let lift = active ? ease(0, 0.48, dt) - ease(1.15, 1.65, dt) : 0
          let hello = active
            ? Math.sin((2 * Math.PI * (dt - 0.48)) / 0.68) * ease(0.32, 0.55, dt) * (1 - ease(1.04, 1.26, dt))
            : 0
          set('wave', `rotate(${54 - 87 * lift + 10 * hello} 193 193)`)
        }
      }
      set('tongue', `translate(0 ${phase * 3 + wave})`)

      set('spark', `translate(244 ${82 - phase * 28}) scale(${phase})`)
    }
    if (!paused && actors.size && !document.hidden) frame = requestAnimationFrame(animate)
  }
  const watch =
    typeof IntersectionObserver === 'undefined'
      ? { observe() {}, unobserve() {} }
      : new IntersectionObserver((entries) =>
          entries.forEach(({ target, isIntersecting }) => {
            if (target.actor) target.actor.visible = isIntersecting
          })
        )
  function detach(a) {
    watch.unobserve(a.el)
    actors.delete(a)
    delete a.el.actor
  }
  function sync() {
    paused =
      document.body.classList.contains('still') ||
      (reduce.matches && !document.body.classList.contains('motionOn'))
    for (let a of actors)
      if (!a.el.isConnected) {
        detach(a)
      }
    document.querySelectorAll('.friend[data-rig]').forEach((el) => {
      if (actors.has(el.actor)) return
      let parts = {},
        kind = el.dataset.rig
      el.querySelectorAll('[data-part]').forEach((n) => (parts[n.dataset.part] ??= []).push(n))
      function set(p, v) {
        parts[p]?.forEach((n) => n.setAttribute('transform', v))
      }
      el.actor = {
        el,
        set,
        species: Number(kind),
        k: kind === 'kiko',
        dog: kind === 'dog',
        cat: kind === 'cat',
        offset: Math.random() * 6,
        x: 0,
        y: 0,
        last: -10000,
        blink: performance.now() / 1000 + Math.random() * 3 + 0.5,
        visible: true,
      }
      actors.add(el.actor)
      watch.observe(el)
    })
    cancelAnimationFrame(frame)
    animate(performance.now())
  }
  function greet(el) {
    if (!el || paused) return
    if (!el.actor || !actors.has(el.actor) || performance.now() - lastFrame > 650) sync()
    let a = el.actor
    if (a) {
      a.visible = true
      let now = performance.now()
      if (now - a.last < 1650) return
      a.last = now
      if (a.cat) a.blink = now / 1000 + 3.5
    } else {
      el.classList.remove('react')
      void el.offsetWidth
      el.classList.add('react')
    }
  }
  // A desktop pointer can return after a suspended tab without a focus event.
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse' || paused || document.hidden) return
    if (performance.now() - lastFrame > 750) sync()
    const el = e.target.closest?.('.friend[data-rig]')
    if (el && !el.contains(e.relatedTarget)) {
      if (el.actor) el.actor.visible = true
      greet(el)
    }
  })
  document.addEventListener('click', (e) => greet(e.target.closest('.friend')), true)
  document.addEventListener('visibilitychange', sync)
  if (reduce.addEventListener) reduce.addEventListener('change', sync)
  else reduce.addListener(sync)
  document.defaultView?.addEventListener('pageshow', sync)
  document.defaultView?.addEventListener('focus', sync)
  document.defaultView?.addEventListener('resize', sync)
  document.defaultView?.setInterval(() => {
    if (!paused && !document.hidden && actors.size && performance.now() - lastFrame > 1500) sync()
  }, 2000)
  let pending = false
  new MutationObserver(() => {
    if (!pending) {
      pending = true
      queueMicrotask(() => {
        pending = false
        sync()
      })
    }
  }).observe(document.body, { childList: true, subtree: true })
  // Each moving group uses local joint coordinates in the 140 x 134 drawing.
  function moveAnimal(i, set, w, b, s, c, x, y) {
    const turn = (key, a, u, v) => set(key, 'rotate(' + a + ' ' + u + ' ' + v + ')')
    const shift = (dx, dy) => 'translate(' + dx + ' ' + dy + ')'
    const swim = i === 6 || i === 17
    const lift = swim ? 3 * b + 6 * s : i === 13 ? 13 * s : i === 2 ? 3 * s : i === 9 ? 4 * s : 0
    set(
      'animal',
      shift(swim ? 2 * w : 0, -lift) + ' rotate(' + (swim ? 2 * w + (i === 17 ? 9 : 4) * s : 0) + ' 70 70)'
    )
    set(
      'face',
      shift(x, 1.1 * b + y + (i === 5 ? -5 * s : 0)) +
        ' rotate(' +
        (x * 2 + s * (i === 11 ? 12 : i === 7 ? -5 : 3)) +
        ' 70 76)'
    )
    if (i === 6) turn('tail', 7 * w + 6 * s, 102, 72)
    if (i === 17) turn('flukes', 6 * b + 6 * s, 109, 91)
    if (i === 4 || i === 12) turn('tail', 3 * w + 6 * s, 90, 104)
    if (i === 2 || i === 16) {
      const a = (i === 2 ? 4 : 2) * w + 9 * s
      turn('left', a, 44, 65)
      turn('right', -a, 96, 65)
    }
    if (i === 3) turn('ear', 3 * w + 10 * s, 52, 51)
    if (i === 8) set('nose', shift(0, b * 0.6 - 2 * s))
    if (i === 14) turn('claw', 4 * w + 16 * s, 33, 94)
    if (i === 15) set('fork', shift(0, 5 * s + Math.max(0, w) * 2))
    if (i === 16) turn('trunk', 3 * w + 10 * s, 70, 72)
    const h = [, , 53, 65, 60, 72, 65, 52, 60, 0, 59, 58, 57, 49, 58, 49, 61, 55][i]
    if (h && i !== 6 && i !== 15)
      set('eyes', shift(0, h) + ' scale(1 ' + Math.max(0.09, c) + ') ' + shift(0, -h))
  }
  function small(i, id) {
    const e = ellipse,
      p = path,
      ink = '#402a28',
      pink = '#f09c91',
      milk = '#fff2d6'
    const pair = (a) => a + '<g transform="translate(140 0) scale(-1 1)">' + a + '</g>'
    let defs = ''
    function shade(a, b) {
      let name = id + defs.length
      defs +=
        '<radialGradient id="' +
        name +
        '" cx=".38" cy=".25" r=".8"><stop stop-color="' +
        a +
        '"/><stop offset="1" stop-color="' +
        b +
        '"/></radialGradient>'
      return 'url(#' + name + ')'
    }
    function belly(shape, d) {
      defs += '<clipPath id="' + id + 'outline">' + shape + '</clipPath>'
      return shape + p(d, cream, 'clip-path="url(#' + id + 'outline)"')
    }
    const cream = shade('#fffdf1', '#ffdfb6')
    const [light, dark] = [
      ,
      ,
      ['#91e6bc', '#259780'],
      ['#fff0d9', '#dc9e73'],
      ['#c8e779', '#72a744'],
      ['#cce48a', '#81a65d'],
      ['#ffcb60', '#ed6a31'],
      ['#e5a26a', '#ac5437'],
      ['#ffcf87', '#dc8b41'],
      ['#9fdac6', '#419988'],
      ['#efb37f', '#b96a42'],
      ['#d29b71', '#754337'],
      ['#ffa954', '#db5723'],
      ['#b8ec80', '#54ad54'],
      ['#ffab77', '#df5142'],
      ['#81d8c2', '#338b76'],
      ['#c1d4e5', '#829ab7'],
      ['#92d5f1', '#4889c5'],
    ][i] || ['#9fdac6', '#419988']
    const coat = shade(light, dark)
    const eye = (x, y, r = 6) =>
      e(x, y, r, r * 1.19, ink) +
      e(x - 1.5, y - 2, r * 0.38, r * 0.4, 'white') +
      e(x + 2, y + 2, 1, 1, '#bf9170')
    const eyes = (x, y, r) => g('eyes', pair(eye(x, y, r)))
    const blush = (x, y) => pair(e(x, y, 6, 3.3, pink, 'opacity=".64"'))
    const smile = line('M64 75Q70 81 76 75', ink, 2.2)
    const muzzle = (y, c = ink) =>
      g('nose', e(70, y, 5, 3.6, c) + line('M70 ' + (y + 3) + 'q-4 6-8 2m8-2q4 6 8 2', ink, 1.9))
    const legs = pair(e(47, 115, 15, 7, coat))
    const chest = e(70, 93, 35, 28, coat) + e(70, 98, 23, 21, cream)
    const face = (a) => g('face', a)
    let a = ''
    switch (i) {
      case 2: // Parrot
        a =
          p('M56 92L42 121Q69 120 80 95', dark) +
          line('M23 114H117', '#946345', 9) +
          e(70, 82, 34, 32, coat) +
          e(70, 90, 24, 21, cream) +
          g('left', p('M46 60Q16 65 23 102Q47 98 46 60', '#217869')) +
          g('right', p('M94 60Q124 65 117 102Q93 98 94 60', '#217869')) +
          pair(e(54, 113, 9, 5, '#f8ae46')) +
          face(
            p('M53 33Q47 14 66 7L65 19Q78 8 88 15L75 32', dark) +
              e(70, 52, 39, 34, coat) +
              pair(e(54, 56, 18, 19, cream)) +
              eyes(52, 53) +
              p('M58 64Q70 51 82 64L70 81Z', '#efa02f')
          )
        break
      case 3: // Rabbit
        a =
          chest +
          legs +
          face(
            g(
              'ear',
              e(50, 36, 13, 29, coat, 'transform="rotate(-12 50 36)"') +
                e(49, 36, 7, 25, pink, 'transform="rotate(-12 49 36)"')
            ) +
              e(91, 36, 13, 29, coat, 'transform="rotate(12 91 36)"') +
              e(92, 36, 7, 25, pink, 'transform="rotate(12 92 36)"') +
              e(70, 68, 43, 31, coat) +
              e(70, 80, 23, 15, cream) +
              eyes(51, 65) +
              blush(41, 76) +
              muzzle(74, '#c86864')
          )
        break
      case 4: // Gecko
        a =
          g('tail', p('M79 89Q125 112 123 68Q143 126 79 114Z', dark)) +
          chest +
          pair(line('M51 93L32 110M32 110l-10 1m10-1l-5 8m5-8l4 8', dark, 6)) +
          face(
            e(70, 60, 44, 32, coat) +
              pair(e(40, 54, 15, 20, coat) + e(42, 58, 11, 14, milk) + e(56, 42, 4, 3, dark)) +
              e(70, 76, 32, 13, cream) +
              eyes(42, 60, 7) +
              smile +
              pair(e(66, 68, 1.4, 1.5, ink))
          )
        break
      case 5: // Tortoise
        a =
          pair(e(32, 109, 13, 11, coat)) +
          p('M11 94C12 10 128 10 129 94Q70 114 11 94', shade('#bcca67', '#727333')) +
          pair(line('M60 38L46 52L28 53M46 52L39 81', '#646132', 4)) +
          e(70, 94, 60, 12, '#b28547') +
          pair(e(49, 111, 13, 11, coat)) +
          face(
            e(70, 76, 35, 27, coat) +
              e(70, 88, 25, 12, cream) +
              eyes(52, 72) +
              line('M63 86Q70 92 77 86', ink, 2)
          )
        break
      case 6: // Goldfish
        a =
          g('tail', p('M94 70Q110 45 129 43Q129 61 121 72Q128 84 128 101Q110 98 94 74Z', coat)) +
          p('M36 50Q56 12 87 29L91 57M56 90Q66 116 91 113L83 89', dark) +
          belly(e(59, 71, 49, 36, coat), 'M10 86Q54 104 108 83V110H10Z') +
          p('M59 71Q74 65 87 77Q69 98 59 71', shade('#ffe788', '#f08c2e')) +
          eye(35, 65, 7) +
          line('M13 76Q20 81 25 76', ink, 2) +
          e(41, 47, 10, 3, '#ffe394')
        break
      case 7: // Pony
        a =
          chest +
          pair(e(53, 110, 10, 13, coat) + e(53, 117, 11, 6, ink)) +
          face(
            pair(p('M37 43Q24 29 32 9Q54 17 54 37', coat) + p('M38 33L36 19L48 32', pink)) +
              e(70, 54, 36, 40, coat) +
              p('M62 37Q68 43 78 33L84 74H56Z', cream) +
              eyes(48, 52) +
              e(70, 80, 31, 19, cream) +
              pair(e(56, 78, 3, 4, ink)) +
              line('M64 88Q70 92 76 88', ink, 2) +
              p('M33 42Q38 13 68 15Q88 9 99 31Q82 23 61 44L65 32Q46 44 33 42', '#63382d')
          )
        break
      case 8: // Hamster
        a =
          chest +
          legs +
          face(
            pair(e(37, 37, 17, 17, coat) + e(37, 37, 10, 10, pink)) +
              e(70, 62, 43, 37, coat) +
              pair(e(47, 77, 24, 18, cream) + line('M35 75L13 71M35 80L15 84', '#926044', 2)) +
              e(70, 84, 15, 12, cream) +
              eyes(51, 60) +
              muzzle(72)
          ) +
          pair(e(59, 98, 9, 8, coat))
        break
      case 10: // Fawn
        a =
          chest +
          pair(e(54, 110, 10, 13, coat) + e(54, 117, 10, 5, ink)) +
          face(
            pair(
              line('M56 41L48 14M52 27L36 19', '#875233', 6) +
                p('M46 43Q25 19 12 29Q17 57 46 54', coat) +
                p('M40 46Q32 36 21 34Q26 48 40 46', pink)
            ) +
              e(70, 61, 38, 36, coat) +
              pair(e(55, 43, 3, 4, milk) + e(46, 48, 2, 3, milk)) +
              e(70, 80, 24, 15, cream) +
              eyes(52, 59) +
              muzzle(73)
          )
        break
      case 11: // Owl
        a =
          e(70, 87, 40, 33, coat) +
          e(70, 92, 27, 26, cream) +
          pair(
            p('M41 72Q18 80 28 110Q47 104 41 72', dark) +
              e(55, 117, 10, 5, '#e4993f') +
              line('M55 94q4 6 9 0', '#cb9767', 3)
          ) +
          face(
            p('M24 18L46 30Q70 20 94 30L116 18L112 46C136 110 4 110 28 46Z', coat) +
              pair(e(50, 58, 22, 23, cream) + e(50, 58, 15, 16, '#ffc563')) +
              eyes(50, 58, 11) +
              p('M62 70L70 65L78 70L70 81Z', '#e28c23')
          )
        break
      case 12: // Fox
        a =
          g(
            'tail',
            p('M75 113Q103 98 103 81L129 65Q144 127 75 113', coat) +
              p('M103 81Q106 64 129 54L132 87L118 81L116 87Z', cream)
          ) +
          chest +
          legs +
          face(
            pair(p('M29 55L24 10Q49 14 60 38', coat) + p('M35 48L32 22L51 39', '#723b2b')) +
              e(70, 58, 44, 34, coat) +
              p('M20 61Q51 59 70 77Q89 59 120 61Q107 89 70 97Q33 89 20 61', cream) +
              eyes(51, 57) +
              muzzle(76)
          )
        break
      case 13: // Frog
        a =
          pair(e(34, 98, 23, 19, dark) + e(33, 114, 24, 6, coat)) +
          chest +
          pair(line('M49 88L45 116M45 116l-9 4m9-4l1 5m-1-5l9 4', dark, 6)) +
          face(
            e(70, 66, 49, 28, coat) +
              pair(e(44, 47, 21, 22, coat) + e(44, 49, 15, 16, milk)) +
              eyes(44, 49, 10) +
              blush(39, 71) +
              pair(e(66, 65, 1.6, 2, dark)) +
              line('M51 73Q70 89 89 73', ink, 2.8)
          )
        break
      case 14: // Hermit crab
        a =
          e(79, 65, 42, 43, shade('#ffdda4', '#be7952')) +
          line('M116 73C118 13 45 24 66 60Q80 78 95 56Q97 42 82 47', '#bf764b', 5) +
          pair(
            line('M46 94L28 112M56 95L46 118M63 97L61 119', dark, 7) +
              line('M49 78V58', dark, 9) +
              e(49, 58, 12, 13, cream)
          ) +
          eyes(49, 58, 7) +
          e(70, 88, 37, 22, coat) +
          line('M63 85Q70 92 77 85', ink, 2) +
          g('claw', line('M45 95L26 88', dark, 9) + p('M12 61L23 78L33 65C55 109 -7 104 12 61', coat)) +
          line('M94 96L115 86', dark, 9) +
          p('M109 72L118 84L129 70C144 111 90 103 109 72', coat)
        break
      case 15: // Snake
        a =
          e(70, 107, 48, 15, dark) +
          e(68, 96, 40, 16, coat) +
          line('M66 96Q96 88 76 61', dark, 24) +
          face(
            g('fork', p('M67 61H73V83L79 90L70 86L61 90L67 83Z', '#d4515f')) +
              e(70, 50, 38, 27, coat) +
              e(70, 66, 26, 10, cream) +
              eyes(50, 49) +
              pair(e(66, 58, 1.6, 2, ink)) +
              line('M61 65Q70 69 79 65', ink, 2)
          )
        break
      case 16: // Elephant
        a =
          chest +
          pair(e(49, 107, 15, 15, coat) + e(49, 117, 10, 4, cream)) +
          face(
            g('left', e(35, 59, 29, 37, coat) + e(33, 59, 20, 26, '#e8a6a1')) +
              g('right', e(105, 59, 29, 37, coat) + e(107, 59, 20, 26, '#e8a6a1')) +
              e(70, 55, 38, 39, coat) +
              eyes(51, 61) +
              blush(46, 74) +
              g(
                'trunk',
                p('M58 68Q55 119 88 101Q95 95 88 89Q77 98 82 68', shade(light, '#768cac')) +
                  line('M65 78H75M65 85H72', '#788ba5', 2)
              )
          )
        break
      case 17: // Dolphin
        a =
          g('flukes', p('M106 87Q99 95 85 104Q99 112 112 100Q124 110 135 99Q119 98 114 88Z', coat)) +
          belly(
            p(
              'M26 52Q30 24 65 28Q76 12 96 15Q85 22 85 36Q104 45 115 96L106 97Q92 69 64 78Q33 85 24 67Q5 67 6 59Q6 54 26 52',
              coat
            ),
            'M4 61Q31 65 48 64Q88 55 109 98H4Z'
          ) +
          p('M56 61Q68 68 74 92Q54 88 51 68Z', '#4787b8') +
          eye(39, 55) +
          line('M11 62Q23 66 31 61', ink, 2.1) +
          e(51, 37, 10, 3, '#c1edfa')
        break
      default: // Other
        a =
          pair(e(28, 58, 13, 19, coat, 'transform="rotate(-24 28 58)"') + e(54, 38, 13, 20, coat)) +
          p('M70 62C47 62 18 108 41 115Q53 119 70 111Q87 119 99 115C122 108 93 62 70 62', coat)
    }
    return (
      '<svg viewBox="0 0 140 134" aria-hidden="true"><defs>' +
      defs +
      '</defs>' +
      e(70, 122, 46, 5, '#43281124') +
      g('animal', a) +
      '</svg>'
    )
  }
  function art(i, w = 70, tint = 0) {
    const kind = i === 0 ? 'dog' : i === 1 ? 'cat' : i === 'k' ? 'kiko' : '',
      id = 'fr' + ++serial + '_'
    let svg = kind
      ? templates[kind].replaceAll('id="', 'id="' + id).replaceAll('url(#', 'url(#' + id)
      : small(i, id)
    if (kind && tint) {
      let palettes = [
        ['#fff4dd', '#edb174', '#bb7042'],
        ['#c8cdd5', '#94969e', '#73737e'],
        ['#e7c29a', '#b78360', '#784736'],
        ['#fffdf4', '#f5e6d3', '#cab189'],
      ]
      let cols = palettes[(tint - 1) % 4]
      svg = svg.replace(
        /stop-color="#[a-f0-9]{6}"/gi,
        (
          (n = 0) =>
          (v) =>
            n < 3 ? 'stop-color="' + cols[n++] + '"' : v
        )()
      )
    }
    return `<span class="friend" ${'data-rig="' + (kind || i) + '"'} style="--w:${w}px;--delay:-${(serial % 9) * 0.3}s">${svg}</span>`
  }
  return { art, sync, greet }
})()
