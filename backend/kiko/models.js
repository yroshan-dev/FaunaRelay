// Kiko's language model step. The model only suggests. Everything it returns is
// checked against the saved records before a single change is made.
import { clip, foreignMedicine, listOf, meal, medication } from '../helpers.js'
import { places, spokenOf } from './answers.js'
import { chatSchema } from './prompts.js'
import { drug, petName } from './requests.js'

const kikoModels = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite']
let jsonStyle = 0
// Only the kind of error is logged. A provider's message can repeat what a person wrote.
const reason = async (res) => {
  try {
    const kind = (await res.json())?.error?.status
    return /^[A-Z_]{1,40}$/.test(kind) ? kind : ''
  } catch {
    return ''
  }
}
async function gemini(env, system, input, schema) {
  if (!env.GEMINI_API_KEY) return null
  const base = env.GEMINI_URL || 'https://generativelanguage.googleapis.com'
  for (const model of kikoModels)
    for (let attempt = 0; attempt < 2; attempt++) {
      const style = jsonStyle
      const format = style
        ? { responseMimeType: 'application/json', responseJsonSchema: schema }
        : { responseFormat: { text: { mimeType: 'application/json', schema } } }
      let res
      try {
        res = await fetch(base + '/v1beta/models/' + model + ':generateContent', {
          method: 'POST',
          signal: AbortSignal.timeout(12000),
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: system }] },
            contents: [{ role: 'user', parts: [{ text: input }] }],
            generationConfig: { ...format, maxOutputTokens: 4096 },
          }),
        })
        if (res.status === 400 && !attempt) {
          console.error('gemini', model, 400, await reason(res))
          jsonStyle = 1 - style
          continue
        }
        if (!res.ok) {
          console.error('gemini', model, res.status, await reason(res))
          break
        }
        const reply = await res.json()
        const parts = reply.candidates?.[0]?.content?.parts || []
        const value = JSON.parse(
          parts
            .filter((p) => !p.thought)
            .map((p) => p.text || '')
            .join('')
        )
        if (value && typeof value === 'object' && !Array.isArray(value)) return value
        break
      } catch (e) {
        console.error('gemini', model, e?.name)
        break
      }
    }
  return null
}
// The backup when Gemini is busy or over its limit. It runs inside Cloudflare with no
// key of its own, and its answers go through exactly the same checks.
const backupModels = ['@cf/google/gemma-4-26b-a4b-it', '@cf/meta/llama-3.3-70b-instruct-fp8-fast']
let restUntil = 0
// A smaller model needs to see one filled-in answer. These ids never exist, so a copied one is ignored.
const backupExample = `
EXAMPLE of how to fill the lists. If A901 is Zorro and A902 is Pixel, and the newest message is "Walked Zorro and gave Pixel her tablet. Pixel is allergic to eggs. She sneezed all night. Brush Zorro at 6pm please. A new grey cat called Fig came in, 2 years old":
done: [{"animal":"A901","task":"","what":"Walk"}]
plan: [{"animal":"A901","what":"Brush","time":"18:00","caregiver":""}]
concerns: [{"animal":"A902","what":"Sneezing all night","urgent":false}]
medicine: [{"animal":"A902"}]
records: [{"animal":"A902","category":"Allergy","title":"Eggs","details":""}]
new_animals: one entry named Fig, species Cat, color grey, age 2 years
answer: ""
Go through the message sentence by sentence and miss nothing. An allergy always goes in records. Everyday care such as a walk goes in done, never in records.`
const jsonIn = (x) => {
  if (x && typeof x === 'object') return x
  const t = String(x ?? '').replace(/<think>[\s\S]*?<\/think>/g, ''),
    from = t.indexOf('{'),
    to = t.lastIndexOf('}')
  return from < 0 || to < from ? null : JSON.parse(t.slice(from, to + 1))
}
// Less history keeps a smaller model on the newest message.
function shorter(input) {
  const x = JSON.parse(input)
  if (Array.isArray(x.recent_messages))
    x.recent_messages = x.recent_messages.filter((m) => m.from !== 'Kiko').slice(-3)
  return JSON.stringify(x)
}
// It may still act on an older message again. Only animals this message is about count.
function onlyNewest(d, plan, ids, text) {
  const t = spokenOf(text),
    live = d.animals.filter((a) => !a.archived),
    named = live.filter((a) => t.includes(spokenOf(a.name)))
  const all = /\b(all|every\w*|both|each|rest|others|pets|animals|they|them|block)\b/i.test(text)
  const kinds = live.filter(
    (a) =>
      new RegExp('\\b' + a.type.replace(/[^\p{L} ]/gu, '') + 's?\\b', 'iu').test(text) ||
      (a.type === 'Dog' && /\b(pup(py|s|pies)?)\b/i.test(text)) ||
      (a.type === 'Cat' && /\bkitt(en|ens|y|ies)\b/i.test(text)) ||
      places.some((p) => t.includes(' ' + p))
  )
  const about = new Set([...named, ...kinds].map((a) => a.id)),
    keep = (x) => all || !about.size || about.has(ids.get(x?.animal))
  const out = { ...plan }
  for (const k of ['done', 'plan', 'concerns', 'medicine', 'records']) out[k] = listOf(plan[k]).filter(keep)
  // Asking about a medicine is not the same as giving it.
  if (
    !(text.match(/[^.!?\n]+[.!?]?/g) || []).some(
      (x) =>
        !/\?$/.test(x) &&
        (medication(x) ||
          foreignMedicine(x) ||
          drug.test(x) ||
          /\b(gave|given|took|taken|missed|skipped|forgot)\b/i.test(x))
    )
  )
    out.medicine = []
  out.new_animals = listOf(plan.new_animals).filter((x) =>
    petName(x.name) ? t.includes(spokenOf(petName(x.name))) : true
  )
  return out
}
async function backup(env, system, input, schema) {
  if (!env.AI || Date.now() < restUntil) return null
  const messages = [
    {
      role: 'system',
      content:
        system +
        (schema === chatSchema ? backupExample : '') +
        '\nReply with one JSON object only, without any other text. It must fit this JSON schema:\n' +
        JSON.stringify(schema),
    },
    { role: 'user', content: schema === chatSchema ? shorter(input) : input },
  ]
  for (const model of backupModels) {
    const gemma = model === backupModels[0]
    let timer
    try {
      const reply = await Promise.race([
        env.AI.run(model, {
          messages,
          temperature: 0.1,
          ...(gemma
            ? {
                max_completion_tokens: 3000,
                chat_template_kwargs: { enable_thinking: false },
                response_format: { type: 'json_schema', json_schema: { name: 'reply', schema } },
              }
            : { max_tokens: 3000, response_format: { type: 'json_schema', json_schema: schema } }),
        }),
        new Promise((_, no) => {
          timer = setTimeout(() => no(new Error('slow')), 14000)
        }),
      ])
      const value = jsonIn(reply?.response ?? reply?.choices?.[0]?.message?.content)
      if (value && typeof value === 'object' && !Array.isArray(value)) return { ...value, backup: true }
      console.error('backup', model, 'no answer')
    } catch (e) {
      const why = String(e?.message || e),
        spent = /4006|daily free allocation|neurons/i.test(why)
      console.error('backup', model, spent ? 'allowance used up' : why === 'slow' ? 'slow' : e?.name)
      // The free allowance is used up. It starts again at midnight UTC.
      if (spent) {
        restUntil = (Math.floor(Date.now() / 86400000) + 1) * 86400000
        return null
      }
    } finally {
      clearTimeout(timer)
    }
  }
  return null
}
const think = async (env, ...ask) => (await gemini(env, ...ask)) ?? (await backup(env, ...ask))

