// Care cards as a PDF, made on the device. Nothing is uploaded.
// The file has real, selectable text. Characters outside the built-in fonts, such
// as Hindi, are drawn by the browser and placed as sharp shapes.
const Sheet = (() => {
  const W = 595.28,
    H = 841.89,
    M = 40,
    TOP = 88,
    END = H - 52,
    INNER = W - M * 2
  const ink = ['#123e2e', '#51675b', '#145538', '#85420b'],
    [INK, SUB, DEEP, RUST] = ink
  const PAGE = '#faf9f1',
    PAPER = '#fffefa',
    LINE = '#dfe5d9',
    TINT = '#e9f2df',
    WARM = '#fff0d3'
  const unpack = (x) => x.match(/../g).map((n) => parseInt(n, 36))
  // Widths of characters 32 to 255 for Helvetica, Helvetica Bold and Gelasio Bold.
  const widths = {
    text: unpack(
      '7q7q9vfgfgopij5b9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg7q7qg8g8g8fgs7ijijk2k2ijgzlmk27qdwijfgn5k2lmijlmk2ijgzk2ijq8ijijgz7q7q7qd1fg99fgfgdwfgfg7qfgfg6666dw66n5fgfgfgfg99dw7qfgdwk2dwdwdw9a789ag89qfg9q66fg99rsfgfg99rsij99rs9qgz9q9q666699999qfgrs99rsdw99q89qdwij7q99fgfgfgfg78fg99khaafgg899kh99b4g8999999fgex7q9999a5fgn6n6n6gzijijijijijijrsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopdwfgfgfgfg7q7q7q7qfgfgfgfgfgfgfgg8gzfgfgfgfgdwfgdw'
    ),
    bold: unpack(
      '7q99d6fgfgopk26m9999atg87q997q7qfgfgfgfgfgfgfgfgfgfg9999g8g8g8gzr3k2k2k2k2ijgzlmk27qfgk2gzn5k2lmijlmk2ijgzk2ijq8ijijgz997q99g8fg99fggzfggzfg99gzgz7q7qfg7qopgzgzgzgzatfg99gzfglmfgfgdwat7satg89qfg9q7qfgdwrsfgfg99rsij99rs9qgz9q9q7q7qdwdw9qfgrs99rsfg99q89qdwij7q99fgfgfgfg7sfg99khaafgg899kh99b4g8999999gzfg7q9999a5fgn6n6n6gzk2k2k2k2k2k2rsk2ijijijij7q7q7q7qk2k2lmlmlmlmlmg8lmk2k2k2k2ijijgzfgfgfgfgfgfgopfgfgfgfgfg7q7q7q7qgzgzgzgzgzgzgzg8gzgzgzgzgzfggzfg'
    ),
    title: unpack(
      '72age6jjhtofm77hcfcfdejj94aj94d4jhdmhehdi1gni0feisi0a7a7jjjjjjf8qvl2l1jvn6k1inmfpdcegjmpj2sfnbmsjhmsm5i1j0n5l6vamhkcj5cfd4cfjjjjdwgkhyeriffwaxg1iw9u9mhk9ks8j6hoiai0ege9b1itfrnzgcfmeldwasdwjj00jv007h00efq60000dw0000b0ul000000007h7hefefc6jjpsdwqb00b0q200000072aggtj6jjkcasfndwq6fcgyjjajq6jjbojjfcfcdwimf99e7mfcfcgytrtrtrf8l2l2l2l2l2l2tqjvk1k1k1k1cecececen6nbmsmsmsmsmsjjmsn5n5n5n5kcjoiagkgkgkgkgkgknterfwfwfwfw9u9u9u9uhqj6hohohohohojjhoititititfmhxfm'
    ),
  }
  const names = { text: 'F1', bold: 'F2', title: 'F3' }
  const special = new Map(
    [...'€\0‚ƒ„…†‡ˆ‰Š‹Œ\0Ž\0\0‘’“”•–—˜™š›œ\0žŸ'].map((c, i) => [c, 128 + i]).filter((x) => x[0] !== '\0')
  )
  const code = (c) => {
    const n = c.charCodeAt(0)
    return (n > 31 && n < 127) || (n > 159 && n < 256) ? n : special.get(c) || 0
  }
  // Colour emoji cannot be printed as a shape, so they are left out.
  const tidy = (x) =>
    String(x ?? '')
      .replace(/[\u2000-\u200a\u202f\u00a0]/g, ' ')
      .replace(/[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\ufe0f\u{1f3fb}-\u{1f3ff}]/gu, '')
      .replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ')
  const plain = (x, font) =>
    [...x].every((c) => {
      const n = code(c)
      return n && (n === 32 || widths[font][n - 32])
    })
  const family = { text: '400 ', bold: '700 ', title: '700 ' }
  let pen
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h })
  function brush(font, size) {
    pen ??= canvas(1, 1).getContext('2d')
    pen.font =
      family[font] +
      size +
      'px ' +
      (font === 'title' ? 'Georgia, serif' : 'Helvetica, Arial, system-ui, sans-serif')
    return pen
  }
  function measure(x, font, size) {
    return plain(x, font)
      ? ([...x].reduce((n, c) => n + widths[font][code(c) - 32], 0) * size) / 1000
      : brush(font, size).measureText(x).width
  }
  function wrap(x, font, size, width) {
    const out = []
    for (const part of tidy(x).split('\n')) {
      let line = ''
      for (let word of part.split(/ +/).filter(Boolean)) {
        const next = line ? line + ' ' + word : word
        if (measure(next, font, size) <= width) {
          line = next
          continue
        }
        if (line) out.push(line)
        // A single word wider than the line is cut.
        while (measure(word, font, size) > width) {
          let n = [...word].length
          while (n > 1 && measure([...word].slice(0, n).join(''), font, size) > width) n--
          out.push([...word].slice(0, n).join(''))
          word = [...word].slice(n).join('')
        }
        line = word
      }
      if (line) out.push(line)
    }
    return out
  }
  const rgb = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ')
  const num = (n) => +n.toFixed(2)
  const bytes = (x) => Uint8Array.from(x, (c) => c.charCodeAt(0))
  async function pack(data) {
    if (typeof CompressionStream === 'undefined') return [data, '']
    const s = new Blob([data]).stream().pipeThrough(new CompressionStream('deflate'))
    return [new Uint8Array(await new Response(s).arrayBuffer()), '/Filter/FlateDecode']
  }
  const load = (src) =>
    new Promise((ok, no) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = no
      i.src = src
    })
  // Photos and characters become small square pictures on the card's own colour.
  async function square(src, fill, fit, px = 420) {
    const i = await load(src),
      c = canvas(px, px),
      g = c.getContext('2d'),
      w = i.naturalWidth || px,
      h = i.naturalHeight || px
    g.fillStyle = fill
    g.fillRect(0, 0, px, px)
    const k = (fit ? Math.min : Math.max)(px / w, px / h)
    g.drawImage(i, (px - w * k) / 2, (px - h * k) / 2, w * k, h * k)
    return { data: bytes(atob(c.toDataURL('image/jpeg', 0.9).split(',')[1])), px }
  }
  function character(kind, tint) {
    const holder = document.createElement('div')
    holder.innerHTML = Crew.art(kind, 100, tint || 0)
    const el = holder.querySelector('svg'),
      [, , w, h] = el.getAttribute('viewBox').split(' ')
    el.querySelectorAll('[data-part=spark]').forEach((x) => x.remove())
    el.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    el.setAttribute('width', w * 3)
    el.setAttribute('height', h * 3)
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(el))
  }

  async function make(cards, meta) {
    const objects = [],
      pages = [],
      images = new Map(),
      masks = []
    const add = (head, data) => objects.push([head, data])
    const slot = () => objects.push(null)
    let page, y
    const put = (x) => page.ops.push(x)
    const up = (v) => num(H - v)
    const fill = (c) => put(rgb(c) + ' rg')
    function round(x, top, w, h, r, color, edge) {
      const k = r * 0.4477,
        l = num(x),
        R = num(x + w),
        t = up(top),
        b = up(top + h),
        n = (v) => num(v)
      if (color) fill(color)
      if (edge) put(rgb(edge) + ' RG .8 w')
      put(
        [
          n(x + r),
          t,
          'm',
          n(x + w - r),
          t,
          'l',
          n(x + w - k),
          t,
          R,
          n(H - top - k),
          R,
          n(H - top - r),
          'c',
          R,
          n(H - top - h + r),
          'l',
          R,
          n(H - top - h + k),
          n(x + w - k),
          b,
          n(x + w - r),
          b,
          'c',
          n(x + r),
          b,
          'l',
          n(x + k),
          b,
          l,
          n(H - top - h + k),
          l,
          n(H - top - h + r),
          'c',
          l,
          n(H - top - r),
          'l',
          l,
          n(H - top - k),
          n(x + k),
          t,
          n(x + r),
          t,
          'c h',
          color && edge ? 'B' : color ? 'f' : 'S',
        ].join(' ')
      )
    }
    function text(x, base, value, font = 'text', size = 10, color = INK, right) {
      value = tidy(value)
      if (!value) return
      const width = measure(value, font, size)
      if (right) x -= width
      if (plain(value, font)) {
        const raw = [...value]
          .map((c) => {
            const n = code(c)
            return n === 40 || n === 41 || n === 92 ? '\\' + String.fromCharCode(n) : String.fromCharCode(n)
          })
          .join('')
        return put(
          rgb(color) +
            ' rg BT /' +
            names[font] +
            ' ' +
            size +
            ' Tf ' +
            num(x) +
            ' ' +
            up(base) +
            ' Td (' +
            raw +
            ') Tj ET'
        )
      }
      // One bit per dot at 576 dots an inch. The words are kept for copying.
      const k = 8,
        c = canvas(Math.ceil(width * k) + 16, Math.ceil(size * 1.9 * k)),
        g = c.getContext('2d', { willReadFrequently: true })
      brush(font, size * k)
      g.font = pen.font
      g.fillText(value, 8, size * 1.35 * k)
      const px = g.getImageData(0, 0, c.width, c.height).data,
        row = Math.ceil(c.width / 8),
        bits = new Uint8Array(row * c.height).fill(255)
      for (let i = 0; i < c.width * c.height; i++)
        if (px[i * 4 + 3] > 120) {
          const v = Math.floor(i / c.width),
            u = i % c.width
          bits[v * row + (u >> 3)] &= ~(128 >> (u & 7))
        }
      masks.push({ bits, w: c.width, h: c.height })
      const words = [...Array(value.length)]
        .map((_, i) => value.charCodeAt(i).toString(16).padStart(4, '0'))
        .join('')
      put(
        '/Span <</ActualText <feff' +
          words +
          '>>> BDC q ' +
          rgb(color) +
          ' rg ' +
          num(c.width / k) +
          ' 0 0 ' +
          num(c.height / k) +
          ' ' +
          num(x - 8 / k) +
          ' ' +
          num(H - base - (c.height / k - size * 1.35)) +
          ' cm /T' +
          masks.length +
          ' Do Q EMC'
      )
    }
    function link(x, top, w, h, uri) {
      page.links.push([num(x), up(top + h), num(x + w), up(top), uri])
    }
    async function picture(key, src, back, fit) {
      if (!images.has(key))
        images.set(
          key,
          square(src, back, fit).catch(() => null)
        )
      return (await images.get(key)) ? key : ''
    }
    function image(key, x, top, size, circle) {
      if (!key) return
      const n = [...images.keys()].indexOf(key) + 1,
        r = size / 2,
        k = r * 0.5523,
        cx = x + r,
        cy = H - top - r
      put(
        'q ' +
          (circle
            ? [
                num(cx + r),
                num(cy),
                'm',
                num(cx + r),
                num(cy + k),
                num(cx + k),
                num(cy + r),
                num(cx),
                num(cy + r),
                'c',
                num(cx - k),
                num(cy + r),
                num(cx - r),
                num(cy + k),
                num(cx - r),
                num(cy),
                'c',
                num(cx - r),
                num(cy - k),
                num(cx - k),
                num(cy - r),
                num(cx),
                num(cy - r),
                'c',
                num(cx + k),
                num(cy - r),
                num(cx + r),
                num(cy - k),
                num(cx + r),
                num(cy),
                'c W n',
              ].join(' ') + ' '
            : '') +
          num(size) +
          ' 0 0 ' +
          num(size) +
          ' ' +
          num(x) +
          ' ' +
          num(H - top - size) +
          ' cm /I' +
          n +
          ' Do Q'
      )
    }
    const kiko = await picture('kiko', character('k'), PAGE, true)
    function newPage(card) {
      page = { ops: [], links: [] }
      pages.push(page)
      fill(PAGE)
      put('0 0 ' + W + ' ' + H + ' re f')
      image(kiko, M - 6, 26, 44)
      text(M + 42, 55, 'FaunaRelay', 'title', 19)
      text(W - M, 45, card.name, 'bold', 10, INK, true)
      text(W - M, 59, meta.space + ' · ' + meta.date + ', ' + meta.time, 'text', 8.5, SUB, true)
      round(M, 75, INNER, 2, 1, DEEP)
      y = TOP
    }
    // Rows are lists of lines, so a long card can carry on over the page.
    const L = (value, font = 'text', size = 9.2, color = SUB, gap = 0, right = '') => ({
      value,
      font,
      size,
      color,
      gap,
      right,
    })
    function rowLines(r, w) {
      const side = r.right ? measure(tidy(r.right), 'bold', 9.2) + 12 : 0
      const lines = wrap(r.label || '', 'bold', 10.2, w - side).map((v, i) =>
        L(v, 'bold', 10.2, INK, 0, i ? '' : r.right)
      )
      for (const x of r.lines || []) {
        const sub = typeof x === 'string' ? { text: x } : x
        for (const v of wrap(sub.text, 'text', 9.2, w))
          lines.push({ ...L(v, 'text', 9.2, sub.color || SUB), link: sub.link })
      }
      if (lines.length) lines[0].gap = 8
      return lines
    }
    const high = (l) => l.gap + l.size * 1.38
    const tall = (rows) => rows.flat().reduce((n, l) => n + high(l), 0)
    function draw(lines, x, top, w) {
      for (const l of lines) {
        top += l.gap
        const base = top + l.size
        text(x, base, l.value, l.font, l.size, l.color)
        if (l.right) text(x + w, base, l.right, 'bold', 9.2, DEEP, true)
        if (l.link) link(x, top, measure(tidy(l.value), l.font, l.size), l.size * 1.38, l.link)
        top += l.size * 1.38
      }
    }
    const PAD = 13,
      HEAD = 19
    function panel(title, rows, x, top, w, h, tone) {
      round(x, top, w, h, 12, tone || PAPER, tone ? '' : LINE)
      text(x + PAD, top + PAD + 11, title, 'title', 13, tone === WARM ? RUST : INK)
      draw(rows.flat(), x + PAD, top + PAD + HEAD - 4, w - PAD * 2)
    }
    const size = (rows) => PAD * 2 + HEAD - 4 + tall(rows)
    function full(card, title, data, tone) {
      let rows = data.map((r) => rowLines(r, INNER - PAD * 2)),
        label = title
      // A short card stays in one piece.
      if (size(rows) < 200 && y + size(rows) > END) newPage(card)
      while (rows.length) {
        const room = END - y - (PAD * 2 + HEAD - 4),
          fits = []
        let used = 0
        while (rows.length && used + tall([rows[0]]) <= room) {
          used += tall([rows[0]])
          fits.push(rows.shift())
        }
        if (!fits.length) {
          if (y > TOP && (tall([rows[0]]) < 260 || room < 120)) {
            newPage(card)
            continue
          }
          const part = []
          while (rows[0].length && used + high(rows[0][0]) <= room) {
            used += high(rows[0][0])
            part.push(rows[0].shift())
          }
          fits.push(part)
        }
        const h = size(fits)
        panel(label, fits, M, y, INNER, h, tone)
        y += h + 10
        if (rows.length) {
          newPage(card)
          label = title + ' (continued)'
        }
      }
    }
    function pair(card, a, b) {
      const w = (INNER - 10) / 2,
        A = a[1].map((r) => rowLines(r, w - PAD * 2)),
        B = b[1].map((r) => rowLines(r, w - PAD * 2)),
        h = Math.max(size(A), size(B))
      if (h > 330) {
        full(card, ...a)
        return full(card, ...b)
      }
      if (y + h > END) newPage(card)
      panel(a[0], A, M, y, w, h)
      panel(b[0], B, M + w + 10, y, w, h)
      y += h + 10
    }
    for (const card of cards) {
      newPage(card)
      if (card.report) {
        const h = 58 + card.facts.length * 14.5
        round(M, y, INNER, h, 16, TINT)
        text(M + 16, y + 34, card.name, 'title', 23)
        card.facts.forEach((v, i) => text(M + 16, y + 54 + i * 14.5, v, 'text', 10, INK))
        y += h + 10
        card.sections.forEach((x, i) => full(card, ...x, i ? '' : TINT))
        continue
      }
      const pic = await picture(
        card.photo || 'art' + card.kind + '-' + card.tint,
        card.photo || character(card.kind, card.tint),
        PAPER,
        !card.photo
      ).then(
        (k) => k || picture('art' + card.kind + '-' + card.tint, character(card.kind, card.tint), PAPER, true)
      )
      const x = M + 132,
        w = W - M - x - 16,
        name = wrap(card.name, 'title', 25, w),
        facts = card.facts.flatMap((f) => wrap(f, 'text', 10, w))
      const h = Math.max(124, 40 + name.length * 29 + facts.length * 14.5 + 14)
      round(M, y, INNER, h, 16, TINT)
      round(M + 14, y + 12, 100, 100, 50, PAPER)
      image(pic, M + 17, y + 15, 94, true)
      text(x, y + 25, card.id, 'bold', 8.5, SUB)
      name.forEach((v, i) => text(x, y + 50 + i * 29, v, 'title', 25))
      facts.forEach((v, i) => text(x, y + 68 + (name.length - 1) * 29 + i * 14.5, v, 'text', 10, INK))
      y += h + 10
      if (card.alerts.length) full(card, 'Please check', card.alerts, WARM)
      if (card.allergies.length) full(card, 'Allergies', card.allergies, WARM)
      card.glance.forEach((x, i) => full(card, ...x, i ? '' : TINT))
      if (card.notes) full(card, 'Care notes', [{ lines: [{ text: card.notes, color: INK }] }])
      const cards = [
        ...card.care,
        ...(card.today.length ? [['Tasks for ' + meta.date, card.today]] : []),
        ['Medical history', card.history],
      ]
      while (cards.length > 1) pair(card, cards.shift(), cards.shift())
      if (cards.length) full(card, ...cards[0])
      full(card, 'Kiko’s care guide', card.guide, TINT)
    }
    pages.forEach((p, i) => {
      page = p
      text(M, H - 31, meta.note, 'text', 7.8, SUB)
      text(M, H - 20, meta.site, 'text', 7.8, DEEP)
      link(M, H - 29, measure(meta.site, 'text', 7.8), 12, meta.url)
      text(W - M, H - 20, 'Page ' + (i + 1) + ' of ' + pages.length, 'text', 7.8, SUB, true)
    })
    // The file itself: catalogue, fonts, pictures and pages.
    const enc = '/Encoding/WinAnsiEncoding',
      root = slot(),
      tree = slot()
    const font = await fetch('heading.ttf')
      .then((r) => (r.ok ? r.arrayBuffer() : null))
      .catch(() => null)
    const f1 = add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica' + enc + '>>'),
      f2 = add('<</Type/Font/Subtype/Type1/BaseFont/Helvetica-Bold' + enc + '>>')
    let f3
    if (font) {
      const [data, filter] = await pack(new Uint8Array(font)),
        file = add('<</Length1 ' + font.byteLength + filter + '>>', data)
      const about = add(
        '<</Type/FontDescriptor/FontName/FRGELA+Gelasio-Bold/Flags 34/FontBBox[-199 -281 1144 982]/ItalicAngle 0/Ascent 928/Descent -342/CapHeight 693/StemV 140/FontFile2 ' +
          file +
          ' 0 R>>'
      )
      f3 = add(
        '<</Type/Font/Subtype/TrueType/BaseFont/FRGELA+Gelasio-Bold/FirstChar 32/LastChar 255/Widths[' +
          widths.title.join(' ') +
          ']/FontDescriptor ' +
          about +
          ' 0 R' +
          enc +
          '>>'
      )
    } else f3 = add('<</Type/Font/Subtype/Type1/BaseFont/Times-Bold' + enc + '>>')
    let named = '',
      n = 0
    for (const waiting of images.values()) {
      const i = await waiting
      n++
      if (i)
        named +=
          '/I' +
          n +
          ' ' +
          add(
            '<</Type/XObject/Subtype/Image/Width ' +
              i.px +
              '/Height ' +
              i.px +
              '/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode>>',
            i.data
          ) +
          ' 0 R'
    }
    for (const [i, m] of masks.entries()) {
      const [data, filter] = await pack(m.bits)
      named +=
        '/T' +
        (i + 1) +
        ' ' +
        add(
          '<</Type/XObject/Subtype/Image/ImageMask true/Width ' +
            m.w +
            '/Height ' +
            m.h +
            '/BitsPerComponent 1' +
            filter +
            '>>',
          data
        ) +
        ' 0 R'
    }
    const kit = add(
        '<</Font<</F1 ' + f1 + ' 0 R/F2 ' + f2 + ' 0 R/F3 ' + f3 + ' 0 R>>/XObject<<' + named + '>>>>'
      ),
      kids = []
    for (const p of pages) {
      const [data, filter] = await pack(bytes(p.ops.join('\n'))),
        body = add('<<' + filter + '>>', data)
      const notes = p.links.map(
        (l) =>
          add(
            '<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[' +
              l.slice(0, 4).join(' ') +
              ']/A<</S/URI/URI(' +
              l[4].replace(/[()\\]/g, '\\$&') +
              ')>>>>'
          ) + ' 0 R'
      )
      kids.push(
        add(
          '<</Type/Page/Parent ' +
            tree +
            ' 0 R/MediaBox[0 0 ' +
            W +
            ' ' +
            H +
            ']/Resources ' +
            kit +
            ' 0 R/Contents ' +
            body +
            ' 0 R/Annots[' +
            notes.join(' ') +
            ']>>'
        ) + ' 0 R'
      )
    }
    const hex = (v) =>
      '<feff' +
      [...Array(v.length)].map((_, i) => v.charCodeAt(i).toString(16).padStart(4, '0')).join('') +
      '>'
    objects[tree - 1] = ['<</Type/Pages/Count ' + kids.length + '/Kids[' + kids.join(' ') + ']>>']
    objects[root - 1] = [
      '<</Type/Catalog/Pages ' + tree + ' 0 R/Lang(en)/ViewerPreferences<</DisplayDocTitle true>>>>',
    ]
    const info = add('<</Title' + hex(meta.title) + '/Creator(FaunaRelay)>>')
    const out = [],
      at = []
    let size0 = 0
    const push = (x) => {
      const b = typeof x === 'string' ? bytes(x) : x
      out.push(b)
      size0 += b.length
    }
    push('%PDF-1.7\n%\xe2\xe3\xcf\xd3\n')
    objects.forEach(([head, data], i) => {
      at.push(size0)
      push(i + 1 + ' 0 obj\n' + (data ? head.slice(0, -2) + '/Length ' + data.length + '>>\nstream\n' : head))
      if (data) {
        push(data)
        push('\nendstream')
      }
      push('\nendobj\n')
    })
    const start = size0
    push(
      'xref\n0 ' +
        (objects.length + 1) +
        '\n0000000000 65535 f \n' +
        at.map((v) => String(v).padStart(10, '0') + ' 00000 n \n').join('') +
        'trailer\n<</Size ' +
        (objects.length + 1) +
        '/Root ' +
        root +
        ' 0 R/Info ' +
        info +
        ' 0 R>>\nstartxref\n' +
        start +
        '\n%%EOF\n'
    )
    return new Blob(out, { type: 'application/pdf' })
  }
  return { make }
})()
