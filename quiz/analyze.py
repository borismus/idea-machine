"""Rebuild the quiz's results from the Sheet: the analysis plan in README.md, from a CSV export of the `responses` tab.

    python3 analyze.py responses.csv                 real votes, each reader's first deal (the plan's main result)
    python3 analyze.py responses.csv --all-deals     every deal, not only each reader's first
    python3 analyze.py responses.csv --test          test votes only (to check the pipeline end to end)
    python3 analyze.py --sheet [--test]              fetch the `responses` tab itself, from the link in .sheet-url
    ... --json ../results/data.json [--mock]         also write the numbers for the results page (results/index.html);
                                                     --mock stamps them as synthetic, for layout work

Export: in the Sheet, open the `responses` tab, File > Download > Comma-separated values. Or share the Sheet as
"anyone with the link can view", put the link in quiz/.sheet-url (gitignored: the link opens the raw votes) and use
--sheet. It fetches the tab with the plain export URL, which keeps every cell as text. Never the gviz CSV: that guesses
each column's type, blanks ids like G.4.10.1 in a mostly numeric column and would turn 4.10 into 4.1. The Sheet keeps only card ids;
each id's family and band come from the deck file (decks/<deck>.json) for the row's deck. A row whose deck version
differs from the file's, or whose ids aren't in the deck, is reported and left out, never guessed at.
"""
import csv, io, json, os, random, re, sys, urllib.request
from datetime import datetime
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
BANDS = ['early', 'middle', 'late', 'after']


def load_deck(key, cache={}):
    if key not in cache:
        d = json.load(open(os.path.join(HERE, 'decks', f'{key}.json')))
        fam = {f['f']: f for f in d['families']}
        cache[key] = (d, {c['id']: fam[c['f']]['band'] for c in d['cards']}, {c['id']: c for c in d['cards']})
    return cache[key]


def fetch_sheet():
    url = open(os.path.join(HERE, '.sheet-url')).read().strip()
    sid = re.search(r'/spreadsheets/d/([\w-]+)', url).group(1)
    get = lambda u: urllib.request.urlopen(u, timeout=60).read().decode()
    gid = re.search(r'name: "responses",[^}]*?gid: "(\d+)"', get(f'https://docs.google.com/spreadsheets/d/{sid}/htmlview')).group(1)
    return io.StringIO(get(f'https://docs.google.com/spreadsheets/d/{sid}/export?format=csv&gid={gid}'), newline='')


def when(t):
    for f in ('%m/%d/%Y %H:%M:%S', '%Y-%m-%d %H:%M:%S', '%Y-%m-%dT%H:%M:%S.%fZ', '%d/%m/%Y %H:%M:%S'):
        try:
            return datetime.strptime(t, f)
        except ValueError:
            pass
    sys.exit(f'unknown time format in the export: {t!r}')


def rows(src, want_test):
    out, problems = [], Counter()
    for r in csv.DictReader(src if not isinstance(src, str) else open(src, newline='')):
        if bool(r.get('test')) != want_test:
            continue
        top = [r[k] for k in ('top1', 'top2', 'top3') if r.get(k)]
        if len(top) != 3:
            problems['no top three (only a later part arrived)'] += 1
            continue
        d, band, _ = load_deck(r['deck'])
        if str(r['ver']) != str(d['version']):
            problems[f"deck {r['deck']} version {r['ver']} (file is {d['version']})"] += 1
            continue
        shown = r['shown'].split()
        ids = shown + top + [r[k] for k in ('bottom1', 'bottom2', 'bottom3') if r.get(k)]
        if any(i not in band for i in ids):
            problems['ids not in the deck (a number-formatted cell?)'] += 1
            continue
        if not set(top) <= set(shown):
            problems['top three not among the cards shown'] += 1
            continue
        r['shown_l'], r['top_l'] = shown, top
        r['bottom_l'] = [r[k] for k in ('bottom1', 'bottom2', 'bottom3') if r.get(k)]
        out.append(r)
    return out, problems


def first_deals(rs):
    by = defaultdict(list)
    for r in rs:
        by[r['reader']].append(r)
    return [min(v, key=lambda r: when(r['t'])) for v in by.values()]


def rates(rs, which='top_l'):
    shown, picked = Counter(), Counter()
    for r in rs:
        band = load_deck(r['deck'])[1]
        for i in r['shown_l']:
            shown[band[i]] += 1
        for i in r[which]:
            picked[band[i]] += 1
    return {b: (picked[b], shown[b], picked[b] / shown[b] if shown[b] else float('nan')) for b in BANDS}


def spread(rt):
    xs = [rt[b][2] for b in BANDS if rt[b][1]]
    m = sum(xs) / len(xs)
    return sum((x - m) ** 2 for x in xs) / len(xs)