// A model can also act again on an earlier message about the same animal. Something that only
// the earlier messages mention is dropped. Other languages are left alone, since the words
// there cannot be compared.
const english =
  /\b(?:i|he|she|her|his|my|and|the|was|were|has|had|have|did|with|for|how|what|who|when|which|remind|please|ate|fed|gave)\b/i
const eating =
  /\b(?:fe+d|feed\w*|ate|eat\w*|meals?|food|kibble|breakfast|lunch|dinner|supper|bowls?|treats?|khaa?na|khila\w*|nashta|comida)\b/i
const asking =
  /\?|\b(?:what|who|whose|when|which|where|how|did|does|is|are|has|have|tell|show|list|check|anyone|anything)\b/i
const planning = /\b(?:remind\w*|plan\w*|schedul\w*|please|set|book|add|need\w*|ask|tell|assign)\b/i
const stems = (x) =>
  spokenOf(x)
    .split(' ')
    .filter((w) => w.length > 3)
    .map((w) => w.slice(0, 4))
function onlyNow(plan, text, earlier) {
  if (/[^\p{Script=Latin}\P{L}]/u.test(text) || !english.test(text) || text.trim().split(/\s+/).length < 3)
    return plan
  const now = new Set(stems(text)),
    old = new Set(stems(earlier)),
    follows = /\b(?:too|also|as well|same|again|done|it|that|still|worse)\b/i.test(text)
  const stale = (what) => {
    const w = stems(clip(what, 100))
    return !w.some((x) => now.has(x)) && w.some((x) => old.has(x))
  }
  const care = (x) => {
    if (follows) return true
    return meal(clip(x.what, 80)) ? eating.test(text) || !eating.test(earlier) : !stale(x.what)
  }
  const out = { ...plan }
  out.done = listOf(plan.done).filter(care)
  out.plan = listOf(plan.plan).filter(
    (x) => care(x) && (clip(x.time, 9) || planning.test(text) || !/\b(?:fed|gave|ate|had)\b/i.test(text))
  )
  out.concerns = listOf(plan.concerns).filter((x) => follows || !stale(x.what))
  if (!asking.test(text))
    Object.assign(out, {
      check: 'none',
      lists_pending: false,
      answer: clip(plan.answer, 900)
        .split(/(?<=[.!?])\s+/)
        .filter((x) => /\?$/.test(x) || follows || !stale(x))
        .join(' '),
    })
  // "What is left today?" only asks. It never logs or plans anything.
  const parts = text.match(/[^.!?\n]+[.!?]*/g) || []
  if (
    (plan.lists_pending === true || (plan.check && plan.check !== 'none')) &&
    parts.every((x) => /\?/.test(x)) &&
    !planning.test(text)
  )
    Object.assign(out, { done: [], plan: [] })
  return out
}
export { onlyNewest, onlyNow, think }
