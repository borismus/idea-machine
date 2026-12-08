# The quiz: pick the ideas you'd want

A reader sees a real request and twelve of the machine's ideas for it, picks the three they'd most want (best first),
optionally the three they'd least want, then sees where their picks came from: how early in the pile each idea's kind
appeared, or which way of steering found it after the pile slowed down. It's meant to sit in the blog post in an
iframe, and to collect how readers' picks relate to when an idea came up.

- `index.html`: the page. `?deck=<key>` picks a deck (default: the first in `decks/index.json`); `?test=1` marks the
  vote as a test (never counted).
- `config.js`: `QUIZ_ENDPOINT`, the Apps Script web app's URL. Empty: votes stay in the browser (a preview).
- `decks/`: one deck per run (`<key>.json` and its pictures), built by `build-deck.mjs`.
- `decks.config.json`: each deck's request as shown (a paraphrase: real people's runs never show their own words or
  names) and families to treat as one when dealing.
- `apps-script/`: the backend (`Code.gs`) and how to set it up (`SETUP.md`).

**Building a deck** (needs the zwicky repo, where the runs are):

    node quiz/select.mjs c84768 --zwicky=$HOME/Projects/zwicky --draw-list=/tmp/draw.json   # choose; list pictures to draw
    # draw them in zwicky: npx tsx app/pictures.ts --ideas=/tmp/draw.json --out=new-temperature/runs/pile1/<key>/pictures \
    #   --brief=<session> --mode=subscription --backend=codex; repeat select + draw until nothing is left to draw
    node quiz/build-deck.mjs c84768 --zwicky=$HOME/Projects/zwicky

**Which idea shows a family (fair by construction):** `select.mjs` puts each family's candidate ideas in a seeded random
order (seed `<key>:v<version>`, so anyone can redo it): for the pile's families, the good ideas the pile made before
the four ways started; for families found after the stop, their good ideas. The deck shows the first three in that
order whose picture passed the check. A failed picture hands its place to the next idea, in every band alike. Never
"the family's best": a big early family's best idea would beat a small late family's only one for reasons that have
nothing to do with timing. The build prints each band's mean Codex quality and how many pictures were replaced.

Bump `version` in `decks.config.json` when a deck's cards change: the seed changes with it, and old votes stay tied to
the cards they saw. Once a deck is live, don't change it.

**The deal:** the pile's families with a good idea are split into thirds by when they first appeared (early, middle,
late); families found only after the pile slowed down are a fourth band. Each deal is three families from each band
at random, one card from each, never two of a kind (or two the config marks as one), shuffled into a random order.
Equal numbers per band mean every card competes against the same mix, and the smallest band gets as much data as the
others.

**Linking it from the post** (the quiz runs on its own page, where a bar pinned to the bottom keeps the picks and
the Save button in reach on a phone; `?back=` adds a "Back to the post" link to the reveal, http(s) links only).
Put the teaser before the post explains anything, so readers pick before they know what's being measured. It shows
no cards on purpose: a picture in the teaser would be seen before the deal and could sway it.

    <p class="quiz-teaser" style="border:1.5px solid #c8d4d4;border-radius:8px;padding:14px 16px;background:#f3f6f4">
      <b>Before you read on:</b> a machine came up with over a thousand drum kits for one person's request.
      Pick your favourite three of twelve, then see where they came from. About a minute.<br>
      <a href="https://<site>/quiz/?back=https://smus.com/<post>/" style="font-weight:bold">Pick yours →</a>
    </p>

It also works in an iframe (it then posts its height to the parent, and the pinned bar is off):

    <iframe id="quiz" src="https://<site>/quiz/" style="width:100%;border:0;height:1400px" loading="lazy"
      title="Pick the ideas you'd want"></iframe>
    <script>
      addEventListener('message', e => { if (e.data && e.data.type === 'quiz-height')
        document.getElementById('quiz').style.height = e.data.h + 'px'; });
    </script>

## Analysis plan (written before any real votes)

*Drafted 29 Nov 2026 for Boris to confirm; freeze it, with the date, before the quiz goes live.*

- **Question.** Do readers prefer the kinds of idea a model comes up with first, or the stragglers?
- **Measure.** For each band (early, middle, late, after the stop): how often its cards were picked for a top three,
  divided by how often they were shown. A card's chance is 25% if picks were random.
- **Data.** Real votes only (no `test`), deck version as launched, **each reader's first deal only** (later deals come
  after the reveal). Bottom picks are reported the same way, as a second look.
- **Prediction.** To be filled in by Boris before launch, and stated in the post. The draft's candidate: an inverted U
  (middle kinds picked most, early and late less).
- **Test.** A permutation test: shuffle band labels across the dealt cards within each deal, 10,000 times, and compare
  the spread of band rates with the observed one; also middle against the mean of early and late.
- **When.** At 50 first deals (the number the post promises), and not before for anything but checking the pipeline.
- **Exploratory, labelled as such.** Rates per way of steering within "after the stop"; pick rate against the card's
  Codex quality; picture effects.
- **Two optional questions (added 8 Dec 2026, before launch).** After the bottom step and before the reveal: what
  mattered most in the top three (does what he asked / would actually work / surprising / fun, I'd want one), and
  whether the reader plays drums (yes / a little / no). Exploratory: what readers say mattered, by the bands they
  picked from, set beside the judge's criteria; and band rates for drummers against non-drummers, to see whether
  people outside the brief pick differently.
- **Limits, said in the write-up.** Readers aren't the person who asked; blog readers skew technical; early kinds are
  also big kinds (that is what early means here).
