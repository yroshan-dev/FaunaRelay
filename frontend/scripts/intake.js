const labels = {
  name: 'Name',
  type: 'Animal type',
  breed: 'Breed or species',
  sex: 'Sex',
  age: 'Age',
  color: 'Color',
  notes: 'Care notes',
  reason: 'Admission reason',
  days: 'Days in care',
  arrived: 'Arrival date',
  until: 'Expected end date',
  tag: 'Cage or collar tag',
}
const speciesMap = {
  dog: 0,
  puppy: 0,
  canine: 0,
  cat: 1,
  kitten: 1,
  feline: 1,
  bird: 2,
  parrot: 2,
  budgie: 2,
  rabbit: 3,
  bunny: 3,
  lizard: 4,
  gecko: 4,
  tortoise: 5,
  fish: 6,
  horse: 7,
  hamster: 8,
  deer: 10,
  owl: 11,
  fox: 12,
  frog: 13,
  'hermit crab': 14,
  snake: 15,
  elephant: 16,
  dolphin: 17,
}
const genders = ['Unknown', 'Female', 'Male']
function extract(text) {
  const out = []
  function put(k, v) {
    if (v != null && String(v).trim())
      out.push([k, k === 'notes' ? String(v).trim() : String(v).trim().slice(0, 120)])
  }
  function species(v) {
    let key = v.toLowerCase().trim()
    if (Object.hasOwn(speciesMap, key)) put('type', speciesMap[key])
    else {
      put('type', 9)
      put('breed', v)
    }
  }
  for (let line of text.split(/[\n;]+/)) {
    let m = line
      .trim()
      .match(
        /^(?:pet |patient |animal )?(name|patient|intake id|species|type|breed|sex|gender|age|colou?r|(?:care )?notes?|admission reason|days in care|arrival date|arrived)\s*[:=]\s*(.+)$/i
      )
    if (m) {
      let k = m[1].toLowerCase(),
        v = m[2].trim().replace(/\.$/, '')
      if (k === 'species' || k === 'type') species(v)
      else if (/sex|gender/.test(k))
        put('sex', /^f(?:emale)?\b/i.test(v) ? 1 : /^m(?:ale)?\b/i.test(v) ? 2 : null)
      else if (k === 'days in care' && /^\d{1,5}$/.test(v)) put('arrived', localDay(-v))
      else if (/^arriv/.test(k))
        put(
          /^\d{4}-\d\d-\d\d$/.test(v) && v <= localDay() ? 'arrived' : 'notes',
          /^\d{4}-\d\d-\d\d$/.test(v) && v <= localDay() ? v : 'Arrived ' + v
        )
      else
        put(
          /note/.test(k)
            ? 'notes'
            : /name|patient|id/.test(k)
              ? 'name'
              : /color|colour/.test(k)
                ? 'color'
                : k === 'admission reason'
                  ? 'reason'
                  : k === 'days in care'
                    ? 'days'
                    : k,
          v
        )
      continue
    }
    for (let m of line.matchAll(
      /\b(\d{1,3}(?:\.\d+)?)[ -]*(years?|yrs?|months?|weeks?|days?)\b(?!\s+in care)/gi
    )) {
      let unit = m[2]
        .toLowerCase()
        .replace(/^yrs?$/, 'year')
        .replace(/s$/, '')
      put('age', m[1] + ' ' + unit + (+m[1] === 1 ? '' : 's'))
    }
    let name =
      line.match(/\b(?:named|called|name is|name's|meet|this is)\s+([\p{L}'-]+)/iu) ||
      line.trim().match(/^([\p{Lu}][\p{L}'-]*)\s*(?:,|\bis\b)/u)
    if (name && !/^(she|he|it|this|her|his|my|age|there|a|an|the|breed|color|sex)$/i.test(name[1]))
      put('name', name[1])
    for (let m of line.matchAll(
      /\b(dog|puppy|canine|cat|kitten|feline|bird|parrot|budgie|rabbit|bunny|lizard|gecko|tortoise|hermit crab|fish|hamster|horse|snake|turtle|guinea pig|deer|owl|fox|frog|elephant|dolphin)\b/gi
    ))
      species(m[1])
    for (let m of line.matchAll(/\b(female|male)\b/gi)) put('sex', m[1].toLowerCase() === 'female' ? 1 : 2)
    let breed = line.match(
      /\b(golden retriever|labrador(?: retriever)?|german shepherd|beagle|poodle|husky|persian|siamese|tabby|ragdoll|african grey|holland lop|bearded dragon|russian tortoise)\b/i
    )
    if (breed) {
      put('breed', breed[1][0].toUpperCase() + breed[1].slice(1))
      put(
        'type',
        [
          /golden|lab|german|beagle|poodle|husky/i,
          /persian|siamese|tabby|ragdoll/i,
          /african/i,
          /lop/i,
          /dragon/i,
          /russian/i,
        ].findIndex((r) => r.test(breed[1]))
      )
    }
    let color = line.match(
      /\b(?:black|brown|white|gray|grey|orange|tan|cream|golden(?! retriever))(?: and (?:black|white|brown|tan))?\b/i
    )
    if (color) put('color', color[0])
    // Keep free text for review, including instructions outside the recognized fields.
    const simple =
      /^[\p{L}'-]+ is (?:a|an) \d{1,3}[- ](?:year|month|week)[- ]old (?:female |male )?([\p{L} ]+)\.?$/iu.exec(
        line.trim()
      )
    if (
      line.trim() &&
      !(simple && Object.hasOwn(speciesMap, simple[1].toLowerCase())) &&
      !/^(FaunaRelay \/ Intake record|Fictional practice record|For testing only\. No treatment instructions\.)$/i.test(
        line.trim()
      )
    )
      put('notes', line.trim())
  }
  const notes = out
    .filter(([k]) => k === 'notes')
    .map(([, v]) => v)
    .join('\n')
  return [...out.filter(([k]) => k !== 'notes'), ...(notes ? [['notes', notes]] : [])]
}
function chooseAnimal() {
  if (limited()) return needsAccess()
  box(
    'Add profile',
    '<p>Start with one. You can combine all three.</p>' +
      [
        ['Fill in manually', 'Pick an animal and enter the details.', 'manual'],
        ['Upload a PDF', 'Fill in details from a text PDF.', 'pdf'],
        ['Describe to Kiko', 'Type what you know.', 'describe'],
      ]
        .map(([name, detail, k]) =>
          btn('<b>' + name + '</b><small>' + detail + '</small>', "addPet(-1,'" + k + "')", 'entry')
        )
        .join('') +
      '<small>Use fictional details. Review the suggested fields before saving.</small>'
  )
}
function intakeUI(mode) {
  return (
    '<div class=tools>' +
    btn('Upload a PDF', 'panel(1)', 'soft') +
    btn('Describe to Kiko', 'panel(2)', 'soft') +
    '</div>' +
    '<div class=intake id=pdfPanel ' +
    (mode === 'pdf' ? '' : 'hidden') +
    '><label>Read a text PDF<input type=file accept="application/pdf" onchange="readRecord(this.files[0]);this.value=\'\'"></label>' +
    (s.demo
      ? btn('Try Olive’s PDF', 'readRecord()') +
        ' <a href="olive-intake.pdf" target=_blank rel=noopener>View PDF</a>'
      : '') +
    '<small>Up to 8 MB and 20 pages. Scans need manual entry.</small></div>' +
    '<div class=intake id=wordsPanel ' +
    (mode === 'describe' ? '' : 'hidden') +
    '><label>Describe your animal<textarea id=description maxlength=3000 rows=3 placeholder="Name, species, age, meals, medicine, vaccines and cleaning"></textarea></label>' +
    btn('Fill from description', 'describePet()', 'primary') +
    ' ' +
    (s.demo
      ? btn(
          'Try example',
          "document.getElementById(\'description\').value=\'Olive is a 5-year-old female tortoise.\'"
        )
      : '') +
    '</div>' +
    '<div role=status id=result></div><div id=clashes></div><div id=files></div><div id=found></div>'
  )
}
function panel(n) {
  $('pdfPanel').hidden = n !== 1
  $('wordsPanel').hidden = n !== 2
  if (n === 2) $('description').focus()
}
async function describePet() {
  const text = $('description').value.trim(),
    f = $('editor')
  if (!text) {
    toast('Enter a description first.')
    $('description').focus()
    return
  }
  if (f.busy) return
  f.busy = true
  drawChoices()
  if (remote?.ai()) $('result').textContent = 'Kiko is reading your description…'
  await suggest(text, 'Description')
  if (f.isConnected) {
    f.busy = false
    drawChoices()
  }
}
// Gemini and the built-in rules produce the same list, so one review screen serves both.
function entriesOf(x) {
  const out = [],
    put = (k, v) => {
      if (v !== '' && v != null) out.push([k, String(v)])
    }
  put('name', x.unnamed ? '' : x.name)
  if (x.species) put('type', Math.max(0, types.indexOf(x.species)))
  put('breed', x.breed)
  if (['Female', 'Male'].includes(x.sex)) put('sex', genders.indexOf(x.sex))
  for (const k of ['age', 'color', 'reason', 'arrived', 'notes']) put(k, x[k])
  return out
}
function foundRecords(f) {
  return (f.found || [])
    .filter((r, i) => f.elements['found' + i]?.checked)
    .map((r) => ({
      category: r.category,
      title: r.title,
      date: r.date || localDay(),
      clinic: r.clinic || r.src,
      details: r.details,
      follow: r.follow,
      by: s.members[chatRole],
    }))
}
function drawFound(f) {
  $('found').innerHTML = f.found.length
    ? '<div class=intake><b>Kiko noticed these health details. Untick any that are wrong.</b>' +
      f.found
        .map(
          (r, i) =>
            '<label class=consent><input type=checkbox name=found' +
            i +
            ' ' +
            (r.off ? '' : 'checked') +
            ' onchange="this.form.found[' +
            i +
            '].off=!this.checked"><span>' +
            esc(r.category) +
            ' · ' +
            esc(r.title) +
            (r.date ? ' · ' + healthDate(r.date) : '') +
            (r.details ? '<small>' + esc(r.details) + '</small>' : '') +
            (r.follow ? '<small>Follow-up ' + healthDate(r.follow) + '</small>' : '') +
            '</span></label>'
        )
        .join('') +
      '<small>Ticked items go into medical history when you save. Check them against the original.</small></div>'
    : ''
}
function displayField(k, v) {
  return k === 'type' ? [...types, 'Other'][v] : k === 'sex' ? genders[v] : v
}
function drawChoices() {
  let f = $('editor')
  $('clashes').innerHTML = Object.entries(f.conflicts)
    .map(
      ([k, list]) =>
        '<div class=notice><h3>' +
        labels[k] +
        ' differs</h3><small>Choose one or edit the field below.</small>' +
        list
          .map(({ v, src }, i) =>
            btn(esc(src) + ' · ' + esc(displayField(k, v)), "decide(\'" + k + "\'," + i + ')', 'full')
          )
          .join('') +
        '</div>'
    )
    .join('')
  f.querySelector('button[type=submit],button:not([type])').disabled =
    !!f.busy || !!Object.keys(f.conflicts).length
}
function fillField(f, k, v, src) {
  let el = f.elements.namedItem(k)
  el.value = v
  f.origins[k] = src
  if (k === 'type') el.onchange()
}
function decide(k, i) {
  let f = $('editor'),
    choice = f.conflicts[k][i]
  fillField(f, k, choice.v, choice.src)
  delete f.conflicts[k]
  drawChoices()
  $('result').textContent = labels[k] + ' updated. Review before saving.'
}
async function suggest(text, src) {
  const f = $('editor'),
    read = remote?.ai() ? await remote.intake(text) : null
  if (!f.isConnected || $('editor') !== f) return
  fillAll(read ? entriesOf(read) : extract(text), src, read?.records, read?.care)
  if (remote?.ai() && !read) $('result').textContent += ' Kiko was busy, so simple rules were used.'
  // Only the first part of a long text is sent, so the person is told to check the rest.
  if (read && text.length > remote.intakeLimit)
    $('result').textContent +=
      ' This text is long, so Kiko read only the first part. Check the rest yourself.'
}
function fillAll(entries, src, records = [], care = null) {
  let f = $('editor'),
    seen = new Set()
  f.dirty = true
  if ($('careIntake')) {
    const shots = records.filter((r) => r.category === 'Vaccination')
    records = records.filter((r) => r.category !== 'Vaccination')
    fillVaccines(shots.map((v) => ({ ...v, src })))
    if (shots.length) seen.add('Vaccines')
  }
  for (const r of records)
    if (!f.found.some((x) => x.category === r.category && x.title.toLowerCase() === r.title.toLowerCase()))
      f.found.push({ ...r, src })
  if (records.length) {
    seen.add('Medical details')
    drawFound(f)
  }
  for (const part of fillCare(care)) seen.add(part)
  for (let [k, v] of entries) {
    let el = f.elements.namedItem(k)
    if (!el) {
      let notes = f.elements.notes
      notes.value += (notes.value ? '\n' : '') + labels[k] + ': ' + v
      continue
    }
    seen.add(labels[k])
    if (!el.value.trim() || (((k === 'sex' && el.value === '0') || k === 'arrived') && !f.origins[k]))
      fillField(f, k, v, src)
    else if (el.value.trim().toLowerCase() !== v.toLowerCase()) {
      let list = (f.conflicts[k] ??= [{ v: el.value, src: f.origins[k] || 'Current entry' }])
      if (!list.some((a) => a.v.toLowerCase() === v.toLowerCase())) list.push({ v, src })
    }
  }
  nameHint()
  $('result').textContent = seen.size
    ? 'Review ' + [...seen].join(', ').toLowerCase() + '. Check for missing details.'
    : 'Kiko found no matching fields. Try labeled lines like “Name: Olive” or fill in manually.'
  // Anything that would stop the save is said now, not at the end of the form.
  const need = []
  if (seen.size && $('careIntake')) {
    if (f.elements.name.required && !f.elements.name.value.trim()) need.push('Add a name.')
    const missing = collectCare(f).error
    if (missing) need.push(missing[1])
  }
  if (need.length) $('result').textContent += ' Before you save: ' + need.join(' ')
  drawChoices()
}
async function readRecord(file) {
  let f = $('editor')
  if (f.busy) return
  let job
  f.busy = true
  drawChoices()
  $('result').textContent = 'Kiko is reading the PDF…'
  try {
    if (!file) {
      let r = await fetch('olive-intake.pdf')
      if (!r.ok) throw Error()
      file = new File([await r.blob()], 'olive-intake.pdf', { type: 'application/pdf' })
    }
    if (file.size > 8388608) throw Error('size')
    let pdf = await import('./pdf.min.mjs')
    pdf.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', document.baseURI).href
    job = pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false, disableFontFace: true })
    let doc = await job.promise,
      text = ''
    if (doc.numPages > 20) throw Error('size')
    for (let i = 1; i <= doc.numPages; i++) {
      let page = await doc.getPage(i),
        content = await page.getTextContent()
      for (let item of content.items) text += (item.str || '') + (item.hasEOL ? '\n' : ' ')
      text += '\n'
      if (text.length > 150000) throw Error('size')
    }
    if (!f.isConnected || !$('modal').open) return
    if (!text.trim()) throw Error()
    let key = crypto.randomUUID()
    uploads.set(key, URL.createObjectURL(file))
    f.pdfs.push({ key, name: file.name })
    $('files').innerHTML = f.pdfs
      .map((d, i) => '<small>PDF ' + (i + 1) + ' · ' + esc(d.name) + ' · Attached</small>')
      .join('')
    await suggest(text, 'PDF ' + f.pdfs.length + ' · ' + file.name)
  } catch (e) {
    if (f.isConnected)
      $('result').textContent =
        e.message === 'size'
          ? 'PDF too large. Try a shorter record.'
          : 'Kiko couldn’t read this PDF. Try an unlocked text PDF or describe the animal. No changes made.'
  } finally {
    if (job) job.destroy()
    if (f.isConnected) {
      f.busy = false
      drawChoices()
    }
  }
}
