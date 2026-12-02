// Choose which ideas represent each family in a quiz deck, fairly: every family's candidate ideas in one seeded random
// order (the same order every time for the same deck and version), never "its best". The deck shows the first three in
// that order whose picture passed the check; when a picture fails, the next idea in the order takes its place, in every
// band alike. This step writes the order and lists the ideas that still need a picture.
//
//   node quiz/select.mjs <key> --zwicky=<path to zwicky> [--draw-list=<file>]
//
// Candidates: for the pile's families, the good ideas the pile made before the four ways started (so a card's "when" is
// its own); for families found after the stop, their good ideas from the export (all of them for families of up to
// three ideas; a bigger new family is limited to the export's three). Writes quiz/decks/<key>.select.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const key = process.argv[2], arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=')
const zw = arg('zwicky')
if (!key || !zw) { console.error('usage: node quiz/select.mjs <key> --zwicky=<path> [--draw-list=<file>]'); process.exit(1) }
const cfg = JSON.parse(readFileSync(join(here, 'decks.config.json'), 'utf8')).decks.find(d => d.key === key)
const version = cfg?.version ?? 1, PER = 3
const nt = join(zw, 'new-temperature', 'runs')
const d = JSON.parse(readFileSync(join(nt, 'viz', 'replay', `${key}.json`), 'utf8'))
const st = JSON.parse(readFileSync(join(nt, 'pile1', key, 'state.json'), 'utf8'))
const mfile = join(nt, 'pile1', key, 'pictures', 'manifest.json')
const man = existsSync(mfile) ? JSON.parse(readFileSync(mfile, 'utf8')).ideas : {}
const stop = d.after.dr.ideas, filed = d.galFiled || d.filed

// a seeded shuffle (mulberry32 on a hash of the deck and its version), so the choice is reproducible and documented
let h = 2166136261; for (const ch of `${key}:v${version}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
const rand = () => { h |= 0; h = h + 0x6D2B79F5 | 0; let t = Math.imul(h ^ h >>> 15, 1 | h); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a }

const order = {}, ideas = {}
for (const g of [...d.goodFams].sort((a, b) => a.f - b.f)) {      // a fixed family order, so the seed gives the same draws
  let ids
  if (!g.isNew) {
    ids = []
    filed.forEach((f, i) => { if (f === g.f && i < stop) ids.push(i) })
    ids = ids.map(i => { const c = st.cands[i]; ideas[c.id] = { id: c.id, title: c.title, what: c.what, how: c.how, printed: c.printed, bought: c.bought }; return c.id })
  } else {
    ids = g.members.map(m => { const c = m.i >= 0 ? st.cands[m.i] : null, x = m.i < 0 ? d.xcards[-m.i - 1] : null
      ideas[m.id] = c ? { id: c.id, title: c.title, what: c.what, how: c.how, printed: c.printed, bought: c.bought } : { id: m.id, title: x.t, what: x.w, how: x.h, printed: x.p, bought: x.b }
      return m.id })
  }
  order[g.f] = shuffle(ids)
}

// what still needs a picture: walk each family's order, counting pictures that passed, until three have passed or are
// pending; a failed (flagged) picture is skipped and the next idea is tried
const draw = []
let passing = 0, failed = 0
for (const [f, ids] of Object.entries(order)) {
  let ok = 0, pending = 0
  for (const id of ids) {
    if (ok + pending >= PER) break
    const e = man[id]
    if (e?.status === 'pass' && e.file) { ok++; continue }
    if (e && e.status && e.status !== 'pass' && e.status !== 'none') { failed++; continue }   // tried and failed: next one
    draw.push(ideas[id]); pending++
  }
  passing += ok
}
writeFileSync(join(here, 'decks', `${key}.select.json`), JSON.stringify({ key, version, per: PER, seed: `${key}:v${version}`, order }, null, 1))
if (arg('draw-list')) writeFileSync(arg('draw-list'), JSON.stringify(draw, null, 1))
console.log(`${key}: ${Object.keys(order).length} families; ${passing} chosen ideas already have a passing picture, ${draw.length} still to draw, ${failed} skipped after a failed picture`)