def permutation(rs, n=10000, seed=1):
    """Shuffle band labels across the dealt cards within each deal; how often is the spread of band rates, and the
    middle-against-early-and-late gap, at least as large as observed?"""
    rnd = random.Random(seed)
    obs = rates(rs)
    gap = lambda rt: rt['middle'][2] - (rt['early'][2] + rt['late'][2]) / 2
    o_spread, o_gap = spread(obs), gap(obs)
    deals = [([load_deck(r['deck'])[1][i] for i in r['shown_l']], [r['shown_l'].index(i) for i in r['top_l']]) for r in rs]
    ge_s = ge_g = 0
    for _ in range(n):
        shown, picked = Counter(), Counter()
        for labels, picks in deals:
            lab = labels[:]
            rnd.shuffle(lab)
            shown.update(lab)
            picked.update(lab[k] for k in picks)
        rt = {b: (picked[b], shown[b], picked[b] / shown[b] if shown[b] else float('nan')) for b in BANDS}
        ge_s += spread(rt) >= o_spread - 1e-12
        ge_g += abs(gap(rt)) >= abs(o_gap) - 1e-12
    return (ge_s + 1) / (n + 1), (ge_g + 1) / (n + 1), o_gap


def cards(rs, which, title, n=10):
    """The cards picked most often: picks, times shown, and what each card is (from the deck)."""
    shown, picked = Counter(), Counter()
    for r in rs:
        shown.update(r['shown_l'])
        picked.update(r[which])
    how = {'b': 'the pile', 'p': 'more of the same', 'g': 'fill the gaps', 'm': 'novelty cells', 'f': 'novelty families'}
    print(f'\n{title} (picked / shown)')
    for i, k in sorted(picked.items(), key=lambda x: (-x[1], -x[1] / shown[x[0]], x[0]))[:n]:
        d, band, card = load_deck(rs[0]['deck'])
        c = card[i]
        print(f'  {k:>3} / {shown[i]:<3}  {c["title"]}  ({band[i]}; from {how.get(c["source"], c["source"])})')


def optional(rs):
    """How many readers did each optional step: the bottom three, and the two questions before the reveal."""
    n = len(rs)
    pct = lambda k: f'{k:>4} of {n}  ({k / n:.0%})'
    bottom = sum(1 for r in rs if len(r['bottom_l']) == 3)
    skipped = sum(1 for r in rs if r.get('bottom skipped'))
    left = n - bottom - skipped
    mattered = sum(1 for r in rs if r.get('mattered'))
    drums = sum(1 for r in rs if r.get('drums'))
    both = sum(1 for r in rs if r.get('mattered') and r.get('drums'))
    print('\nOptional steps')
    print(f'  picked a bottom three      {pct(bottom)}')
    print(f'  skipped the bottom three   {pct(skipped)}')
    print(f'  left before that step      {pct(left)}')
    print(f'  answered "what mattered"   {pct(mattered)}')
    print(f'  answered "play drums?"     {pct(drums)}')
    print(f'  answered both questions    {pct(both)}')


DRUMS = {'yes': 'drummers', 'bit': 'play a little', 'no': 'not drummers', '': 'didn’t say'}
MATTERED = {'asked': 'it does what he asked for', 'works': 'it would actually work', 'surprise': 'it’s surprising',
            'fun': 'it’s fun, I’d want one', '': 'didn’t say'}


def who(rs):
    """Who voted, and what they said mattered: counts, then the band rates and favourite kits within each group.
    Exploratory, as the plan says: the groups are small and self-reported."""
    def group(col, names, title):
        print(f'\n{title}')
        print('  group                       deals   early  middle   late  after   most picked')
        for k, name in names.items():
            g = [r for r in rs if (r.get(col) or '') == k]
            if not g:
                continue
            rt = rates(g)
            picked = Counter(i for r in g for i in r['top_l'])
            best = picked.most_common(1)[0]
            title_ = load_deck(g[0]['deck'])[2][best[0]]['title']
            cells = '  '.join(f'{rt[b][2]:5.0%}' for b in BANDS)
            print(f'  {name:<26} {len(g):>5}   {cells}   {title_} ({best[1]})')
    group('drums', DRUMS, 'Do you play drums? (top-three rate by band, random = 25%)')
    group('mattered', MATTERED, 'What mattered most in your top three? (top-three rate by band)')
    c = Counter(r.get('src') or '(blank)' for r in rs)
    print('\nwhere readers came from: ' + ', '.join(f'{k} {v}' for k, v in c.most_common()))


def table(title, rt):
    print(f'\n{title}')
    print('  band      picked / shown   rate')
    for b in BANDS:
        p, s, x = rt[b]
        print(f'  {b:<8}  {p:>6} / {s:<6}  {x:6.1%}' if s else f'  {b:<8}  {p:>6} / {s:<6}     -')


