// The quiz's backend: a Google Apps Script web app over one Sheet (see SETUP.md).
// One row per vote (a deal of twelve), in the `responses` tab. The page sends a vote in up to three parts, so nothing is
// lost if a reader leaves early: the top three (which makes the row), then the optional bottom three, then the optional
// "about" answers (what mattered most in the top three; whether the reader plays drums). The later parts fill in the
// row the top three made, found by the vote's id.
// GET ?deck=&ver=: per card, how often it was shown, picked in a top three and picked in a bottom three, counting real
// votes only (test rows are skipped). The Sheet keeps only card ids; what each card is lives in the deck file.

const TAB = 'responses';
const HEAD = ['t', 'vote', 'deck', 'ver', 'reader', 'shown', 'top1', 'top2', 'top3', 'bottom1', 'bottom2', 'bottom3',
  'bottom skipped', 'mattered', 'drums', 'test', 'src'];   // src: added 9 Dec 2026, so it is the last column
const C = Object.fromEntries(HEAD.map((h, i) => [h, i + 1]));   // column numbers, from 1
const ID = /^([GMF]\.)?\d+(\.\d+)+$/;            // the machine's idea ids, e.g. 412.3, G.4.4.4, M.4.5, F.1.1
const KEY = /^[\w-]{1,40}$/;
const SRC = /^[a-z0-9._-]{0,60}$/;              // where the reader came from: ?src=… or the referring host; may be empty
const MATTERED = ['', 'asked', 'works', 'surprise', 'fun'], DRUMS = ['', 'yes', 'bit', 'no'];   // as the page sends them

function sheet() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName(TAB) || ss.insertSheet(TAB);
  if (sh.getLastRow() === 0) {
    // ids and keys stay text: Sheets would read 60.1 as a number, and a deck key like 2455e3 as 245,500
    ['vote', 'deck', 'reader', 'shown', 'top1', 'top2', 'top3', 'bottom1', 'bottom2', 'bottom3'].forEach(k => sh.getRange(1, C[k], sh.getMaxRows(), 1).setNumberFormat('@'));
    sh.appendRow(HEAD);
  } else if (sh.getRange(1, HEAD.length).getValue() !== HEAD[HEAD.length - 1]) {
    // a sheet made before a column was added: extend the header (columns are only ever appended)
    sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);
    sh.getRange(1, C.src, sh.getMaxRows(), 1).setNumberFormat('@');
  }
  return sh;
}

function doPost(e) {
  let v; try { v = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, why: 'not json' }); }
  const picks = Array.isArray(v.picks) ? v.picks : [], shown = Array.isArray(v.shown) ? v.shown : [];
  const mattered = v.mattered || '', drums = v.drums || '', src = String(v.src || '');
  const ok = (v.kind === 'top' || v.kind === 'bottom' || v.kind === 'about') && SRC.test(src) && KEY.test(v.deck) && KEY.test(v.vote) && KEY.test(v.reader)
    && picks.length <= 3 && picks.every(id => ID.test(id)) && shown.length <= 20 && shown.every(id => ID.test(id))
    && (v.kind === 'bottom' || (v.kind === 'about' ? !picks.length && !shown.length && MATTERED.includes(mattered) && DRUMS.includes(drums) && (mattered || drums)
      : picks.length === 3 && shown.length >= 3));
  if (!ok) return out({ ok: false, why: 'bad vote' });
  const ver = Number(v.ver) || 1, fresh = f => { const row = HEAD.map(() => ''); Object.entries(f).forEach(([k, x]) => row[C[k] - 1] = x); return row; };
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sh = sheet();
    if (v.kind === 'top') {
      sh.appendRow(fresh({ t: new Date(), vote: v.vote, deck: v.deck, ver, reader: v.reader, shown: shown.join(' '),
        top1: picks[0], top2: picks[1], top3: picks[2], test: v.test ? 1 : '', src }));
    } else {
      // the row this vote's top three made: the latest with the same vote, deck and reader
      const n = sh.getLastRow() - 1, ids = n > 0 ? sh.getRange(2, C.vote, n, C.reader - C.vote + 1).getValues() : [];
      let r = -1;
      for (let i = ids.length - 1; i >= 0; i--) if (ids[i][0] === v.vote && ids[i][1] === v.deck && ids[i][3] === v.reader) { r = i + 2; break; }
      if (r < 0) {   // its top three never arrived: a row of its own, with what there is
        sh.appendRow(fresh({ t: new Date(), vote: v.vote, deck: v.deck, ver, reader: v.reader, test: v.test ? 1 : '' }));
        r = sh.getLastRow();
      }
      if (v.kind === 'bottom') sh.getRange(r, C.bottom1, 1, 4).setValues([[picks[0] || '', picks[1] || '', picks[2] || '', v.skipped ? 1 : '']]);
      else sh.getRange(r, C.mattered, 1, 2).setValues([[mattered, drums]]);
    }
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove(`sum:${v.deck}:${ver}`);
  return out({ ok: true });
}

function doGet(e) {
  const deck = (e.parameter.deck || ''), ver = Number(e.parameter.ver) || 1;
  if (!KEY.test(deck)) return out({ ok: false, why: 'no deck' });
  const cache = CacheService.getScriptCache(), ck = `sum:${deck}:${ver}`, hit = cache.get(ck);
  if (hit) return out(JSON.parse(hit));
  const s = { n: 0, shown: {}, top: {}, bottom: {} }, at = k => C[k] - 1;
  for (const r of sheet().getDataRange().getValues().slice(1)) {
    if (r[at('test')] || r[at('deck')] !== deck || Number(r[at('ver')]) !== ver) continue;
    const top = [r[at('top1')], r[at('top2')], r[at('top3')]].filter(String), bottom = [r[at('bottom1')], r[at('bottom2')], r[at('bottom3')]].filter(String);
    if (top.length) { s.n++; String(r[at('shown')]).split(' ').filter(String).forEach(id => s.shown[id] = (s.shown[id] || 0) + 1); top.forEach(id => s.top[id] = (s.top[id] || 0) + 1); }
    bottom.forEach(id => s.bottom[id] = (s.bottom[id] || 0) + 1);
  }
  cache.put(ck, JSON.stringify(s), 60);
  return out(s);
}

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
