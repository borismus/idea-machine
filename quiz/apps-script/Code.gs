// The quiz's backend: a Google Apps Script web app over one Sheet (see SETUP.md).
// POST: one vote row (the top three, the optional bottom three that follows it, or the optional "about" answers after
// that: what mattered most in the top three, and whether the reader plays drums). GET ?deck=&ver=: per card, how often
// it was shown, picked in a top three and picked in a bottom three, counting real votes only (test rows are skipped).
// The Sheet keeps only card ids; what each card is (its band, its family, when it appeared) lives in the deck file.

const HEAD = ['t', 'kind', 'vote', 'deck', 'ver', 'reader', 'shown', 'p1', 'p2', 'p3', 'skipped', 'test', 'mattered', 'drums'];
const MATTERED = ['', 'asked', 'works', 'surprise', 'fun'], DRUMS = ['', 'yes', 'bit', 'no'];   // as the page sends them
const ID = /^([GMF]\.)?\d+(\.\d+)+$/;            // the machine's idea ids, e.g. 412.3, G.4.4.4, M.4.5, F.1.1
const KEY = /^[\w-]{1,40}$/;

function sheet() {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('votes') || ss.insertSheet('votes');
  if (sh.getLastRow() === 0) sh.appendRow(HEAD);
  else if (sh.getLastColumn() < HEAD.length) sh.getRange(1, 1, 1, HEAD.length).setValues([HEAD]);   // a Sheet from before the about columns
  return sh;
}

function doPost(e) {
  let v; try { v = JSON.parse(e.postData.contents); } catch (err) { return out({ ok: false, why: 'not json' }); }
  const picks = Array.isArray(v.picks) ? v.picks : [], shown = Array.isArray(v.shown) ? v.shown : [];
  const mattered = v.mattered || '', drums = v.drums || '';
  const ok = (v.kind === 'top' || v.kind === 'bottom' || v.kind === 'about') && KEY.test(v.deck) && KEY.test(v.vote) && KEY.test(v.reader)
    && picks.length <= 3 && picks.every(id => ID.test(id)) && shown.length <= 20 && shown.every(id => ID.test(id))
    && (v.kind === 'bottom' || (v.kind === 'about' ? !picks.length && !shown.length && MATTERED.includes(mattered) && DRUMS.includes(drums) && (mattered || drums)
      : picks.length === 3 && shown.length >= 3));
  if (!ok) return out({ ok: false, why: 'bad vote' });
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    sheet().appendRow([new Date(), v.kind, v.vote, v.deck, Number(v.ver) || 1, v.reader, shown.join(' '),
      picks[0] || '', picks[1] || '', picks[2] || '', v.skipped ? 1 : '', v.test ? 1 : '', mattered, drums]);
  } finally { lock.releaseLock(); }
  CacheService.getScriptCache().remove(`sum:${v.deck}:${Number(v.ver) || 1}`);
  return out({ ok: true });
}

function doGet(e) {
  const deck = (e.parameter.deck || ''), ver = Number(e.parameter.ver) || 1;
  if (!KEY.test(deck)) return out({ ok: false, why: 'no deck' });
  const cache = CacheService.getScriptCache(), ck = `sum:${deck}:${ver}`, hit = cache.get(ck);
  if (hit) return out(JSON.parse(hit));
  const s = { n: 0, shown: {}, top: {}, bottom: {} };
  const rows = sheet().getDataRange().getValues().slice(1);
  for (const r of rows) {
    if (r[11] || r[3] !== deck || Number(r[4]) !== ver) continue;
    const picks = [r[7], r[8], r[9]].filter(String);
    if (r[1] === 'top') { s.n++; String(r[6]).split(' ').filter(String).forEach(id => s.shown[id] = (s.shown[id] || 0) + 1); picks.forEach(id => s.top[id] = (s.top[id] || 0) + 1); }
    if (r[1] === 'bottom') picks.forEach(id => s.bottom[id] = (s.bottom[id] || 0) + 1);
  }
  cache.put(ck, JSON.stringify(s), 60);
  return out(s);
}

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