def summary(use, rs, problems, mock, test):
    """Everything the results page shows, as plain data (results/data.json). Rates are of first deals unless
    --all-deals; intervals come from resampling deals 2,000 times."""
    d, band, card = load_deck(use[0]['deck'])
    bottoms = [r for r in use if r['bottom_l']]
    rnd = random.Random(3)
    def ci(rs_, which):
        if not rs_:
            return {b: [None, None] for b in BANDS}
        sims = {b: [] for b in BANDS}
        for _ in range(2000):
            rt = rates([rnd.choice(rs_) for _ in rs_], which)
            for b in BANDS:
                sims[b].append(rt[b][2])
        return {b: [sorted(v)[50], sorted(v)[1949]] for b, v in sims.items()}
    rt_t, rt_b = rates(use), (rates(bottoms, 'bottom_l') if bottoms else None)
    ci_t, ci_b = ci(use, 'top_l'), ci(bottoms, 'bottom_l')
    how = {'b': 'the pile', 'p': 'More of the same', 'g': 'Fill the gaps', 'm': 'Novelty cells', 'f': 'Novelty families'}
    def card_list(rs_, which, n=8):
        shown, picked = Counter(), Counter()
        for r in rs_:
            shown.update(r['shown_l']); picked.update(r[which])
        out = []
        for i, k in sorted(picked.items(), key=lambda x: (-x[1], -x[1] / shown[x[0]], x[0]))[:n]:
            c = card[i]
            out.append({'id': i, 'title': c['title'], 'text': c['text'], 'pic': c['pic'], 'band': band[i],
                        'source': how.get(c['source'], c['source']), 'picked': k, 'shown': shown[i]})
        return out
    def groups(col, names):
        out = []
        for k, name in names.items():
            g = [r for r in use if (r.get(col) or '') == k]
            if g:
                rt = rates(g)
                out.append({'key': k, 'name': name, 'n': len(g), 'rates': {b: rt[b][2] for b in BANDS},
                            'favourite': (card_list(g, 'top_l', 1) or [None])[0]})
        return out
    n = len(use)
    p_spread, p_gap, gap = permutation(use, n=2000) if n >= 2 else (None, None, None)
    return {
        'generated': datetime.now().strftime('%Y-%m-%d %H:%M'), 'mock': mock, 'test': test,
        'deck': d['key'], 'brief': d['brief'], 'readers': n, 'firstDealOnly': '--all-deals' not in sys.argv,
        'votesKept': len(rs), 'leftOut': dict(problems),
        'bands': [{'band': b, 'top': {'picked': rt_t[b][0], 'shown': rt_t[b][1], 'rate': rt_t[b][2], 'ci': ci_t[b]},
                   'bottom': None if not rt_b else {'picked': rt_b[b][0], 'shown': rt_b[b][1], 'rate': rt_b[b][2], 'ci': ci_b[b]}}
                  for b in BANDS],
        'bottomReaders': len(bottoms),
        'mostWanted': card_list(use, 'top_l'), 'leastWanted': card_list(bottoms, 'bottom_l') if bottoms else [],
        'optional': {'readers': n, 'bottom': sum(len(r['bottom_l']) == 3 for r in use),
                     'skipped': sum(bool(r.get('bottom skipped')) for r in use),
                     'mattered': sum(bool(r.get('mattered')) for r in use), 'drums': sum(bool(r.get('drums')) for r in use),
                     'both': sum(bool(r.get('mattered') and r.get('drums')) for r in use)},
        'drums': groups('drums', DRUMS), 'mattered': groups('mattered', MATTERED),
        'sources': Counter(r.get('src') or '' for r in use).most_common(),
        'permutation': {'spreadP': p_spread, 'middleGap': gap, 'middleGapP': p_gap},
    }


def main():
    args = [a for k, a in enumerate(sys.argv[1:], 1) if not a.startswith('--') and sys.argv[k - 1] != '--json']
    if not args and '--sheet' not in sys.argv:
        sys.exit(__doc__)
    want_test, all_deals = '--test' in sys.argv, '--all-deals' in sys.argv
    rs, problems = rows(fetch_sheet() if '--sheet' in sys.argv else args[0], want_test)
    kind = 'test' if want_test else 'real'
    print(f'{len(rs)} {kind} votes with a full top three, from {len({r["reader"] for r in rs})} readers')
    for why, k in problems.items():
        print(f'  left out {k}: {why}')
    if not rs:
        return
    use = rs if all_deals else first_deals(rs)
    print(f'Using {"every deal" if all_deals else "each reader’s first deal"}: {len(use)} deals. Random picking would give 25% in every band.')
    table('Top three', rates(use))
    bottoms = [r for r in use if r['bottom_l']]
    if bottoms:
        table(f'Bottom three ({len(bottoms)} deals answered it)', rates(bottoms, 'bottom_l'))
    p_spread, p_gap, gap = permutation(use)
    print(f'\nPermutation test, 10,000 shuffles within deals: spread of band rates p = {p_spread:.3f}; '
          f'middle minus mean(early, late) = {gap:+.1%}, p = {p_gap:.3f}')
    cards(use, 'top_l', 'Most wanted drum kits')
    if bottoms:
        cards(bottoms, 'bottom_l', 'Least wanted drum kits')
    optional(use)
    who(use)
    if '--json' in sys.argv:
        path = sys.argv[sys.argv.index('--json') + 1]
        json.dump(summary(use, rs, problems, '--mock' in sys.argv, want_test), open(path, 'w'), indent=1, ensure_ascii=False)
        print(f'\nwrote {path}')
    if len(use) < 50:
        print(f'\nFewer than 50 first deals ({len(use)}): the plan waits for 50 before reading anything into this.')


if __name__ == '__main__':
    main()
