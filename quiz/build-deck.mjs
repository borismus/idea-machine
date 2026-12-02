// Build a quiz deck from a run's replay export: the cards a reader can be dealt, what each one is (its family, when the
// idea and its family appeared, its band, which way of going on made it), and the curve the reveal draws.
//
//   node quiz/build-deck.mjs <key> --zwicky=<path to the zwicky repo>
//
// Reads <zwicky>/new-temperature/runs/viz/replay/<key>.json (the export), the run's state (ideas and their verdicts), the
// picture run (<zwicky>/new-temperature/runs/pile1/<key>/pictures/: each picture and the card text it was drawn from)
// and quiz/decks/<key>.select.json (select.mjs: each family's ideas in a seeded random order). Each family is shown by the
// first three ideas in that order whose picture passed the check: never "its best", and a failed picture hands its
// place to the next idea, in every band alike. Writes quiz/decks/<key>.json, quiz/decks/<key>/<id>.jpg (720 px wide)
// and updates quiz/decks/index.json. The request shown is the paraphrase in decks.config.json, never
// the run's own brief or label (real people's runs: paraphrased, no names).
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync, readdirSync, unlinkSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const key = process.argv[2]
const zw = process.argv.find(a => a.startsWith('--zwicky='))?.slice(9)
if (!key || !zw) { console.error('usage: node quiz/build-deck.mjs <key> --zwicky=<path to zwicky>'); process.exit(1) }
const cfg = JSON.parse(readFileSync(join(here, 'decks.config.json'), 'utf8')).decks.find(d => d.key === key)
if (!cfg) { console.error(`no deck ${key} in decks.config.json`); process.exit(1) }

const nt = join(zw, 'new-temperature', 'runs')
const d = JSON.parse(readFileSync(join(nt, 'viz', 'replay', `${key}.json`), 'utf8'))
const pdir = join(nt, 'pile1', key, 'pictures')
const man = JSON.parse(readFileSync(join(pdir, 'manifest.json'), 'utf8')).ideas
const st = JSON.parse(readFileSync(join(nt, 'pile1', key, 'state.json'), 'utf8'))
const sel = JSON.parse(readFileSync(join(here, 'decks', `${key}.select.json`), 'utf8'))
const fvFile = join(nt, 'pile1', key, 'familyaware', 'verdicts.json')
const armV = existsSync(fvFile) ? JSON.parse(readFileSync(fvFile, 'utf8')) : {}
const idxOf = new Map(st.cands.map((c, i) => [c.id, i]))
if (!d.finalAll || !d.after?.dr) { console.error('this run has no final sort over the pile and the arms'); process.exit(1) }

const stop = d.after.dr.ideas              // the four ways started here (pile ideas 1..stop came before)
const filed = d.galFiled || d.filed        // each pile idea's family in the final sort (0: none)
// which way made an idea, from its id: arms' ids start with their letter; the pile's are numeric (before or after the stop)
const sourceOf = (id, i) => /^G\./.test(id) ? 'g' : /^M\./.test(id) ? 'm' : /^F\./.test(id) ? 'f' : i >= stop ? 'p' : 'b'

// when each family first appeared in the pile before the stop (by idea number); new families have none
const familyAt = {}
filed.forEach((f, i) => { if (f && i < stop && familyAt[f] == null) familyAt[f] = i + 1 })

// bands: the pile's families split into thirds by when they first appeared (rank, so each third has as many families);
// families with no good idea from the pile before the stop are "after"
const old = d.goodFams.filter(g => !g.isNew && familyAt[g.f] != null).sort((a, b) => familyAt[a.f] - familyAt[b.f])
const band = {}
old.forEach((g, k) => { band[g.f] = k < old.length / 3 ? 'early' : k < 2 * old.length / 3 ? 'middle' : 'late' })
d.goodFams.filter(g => g.isNew).forEach(g => { band[g.f] = 'after' })

const outDir = join(here, 'decks', key)
mkdirSync(outDir, { recursive: true })
const safe = id => id.replace(/[^\w.-]/g, '_')
const families = [], cards = [], skipped = { early: 0, middle: 0, late: 0, after: 0 }
for (const g of d.goodFams) {
  if (!band[g.f]) continue
  const fam = { f: g.f, name: g.name, band: band[g.f], familyAt: familyAt[g.f] ?? null, isNew: !!g.isNew, arms: g.arms || [], src: g.src, nGood: g.nGood, as: cfg.sameAs?.[g.f] ?? g.f }
  let n = 0
  for (const id of sel.order[g.f] || []) {
    if (n >= sel.per) break
    const e = man[id]
    if (!e || !e.file) continue                                        // not drawn (yet)
    if (e.status !== 'pass') { skipped[fam.band]++; continue }        // the picture failed: the next idea takes its place
    const dst = join(outDir, `${safe(id)}.jpg`)
    if (!existsSync(dst)) {
      const src = join(pdir, e.file)
      try { execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', '80', '--resampleWidth', '720', src, '--out', dst], { stdio: 'ignore' }) }
      catch { copyFileSync(src, dst) }
    }
    const i = idxOf.has(id) ? idxOf.get(id) : -1
    // Codex's quality score (1-5), for a check afterwards, not a correction: the pile's ideas and the arms' were judged
    // in different sittings (the arms all together, later)
    const v = i >= 0 && !armV[id] ? st.verdicts[id] : armV[id]
    cards.push({ id, f: g.f, title: e.title, text: e.text, pic: `${key}/${safe(id)}.jpg`, ideaAt: i >= 0 ? i + 1 : null, source: sourceOf(id, i), quality: v?.quality ?? null, judged: i >= 0 && !armV[id] ? 'pile' : 'arms' })
    n++
  }
  if (n) families.push(fam)
}

// pictures left over from an earlier build (ideas no longer chosen) are removed, so the deck folder holds only its cards
const keep = new Set(cards.map(c => `${safe(c.id)}.jpg`))
for (const f of readdirSync(outDir)) if (!keep.has(f)) unlinkSync(join(outDir, f))

// the reveal's curve: families of the final sort found by each idea number of the pile, then the new ones after the stop
const marks = [...new Set(old.map(g => familyAt[g.f]))].sort((a, b) => a - b)
const curve = [[0, 0], ...marks.map(x => [x, old.filter(g => familyAt[g.f] <= x).length]), [stop, old.length]]
const deck = {
  key, version: sel.version, seed: sel.seed, label: cfg.label, brief: cfg.brief, stop, pileIdeas: d.cards.length,
  bands: ['early', 'middle', 'late', 'after'], curve, newAfter: d.goodFams.filter(g => g.isNew).length,
  families, cards,
}
writeFileSync(join(here, 'decks', `${key}.json`), JSON.stringify(deck, null, 1))
const ifile = join(here, 'decks', 'index.json')
const idx = existsSync(ifile) ? JSON.parse(readFileSync(ifile, 'utf8')) : []
writeFileSync(ifile, JSON.stringify([...idx.filter(x => x.key !== key), { key, label: cfg.label, version: deck.version }], null, 1))
const per = b => families.filter(x => x.band === b).length
const q = b => { const a = cards.filter(c => famOf(c).band === b && c.quality != null).map(c => c.quality); return a.length ? (a.reduce((x, y) => x + y, 0) / a.length).toFixed(2) : '-' }
const famOf = c => families.find(x => x.f === c.f)
console.log(`${key} v${deck.version}: ${cards.length} cards from ${families.length} families; stop at idea ${stop}`)
for (const b of deck.bands) console.log(`  ${b.padEnd(6)} ${per(b)} families, ${cards.filter(c => famOf(c).band === b).length} cards, mean quality ${q(b)}, pictures failed and replaced ${skipped[b]}`)
