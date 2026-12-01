'use strict';

/*
 * Qlaunch — a plugin for Obsidian
 *
 * One quiet full-screen overlay with two modes; you are always in exactly one of them.
 *   Search  the mode it opens in: one field that tolerates typos, with the most recently
 *           opened files under it. Filters (@dates, @todo, #tags, folder:, type:,
 *           property:value, link:, "exact phrases", -exclusions) leave the field as pills.
 *   Browse  the whole vault on a wheel: ring 1 is the top level, hovering a folder opens
 *           its contents on the next ring out. It starts at the file you are in.
 * Each mode shows the other one as a small "door" on the edge of the screen. Moving the
 * pointer onto a door, or using the keyboard, switches mode. Alt+Q opens and closes it.
 * On phones and tablets Qlaunch is a regular tab with Search only.
 *
 * Plain JavaScript, no build step: copy main.js, manifest.json and styles.css.
 *
 * Map of this file:
 *   1. Settings and constants
 *   2. Text utilities, dates, query syntax, pills        (pure functions)
 *   3. SearchEngine                                      (index and matching)
 *   4. Wheel layout core, VaultModel, Clicker            (pure maths, vault tree, sound)
 *   5. SearchPanel                                       (the Search mode UI)
 *   6. Wheel                                             (the Browse mode UI)
 *   7. Launcher                                          (the overlay: modes, doors, keys)
 *   8. QlaunchView, QlaunchSettingTab, QlaunchPlugin
 */

const obsidian = require('obsidian');
const { Plugin, ItemView, PluginSettingTab, Setting, Keymap, Scope, TFolder } = obsidian;

/* ------------------------------------------------------------------ */
/* 1. Settings and constants                                          */
/* ------------------------------------------------------------------ */

const VIEW_TYPE = 'qlaunch';
const TOGGLE_COMMAND = 'toggle';
// Capital "Q": that is how Obsidian stores keys, and how it matches Option+Q on macOS.
const DEFAULT_HOTKEY = { modifiers: ['Alt'], key: 'Q' };

// Files shown by bare name, with a small type label.
const DOC_KIND = { canvas: 'canvas', base: 'base' };
// What goes on the "recently opened" list.
const RECENT_EXT = new Set(['md', 'canvas', 'base']);

const DEFAULT_SETTINGS = {
  // Search
  openOnStartup: false,
  holdStartup: true,
  fuzziness: 'medium', // 'off' | 'low' | 'medium' | 'high'
  searchContent: true,
  maxResults: 30,
  recentCount: 5,
  // Browse
  sort: 'name', // 'name' | 'edit' | 'type'
  dir: 1, // 1 = the property's natural order, -1 = reversed
  sound: true,
  // Both
  theme: null, // null = follow Obsidian until the switch is first used; then 'light' | 'dark'
};

function sanitizeSettings(data) {
  const s = Object.assign({}, DEFAULT_SETTINGS, data || {});
  const int = (v, lo, hi, d) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d;
  };
  s.openOnStartup = s.openOnStartup === true;
  s.holdStartup = s.holdStartup !== false;
  if (['off', 'low', 'medium', 'high'].indexOf(s.fuzziness) < 0) s.fuzziness = DEFAULT_SETTINGS.fuzziness;
  s.searchContent = s.searchContent !== false;
  s.maxResults = int(s.maxResults, 1, 500, DEFAULT_SETTINGS.maxResults);
  s.recentCount = int(s.recentCount, 0, 20, DEFAULT_SETTINGS.recentCount);
  if (['name', 'edit', 'type'].indexOf(s.sort) < 0) s.sort = 'name';
  s.dir = s.dir === -1 ? -1 : 1;
  s.sound = s.sound !== false;
  if (s.theme !== 'light' && s.theme !== 'dark') s.theme = null;
  return s;
}

// Qlaunch has its own colours. They follow Obsidian's theme until the light/dark switch is used.
function isDarkTheme(settings, doc) {
  if (settings.theme) return settings.theme === 'dark';
  return !!(doc && doc.body && doc.body.classList.contains('theme-dark'));
}

// Typo tolerance levels: how many typos are allowed for a given word length.
const FUZZ = {
  off: { maxDist: () => 0, subseq: false, firstChar: true },
  low: { maxDist: (n) => (n >= 5 ? 1 : 0), subseq: false, firstChar: true },
  medium: { maxDist: (n) => (n >= 8 ? 2 : n >= 4 ? 1 : 0), subseq: true, firstChar: true },
  high: { maxDist: (n) => (n >= 6 ? 2 : n >= 3 ? 1 : 0), subseq: true, firstChar: false },
};

// Filters (#tag, folder:, link:…) forgive typos but do not match abbreviations.
function strictOf(cfg) {
  return { maxDist: cfg.maxDist, subseq: false, firstChar: true };
}

const MAX_CONTENT_SIZE = 1500000; // larger files are skipped when searching note text
const MAX_OCC_LINES = 100; // at most this many matching lines are shown per note
const MAX_NEEDLE_HITS = 400;
const MAX_FOLDER_HITS = 3; // folder rows shown above the notes
const FOLDER_PEEK = 10; // files listed when a folder is expanded, before "Show all"

/* ------------------------------------------------------------------ */
/* 2. Text utilities                                                  */
/* ------------------------------------------------------------------ */

const EXTRA_FOLD = { 'ł': 'l', 'ø': 'o', 'đ': 'd', 'ß': 's', 'æ': 'a', 'œ': 'o' };
const COMBINING_RE = /[\u0300-\u036f]/g;
const WORD_RE = /[\p{L}\p{N}]+/gu;
const WORD_CHAR_RE = /[\p{L}\p{N}]/u;
const EDGE_RE = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;

// Lower-case and strip diacritics. The result has THE SAME length as the input,
// so match positions can be mapped back onto the original text.
function fold(s) {
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const orig = s[i];
    let c = orig.toLowerCase();
    if (c.length !== 1) c = c[0] || orig;
    if (c > '\u007f') {
      const mapped = EXTRA_FOLD[c];
      if (mapped) {
        c = mapped;
      } else {
        const stripped = c.normalize('NFD').replace(COMBINING_RE, '');
        c = stripped.length >= 1 ? stripped[0] : c;
      }
    }
    out += c;
  }
  return out;
}

function cleanTok(folded) {
  return folded.replace(EDGE_RE, '') || folded;
}

function splitWords(folded) {
  const words = [];
  WORD_RE.lastIndex = 0;
  let m;
  while ((m = WORD_RE.exec(folded)) !== null) words.push({ s: m.index, w: m[0] });
  return words;
}

function isBoundary(folded, idx) {
  return idx === 0 || !WORD_CHAR_RE.test(folded[idx - 1]);
}

// Damerau-Levenshtein distance (OSA variant) with early exit.
// Returns max + 1 when the distance exceeds max.
function osa(a, b, max) {
  const n = a.length;
  const m = b.length;
  if (Math.abs(n - m) > max) return max + 1;
  let prev2 = null;
  let prev = new Array(m + 1);
  let cur = new Array(m + 1);
  for (let j = 0; j <= m; j++) prev[j] = j;
  for (let i = 1; i <= n; i++) {
    cur[0] = i;
    let rowMin = i;
    const ai = a.charCodeAt(i - 1);
    for (let j = 1; j <= m; j++) {
      const cost = ai === b.charCodeAt(j - 1) ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (
        i > 1 && j > 1 &&
        ai === b.charCodeAt(j - 2) &&
        a.charCodeAt(i - 2) === b.charCodeAt(j - 1)
      ) {
        v = Math.min(v, prev2[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    const spare = prev2 || new Array(m + 1);
    prev2 = prev;
    prev = cur;
    cur = spare;
  }
  return prev[m] > max ? max + 1 : prev[m];
}

// Distance of a token from the START of a word (so "obsdian" also hits "obsidianite").
function typoDist(tok, word, max, firstChar) {
  if (max <= 0) return 1;
  if (word.length < tok.length - max) return max + 1;
  if (firstChar && tok.charCodeAt(0) !== word.charCodeAt(0)) return max + 1;
  let best = max + 1;
  const lo = Math.max(1, tok.length - max);
  const hi = Math.min(word.length, tok.length + max);
  for (let L = lo; L <= hi; L++) {
    const d = osa(tok, L === word.length ? word : word.slice(0, L), best - 1);
    if (d < best) {
      best = d;
      if (best <= 1) break;
    }
  }
  return best;
}

// Subsequence match: the token's letters in order, with gaps (e.g. "mtg" → "meeting").
function subseqMatch(tok, text) {
  const limit = tok.length * 2 + 1;
  let best = null;
  let start = -1;
  let tries = 0;
  while ((start = text.indexOf(tok[0], start + 1)) >= 0 && tries++ < 24) {
    const pos = [start];
    let p = start;
    let ok = true;
    for (let k = 1; k < tok.length; k++) {
      p = text.indexOf(tok[k], p + 1);
      if (p < 0 || p - start + 1 > limit) { ok = false; break; }
      pos.push(p);
    }
    if (!ok) continue;
    const span = pos[pos.length - 1] - start + 1;
    if (!best || span < best.span) best = { span, pos, start };
  }
  if (!best) return null;
  let score = Math.max(15, 45 - (best.span - tok.length) * 3);
  if (isBoundary(text, best.start)) score += 10;
  const ranges = [];
  for (const q of best.pos) {
    const last = ranges[ranges.length - 1];
    if (last && last[1] === q) last[1] = q + 1;
    else ranges.push([q, q + 1]);
  }
  return { score, ranges };
}

function makeField(type, text, weight) {
  const t = String(text).normalize('NFC');
  const folded = fold(t);
  return { type, text: t, folded, words: splitWords(folded), weight };
}

// Typos allowed for this token. Numbers must match exactly: "2026" is not a misspelt "2025".
const HAS_LETTER_RE = /\p{L}/u;
function tolerance(cfg, tok) {
  return HAS_LETTER_RE.test(tok) ? cfg.maxDist(tok.length) : 0;
}

// Match one token against one field (title, alias, heading…).
function matchToken(tok, field, cfg) {
  const f = field.folded;
  const idx = f.indexOf(tok);
  if (idx >= 0) {
    let at = idx;
    let boundary = isBoundary(f, idx);
    if (!boundary) {
      let j = idx;
      while ((j = f.indexOf(tok, j + 1)) >= 0) {
        if (isBoundary(f, j)) { at = j; boundary = true; break; }
      }
    }
    let score = 100 + (at === 0 ? 30 : boundary ? 15 : 0);
    if (f.length === tok.length) score += 20;
    return { score, ranges: [[at, at + tok.length]] };
  }

  const max = tolerance(cfg, tok);
  if (max > 0) {
    let best = null;
    for (let i = 0; i < field.words.length; i++) {
      const word = field.words[i];
      const d = typoDist(tok, word.w, max, cfg.firstChar);
      if (d <= max) {
        const score = 75 - 15 * d + (i === 0 ? 10 : 0);
        if (!best || score > best.score) {
          best = { score, ranges: [[word.s, word.s + Math.min(word.w.length, tok.length)]] };
        }
      }
    }
    if (best) return best;
  }

  if (cfg.subseq && tok.length >= 3 && HAS_LETTER_RE.test(tok)) return subseqMatch(tok, f);
  return null;
}

// A word (with typos) or an exact phrase in one field.
function matchTerm(term, field, cfg) {
  if (term.kind === 'phrase') {
    const i = field.folded.indexOf(term.s);
    if (i < 0) return null;
    return { score: 110 + (i === 0 ? 20 : 0), ranges: [[i, i + term.s.length]] };
  }
  return matchToken(term.s, field, cfg);
}

// A filter value (possibly several words) in a field: exact or with typos.
function looseMatch(value, field, strict) {
  if (field.folded.includes(value)) return true;
  const toks = value.split(/\s+/).filter(Boolean);
  return toks.length > 0 && toks.every((t) => matchToken(t, field, strict));
}

/* ------------------------------------------------------------------ */
/* Dates                                                              */
/* ------------------------------------------------------------------ */

// Month names are matched by their first three letters, in English or Polish.
const MONTHS_EN = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTHS = ['styczen', 'luty', 'marzec', 'kwiecien', 'maj', 'czerwiec', 'lipiec', 'sierpien', 'wrzesien', 'pazdziernik', 'listopad', 'grudzien'];

const DATE_WORDS = {
  today: 'today', yesterday: 'yesterday', daybeforeyesterday: 'before',
  week: 'week', thisweek: 'week', lastweek: 'lastweek', previousweek: 'lastweek',
  month: 'month', thismonth: 'month', lastmonth: 'lastmonth', previousmonth: 'lastmonth',
  year: 'year', thisyear: 'year', lastyear: 'lastyear', previousyear: 'lastyear',
  // Polish aliases
  dzis: 'today', dzisiaj: 'today',
  wczoraj: 'yesterday',
  przedwczoraj: 'before',
  tydzien: 'week', tentydzien: 'week',
  zeszlytydzien: 'lastweek', poprzednitydzien: 'lastweek', ubieglytydzien: 'lastweek',
  miesiac: 'month', tenmiesiac: 'month',
  zeszlymiesiac: 'lastmonth', poprzednimiesiac: 'lastmonth', ubieglymiesiac: 'lastmonth',
  rok: 'year', tenrok: 'year',
  zeszlyrok: 'lastyear', poprzednirok: 'lastyear', ubieglyrok: 'lastyear',
};

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function fmtDay(d) {
  return d.getDate() + ' ' + MONTH_SHORT[d.getMonth()] + ' ' + d.getFullYear();
}

function isoDay(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

// "to" is always midnight of the day AFTER the last day of the range.
function rangeLabel(from, to) {
  const last = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1);
  return from.getTime() >= last.getTime() ? fmtDay(from) : fmtDay(from) + '–' + fmtDay(last);
}

function fmtWhen(ts, now) {
  if (!ts) return '';
  const d = new Date(ts);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  if (ts >= today) return 'today ' + hm;
  if (ts >= yesterday) return 'yesterday ' + hm;
  return fmtDay(d);
}

function validDay(y, m, d) {
  const from = new Date(y, m, d);
  if (from.getFullYear() !== y || from.getMonth() !== m || from.getDate() !== d) return null;
  return { from, to: new Date(y, m, d + 1) };
}

// One date expression (already folded): "yesterday", "7d", "september", "2026-10-03", "3.10"…
function parseDatePoint(str, now) {
  const y = now.getFullYear();
  const m = now.getMonth();
  const d = now.getDate();
  let r;
  if ((r = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str))) return validDay(+r[1], +r[2] - 1, +r[3]);
  if ((r = /^(\d{4})-(\d{1,2})$/.exec(str))) {
    if (+r[2] < 1 || +r[2] > 12) return null;
    return { from: new Date(+r[1], +r[2] - 1, 1), to: new Date(+r[1], +r[2], 1) };
  }
  if ((r = /^(\d{4})$/.exec(str))) {
    if (+r[1] < 1970 || +r[1] > 2200) return null;
    return { from: new Date(+r[1], 0, 1), to: new Date(+r[1] + 1, 0, 1) };
  }
  if ((r = /^(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\.?$/.exec(str))) {
    return validDay(r[3] ? +r[3] : y, +r[2] - 1, +r[1]);
  }
  if ((r = /^(\d{1,3})(d|w|t|m)$/.exec(str))) {
    const n = +r[1];
    if (n < 1) return null;
    const to = new Date(y, m, d + 1);
    if (r[2] === 'd') return { from: new Date(y, m, d - n), to };
    if (r[2] === 'w' || r[2] === 't') return { from: new Date(y, m, d - n * 7), to };
    return { from: new Date(y, m - n, d), to };
  }

  const key = str.replace(/[-_]/g, '');
  if (!/^\p{L}+$/u.test(key)) return null;
  let kind = DATE_WORDS[key];
  if (!kind && key.length >= 3) {
    const p3 = key.slice(0, 3);
    let mi = MONTHS_EN.findIndex((mn) => mn.slice(0, 3) === p3);
    if (mi < 0) mi = MONTHS.findIndex((mn) => mn.slice(0, 3) === p3);
    if (mi >= 0) {
      const yy = mi <= m ? y : y - 1; // the most recent such month (past or current)
      return { from: new Date(yy, mi, 1), to: new Date(yy, mi + 1, 1) };
    }
  }
  if (!kind && key.length >= 5) {
    for (const k of Object.keys(DATE_WORDS)) {
      if (k.length >= 5 && osa(key, k, 1) <= 1) { kind = DATE_WORDS[k]; break; }
    }
  }
  const dow = (now.getDay() + 6) % 7; // Monday = 0
  switch (kind) {
    case 'today': return { from: new Date(y, m, d), to: new Date(y, m, d + 1) };
    case 'yesterday': return { from: new Date(y, m, d - 1), to: new Date(y, m, d) };
    case 'before': return { from: new Date(y, m, d - 2), to: new Date(y, m, d - 1) };
    case 'week': return { from: new Date(y, m, d - dow), to: new Date(y, m, d - dow + 7) };
    case 'lastweek': return { from: new Date(y, m, d - dow - 7), to: new Date(y, m, d - dow) };
    case 'month': return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1) };
    case 'lastmonth': return { from: new Date(y, m - 1, 1), to: new Date(y, m, 1) };
    case 'year': return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1) };
    case 'lastyear': return { from: new Date(y - 1, 0, 1), to: new Date(y, 0, 1) };
    default: return null;
  }
}

const CREATED_PREFIX = /^(created|new|c|utw|utworzone|utworzona|nowe)$/;
const AT_FIELDS = 'created|new|c|edited|modified|m|utw|utworzone|utworzona|nowe|ed|edytowane|zm|zmienione';
const AT_PREFIX = new RegExp('^(' + AT_FIELDS + '):(.+)$');
const AT_FIELD = new RegExp('^(' + AT_FIELDS + ')$');
const TODO_WORD = /^(todo|todos|zadania|zadanie|task|tasks)$/;

// Everything after "@": a function (@todo) or a date. Returns a filter or null.
function parseAt(bodyRaw, now) {
  let body = fold(bodyRaw);
  let field = 'm';
  const pm = AT_PREFIX.exec(body);
  if (pm) {
    field = CREATED_PREFIX.test(pm[1]) ? 'c' : 'm';
    body = pm[2];
  } else if (TODO_WORD.test(body)) {
    return { kind: 'todo', label: 'open tasks' };
  }
  let range = null;
  const parts = body.split('..');
  if (parts.length === 2 && parts[0] && parts[1]) {
    const a = parseDatePoint(parts[0], now);
    const b = parseDatePoint(parts[1], now);
    if (a && b && a.from < b.to) range = { from: a.from, to: b.to };
  } else {
    range = parseDatePoint(body, now);
  }
  if (!range) return null;
  return {
    kind: 'date',
    field,
    from: range.from.getTime(),
    to: range.to.getTime(),
    label: (field === 'c' ? 'created ' : 'edited ') + rangeLabel(range.from, range.to),
  };
}

// Compact range for pills and suggestions: "4 Oct", "1–30 Sep", "28 Sep – 4 Oct", "2025".
// The year is added only when it is not the current one.
function shortRange(fromTs, toTs, now) {
  const a = new Date(fromTs);
  const to = new Date(toTs);
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1);
  const sameYear = a.getFullYear() === b.getFullYear();
  if (sameYear && a.getMonth() === 0 && a.getDate() === 1 && b.getMonth() === 11 && b.getDate() === 31) {
    return String(a.getFullYear());
  }
  const day = (d) => d.getDate() + ' ' + MONTH_SHORT[d.getMonth()];
  const yr = (d) => (d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear());
  if (a.getTime() >= b.getTime()) return day(a) + yr(a);
  if (sameYear && a.getMonth() === b.getMonth()) return a.getDate() + '–' + day(b) + yr(b);
  if (sameYear) return day(a) + ' – ' + day(b) + yr(b);
  return day(a) + ' ' + a.getFullYear() + ' – ' + day(b) + ' ' + b.getFullYear();
}

// What "@" suggests while typing, in this order. Phrases are typed with spaces.
const DATE_SUGGEST = [
  'today', 'yesterday', 'day before yesterday',
  'this week', 'last week', 'previous week',
  'this month', 'last month', 'previous month',
  'this year', 'last year', 'previous year',
  'week', 'month', 'year', 'todo',
  'dziś', 'dzisiaj', 'wczoraj', 'przedwczoraj',
  'ten tydzień', 'zeszły tydzień', 'poprzedni tydzień', 'ubiegły tydzień',
  'ten miesiąc', 'zeszły miesiąc', 'poprzedni miesiąc', 'ubiegły miesiąc',
  'ten rok', 'zeszły rok', 'poprzedni rok', 'ubiegły rok',
  'tydzień', 'miesiąc', 'rok', 'zadania',
  ...MONTHS_EN,
  'styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec',
  'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień',
];
// Shown for a bare "@".
const DATE_DEFAULTS = ['today', 'yesterday', 'this week', 'last week', 'this month', 'todo'];
// Phrases of several words: after "@last " the space does not end the token yet.
const DATE_PHRASES = new Set(DATE_SUGGEST.map(fold).filter((p) => p.includes(' ')));

function phraseKey(body) {
  return fold(body).replace(/\s+/g, ' ');
}

// Date phrases for the "@…" being typed, each with the range it stands for.
function suggestDates(parts, now, limit) {
  const key = phraseKey(parts.body);
  const created = !!parts.prefix && CREATED_PREFIX.test(fold(parts.prefix.slice(0, -1)));
  const out = [];
  for (const phrase of key ? DATE_SUGGEST : DATE_DEFAULTS) {
    const f = fold(phrase);
    if (!f.startsWith(key) || (parts.prefix && TODO_WORD.test(f))) continue;
    const filter = parseAt(parts.prefix + phrase.replace(/ /g, '-'), now);
    if (!filter) continue;
    out.push({
      phrase,
      typed: key.length,
      exact: f === key,
      range: filter.kind === 'date' ? shortRange(filter.from, filter.to, now) : 'open tasks',
    });
  }
  out.sort((a, b) => b.exact - a.exact); // stable: otherwise the list order
  return { items: out.slice(0, limit), created };
}

/* ------------------------------------------------------------------ */
/* Query syntax                                                       */
/* ------------------------------------------------------------------ */

const IMG_EXT = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'ico'];
const AUD_EXT = ['mp3', 'wav', 'm4a', 'ogg', 'flac', '3gp', 'opus'];
const VID_EXT = ['mp4', 'mov', 'mkv', 'webm', 'ogv', 'avi'];
const TYPE_GROUPS = {
  md: ['md'], markdown: ['md'], notatka: ['md'], notatki: ['md'], note: ['md'], notes: ['md'],
  images: IMG_EXT, picture: IMG_EXT, pictures: IMG_EXT, photo: IMG_EXT, photos: IMG_EXT,
  obraz: IMG_EXT, obrazy: IMG_EXT, obrazek: IMG_EXT, img: IMG_EXT, image: IMG_EXT, zdjecie: IMG_EXT, zdjecia: IMG_EXT,
  audio: AUD_EXT, dzwiek: AUD_EXT, nagranie: AUD_EXT,
  wideo: VID_EXT, video: VID_EXT, film: VID_EXT,
  pdf: ['pdf'],
  canvas: ['canvas'], tablica: ['canvas'],
  base: ['base'], baza: ['base'], bazy: ['base'], bases: ['base'],
};

const KEY_RE = /^([\p{L}_][\p{L}\p{N}_-]*):(.+)$/u;
const FOLDER_KEY = /^(folder|katalog|sciezka|path)$/;
const TYPE_KEY = /^(typ|type|ext|rodzaj)$/;
const LINK_KEY = /^(link|links|linksto|linki|linkuje)$/;

// Splits the query on spaces, respecting "quotes".
function splitChunks(raw) {
  const s = raw.replace(/[„”“«»]/g, '"');
  const chunks = [];
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;
    let text = '';
    let prefix = null;
    while (i < s.length && !/\s/.test(s[i])) {
      if (s[i] === '"') {
        if (prefix === null) prefix = text;
        const end = s.indexOf('"', i + 1);
        if (end < 0) { text += s.slice(i + 1); i = s.length; }
        else { text += s.slice(i + 1, end); i = end + 1; }
      } else {
        text += s[i];
        i++;
      }
    }
    const phrase = prefix === '' || prefix === '-';
    chunks.push({ text, phrase, neg: phrase && prefix === '-' });
  }
  return chunks;
}

function parseQuery(raw, now) {
  const q = { text: [], neg: [], filters: [], labels: [], warnings: [], help: false };
  for (const ch of splitChunks(String(raw).normalize('NFC'))) {
    if (ch.phrase) {
      const p = fold(ch.neg ? ch.text.slice(1) : ch.text).trim();
      if (!p) continue;
      if (ch.neg) q.neg.push(p);
      else q.text.push({ kind: 'phrase', s: p });
      continue;
    }
    let t = ch.text;
    let neg = false;
    if (t.length > 1 && t[0] === '-') { neg = true; t = t.slice(1); }
    if (t === '?' && !neg) { q.help = true; continue; }

    if (t[0] === '@' && t.length > 1) {
      const f = parseAt(t.slice(1), now || new Date());
      if (f) { f.neg = neg; q.filters.push(f); }
      else q.warnings.push('unknown filter: ' + t);
      continue;
    }
    if (t[0] === '#' && t.length > 1) {
      const v = fold(t.replace(/^#+/, ''));
      if (v) q.filters.push({ kind: 'tag', value: v, neg, label: '#' + t.replace(/^#+/, '') });
      continue;
    }
    const km = KEY_RE.exec(t);
    if (km) {
      const key = fold(km[1]);
      const value = fold(km[2]).trim();
      if (FOLDER_KEY.test(key)) {
        q.filters.push({ kind: 'folder', value, neg, label: 'folder: ' + km[2] });
      } else if (TYPE_KEY.test(key)) {
        const v = value.replace(/^\./, '');
        q.filters.push({ kind: 'type', exts: new Set(TYPE_GROUPS[v] || [v]), neg, label: 'type: ' + km[2] });
      } else if (LINK_KEY.test(key)) {
        q.filters.push({ kind: 'link', value, neg, label: 'links to: ' + km[2] });
      } else {
        // A frontmatter property — or plain text if no note in the vault has that property.
        q.filters.push({ kind: 'prop', key, value, neg, raw: fold(t), label: km[1] + ': ' + km[2] });
      }
      continue;
    }
    const tok = cleanTok(fold(t));
    if (!tok) continue;
    if (neg) q.neg.push(tok);
    else q.text.push({ kind: 'tok', s: tok });
  }
  return q;
}

/* ------------------------------------------------------------------ */
/* Pills: finished filters leave the field                            */
/* ------------------------------------------------------------------ */

// Like splitChunks, but keeps where each chunk starts and ends in the field.
function chunkSpans(raw) {
  const s = raw.replace(/[„”“«»]/g, '"'); // same length as raw
  const spans = [];
  let i = 0;
  while (i < s.length) {
    while (i < s.length && /\s/.test(s[i])) i++;
    if (i >= s.length) break;
    const start = i;
    while (i < s.length && !/\s/.test(s[i])) {
      if (s[i] === '"') {
        const end = s.indexOf('"', i + 1);
        i = end < 0 ? s.length : end + 1;
      } else {
        i++;
      }
    }
    spans.push({ start, end: i, text: raw.slice(start, i) });
  }
  return spans;
}

// "-@created:last week" → { neg: true, sigil: '@', prefix: 'created:', body: 'last week' }
function tokenParts(raw) {
  const neg = raw[0] === '-';
  const sigil = raw[neg ? 1 : 0];
  let body = raw.slice(neg ? 2 : 1);
  let prefix = '';
  if (sigil === '@') {
    const m = /^(\p{L}+:)([\s\S]*)$/u.exec(body);
    if (m && AT_FIELD.test(fold(m[1].slice(0, -1)))) {
      prefix = m[1];
      body = m[2];
    }
  }
  return { neg, sigil, prefix, body };
}

const SIGIL_RE = /^-?[#@]/;
const FILTERISH_RE = /^-?[#@]|:/;

// The #/@ token being typed at the end of the field, or null. A date phrase can span words
// while it is still the start of a known phrase: "@last ", "@zeszły mie".
function trailingToken(value) {
  const spans = chunkSpans(value);
  if (!spans.length) return null;
  for (let s = Math.max(0, spans.length - 4); s < spans.length; s++) {
    const raw = value.slice(spans[s].start);
    if (!/^-?@/.test(raw)) continue;
    const parts = tokenParts(raw);
    const key = phraseKey(parts.body);
    if (!key.includes(' ')) continue;
    for (const p of DATE_PHRASES) {
      if (p.startsWith(key)) return Object.assign({ start: spans[s].start, raw }, parts);
    }
  }
  if (/\s/.test(value[value.length - 1])) return null;
  const last = spans[spans.length - 1];
  if (!SIGIL_RE.test(last.text)) return null;
  return Object.assign({ start: last.start, raw: last.text }, tokenParts(last.text));
}

// Splits the field into pills and the text that stays. A filter followed by a space becomes
// a pill; the #/@ token still being typed at the end stays. makePill(raw) returns null for
// anything that is not a valid filter (plain words, unknown @…, properties no note has).
function planCommit(value, makePill) {
  const tok = trailingToken(value);
  const limit = tok ? tok.start : value.length;
  const spans = chunkSpans(value).filter((sp) => sp.end < value.length && sp.start < limit);
  const pills = [];
  const cuts = [];
  for (let i = 0; i < spans.length; i++) {
    if (!FILTERISH_RE.test(spans[i].text)) continue;
    let j = i;
    let pill = null;
    if (/^-?@/.test(spans[i].text)) {
      // The longest known date phrase starting here: "@last week", "@day before yesterday".
      for (let k = Math.min(spans.length - 1, i + 3); k > i && !pill; k--) {
        const raw = value.slice(spans[i].start, spans[k].end);
        if (DATE_PHRASES.has(phraseKey(tokenParts(raw).body))) {
          pill = makePill(raw);
          if (pill) j = k;
        }
      }
    }
    if (!pill) pill = makePill(spans[i].text);
    if (!pill) continue;
    pills.push(pill);
    let end = spans[j].end;
    while (end < value.length && /\s/.test(value[end])) end++;
    cuts.push([spans[i].start, end]);
    i = j;
  }
  let text = '';
  let p = 0;
  for (const [a, b] of cuts) {
    text += value.slice(p, a);
    p = b;
  }
  text += value.slice(p);
  return { pills, text, cuts };
}

/* ------------------------------------------------------------------ */
/* 3. SearchEngine                                                    */
/* ------------------------------------------------------------------ */

function flattenValues(v, out) {
  if (v === null || v === undefined) return out;
  if (Array.isArray(v)) { for (const x of v) flattenValues(x, out); return out; }
  if (typeof v === 'object') { out.push(JSON.stringify(v)); return out; }
  out.push(String(v));
  return out;
}

function lineStartsOf(content) {
  if (content.lineStarts) return content.lineStarts;
  const starts = [0];
  let i = -1;
  while ((i = content.text.indexOf('\n', i + 1)) >= 0) starts.push(i + 1);
  content.lineStarts = starts;
  return starts;
}

function lineOf(starts, pos) {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

class SearchEngine {
  constructor(app, plugin) {
    this.app = app;
    this.plugin = plugin;
    this.entries = [];
    this.byPath = new Map();
    this.folders = new Map();
    this.knownKeys = new Set();
    this.tags = [];
    this.dirty = true;
    this.contentCache = new Map();
  }

  markDirty() {
    this.dirty = true;
  }

  dropContent(path) {
    this.contentCache.delete(path);
  }

  cfg() {
    return FUZZ[this.plugin.settings.fuzziness] || FUZZ.medium;
  }

  buildMeta() {
    const entries = [];
    const knownKeys = new Set();
    const tagCounts = new Map(); // folded name → { name, folded, count }
    for (const file of this.app.vault.getFiles()) {
      const ext = String(file.extension || '').toLowerCase();
      const isMd = ext === 'md';
      // Notes, canvases and bases are shown by bare name; other files with their extension.
      const kind = DOC_KIND[ext] || '';
      const fields = [makeField('title', isMd || kind ? file.basename : file.name, 1)];
      const folder = file.parent && file.parent.path && file.parent.path !== '/' ? file.parent.path : '';
      let pathField = null;
      if (folder) fields.push((pathField = makeField('path', folder, 0.5)));
      const tags = [];
      const props = new Map();
      const tasks = [];
      if (isMd) {
        const cache = this.app.metadataCache.getFileCache(file);
        if (cache) {
          const aliases = obsidian.parseFrontMatterAliases
            ? obsidian.parseFrontMatterAliases(cache.frontmatter)
            : null;
          if (aliases) for (const a of aliases) if (a) fields.push(makeField('alias', a, 0.95));
          if (cache.headings) {
            for (const h of cache.headings) if (h && h.heading) fields.push(makeField('heading', h.heading, 0.75));
          }
          const allTags = obsidian.getAllTags ? obsidian.getAllTags(cache) : null;
          if (allTags) {
            for (const t of new Set(allTags)) {
              const tf = makeField('tag', t, 0.7);
              tags.push(tf);
              fields.push(tf);
              const folded = tf.folded.replace(/^#/, '');
              const tc = tagCounts.get(folded);
              if (tc) tc.count++;
              else tagCounts.set(folded, { name: tf.text.replace(/^#/, ''), folded, count: 1 });
            }
          }
          if (cache.frontmatter) {
            for (const key of Object.keys(cache.frontmatter)) {
              if (key === 'position') continue;
              const k = fold(key.normalize('NFC'));
              knownKeys.add(k);
              props.set(k, flattenValues(cache.frontmatter[key], []).map((v) => makeField('prop', v, 1)));
            }
          }
          if (cache.listItems) {
            for (const li of cache.listItems) {
              if (li && li.task === ' ' && li.position) tasks.push(li.position.start.line);
            }
          }
        }
      }
      entries.push({ file, isMd, kind, fields, pathField, tags, props, tasks });
    }
    this.entries = entries;
    this.byPath = new Map(entries.map((e) => [e.file.path, e]));

    // Folder tree, derived from file paths (so empty folders are not listed).
    const folders = new Map();
    const ensure = (path) => {
      let f = folders.get(path);
      if (f) return f;
      const cut = path.lastIndexOf('/');
      const name = cut < 0 ? path : path.slice(cut + 1);
      f = { path, name, field: makeField('title', name, 1), parentField: null, folders: [], files: [], mtime: 0 };
      folders.set(path, f);
      if (cut >= 0) {
        const parent = ensure(path.slice(0, cut));
        f.parent = parent;
        f.parentField = makeField('path', parent.path, 0.5);
        parent.folders.push(f);
      }
      return f;
    };
    for (const entry of entries) {
      if (!entry.pathField) continue;
      const mtime = (entry.file.stat && entry.file.stat.mtime) || 0;
      let f = ensure(entry.pathField.text);
      f.files.push(entry);
      for (; f; f = f.parent) if (mtime > f.mtime) f.mtime = mtime; // a folder is as recent as its newest file
    }
    this.folders = folders;
    this.knownKeys = knownKeys;
    this.tags = Array.from(tagCounts.values()).sort((a, b) => b.count - a.count);
    this.dirty = false;
  }

  // Vault tags for the "#…" being typed: those starting with it (top-level before nested, then the
  // most used), then nested parts starting with it ("#dom" → "#finanse/dom"), then near misses.
  suggestTags(body, limit) {
    if (this.dirty) this.buildMeta();
    const b = fold(body);
    if (!b) return this.tags.slice(0, limit);
    const depth = (t) => t.folded.split('/').length;
    const out = this.tags
      .filter((t) => t.folded.startsWith(b))
      .sort((x, y) => depth(x) - depth(y) || y.count - x.count || x.folded.localeCompare(y.folded));
    for (const t of this.tags) {
      if (out.length >= limit) break;
      if (!t.folded.startsWith(b) && t.folded.includes('/' + b)) out.push(t);
    }
    const max = tolerance(strictOf(this.cfg()), b);
    for (const t of this.tags) {
      if (out.length >= limit || max <= 0) break;
      if (!out.includes(t) && typoDist(b, t.folded, max, true) <= max) out.push(t);
    }
    return out.slice(0, limit);
  }

  // Fills in the parts of the query that depend on the vault (properties, link targets).
  prepare(q) {
    if (this.dirty) this.buildMeta();
    const strict = strictOf(this.cfg());
    const filters = [];
    for (const f of q.filters) {
      if (f.kind === 'prop' && !this.knownKeys.has(f.key)) {
        const tok = cleanTok(f.raw);
        if (tok) {
          if (f.neg) q.neg.push(tok);
          else q.text.push({ kind: 'tok', s: tok });
        }
        continue;
      }
      if (f.kind === 'link') {
        f.targets = this.linkTargets(f.value, strict);
      }
      filters.push(f);
      q.labels.push((f.neg ? 'not: ' : '') + f.label);
    }
    q.filters = filters;
    q.memos = q.text.map(() => new Map());
    q.wantTasks = filters.some((f) => f.kind === 'todo' && !f.neg);
    const df = filters.find((f) => f.kind === 'date' && !f.neg);
    q.sortField = df && df.field === 'c' ? 'c' : 'm';
    q.hasDate = !!df;
    q.empty = !q.text.length && !q.neg.length && !filters.length;
    return q;
  }

  linkTargets(value, strict) {
    const exact = this.entries.filter((e) => e.fields[0].folded === value);
    const list = exact.length ? exact : this.entries.filter((e) => looseMatch(value, e.fields[0], strict));
    return new Set(list.map((e) => e.file.path));
  }

  testFilter(entry, f, strict) {
    switch (f.kind) {
      case 'date': {
        const t = f.field === 'c' ? entry.file.stat.ctime : entry.file.stat.mtime;
        return t >= f.from && t < f.to;
      }
      case 'tag':
        return entry.tags.some((tf) => !!matchToken(f.value, tf, strict));
      case 'folder':
        return !!entry.pathField && looseMatch(f.value, entry.pathField, strict);
      case 'type':
        return f.exts.has(String(entry.file.extension || '').toLowerCase());
      case 'todo':
        return entry.tasks.length > 0;
      case 'prop': {
        const vals = entry.props.get(f.key);
        return !!vals && vals.some((v) => looseMatch(f.value, v, strict));
      }
      case 'link': {
        const mc = this.app.metadataCache;
        const out = mc.resolvedLinks && mc.resolvedLinks[entry.file.path];
        if (out) for (const p in out) if (f.targets.has(p)) return true;
        const un = mc.unresolvedLinks && mc.unresolvedLinks[entry.file.path];
        if (un) for (const name in un) if (fold(name).includes(f.value)) return true;
        return false;
      }
      default:
        return true;
    }
  }

  passFilters(entry, q, strict) {
    for (const f of q.filters) {
      if (this.testFilter(entry, f, strict) === !!f.neg) return false;
    }
    return true;
  }

  // Folders whose NAME matches every word of the query (typos allowed, abbreviations not).
  // They are listed above the notes, so typing "daily" offers the "Dailies" folder first.
  searchFolders(q) {
    if (this.dirty) this.buildMeta();
    if (!q.text.length || q.filters.length) return [];
    const strict = strictOf(this.cfg());
    const out = [];
    for (const folder of this.folders.values()) {
      if (q.neg.some((n) => folder.field.folded.includes(n))) continue;
      let sum = 0;
      let ok = true;
      const titleRanges = [];
      for (const term of q.text) {
        const m = matchTerm(term, folder.field, strict);
        if (!m) { ok = false; break; }
        sum += m.score;
        titleRanges.push(...m.ranges);
      }
      if (ok) out.push({ folder, titleRanges, band: Math.floor(sum / q.text.length / 10) });
    }
    out.sort((a, b) => b.band - a.band || b.folder.mtime - a.folder.mtime);
    return out.slice(0, MAX_FOLDER_HITS);
  }

  // Phase 1 (synchronous): filters + names, aliases, headings, tags, folders.
  searchMeta(q, useContent) {
    if (this.dirty) this.buildMeta();
    const cfg = this.cfg();
    const strict = strictOf(cfg);
    const negInContent = useContent && q.neg.length > 0;
    const hits = [];
    const partial = [];
    for (const entry of this.entries) {
      if (!this.passFilters(entry, q, strict)) continue;
      if (q.neg.length && entry.fields.some((f) => q.neg.some((n) => f.folded.includes(n)))) continue;
      const per = new Array(q.text.length);
      let missing = 0;
      for (let i = 0; i < q.text.length; i++) {
        let best = null;
        for (const field of entry.fields) {
          const m = matchTerm(q.text[i], field, cfg);
          if (!m) continue;
          const score = m.score * field.weight;
          if (!best || score > best.score) best = { score, field, ranges: m.ranges };
        }
        per[i] = best;
        if (!best) missing++;
      }
      if (missing === 0 && !(negInContent && entry.isMd)) hits.push(this.makeHit(entry, per, q, strict));
      else if (entry.isMd) partial.push({ entry, per });
    }
    return { hits, partial };
  }

  async getContent(file) {
    const cached = this.contentCache.get(file.path);
    if (cached && cached.mtime === file.stat.mtime) return cached;
    if (file.stat.size > MAX_CONTENT_SIZE) return null;
    let text;
    try {
      text = (await this.app.vault.cachedRead(file)).normalize('NFC');
    } catch (e) {
      return null;
    }
    const folded = fold(text);
    const words = new Set();
    const found = folded.match(WORD_RE);
    if (found) for (const w of found) if (w.length >= 3) words.add(w);
    const entry = { mtime: file.stat.mtime, text, folded, words, lineStarts: null };
    this.contentCache.set(file.path, entry);
    return entry;
  }

  matchContent(term, content, cfg, memo) {
    const tok = term.s;
    const idx = content.folded.indexOf(tok);
    if (idx >= 0) return { score: 100 + (isBoundary(content.folded, idx) ? 10 : 0) };
    if (term.kind === 'phrase') return null;
    const max = tolerance(cfg, tok);
    if (max <= 0) return null;
    let bestD = max + 1;
    for (const w of content.words) {
      let d = memo.get(w);
      if (d === undefined) {
        d = typoDist(tok, w, max, cfg.firstChar);
        memo.set(w, d);
      }
      if (d < bestD) {
        bestD = d;
        if (d <= 1) break;
      }
    }
    return bestD > max ? null : { score: 75 - 15 * bestD };
  }

  // Phase 2 (asynchronous): missing words and exclusions checked in note text.
  async searchContent(q, partial, isCancelled) {
    const cfg = this.cfg();
    const strict = strictOf(cfg);
    const hits = [];
    let t0 = Date.now();
    for (const p of partial) {
      const content = await this.getContent(p.entry.file);
      if (isCancelled()) return null;
      if (content && !q.neg.some((n) => content.folded.includes(n))) {
        const per = p.per.slice();
        let ok = true;
        for (let i = 0; i < q.text.length; i++) {
          if (per[i]) continue;
          const m = this.matchContent(q.text[i], content, cfg, q.memos[i]);
          if (!m) { ok = false; break; }
          per[i] = { score: m.score * 0.45, content: true };
        }
        if (ok) hits.push(this.makeHit(p.entry, per, q, strict));
      }
      if (Date.now() - t0 > 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (isCancelled()) return null;
        t0 = Date.now();
      }
    }
    return hits;
  }

  makeHit(entry, per, q, strict) {
    let sum = 0;
    const titleRanges = [];
    const extras = new Map();
    let heading = null;
    let headingScore = -1;
    let bodyMatch = false;
    for (const m of per) {
      sum += m.score;
      if (m.content) { bodyMatch = true; continue; }
      const type = m.field.type;
      if (type === 'title') {
        titleRanges.push(...m.ranges);
      } else {
        let r = extras.get(m.field);
        if (!r) extras.set(m.field, (r = []));
        r.push(...m.ranges);
        if (type === 'heading' && m.score > headingScore) {
          heading = m.field.text;
          headingScore = m.score;
        }
      }
    }
    for (const f of q.filters) {
      if (f.kind !== 'tag' || f.neg) continue;
      for (const tf of entry.tags) {
        const m = matchToken(f.value, tf, strict);
        if (m) {
          if (!extras.has(tf)) extras.set(tf, m.ranges);
          break;
        }
      }
    }
    const title = entry.fields[0];
    const stat = entry.file.stat || {};
    return {
      file: entry.file,
      entry,
      score: per.length ? sum / per.length - Math.min(8, title.text.length * 0.08) : 0,
      // Matches of roughly equal quality share a band; inside a band the most recent file wins.
      band: per.length ? Math.floor(sum / per.length / 10) : 0,
      mtime: stat.mtime || 0,
      ctime: stat.ctime || 0,
      title: title.text,
      kind: entry.kind,
      titleRanges,
      pathField: entry.pathField,
      extras,
      heading,
      bodyMatch,
      occ: null,
      occCapped: false,
    };
  }

  // Words from the text to look for, for a given token (the token plus its typo variants).
  needles(tok, content, cfg, memo) {
    const out = [[tok, tok.length]];
    const max = tolerance(cfg, tok);
    if (max <= 0) return out;
    let n = 0;
    for (const w of content.words) {
      if (w.includes(tok)) continue;
      let d = memo.get(w);
      if (d === undefined) {
        d = typoDist(tok, w, max, cfg.firstChar);
        memo.set(w, d);
      }
      if (d <= max) {
        out.push([w, Math.min(w.length, tok.length)]);
        if (++n >= 8) break;
      }
    }
    return out;
  }

  // All matches in one note's text, grouped by line.
  occurrences(hit, content, q, cfg) {
    const starts = lineStartsOf(content);
    const lines = new Map();
    q.text.forEach((term, i) => {
      const needles = term.kind === 'phrase' ? [[term.s, term.s.length]] : this.needles(term.s, content, cfg, q.memos[i]);
      for (const [needle, len] of needles) {
        let p = -1;
        let c = 0;
        while ((p = content.folded.indexOf(needle, p + 1)) >= 0 && c++ < MAX_NEEDLE_HITS) {
          const ln = lineOf(starts, p);
          let r = lines.get(ln);
          if (!r) lines.set(ln, (r = []));
          r.push([p, p + len]);
        }
      }
    });
    if (q.wantTasks) {
      for (const ln of hit.entry.tasks) if (ln < starts.length && !lines.has(ln)) lines.set(ln, []);
    }
    const sorted = Array.from(lines.keys()).sort((a, b) => a - b);
    hit.occCapped = sorted.length > MAX_OCC_LINES;
    const out = [];
    for (const ln of sorted.slice(0, MAX_OCC_LINES)) {
      const ls = starts[ln];
      let le = ln + 1 < starts.length ? starts[ln + 1] - 1 : content.text.length;
      if (le > ls && content.text[le - 1] === '\r') le--;
      const ranges = lines.get(ln)
        .map(([a, b]) => [a - ls, Math.min(b, le) - ls])
        .filter(([a, b]) => b > a)
        .sort((a, b) => a[0] - b[0]);
      const first = ranges.length ? ranges[0][0] : 0;
      const ws = first > 60 ? first - 40 : 0;
      const we = Math.min(le - ls, ws + 200);
      out.push({
        line: ln,
        ch: first,
        len: ranges.length ? ranges[0][1] - ranges[0][0] : 0,
        text: content.text.slice(ls + ws, ls + we).replace(/\s/g, ' '),
        ranges: ranges.filter(([a, b]) => a >= ws && b <= we).map(([a, b]) => [a - ws, b - ws]),
        pre: ws > 0,
        post: we < le - ls,
      });
    }
    return out;
  }

  async addOccurrences(hits, q, isCancelled) {
    if (!q.text.length && !q.wantTasks) return true;
    const cfg = this.cfg();
    let t0 = Date.now();
    for (const hit of hits) {
      if (!hit.entry.isMd) continue;
      const content = await this.getContent(hit.file);
      if (isCancelled()) return false;
      if (content) hit.occ = this.occurrences(hit, content, q, cfg);
      if (Date.now() - t0 > 12) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        if (isCancelled()) return false;
        t0 = Date.now();
      }
    }
    return true;
  }

  // Recently opened notes, bases and canvases — from the list Obsidian itself keeps
  // (the same one its quick switcher uses).
  recentOpened(n) {
    if (this.dirty) this.buildMeta();
    const ws = this.app.workspace;
    let paths = null;
    try {
      const tracker = ws.recentFileTracker; // full list (up to 50 entries), outside the official API
      if (tracker && Array.isArray(tracker.lastOpenFiles)) paths = tracker.lastOpenFiles;
      else if (typeof ws.getLastOpenFiles === 'function') paths = ws.getLastOpenFiles(); // official: 10 entries
    } catch (e) {
      paths = null;
    }
    const out = [];
    const seen = new Set();
    for (const p of paths || []) {
      if (out.length >= n) break;
      const entry = this.byPath.get(p);
      if (!entry || seen.has(p)) continue;
      if (!RECENT_EXT.has(String(entry.file.extension || '').toLowerCase())) continue;
      seen.add(p);
      out.push(entry);
    }
    return out;
  }
}

// Relevance first, then recency: hits that match about equally well are ordered by edit date,
// so the notes you are working on right now come out on top.
function sortHits(hits, q) {
  const time = q && q.sortField === 'c' ? (h) => h.ctime : (h) => h.mtime;
  if (q && !q.text.length) return hits.sort((a, b) => time(b) - time(a));
  return hits.sort((a, b) => b.band - a.band || time(b) - time(a) || b.score - a.score);
}

// Where a click on the main result row leads.
function mainTarget(hit, q) {
  const occ = hit.occ;
  if (occ && occ.length && (hit.bodyMatch || (q.wantTasks && !q.text.length))) return occ[0];
  if (hit.heading) return { heading: hit.heading };
  return null;
}

/* ------------------------------------------------------------------ */
/* Cheat sheet                                                        */
/* ------------------------------------------------------------------ */

function buildCheat(now) {
  const y = now.getFullYear();
  const day = isoDay(now);
  const month = y + '-' + pad2(now.getMonth() + 1);
  const first = isoDay(new Date(y, now.getMonth(), 1));
  return [
    {
      title: 'Text',
      items: [
        ['home budget', 'Every word must match: in the name, an alias, a heading, a tag, the folder or the note text. Typos and missing diacritics are forgiven.'],
        ['"mortgage loan"', 'Exact phrase, no typo tolerance.'],
        ['-archive', 'Skip notes containing this word. Also works with -"an exact phrase".'],
        ['projects', 'A folder name lists that folder first. Tab shows what is inside; Enter searches only inside it.'],
      ],
    },
    {
      title: 'Dates — prefix @ (edit date by default)',
      items: [
        ['@today', 'Edited today.'],
        ['@yesterday', 'Edited yesterday.'],
        ['@week', 'This week, from Monday. The previous one: @last week.'],
        ['@last month', 'Phrases may have spaces: @this year, @day before yesterday, @zeszły miesiąc. Tab picks from the list.'],
        ['@7d', 'The last 7 days. Weeks: @2w, months: @3m.'],
        ['@september', 'A month name: the most recent such month.'],
        ['@' + day, 'A specific day. A whole month: @' + month + ', a year: @' + y + '.'],
        ['@' + first + '..' + day, 'A range from–to (two dots, no spaces).'],
        ['@created:yesterday', 'Creation date instead of edit date. Works with any date, e.g. @created:7d.'],
      ],
    },
    {
      title: 'Filters — after a space a filter becomes a pill; click it to remove',
      items: [
        ['@todo', 'Notes with unchecked tasks; the matches are those tasks.'],
        ['#finance', 'Notes with the tag (nested ones too, e.g. #finance/home).'],
        ['folder:Projects', 'Only from a folder with this name. With a space: folder:"My stuff".'],
        ['type:pdf', 'File type: md, pdf, image, audio, video, canvas, base or any extension.'],
        ['status:"in progress"', 'A note property: field-name:value (any frontmatter field).'],
        ['link:Budget', 'Notes linking to the note with this name.'],
        ['-#archive', 'A minus before any filter inverts it: -folder:Templates, -@todo, -type:pdf.'],
        ['@yesterday #work report', 'Filters and text combine freely.'],
      ],
    },
    {
      title: 'Keys',
      keys: true,
      items: [
        ['Alt+Q', 'Open or close Qlaunch. Change the shortcut in Obsidian settings (Hotkeys).'],
        ['←', 'In an empty field: go to the file wheel. On the wheel, typing anything comes back here.'],
        ['↑ ↓', 'Select a result, or a suggestion while suggestions show.'],
        ['Enter', 'Open. If the file is already open in a tab, switch to it. With Ctrl/Cmd: in a new tab. On a folder: search only inside it.'],
        ['Tab', 'Completes the #tag or @date being typed. Otherwise expands or collapses: all matches in the selected note, or the contents of a folder.'],
        ['Backspace', 'In an empty field, removes the last filter.'],
        ['Esc', 'In order: closes the suggestions (an @date stays as plain words), closes the cheat sheet, clears the field and filters, closes Qlaunch.'],
        ['?', 'Typed as the only character, shows this cheat sheet.'],
      ],
    },
  ];
}

// onPick(example) makes the examples clickable; without it they are plain text (settings tab).
function renderCheat(el, onPick) {
  for (const sec of buildCheat(new Date())) {
    const s = el.createDiv({ cls: 'ql-cheat-sec' });
    s.createDiv({ cls: 'ql-cheat-title', text: sec.title });
    for (const [ex, desc] of sec.items) {
      const line = s.createDiv({ cls: 'ql-cheat-item' });
      if (onPick && !sec.keys) {
        const btn = line.createEl('button', { cls: 'ql-cheat-ex', text: ex, attr: { type: 'button' } });
        btn.addEventListener('click', () => onPick(ex));
      } else {
        line.createEl(sec.keys ? 'kbd' : 'code', { cls: 'ql-cheat-ex', text: ex });
      }
      line.createSpan({ cls: 'ql-cheat-desc', text: desc });
    }
  }
}

// The "recently opened" marker: a ring of sixteen dots with two clock hands.
function recentMarker(doc) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(NS, 'svg');
  const set = (node, attrs) => {
    for (const k of Object.keys(attrs)) node.setAttribute(k, attrs[k]);
    return node;
  };
  set(svg, {
    class: 'ql-recent', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
    'stroke-linecap': 'round', 'stroke-linejoin': 'round', role: 'img', 'aria-label': 'Recently opened',
  });
  svg.appendChild(set(doc.createElementNS(NS, 'circle'), { cx: '12', cy: '12', r: '9.5', 'stroke-width': '1.7', 'stroke-dasharray': '0.01 3.72' }));
  svg.appendChild(set(doc.createElementNS(NS, 'path'), { d: 'M12 7.5V12l3 1.8', 'stroke-width': '1.5' }));
  return svg;
}

/* ------------------------------------------------------------------ */
/* Rendering helpers                                                  */
/* ------------------------------------------------------------------ */

function renderHighlighted(el, text, ranges) {
  if (!ranges || !ranges.length) {
    el.appendText(text);
    return;
  }
  const sorted = ranges.slice().sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const r of sorted) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  let p = 0;
  for (const [s, e] of merged) {
    if (s > p) el.appendText(text.slice(p, s));
    el.createSpan({ cls: 'ql-hl', text: text.slice(s, e) });
    p = e;
  }
  if (p < text.length) el.appendText(text.slice(p));
}

function renderOcc(el, o) {
  if (o.pre) el.appendText('…');
  renderHighlighted(el, o.text, o.ranges);
  if (o.post) el.appendText('…');
}

function hitsWord(n) {
  return n === 1 ? 'match' : 'matches';
}

const EXTRA_LABEL = { alias: 'alias', heading: 'heading', tag: 'tag' };

/* ------------------------------------------------------------------ */
/* Opening files                                                      */
/* ------------------------------------------------------------------ */

// Panels that accompany a note: their state holds a file path, but they are not its tab.
const LINKED_VIEW_TYPES = new Set([
  'backlink', 'outgoing-link', 'outline', 'localgraph', 'file-properties', 'all-properties', 'footnotes',
]);

// The tab in the main area where this file is already open (or null).
function findLeafWithFile(app, file) {
  let found = null;
  try {
    app.workspace.iterateRootLeaves((leaf) => {
      if (found) return;
      const st = leaf.getViewState();
      if (!st || LINKED_VIEW_TYPES.has(st.type)) return;
      if (st.state && st.state.file === file.path) found = leaf;
    });
  } catch (e) {
    found = null;
  }
  return found;
}

// Opens the file in the given tab and (if there is a target) goes to the heading or line.
async function openInLeaf(app, leaf, file, target, alreadyOpen) {
  const t = target;
  const eState = {};
  if (t && t.heading) {
    const h = obsidian.stripHeadingForLink ? obsidian.stripHeadingForLink(t.heading) : t.heading;
    eState.subpath = '#' + h;
  } else if (t && t.line != null) {
    eState.line = t.line;
  }
  // File already open and no specific place: switching to its tab is enough.
  if (!(alreadyOpen && !t)) await leaf.openFile(file, { active: true, eState });
  try {
    if (typeof app.workspace.revealLeaf === 'function') await app.workspace.revealLeaf(leaf);
    app.workspace.setActiveLeaf(leaf, { focus: true });
  } catch (e) {
    // the file is open; only moving focus failed
  }
  if (t && t.line != null) {
    // In editing mode also select the match and scroll to it.
    try {
      const view = leaf.view;
      const editor = view && view.editor;
      if (editor && (!view.getMode || view.getMode() === 'source')) {
        const from = { line: t.line, ch: t.ch || 0 };
        const to = { line: t.line, ch: (t.ch || 0) + (t.len || 0) };
        editor.setSelection(from, to);
        editor.scrollIntoView({ from, to }, true);
      }
    } catch (e) {
      // opening at the right line already happened
    }
  }
}

/* ------------------------------------------------------------------ */
/* 4. Wheel layout core — pure maths                                  */
/* ------------------------------------------------------------------ */

/*
 * All lengths are in "design px" on a 1440 x 900 reference screen; the overlay scales
 * everything by min(viewportWidth / 1440, viewportHeight / 900) (1 em = 1 design px).
 * Coordinates are relative to the wheel centre, which sits 120 design px LEFT of the
 * screen's left edge and vertically centred. x grows right, y grows down.
 */
const C = {
  W: 1440,
  H: 900,
  CENTER_X: -120, // wheel centre, in screen design px
  R: [300, 520, 740, 960], // ring radii (ring 4 is optional: drawn only when open)
  BASE: [37, 35, 33, 33], // comfortable spacing between items, per ring
  MAXW: [182, 182, 182, 212], // label max width before ellipsis, per ring
  FONT: 14, // full item font size
  LINE: 1.44, // spacing needed per unit of font size
  DENSE_FONT_FLOOR: 11, // packed rings never shrink below min(step * 1.05, this)
  LIM_RATIO: 0.8, // usable half-height of a ring = min(R * ratio, LIM_MAX)
  LIM_MAX: 410,
  LENS: 88, // magnifier half-width (in un-magnified design px)
  LENS_MAX: 9, // magnification cap
  BAND_IN: 30, // a ring "owns" the pointer from R - BAND_IN ...
  BAND_OUT: 250, // ... to R + BAND_OUT (outer rings win overlaps)
};

// Which ring's band is the pointer in? px/py relative to the wheel centre. -1 = none.
function activeRing(px, py, ringCount) {
  const d = Math.sqrt(px * px + py * py);
  let hit = -1;
  for (let k = 0; k < (ringCount || C.R.length); k++) {
    if (d >= C.R[k] - C.BAND_IN && d < C.R[k] + C.BAND_OUT) hit = k;
  }
  return hit;
}

/*
 * Lay out n items on ring k.
 *   parentY   base y of the open parent on ring k-1 (ignored for k = 0)
 *   pointerY  pointer y relative to the centre if this ring is the active one, else null
 *   o         optional overrides { base, font, maxw } (used by the settings wheel)
 * Returns { dense, step, items: [{ x, y, y0, fs, maxw }] }
 *   y0 = un-magnified y (use it as parentY for the next ring), fs = font size,
 *   maxw = label max width in em of fs.
 *
 * Rules, in order:
 *   1. Every item is always shown.
 *   2. Spacing tightens first; font stays FONT while step / LINE >= FONT.
 *   3. Then font shrinks with spacing, but never below min(step * 1.05, DENSE_FONT_FLOOR).
 *   4. If spacing was tightened at all (dense) and the pointer is in this ring's band,
 *      a magnifier follows the pointer.
 */
function layoutRing(k, n, parentY, pointerY, o) {
  o = o || {};
  const R = C.R[k];
  const base = o.base || C.BASE[k];
  const FONT = o.font || C.FONT;
  const out = { dense: false, step: base, items: [] };
  if (!n) return out;
  const lim = Math.min(C.LIM_RATIO * R, C.LIM_MAX);
  const step = n > 1 ? Math.min(base, (2 * lim) / (n - 1)) : base;
  const font = Math.min(FONT, Math.max(step / C.LINE, Math.min(step * 1.05, C.DENSE_FONT_FLOOR)));
  const dense = step < base - 0.01;
  const half = ((n - 1) * step) / 2;
  let shift = 0;
  if (k > 0) {
    // children are centred on the radial line through their parent, clamped to the ring
    shift = ((parentY || 0) * R) / C.R[k - 1];
    if (shift - half < -lim) shift = -lim + half;
    if (shift + half > lim) shift = lim - half;
  }

  let lens = null;
  if (dense && typeof pointerY === 'number') {
    // Magnifier: local scale s(y) = 1 + (M - 1) * cos^2 bump of half-width W centred at c.
    // Positions are the running integral of s, renormalised so the list keeps its
    // total length [a, b]. c is solved (bisection) so the bump sits under the pointer.
    const a = shift - half - step / 2;
    const b = shift + half + step / 2;
    const M = Math.max(1, Math.min(C.LENS_MAX, base / step));
    const W = C.LENS;
    const E = (M - 1) * W;
    const H = (t) => (t <= -1 ? 0 : t >= 1 ? 1 : (t + 1) / 2 + Math.sin(Math.PI * t) / (2 * Math.PI));
    const I = (y, c) => y - a + E * (H((y - c) / W) - H((a - c) / W));
    const p = Math.max(a, Math.min(b, pointerY));
    let lo = a;
    let hi = b;
    let c = p;
    for (let j = 0; j < 24; j++) {
      c = (lo + hi) / 2;
      if (a + (I(c, c) * (b - a)) / I(b, c) < p) lo = c;
      else hi = c;
    }
    const f = (b - a) / I(b, c);
    lens = (y) => {
      const t = (y - c) / W;
      const w = Math.abs(t) < 1 ? Math.pow(Math.cos((Math.PI * t) / 2), 2) : 0;
      return { y: a + I(y, c) * f, scale: (1 + (M - 1) * w) * f };
    };
  }

  for (let i = 0; i < n; i++) {
    const y0 = shift + (i - (n - 1) / 2) * step;
    const m = lens ? lens(y0) : { y: y0, scale: 1 };
    const fs = Math.max(2, Math.min(FONT, font * m.scale));
    out.items.push({
      x: Math.sqrt(Math.max(0, R * R - m.y * m.y)),
      y: m.y,
      y0: y0,
      fs: fs,
      maxw: (o.maxw || C.MAXW[k]) / fs,
    });
  }
  out.dense = dense;
  out.step = step;
  return out;
}

/*
 * Sort a folder's children. Items need { name, folder, type, ts }.
 *   mode 'name'  A to Z, folders first
 *   mode 'edit'  newest first
 *   mode 'type'  folder, note, base, canvas, image, pdf, then everything else; A to Z inside
 *   dir  1 = the natural order above, -1 = the whole list reversed
 */
const TYPE_ORDER = ['folder', 'note', 'base', 'canvas', 'image', 'pdf'];
function sortItems(list, mode, dir) {
  const byName = (x, y) => x.name.localeCompare(y.name, undefined, { numeric: true });
  const rank = (t) => {
    const i = TYPE_ORDER.indexOf(t);
    return i < 0 ? TYPE_ORDER.length : i;
  };
  const c = list.slice();
  if (mode === 'edit') c.sort((x, y) => y.ts - x.ts || byName(x, y));
  else if (mode === 'type') c.sort((x, y) => rank(x.type) - rank(y.type) || byName(x, y));
  else c.sort((x, y) => (y.folder ? 1 : 0) - (x.folder ? 1 : 0) || byName(x, y));
  if (dir < 0) c.reverse();
  return c;
}

/*
 * Keyboard in a packed ring: put the magnifier's centre on item i.
 * layoutRing places the bump so that the un-magnified point c lands under the pointer p,
 * and c grows with p. Item i is past the bump's centre exactly when it is drawn below p,
 * so bisect p over the list until c = y0 of item i.
 * Returns the pointer y to pass to layoutRing, or null if the ring is not packed.
 */
function lensPointerFor(k, n, parentY, i, o) {
  const flat = layoutRing(k, n, parentY, null, o);
  if (!flat.dense || !flat.items[i]) return null;
  let lo = flat.items[0].y0 - flat.step / 2;
  let hi = flat.items[n - 1].y0 + flat.step / 2;
  for (let j = 0; j < 30; j++) {
    const p = (lo + hi) / 2;
    if (layoutRing(k, n, parentY, p, o).items[i].y > p) lo = p;
    else hi = p;
  }
  return (lo + hi) / 2;
}

/* ------------------------------------------------------------------ */
/* Vault tree                                                         */
/* ------------------------------------------------------------------ */

const IMAGE_EXT = new Set(IMG_EXT);

function typeOfExt(ext) {
  ext = (ext || '').toLowerCase();
  if (ext === 'md') return 'note';
  if (ext === 'base' || ext === 'canvas' || ext === 'pdf') return ext;
  if (IMAGE_EXT.has(ext)) return 'image';
  return 'other';
}

/*
 * The vault as the wheel sees it: nodes { id (path), name, folder, type, ext, ts, count, file }.
 * Children lists and folder dates are cached until the vault changes (render runs on every
 * pointer move, so nothing is recomputed per frame).
 */
class VaultModel {
  constructor(app) {
    this.app = app;
    this.nodes = new Map();
    this.sorted = new Map();
    this.folderTs = new Map();
  }

  clear() {
    this.nodes.clear();
    this.sorted.clear();
    this.folderTs.clear();
  }

  vaultName() {
    return this.app.vault.getName();
  }

  root() {
    return this.app.vault.getRoot();
  }

  folder(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof TFolder ? f : null;
  }

  // Newest edit anywhere inside a folder (folders have no date of their own). 0 if empty.
  newest(folder) {
    const hit = this.folderTs.get(folder.path);
    if (hit !== undefined) return hit;
    let ts = 0;
    for (const c of folder.children) {
      const t = c instanceof TFolder ? this.newest(c) : c.stat ? c.stat.mtime : 0;
      if (t > ts) ts = t;
    }
    this.folderTs.set(folder.path, ts);
    return ts;
  }

  node(f) {
    let n = this.nodes.get(f.path);
    if (n && n.file === f) return n;
    if (f instanceof TFolder) {
      n = { id: f.path, name: f.name, folder: true, type: 'folder', ext: '', ts: this.newest(f), count: f.children.length, file: f };
    } else {
      n = { id: f.path, name: f.basename, folder: false, type: typeOfExt(f.extension), ext: f.extension, ts: f.stat ? f.stat.mtime : 0, count: 0, file: f };
    }
    this.nodes.set(f.path, n);
    return n;
  }

  byPath(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f ? this.node(f) : null;
  }

  children(folder, sort, dir) {
    const key = folder.path + '\u0000' + sort + '\u0000' + dir;
    let list = this.sorted.get(key);
    if (!list) {
      list = sortItems(folder.children.map((c) => this.node(c)), sort, dir);
      this.sorted.set(key, list);
    }
    return list;
  }
}

/*
 * The open folders along the wheel (absolute depth 0, 1, 2, …) and which depth is on ring 1.
 * Ring k shows the children of path[offset + k - 1] (ring 1: of path[offset - 1], or the
 * vault root). A folder opened on ring 4 shifts the wheel one level inward.
 */
function offsetFor(pathLength, offset) {
  return Math.max(offset, pathLength - 3);
}

// Open folders and start item for a path inside the vault: where the wheel starts.
function startStateFor(path, isFolder) {
  const parts = path.split('/').filter(Boolean);
  const folders = [];
  for (let i = 1; i <= parts.length - (isFolder ? 0 : 1); i++) folders.push(parts.slice(0, i).join('/'));
  const depth = parts.length - 1;
  return { path: folders, offset: offsetFor(folders.length, 0), sel: { depth: depth, id: parts.join('/') } };
}

/* ------------------------------------------------------------------ */
/* Sound                                                              */
/* ------------------------------------------------------------------ */

// The click, 5 KB of MP3, inlined so the plugin stays three files.
const CLICK_MP3 = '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';

// A soft click through Web Audio: decoded once, gain 0.154, at most one every 40 ms.
class Clicker {
  constructor() {
    this.ctx = null;
    this.buffer = null;
    this.gain = null;
    this.last = 0;
    this.failed = false;
  }

  ensure() {
    if (this.ctx || this.failed) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.gain = this.ctx.createGain();
      this.gain.gain.value = 0.154;
      this.gain.connect(this.ctx.destination);
      const bin = atob(CLICK_MP3);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      this.ctx.decodeAudioData(bytes.buffer).then(
        (buf) => { this.buffer = buf; },
        () => { this.failed = true; }
      );
    } catch (e) {
      this.failed = true;
    }
  }

  play() {
    const now = Date.now();
    if (now - this.last < 40) return; // at most ~25 clicks a second
    this.last = now;
    this.ensure();
    if (!this.buffer || !this.ctx) return;
    try {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      const src = this.ctx.createBufferSource();
      src.buffer = this.buffer;
      src.connect(this.gain);
      src.start();
    } catch (e) {
      // no sound is fine
    }
  }

  destroy() {
    if (this.ctx) {
      try {
        this.ctx.close();
      } catch (e) {
        // already closed
      }
    }
    this.ctx = null;
    this.buffer = null;
  }
}

/* ------------------------------------------------------------------ */
/* 5. SearchPanel — the Search mode (overlay and mobile tab)          */
/* ------------------------------------------------------------------ */

/*
 * A plain class that deliberately does NOT inherit from anything in Obsidian: its views and
 * dialogs have internal methods (open, close, load…) that are easy to override by accident.
 *
 * It draws into whatever element it is given and knows nothing about the overlay or the wheel.
 *
 * host = {
 *   autoFocus      – put the cursor in the field straight away,
 *   trapFocus      – keep Tab inside the panel,
 *   closeOnEscape  – Esc on an empty field closes Qlaunch,
 *   openFile(file, target, mod), close(),
 *   onKey(evt)     – optional: sees every key first; returns true to keep it from the panel,
 *   onInput(evt)   – optional: told whenever the field's text changes.
 * }
 */
class SearchPanel {
  constructor(plugin, host) {
    this.plugin = plugin;
    this.host = host;
    this.hits = [];
    this.folderNodes = [];
    this.nav = [];
    this.selected = 0;
    this.seq = 0;
    this.timer = null;
    this.focusTimer = null;
    this.cheatOpen = false;
    this.cheatShown = false;
    this.userMoved = false;
    this.q = null;
    this.mounted = false;
    this.handledKeys = new WeakSet();
    this.pills = []; // { query, sigil, label, range }
    this.sug = null; // suggestions for the #/@ token being typed: { kind, tok, items, created }
    this.sugSel = 0;
    this.sugKey = '';
    this.sugShown = null;
    this.dismissed = null; // the token whose suggestions Esc closed
  }

  mount(root) {
    root.empty();
    root.addClass('ql-search');
    this.rootEl = root;

    const box = root.createDiv({ cls: 'ql-box' });
    // A copy of the field's text under the input: it draws the grey completion after the #/@ token
    // being typed. While it has something to draw, the input's own text is transparent.
    this.mirrorEl = box.createDiv({ cls: 'ql-mirror', attr: { 'aria-hidden': 'true' } });
    this.inputEl = box.createEl('input', {
      cls: 'ql-input',
      attr: {
        type: 'text',
        placeholder: 'Search notes…',
        'aria-label': 'Search notes',
        spellcheck: 'false',
        autocomplete: 'off',
        autocapitalize: 'off',
        enterkeyhint: 'search',
      },
    });
    // Shown only while the field has text (see styles): clears it with the mouse.
    this.clearBtn = box.createEl('button', {
      cls: 'ql-clear',
      text: '×',
      attr: { type: 'button', tabindex: '-1', 'aria-label': 'Clear the field', title: 'Clear the field' },
    });
    this.helpBtn = box.createEl('button', {
      cls: 'ql-help',
      text: '?',
      attr: { type: 'button', tabindex: '-1', 'aria-label': 'Query cheat sheet', title: 'Query cheat sheet' },
    });
    // Everything under the field, top to bottom. This column scrolls; the field stays where it is.
    const col = root.createDiv({ cls: 'ql-col' });
    this.pillsEl = col.createDiv({ cls: 'ql-pills' });
    this.suggestEl = col.createDiv({ cls: 'ql-suggest' });
    this.statusEl = col.createDiv({ cls: 'ql-status' });
    this.cheatEl = col.createDiv({ cls: 'ql-cheat' });
    this.listEl = col.createDiv({ cls: 'ql-results' });

    this.inputEl.addEventListener('input', (evt) => {
      if (this.host.onInput) this.host.onInput(evt);
      this.cheatOpen = false; // typing swaps the cheat sheet back for the list
      // Not while an IME is composing a word: changing the value then confuses the keyboard.
      if (!evt.isComposing) this.commitTyped();
      this.userMoved = false;
      this.updateField();
      this.schedule();
    });
    this.inputEl.addEventListener('keydown', (evt) => this.onKey(evt));
    for (const type of ['keyup', 'click', 'focus', 'select', 'scroll']) {
      this.inputEl.addEventListener(type, () => this.updateField());
    }
    this.helpBtn.addEventListener('click', () => {
      this.cheatOpen = !this.cheatShown;
      this.runSearch();
      this.focusInput();
    });
    this.clearBtn.addEventListener('click', () => {
      this.inputEl.value = '';
      this.afterEdit();
      this.focusInput();
    });

    this.mounted = true;
    this.focusInput();
    this.runSearch();
  }

  unmount() {
    this.mounted = false;
    this.seq++;
    if (this.timer) window.clearTimeout(this.timer);
    if (this.focusTimer) window.clearTimeout(this.focusTimer);
    this.timer = null;
    this.focusTimer = null;
    if (this.rootEl) {
      this.rootEl.empty();
      this.rootEl.removeClass('ql-search');
      this.rootEl.removeClass('has-query');
      this.rootEl.removeClass('has-text');
    }
  }

  // The panel is in front again (e.g. its tab became active).
  onShow() {
    if (!this.mounted) return;
    this.focusInput();
    if (!this.inputEl.value.trim() && !this.pills.length) this.runSearch(); // refresh "recently opened"
  }

  /* --- Pills and suggestions --- */

  // A pill for one filter as typed ("#finance", "@last week", 'folder:"My stuff"'), or null
  // when it is not a valid filter.
  makePill(raw) {
    const isAt = /^-?@/.test(raw);
    const text = isAt ? raw.trim().replace(/\s+/g, ' ') : raw.trim();
    const query = isAt ? text.replace(/ /g, '-') : text; // the parser takes "@last-week"
    const q = this.plugin.engine.prepare(parseQuery(query, new Date()));
    if (q.filters.length !== 1 || q.text.length || q.neg.length || q.warnings.length || q.help) return null;
    const f = q.filters[0];
    let shown = text.replace(/["„”“«»]/g, '');
    if (isAt) {
      // "@zeszły-miesiąc" typed with a hyphen is shown like the phrase: "@zeszły miesiąc".
      const p = tokenParts(shown);
      const spaced = p.body.replace(/-/g, ' ');
      if (DATE_PHRASES.has(phraseKey(spaced))) shown = (p.neg ? '-' : '') + '@' + p.prefix + spaced;
    }
    const m = /^(-?[#@])([\s\S]*)$/.exec(shown) || /^(-?[^:\s]+:)([\s\S]*)$/.exec(shown);
    return {
      query,
      sigil: m ? m[1] : '',
      label: m ? m[2] : shown,
      range: f.kind === 'date' ? shortRange(f.from, f.to, new Date()) : f.kind === 'todo' ? 'open tasks' : '',
    };
  }

  addPills(list) {
    for (const pill of list) {
      if (!this.pills.some((p) => p.query === pill.query)) this.pills.push(pill);
    }
    this.renderPills();
  }

  removePill(i) {
    this.pills.splice(i, 1);
    this.renderPills();
    this.userMoved = false;
    this.updateField();
    this.runSearch();
  }

  // After a programmatic change to the field: cursor to the end, redraw, search.
  afterEdit() {
    const n = this.inputEl.value.length;
    try {
      this.inputEl.setSelectionRange(n, n);
    } catch (e) {
      // the field is not focusable right now
    }
    this.userMoved = false;
    this.updateField();
    this.runSearch();
  }

  // Finished filters in the field (followed by a space) move under it as pills.
  commitTyped() {
    const value = this.inputEl.value;
    const plan = planCommit(value, (raw) => this.makePill(raw));
    if (!plan.pills.length) return;
    const caret = this.inputEl.selectionStart == null ? value.length : this.inputEl.selectionStart;
    let next = caret;
    for (const [a, b] of plan.cuts) {
      if (caret >= b) next -= b - a;
      else if (caret > a) next -= caret - a;
    }
    this.inputEl.value = plan.text;
    try {
      this.inputEl.setSelectionRange(next, next);
    } catch (e) {
      // the field is not focusable right now
    }
    this.addPills(plan.pills);
  }

  // Enter on a #/@ token without suggestions: if it is a valid filter, it becomes a pill.
  commitTrailing() {
    const value = this.inputEl.value;
    const tok = trailingToken(value);
    const pill = tok && this.makePill(tok.raw);
    if (!pill) return false;
    this.inputEl.value = value.slice(0, tok.start);
    this.addPills([pill]);
    this.afterEdit();
    return true;
  }

  // Tab, Enter or a click on a suggestion: the token being typed becomes that pill.
  acceptSuggestion(i) {
    const sug = this.sug;
    const item = sug && sug.items[i == null ? this.sugSel : i];
    const pill = item && this.makePill(item.query);
    if (!pill) return false;
    this.inputEl.value = this.inputEl.value.slice(0, sug.tok.start);
    this.addPills([pill]);
    this.afterEdit();
    return true;
  }

  suggestionsFor(tok) {
    const neg = tok.neg ? '-' : '';
    if (tok.sigil === '#') {
      const items = this.plugin.engine.suggestTags(tok.body, 6).map((t) => ({ text: t.name, typed: 0, query: neg + '#' + t.name }));
      return items.length ? { kind: 'tag', tok, items } : null;
    }
    const { items, created } = suggestDates(tok, new Date(), 6);
    if (!items.length) return null;
    return {
      kind: 'date',
      tok,
      created,
      items: items.map((d) => ({ text: d.phrase, typed: d.typed, range: d.range, query: neg + '@' + tok.prefix + d.phrase })),
    };
  }

  // Keeps the coloured copy of the field and the suggestions in step with the text and the cursor.
  updateField() {
    if (!this.mounted) return;
    const value = this.inputEl.value;
    const tok = trailingToken(value);
    const caret = this.inputEl.selectionEnd == null ? value.length : this.inputEl.selectionEnd;
    const tokKey = tok ? tok.start + tok.sigil : null;
    if (this.dismissed !== tokKey) this.dismissed = null;
    const sug = tok && caret >= tok.start && !this.dismissed ? this.suggestionsFor(tok) : null;
    const sugKey = sug ? tok.start + '|' + value.slice(tok.start) : '';
    if (sugKey !== this.sugKey) {
      this.sugKey = sugKey;
      this.sugSel = 0;
    }
    if (sug) this.sugSel = Math.max(0, Math.min(this.sugSel, sug.items.length - 1));
    this.sug = sug;

    let ghost = '';
    if (sug && caret === value.length) {
      const item = sug.items[this.sugSel];
      const typed = sug.kind === 'tag' ? tok.body : phraseKey(tok.body);
      if (fold(item.text).startsWith(fold(typed))) ghost = item.text.slice(typed.length);
    }
    this.renderMirror(value, tok, ghost);
    this.renderSuggest();
    this.rootEl.toggleClass('has-text', value.length > 0);
  }

  renderMirror(value, tok, ghost) {
    const el = this.mirrorEl;
    el.empty();
    this.inputEl.toggleClass('is-painted', !!tok);
    if (!tok) return;
    el.appendText(value.slice(0, tok.start));
    el.createSpan({ cls: 'ql-token', text: value.slice(tok.start) });
    if (ghost) el.createSpan({ cls: 'ql-ghost', text: ghost });
    const sync = () => {
      if (this.mirrorEl) this.mirrorEl.scrollLeft = this.inputEl.scrollLeft;
    };
    sync();
    window.requestAnimationFrame(sync); // the input scrolls to the cursor only after this event
  }

  renderSuggest() {
    const sug = this.sug;
    const key = sug ? this.sugKey + '|' + this.sugSel + '|' + sug.items.map((it) => it.text).join(',') : '';
    if (key === this.sugShown) return;
    this.sugShown = key;
    const el = this.suggestEl;
    el.empty();
    if (!sug) return;
    if (sug.kind === 'tag') {
      // Tags: one line, most used first.
      const line = el.createDiv({ cls: 'ql-tags' });
      sug.items.forEach((item, i) => {
        const b = line.createEl('button', { cls: 'ql-tag', text: item.query, attr: { type: 'button', tabindex: '-1' } });
        if (i === this.sugSel) b.addClass('is-selected');
        this.bindSuggest(b, i);
      });
      line.createSpan({ cls: 'ql-hint', text: 'Tab to accept' });
      return;
    }
    // Dates: a short list, each phrase with the range it means.
    const list = el.createDiv({ cls: 'ql-dates' });
    sug.items.forEach((item, i) => {
      const row = list.createEl('button', { cls: 'ql-date', attr: { type: 'button', tabindex: '-1' } });
      if (i === this.sugSel) row.addClass('is-selected');
      row.createSpan({ cls: 'ql-date-name', text: item.query });
      row.createSpan({ cls: 'ql-date-range', text: item.range });
      this.bindSuggest(row, i);
    });
  }

  bindSuggest(el, i) {
    el.addEventListener('mousedown', (evt) => evt.preventDefault()); // keep the cursor in the field
    el.addEventListener('click', () => {
      this.acceptSuggestion(i);
      this.focusInput();
    });
  }

  renderPills() {
    const el = this.pillsEl;
    el.empty();
    this.pills.forEach((pill, i) => {
      // The whole pill is the button: a click anywhere on it removes the filter.
      const b = el.createEl('button', {
        cls: 'ql-pill',
        attr: { type: 'button', tabindex: '-1', 'aria-label': 'Remove filter: ' + pill.sigil + pill.label, title: 'Remove filter' },
      });
      const face = b.createSpan({ cls: 'ql-pill-face' });
      // A date pill also says which days it means: "@last week · 28 Sep – 4 Oct".
      face.createSpan({ text: pill.sigil + pill.label + (pill.range ? ' · ' + pill.range : '') });
      face.createSpan({ cls: 'ql-pill-x', text: '×', attr: { 'aria-hidden': 'true' } });
      b.addEventListener('mousedown', (evt) => evt.preventDefault());
      b.addEventListener('click', () => {
        this.removePill(i);
        this.focusInput();
      });
    });
    if (this.pills.length >= 2) {
      const clear = el.createEl('button', { cls: 'ql-pills-clear', text: 'Clear', attr: { type: 'button', tabindex: '-1', 'aria-label': 'Remove all filters' } });
      clear.addEventListener('mousedown', (evt) => evt.preventDefault());
      clear.addEventListener('click', () => {
        this.pills = [];
        this.renderPills();
        this.userMoved = false;
        this.updateField();
        this.runSearch();
        this.focusInput();
      });
    }
  }

  // What goes to the search: the pills, then the field without the #/@ token still being typed.
  queryString() {
    const value = this.inputEl.value;
    const tok = trailingToken(value);
    return this.pills.map((p) => p.query).concat(tok ? value.slice(0, tok.start) : value).join(' ');
  }

  focusInput() {
    if (!this.mounted || !this.host.autoFocus || !this.inputEl) return;
    this.inputEl.focus();
    // Second attempt shortly after: Obsidian may hand focus to the editor right after opening.
    if (this.focusTimer) window.clearTimeout(this.focusTimer);
    this.focusTimer = window.setTimeout(() => {
      this.focusTimer = null;
      if (!this.mounted || !this.inputEl) return;
      const active = this.inputEl.ownerDocument.activeElement;
      if (active === this.inputEl) return;
      if (active && active.closest && active.closest('.modal-container, .menu, .suggestion-container')) return;
      this.inputEl.focus();
    }, 60);
  }

  schedule() {
    if (this.timer) window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.runSearch(), 110);
  }

  refreshView() {
    if (this.mounted) this.runSearch();
  }

  setCheat(show) {
    if (show === this.cheatShown) return;
    this.cheatShown = show;
    this.cheatEl.empty();
    this.helpBtn.toggleClass('is-active', show);
    if (show) {
      // An example runs as if typed: its filters become pills.
      renderCheat(this.cheatEl, (example) => {
        this.cheatOpen = false;
        this.pills = [];
        this.inputEl.value = example + ' ';
        this.commitTyped();
        this.renderPills();
        this.afterEdit();
        this.focusInput();
      });
    }
  }

  // The line above the list: the "recently opened" marker or the result count, then any warnings.
  // (Active filters are not repeated here: they are the pills.)
  setStatus(text, q, marker) {
    const el = this.statusEl;
    el.empty();
    if (marker) el.appendChild(recentMarker(el.ownerDocument));
    else if (text) el.createSpan({ cls: 'ql-count', text });
    if (!q) return;
    for (const w of q.warnings) el.createSpan({ cls: 'ql-warn', text: w });
  }

  clearList(q) {
    this.hits = [];
    this.folderNodes = [];
    this.nav = [];
    this.selected = 0;
    this.listEl.empty();
    this.setStatus('', q);
  }

  async runSearch() {
    try {
      await this.search();
    } catch (e) {
      console.error('Qlaunch: search failed', e);
      if (this.mounted) this.setStatus('Something went wrong — details in the console (Ctrl+Shift+I).', null);
    }
  }

  async search() {
    if (!this.mounted) return;
    const seq = ++this.seq;
    const cancelled = () => seq !== this.seq;
    const raw = this.queryString();
    const engine = this.plugin.engine;
    const q = engine.prepare(parseQuery(raw, new Date()));
    this.q = q;
    this.rootEl.toggleClass('has-query', this.inputEl.value.trim().length > 0 || this.pills.length > 0);
    this.setCheat(this.cheatOpen || q.help);
    // The cheat sheet takes the list's place.
    if (this.cheatShown) {
      this.clearList(q);
      return;
    }

    if (q.empty) {
      this.showRecent(q);
      return;
    }

    const useContent = !!this.plugin.settings.searchContent;
    const { hits, partial } = engine.searchMeta(q, useContent);
    const folders = engine.searchFolders(q);
    this.renderHits(sortHits(hits, q), q, useContent, folders);
    if (!useContent) return;

    const more = await engine.searchContent(q, partial, cancelled);
    if (cancelled() || !more) return;
    const all = sortHits(hits.concat(more), q);
    const ok = await engine.addOccurrences(all.slice(0, this.maxResults()), q, cancelled);
    if (!ok || cancelled()) return;
    this.renderHits(all, q, false, folders);
  }

  maxResults() {
    return Math.max(1, Number(this.plugin.settings.maxResults) || 30);
  }

  // Empty screen: recently opened notes, bases and canvases under the field.
  showRecent(q) {
    this.clearList(q);
    const n = Math.max(0, Number(this.plugin.settings.recentCount) || 0);
    if (n === 0) return;
    const recent = this.plugin.engine.recentOpened(n);
    this.setStatus('', q, recent.length > 0);
    for (const entry of recent) {
      const group = this.listEl.createDiv({ cls: 'ql-group' });
      const row = group.createDiv({ cls: 'ql-row' });
      const head = row.createDiv({ cls: 'ql-head' });
      const titleEl = head.createDiv({ cls: 'ql-title', text: entry.fields[0].text });
      if (entry.kind) titleEl.createSpan({ cls: 'ql-kind', text: entry.kind });
      const metaEl = head.createDiv({ cls: 'ql-meta' });
      if (entry.pathField) metaEl.createSpan({ cls: 'ql-path', text: entry.pathField.text });
      this.addNav(row, entry.file, null, null);
    }
    this.selectIndex(0, false);
  }

  // Click and hover behaviour shared by every selectable row.
  bindNav(item) {
    item.el.addEventListener('click', (evt) => this.openItem(item, Keymap.isModEvent(evt)));
    item.el.addEventListener('mousemove', () => {
      const i = this.nav.indexOf(item);
      if (i >= 0 && i !== this.selected) this.selectIndex(i, false);
    });
    return item;
  }

  addNav(el, file, target, hit) {
    const item = this.bindNav({ el, key: file.path, file, target, hit });
    this.nav.push(item);
    return item;
  }

  // One folder row (a top-level result or a subfolder inside an expanded folder).
  buildFolderNode(parentEl, folder, titleRanges, depth) {
    const node = { folder, depth, expanded: false, showAll: false, childrenEl: null, childNodes: [], fileItems: [], moreItem: null };
    const group = parentEl.createDiv({ cls: 'ql-group' });
    const row = group.createDiv({ cls: depth ? 'ql-occ ql-child' : 'ql-row' });
    const head = depth ? row : row.createDiv({ cls: 'ql-head' });
    const titleEl = head.createDiv({ cls: depth ? 'ql-occ-text' : 'ql-title' });
    renderHighlighted(titleEl, folder.name, titleRanges);
    titleEl.appendText('/');
    if (!depth) titleEl.createSpan({ cls: 'ql-kind', text: 'folder' });
    const metaEl = head.createDiv({ cls: 'ql-meta' });
    if (!depth && folder.parentField) metaEl.createSpan({ cls: 'ql-path', text: folder.parentField.text });
    const count = folder.folders.length + folder.files.length;
    node.btn = metaEl.createEl('button', { cls: 'ql-more', text: count === 1 ? '1 item' : count + ' items', attr: { type: 'button', tabindex: '-1', 'aria-expanded': 'false' } });
    node.btn.addEventListener('click', (evt) => {
      evt.stopPropagation();
      this.toggleFolder(node);
      this.focusInput();
    });
    node.groupEl = group;
    node.navItem = this.bindNav({ el: row, key: 'folder:' + folder.path, folder, node, file: null, target: null, hit: null });
    return node;
  }

  // What is inside a folder: subfolders first, then files, most recently edited first.
  renderFolderChildren(node) {
    if (node.childrenEl) node.childrenEl.remove();
    const el = node.groupEl.createDiv({ cls: 'ql-occs' });
    node.childrenEl = el;
    const byRecent = (a, b) => b - a;
    const subfolders = node.folder.folders.slice().sort((a, b) => byRecent(a.mtime, b.mtime));
    node.childNodes = subfolders.map((f) => this.buildFolderNode(el, f, null, node.depth + 1));
    const files = node.folder.files.slice().sort((a, b) => byRecent(a.file.stat.mtime || 0, b.file.stat.mtime || 0));
    const shown = node.showAll ? files : files.slice(0, FOLDER_PEEK);
    const now = new Date();
    node.fileItems = shown.map((entry) => {
      const row = el.createDiv({ cls: 'ql-occ ql-child' });
      const nameEl = row.createDiv({ cls: 'ql-occ-text', text: entry.fields[0].text });
      if (entry.kind) nameEl.createSpan({ cls: 'ql-kind', text: entry.kind });
      row.createDiv({ cls: 'ql-meta' }).createSpan({ cls: 'ql-when', text: fmtWhen(entry.file.stat.mtime, now) });
      return this.bindNav({ el: row, key: entry.file.path, file: entry.file, target: null, hit: null });
    });
    node.moreItem = null;
    if (shown.length < files.length) {
      const row = el.createDiv({ cls: 'ql-occ ql-child ql-child-more', text: `Show all ${files.length} files` });
      node.moreItem = this.bindNav({ el: row, key: 'more:' + node.folder.path, showAllIn: node, file: null, target: null, hit: null });
    }
  }

  toggleFolder(node) {
    node.expanded = !node.expanded;
    node.groupEl.toggleClass('is-open', node.expanded);
    node.btn.toggleClass('is-open', node.expanded);
    node.btn.setAttribute('aria-expanded', node.expanded ? 'true' : 'false');
    if (node.expanded) {
      this.renderFolderChildren(node);
    } else {
      if (node.childrenEl) node.childrenEl.remove();
      node.childrenEl = null;
      node.childNodes = [];
      node.fileItems = [];
      node.moreItem = null;
    }
    this.rebuildNav(node.navItem);
  }

  // Enter on a folder: turn the query into a folder filter, so further typing searches only inside it.
  scopeToFolder(folder) {
    const filter = 'folder:"' + folder.path.replace(/"/g, '') + '"';
    const pill = this.makePill(filter);
    if (pill) {
      this.inputEl.value = '';
      this.addPills([pill]);
    } else {
      this.inputEl.value = filter + ' ';
    }
    this.afterEdit();
    this.focusInput();
  }

  // Selectable rows in visual order: folders (with their expanded contents), then notes (with their matches).
  rebuildNav(fallback) {
    const current = this.nav[this.selected];
    const index = this.selected;
    if (current) current.el.removeClass('is-selected');
    const nav = [];
    const walk = (node) => {
      nav.push(node.navItem);
      if (!node.expanded) return;
      node.childNodes.forEach(walk);
      nav.push(...node.fileItems);
      if (node.moreItem) nav.push(node.moreItem);
    };
    this.folderNodes.forEach(walk);
    for (const h of this.hits) {
      nav.push(h.navItem);
      if (h.expanded) nav.push(...h.occItems);
    }
    this.nav = nav;
    let sel = current ? nav.indexOf(current) : -1;
    if (sel < 0 && fallback) sel = nav.indexOf(fallback);
    if (sel < 0) sel = Math.min(index, nav.length - 1);
    this.selectIndex(Math.max(0, sel), false);
  }

  renderHits(hits, q, pending, folders) {
    const max = this.maxResults();
    const total = hits.length;
    const folderHits = folders || [];
    const keepKey = this.userMoved && this.nav[this.selected] ? this.nav[this.selected].key : null;
    this.hits = hits.slice(0, max);
    this.nav = [];
    this.selected = 0;
    this.listEl.empty();
    this.folderNodes = folderHits.map((fh) => this.buildFolderNode(this.listEl, fh.folder, fh.titleRanges, 0));

    // Folders count as results. Shown in small capitals: "3 RESULTS", "1 RESULT", "NO RESULTS".
    const count = total + folderHits.length;
    let status;
    if (!count) status = pending ? 'Searching note text…' : 'No results';
    else {
      if (total > max) status = `${max + folderHits.length} of ${count} results`;
      else status = count === 1 ? '1 result' : `${count} results`;
      if (pending) status += ' · searching note text…';
    }
    this.setStatus(status, q);

    const now = new Date();
    const showWhen = q.hasDate || !q.text.length;
    for (const hit of this.hits) {
      const group = this.listEl.createDiv({ cls: 'ql-group' });
      const row = group.createDiv({ cls: 'ql-row' });
      hit.groupEl = group;
      hit.expanded = false;
      hit.occEl = null;
      hit.occItems = [];
      const head = row.createDiv({ cls: 'ql-head' });
      const titleEl = head.createDiv({ cls: 'ql-title' });
      renderHighlighted(titleEl, hit.title, hit.titleRanges);
      if (hit.kind) titleEl.createSpan({ cls: 'ql-kind', text: hit.kind });
      const metaEl = head.createDiv({ cls: 'ql-meta' });
      if (hit.pathField) {
        renderHighlighted(metaEl.createSpan({ cls: 'ql-path' }), hit.pathField.text, hit.extras.get(hit.pathField));
      }
      const when = showWhen ? fmtWhen(q.sortField === 'c' ? hit.ctime : hit.mtime, now) : '';
      if (when) metaEl.createSpan({ cls: 'ql-when', text: when });

      let shown = 0;
      for (const [field, ranges] of hit.extras) {
        if (field.type === 'path' || shown >= 2) continue;
        shown++;
        const line = row.createDiv({ cls: 'ql-extra' });
        line.createSpan({ cls: 'ql-extra-label', text: EXTRA_LABEL[field.type] || field.type });
        renderHighlighted(line.createSpan(), field.text, ranges);
      }

      const occ = hit.occ || [];
      if (occ.length) renderOcc(row.createDiv({ cls: 'ql-snippet' }), occ[0]);

      if (occ.length > 1) {
        hit.moreBtn = metaEl.createEl('button', { cls: 'ql-more', attr: { type: 'button', tabindex: '-1' } });
        hit.moreBtn.addEventListener('click', (evt) => {
          evt.stopPropagation();
          this.toggleExpand(hit);
          this.focusInput();
        });
        this.updateMoreBtn(hit);
      }
      hit.navItem = this.bindNav({ el: row, key: hit.file.path, file: hit.file, target: mainTarget(hit, q), hit });
    }

    this.rebuildNav(null);
    let sel = 0;
    if (keepKey) {
      const i = this.nav.findIndex((it) => it.key === keepKey);
      if (i >= 0) sel = i;
    }
    this.selectIndex(sel, false);
  }

  updateMoreBtn(hit) {
    const n = hit.occ.length;
    hit.moreBtn.setText(`${n}${hit.occCapped ? '+' : ''} ${hitsWord(n)}`);
    hit.moreBtn.toggleClass('is-open', !!hit.expanded);
    hit.moreBtn.setAttribute('aria-expanded', hit.expanded ? 'true' : 'false');
  }

  toggleExpand(hit) {
    if (!hit || !hit.occ || hit.occ.length < 2) return;
    hit.expanded = !hit.expanded;
    hit.groupEl.toggleClass('is-open', hit.expanded); // the expanded list replaces the first-match preview
    if (hit.expanded) {
      hit.occEl = hit.groupEl.createDiv({ cls: 'ql-occs' });
      hit.occItems = hit.occ.map((o) => {
        const el = hit.occEl.createDiv({ cls: 'ql-occ' });
        el.createSpan({ cls: 'ql-line', text: String(o.line + 1) });
        renderOcc(el.createSpan({ cls: 'ql-occ-text' }), o);
        return this.bindNav({ el, key: hit.file.path + '#' + o.line, file: hit.file, target: o, hit });
      });
    } else {
      if (hit.occEl) hit.occEl.remove();
      hit.occEl = null;
      hit.occItems = [];
    }
    this.updateMoreBtn(hit);

    this.rebuildNav(hit.navItem);
  }

  selectIndex(i, scroll) {
    const prev = this.nav[this.selected];
    if (prev) prev.el.removeClass('is-selected');
    if (!this.nav.length) { this.selected = 0; return; }
    this.selected = Math.max(0, Math.min(this.nav.length - 1, i));
    const item = this.nav[this.selected];
    item.el.addClass('is-selected');
    if (scroll) item.el.scrollIntoView({ block: 'nearest' });
  }

  onKey(evt) {
    if (!this.mounted || evt.isComposing) return;
    // The host sees every key first (the overlay uses this for its two modes).
    if (this.host.onKey && this.host.onKey(evt)) return;
    if (evt.key === 'ArrowDown' || evt.key === 'ArrowUp') {
      evt.preventDefault();
      const step = evt.key === 'ArrowDown' ? 1 : -1;
      if (this.sug) {
        // While suggestions show, the arrows choose among them.
        this.sugSel = Math.max(0, Math.min(this.sug.items.length - 1, this.sugSel + step));
        this.updateField();
        return;
      }
      this.userMoved = true;
      this.selectIndex(this.selected + step, true);
    } else if (evt.key === 'Enter') {
      evt.preventDefault();
      if (this.sug && this.acceptSuggestion()) return;
      if (this.commitTrailing()) return;
      this.openItem(this.nav[this.selected], Keymap.isModEvent(evt));
    } else if (evt.key === 'Backspace') {
      // In an empty field, removes the last pill.
      if (!this.inputEl.value && this.pills.length) {
        evt.preventDefault();
        this.removePill(this.pills.length - 1);
      }
    } else if (evt.key === 'Tab') {
      if (evt.ctrlKey || evt.metaKey || evt.altKey) return;
      if (this.host.trapFocus) evt.preventDefault(); // focus must not escape under the overlay
      if (evt.shiftKey) return;
      if (this.sug) {
        evt.preventDefault();
        this.acceptSuggestion();
        return;
      }
      const item = this.nav[this.selected];
      if (item && item.node) {
        evt.preventDefault();
        this.userMoved = true;
        this.toggleFolder(item.node);
      } else if (item && item.hit && item.hit.occ && item.hit.occ.length > 1) {
        evt.preventDefault();
        this.userMoved = true;
        this.toggleExpand(item.hit);
      }
    } else if (evt.key === 'Escape') {
      this.onEscape(evt);
    }
  }

  // Esc in order: closes the suggestions, closes the cheat sheet, clears the field and pills, closes Qlaunch.
  // It can arrive two ways (the field and Obsidian's hotkey scope) — handle it once.
  onEscape(evt) {
    if (evt) {
      if (this.handledKeys.has(evt)) return;
      this.handledKeys.add(evt);
    }
    if (!this.mounted) return;
    if (this.sug) {
      if (evt) evt.preventDefault();
      const tok = this.sug.tok;
      if (this.sug.kind === 'date') {
        // What was typed after "@" stays in the field as plain words.
        const v = this.inputEl.value;
        const at = v.indexOf('@', tok.start);
        this.inputEl.value = v.slice(0, at) + v.slice(at + 1);
        this.afterEdit();
      } else {
        this.dismissed = tok.start + tok.sigil;
        this.updateField();
      }
    } else if (this.cheatShown) {
      if (evt) evt.preventDefault();
      this.cheatOpen = false;
      if (this.q && this.q.help) this.inputEl.value = '';
      this.updateField();
      this.runSearch();
    } else if (this.inputEl.value || this.pills.length) {
      if (evt) evt.preventDefault();
      this.inputEl.value = '';
      this.pills = [];
      this.renderPills();
      this.afterEdit();
    } else if (this.host.closeOnEscape) {
      if (evt) evt.preventDefault();
      this.host.close();
    }
  }

  async openItem(item, mod) {
    if (!item || !this.mounted) return;
    if (item.folder) {
      this.scopeToFolder(item.folder);
      return;
    }
    if (item.showAllIn) {
      item.showAllIn.showAll = true;
      this.renderFolderChildren(item.showAllIn);
      this.rebuildNav(item.showAllIn.navItem);
      this.focusInput();
      return;
    }
    try {
      await this.host.openFile(item.file, item.target, mod);
    } catch (e) {
      console.error('Qlaunch: could not open the file', e);
      if (obsidian.Notice) new obsidian.Notice('Qlaunch: could not open the file.');
    }
  }
}

/* ------------------------------------------------------------------ */
/* 6. Wheel — the Browse mode                                         */
/* ------------------------------------------------------------------ */

const SORTS = [
  { id: 'name', label: 'Name', desc: 'A to Z, folders first', rev: 'Z to A, folders last', up: true },
  { id: 'edit', label: 'Last edit', desc: 'Newest first', rev: 'Oldest first', up: false },
  { id: 'type', label: 'File type', desc: 'Folders, notes, bases, canvases, images, PDFs', rev: 'PDFs, images, canvases, bases, notes, folders', up: true },
];
const SOUNDS = [
  { id: 'sound-on', label: 'On', desc: 'A soft click when the pointer lands on an item' },
  { id: 'sound-off', label: 'Off', desc: 'Silent' },
];
const GROUPS = [
  { id: 'sort', label: 'Sorting/' },
  { id: 'sound', label: 'Sound/' },
];
const SETTINGS_RING = [
  { base: 64, font: 30, maxw: 400 },
  { base: 56, font: 26, maxw: 400 },
];
// A door is three dotted arcs. For the wheel's own door the first one is ring 1 itself.
const DOOR_R = [300, 316, 332];

function mk(doc, tag, cls, parent) {
  const e = doc.createElement(tag);
  if (cls) e.className = cls;
  if (parent) parent.appendChild(e);
  return e;
}

function labelOf(n) {
  return n.folder ? n.name + '/' : n.name;
}

function circleStyle(r) {
  return 'left:' + -r + 'em;top:' + -r + 'em;width:' + 2 * r + 'em;height:' + 2 * r + 'em';
}

/*
 * The wheel draws itself into the overlay and keeps its own state; it does not own the
 * overlay, the keyboard focus or the hotkey scope — the Launcher does, and tells it what
 * happened (pointer moved, arrow pressed, woke up, went back to being a door).
 *
 * host = { app, settings, saveSettings(), openFile(file, mode), wake() }
 *
 * While Search is in front the wheel is "docked": only ring 1, two extra arcs, the vault
 * name and a hint are visible, and together they are the door to Browse.
 */
class Wheel {
  constructor(host) {
    this.host = host;
    this.app = host.app;
    this.model = new VaultModel(this.app);
    this.clicker = new Clicker();
    this.root = null;
  }

  get settings() {
    return this.host.settings;
  }

  /* ---------- mount / unmount ---------- */

  // startPath: the file (or folder) the wheel opens at — the note the user is in.
  mount(root, startPath) {
    this.root = root;
    this.stage = null;
    this.panel = null;
    this.doc = root.ownerDocument;
    this.win = this.doc.defaultView || window;
    this.model.clear();
    this.awake = false;
    this.S = {
      path: [], // folder paths open at depth 0, 1, 2, …
      offset: 0, // depth shown on ring 1
      hover: null, // id under the pointer (or the keyboard)
      sel: null, // { depth, id } — shared by mouse and keyboard
      pointer: null, // { x, y } relative to the wheel centre, in design px
      keyboard: false, // the keyboard moved last: the magnifier follows the selection
      settings: false, // settings wheel open
      group: null, // 'sort' | 'sound'
      optHover: null,
      setSel: null, // { k, id } in the settings wheel
    };
    this.gen = [0, 0, 0, 0]; // bump to replay a ring's fade-in
    this.ringGen = [-1, -1, -1, -1];
    this.ringNodes = [[], [], [], []];
    this.titleKey = null;
    this.lastMouse = null;
    this.pointerAt = null; // last known pointer position (client px)
    this.holdUntil = 0; // after the wheel moves under the pointer, hover opens nothing until then
    this.holdTimer = 0;
    this.staleNode = null; // item that slid under the pointer: opens only when entered afresh
    this.restAt = null; // pointer position when the hold ended
    this.pointerKey = null; // row the pointer last landed on
    this.raf = 0;
    this.build();
    if (startPath) this.startAt(startPath);
    this.render();
  }

  unmount() {
    if (!this.root) return;
    if (this.raf) this.win.cancelAnimationFrame(this.raf);
    if (this.holdTimer) this.win.clearTimeout(this.holdTimer);
    this.raf = 0;
    this.holdTimer = 0;
    this.staleNode = null;
    if (this.stage) this.stage.remove();
    if (this.panel) this.panel.root.remove();
    this.root = null;
    this.stage = null;
    this.ringNodes = [[], [], [], []];
  }

  destroy() {
    this.unmount();
    this.clicker.destroy();
  }

  // The vault changed: drop cached lists; redraw if mounted.
  onVaultChange() {
    this.model.clear();
    this.render();
  }

  /* ---------- DOM ---------- */

  build() {
    const doc = this.doc;
    const stage = mk(doc, 'div', 'ql-stage', this.root);
    this.stage = stage;
    this.ringEls = C.R.map((r, k) => {
      const ring = mk(doc, 'div', 'ql-ring' + (k === 3 ? ' is-optional' : ''), stage);
      ring.style.cssText = circleStyle(r);
      return ring;
    });
    DOOR_R.slice(1).forEach((r, i) => {
      mk(doc, 'div', 'ql-arc' + (i === 1 ? ' is-outer' : ''), stage).style.cssText = circleStyle(r);
    });
    const title = mk(doc, 'div', 'ql-name', stage);
    this.crumbsEl = mk(doc, 'div', 'ql-crumbs', title);
    this.titleEl = mk(doc, 'span', 'ql-name-text', title);
    // The door's hint. Hovering the left part of the screen already wakes the wheel; the
    // button is there for touch screens and for anyone who clicks what they read.
    const hint = mk(doc, 'button', 'ql-door-hint ql-door-hint-browse', stage);
    hint.type = 'button';
    hint.tabIndex = -1;
    mk(doc, 'span', '', hint).textContent = 'Hover or press';
    mk(doc, 'span', 'ql-keycap', hint).textContent = '←';
    hint.addEventListener('click', () => this.host.wake());
    this.itemsEl = mk(doc, 'div', 'ql-items', stage);

    const panel = mk(doc, 'div', 'ql-panel', this.root);
    panel.hidden = true;
    this.panel = { root: panel, desc: mk(doc, 'div', 'ql-desc', panel) };
    mk(doc, 'div', 'ql-rule', panel);
    this.panel.sample = mk(doc, 'div', 'ql-sample', panel);
  }

  // Reuse elements by index so left/top/font-size transitions run between renders.
  syncRing(k, rows, g) {
    const nodes = this.ringNodes[k];
    const replay = g !== this.ringGen[k];
    this.ringGen[k] = g;
    while (nodes.length > rows.length) nodes.pop().wrap.remove();
    rows.forEach((row, i) => {
      let nd = nodes[i];
      if (!nd) {
        const wrap = mk(this.doc, 'div', '', this.itemsEl);
        const btn = mk(this.doc, 'button', 'ql-btn', wrap);
        btn.type = 'button';
        btn.tabIndex = -1; // the keyboard focus stays in the search field
        mk(this.doc, 'span', 'ql-dot', btn);
        const label = mk(this.doc, 'span', 'ql-label', btn);
        const arrow = mk(this.doc, 'span', 'ql-arrow', btn);
        nd = nodes[i] = { wrap, btn, label, arrow, row: null };
        const call = (name, evt) => {
          if (nd.row && nd.row[name]) nd.row[name](evt);
        };
        // Items that slide under the pointer (after an inward shift, a key press, or when the
        // wheel wakes up already showing a path) must not take the selection: a folder landing
        // under the pointer would open and the wheel could cascade down the tree. For a moment
        // nothing opens; after that, the item under the pointer is "stale" and opens only when
        // the pointer moves onto it afresh.
        const land = (evt) => {
          if (!nd.row) return;
          if (this.holding()) {
            this.staleNode = nd;
            return;
          }
          if (nd === this.staleNode) return;
          // The browser's late hover update for a pointer that has not moved since the hold.
          const at = this.restAt;
          if (at && evt.clientX === at.x && evt.clientY === at.y) return;
          this.staleNode = null;
          this.pointerKey = nd.row.key;
          call('enter', evt);
        };
        btn.addEventListener('mouseenter', land);
        // Elements are reused, so a new row can appear under a pointer that never left the element.
        btn.addEventListener('mousemove', (evt) => {
          if (nd.row && nd.row.key !== this.pointerKey && nd !== this.staleNode && !this.holding()) land(evt);
        });
        btn.addEventListener('mouseleave', (evt) => {
          if (nd === this.staleNode) this.staleNode = null;
          if (this.holding()) return;
          this.pointerKey = null;
          call('leave', evt);
        });
        btn.addEventListener('click', (evt) => call('click', evt));
        btn.addEventListener('auxclick', (evt) => {
          if (evt.button === 1) call('click', evt);
        });
      }
      nd.row = row;
      nd.wrap.className = 'ql-item ' + row.cls + (k > 0 || row.fade ? ' is-fade' : '');
      nd.wrap.style.left = row.x.toFixed(2) + 'em';
      nd.wrap.style.top = row.y.toFixed(2) + 'em';
      nd.wrap.style.setProperty('--ql-delay', Math.min(i, 8) * 14 + 'ms');
      nd.btn.style.fontSize = row.fs.toFixed(2) + 'em';
      nd.label.style.maxWidth = row.maxw.toFixed(2) + 'em';
      if (nd.label.textContent !== row.label) nd.label.textContent = row.label;
      nd.btn.title = row.title || '';
      nd.arrow.textContent = row.arrow || '';
      nd.arrow.hidden = !row.arrow;
      if (replay && (k > 0 || row.fade)) {
        nd.btn.style.animation = 'none';
        void nd.btn.offsetWidth;
        nd.btn.style.animation = '';
      }
    });
  }

  /* ---------- state helpers ---------- */

  tick(force) {
    if (force || this.settings.sound) this.clicker.play();
  }

  // Lists on the wheel by absolute depth: [root children, children of path[0], …].
  // Drops open folders that no longer exist (renamed or deleted while the wheel is open).
  lists() {
    const S = this.S;
    const { sort, dir } = this.settings;
    const out = [this.model.children(this.model.root(), sort, dir)];
    for (let j = 0; j < S.path.length; j++) {
      const f = this.model.folder(S.path[j]);
      const parentOk = f && (j === 0 ? f.parent && f.parent.isRoot() : f.parent && f.parent.path === S.path[j - 1]);
      if (!parentOk) {
        S.path = S.path.slice(0, j);
        break;
      }
      out.push(this.model.children(f, sort, dir));
    }
    if (S.offset > S.path.length) S.offset = S.path.length;
    return out;
  }

  bump(fromRing) {
    for (let k = Math.max(0, fromRing); k < 4; k++) this.gen[k]++;
  }

  setOffset(o) {
    const S = this.S;
    S.offset = o;
    if (S.path.length > o + 3) S.path = S.path.slice(0, o + 3);
    this.bump(0);
    // Every ring changes under the pointer; without this a folder landing under it would
    // open at once and the wheel would cascade down the tree.
    this.holdPointer();
  }

  // Long enough for the 120 ms slide to finish and the browser to settle its hover state.
  holdPointer() {
    this.holdUntil = Date.now() + 250;
    this.restAt = null;
    if (this.holdTimer) this.win.clearTimeout(this.holdTimer);
    this.holdTimer = this.win.setTimeout(() => {
      this.holdTimer = 0;
      // Whatever is under the pointer now came to it, not the other way round.
      const at = this.pointerAt;
      this.restAt = at ? { x: at.x, y: at.y } : null;
      const hit = at && this.root ? this.doc.elementFromPoint(at.x, at.y) : null;
      this.staleNode = null;
      if (hit) {
        for (const nodes of this.ringNodes) {
          for (const nd of nodes) if (nd.wrap.contains(hit)) this.staleNode = nd;
        }
      }
    }, 260);
  }

  holding() {
    return Date.now() < this.holdUntil;
  }

  // Pointer or keyboard lands on an item at absolute depth.
  enterItem(n, depth) {
    const S = this.S;
    if (S.hover !== n.id) this.tick();
    S.hover = n.id;
    S.sel = { depth, id: n.id };
    if (n.folder && S.path[depth] !== n.id) {
      S.path = S.path.slice(0, depth).concat([n.id]);
      this.bump(depth - S.offset + 1);
      const o = offsetFor(S.path.length, S.offset);
      if (o !== S.offset) this.setOffset(o); // opened on ring 4: shift inward
    }
    this.render();
  }

  openFile(n, evt) {
    if (n.folder) return; // a click on a folder does nothing: folders open by hover
    let mode = evt ? Keymap.isModEvent(evt) : false;
    if (evt && evt.type === 'auxclick') mode = 'tab';
    this.host.openFile(n.file, mode);
  }

  // Open the folders that lead to a path and select it, as if the user had walked there.
  startAt(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    if (!f || f === this.model.root()) return;
    const st = startStateFor(f.path, f instanceof TFolder);
    Object.assign(this.S, { path: st.path, offset: st.offset, sel: st.sel, hover: f.path });
  }

  // Browse came to the front (true) or went back to being a door (false).
  setAwake(on) {
    const S = this.S;
    this.awake = on;
    S.pointer = null;
    if (on) {
      if (this.settings.sound) this.clicker.ensure(); // decode now, so the first hover already clicks
      S.keyboard = !!S.sel; // in a packed ring the magnifier starts on the selected item
      // The wheel may wake up already showing a path, with the pointer on top of it.
      if (S.path.length) this.holdPointer();
    }
    this.render();
  }

  setSettings(on) {
    const S = this.S;
    if (S.settings === on) return;
    S.settings = on;
    S.group = null;
    S.optHover = null;
    S.setSel = null;
    S.hover = null;
    this.bump(0);
    this.render();
  }

  /* ---------- input (forwarded by the Launcher) ---------- */

  trackPointer(e) {
    this.pointerAt = { x: e.clientX, y: e.clientY };
  }

  onPointerMove(e) {
    const S = this.S;
    if (this.lastMouse && this.lastMouse.x === e.clientX && this.lastMouse.y === e.clientY) return;
    this.lastMouse = { x: e.clientX, y: e.clientY };
    S.keyboard = false;
    const r = this.root.getBoundingClientRect();
    const u = Math.min(r.width / C.W, r.height / C.H) || 1;
    this.pendingPointer = { x: (e.clientX - r.left) / u - C.CENTER_X, y: (e.clientY - r.top - r.height / 2) / u };
    if (!this.raf) {
      this.raf = this.win.requestAnimationFrame(() => {
        this.raf = 0;
        if (!this.root || !this.awake) return;
        S.pointer = this.pendingPointer;
        if (!S.settings) this.render();
      });
    }
  }

  onPointerLeave() {
    this.S.pointer = null;
    this.render();
  }

  onArrow(dir) {
    const S = this.S;
    S.keyboard = true;
    S.pointer = null;
    this.holdPointer();
    if (S.settings) this.arrowSettings(dir);
    else this.arrowWheel(dir);
  }

  arrowWheel(dir) {
    const S = this.S;
    const lists = this.lists();
    const sel = S.sel && S.sel.depth >= S.offset && S.sel.depth < lists.length ? S.sel : null;
    if (!sel) {
      const list = lists[S.offset];
      if (!list.length || (dir !== 'down' && dir !== 'up')) return this.render();
      return this.enterItem(dir === 'down' ? list[0] : list[list.length - 1], S.offset);
    }
    const list = lists[sel.depth];
    const i = list.findIndex((n) => n.id === sel.id);
    const cur = list[i];
    if (dir === 'up' || dir === 'down') {
      const j = i < 0 ? 0 : Math.max(0, Math.min(list.length - 1, i + (dir === 'down' ? 1 : -1)));
      if (list[j]) this.enterItem(list[j], sel.depth);
    } else if (dir === 'right') {
      if (!cur || !cur.folder) return this.render();
      if (S.path[sel.depth] !== cur.id) this.enterItem(cur, sel.depth);
      const kids = this.lists()[sel.depth + 1] || [];
      if (kids.length) this.enterItem(kids[0], sel.depth + 1);
      else this.render();
    } else if (dir === 'left') {
      if (sel.depth === 0) return this.render();
      if (sel.depth === S.offset) this.setOffset(S.offset - 1);
      const parent = this.model.byPath(S.path[sel.depth - 1]);
      if (parent) this.enterItem(parent, sel.depth - 1);
    }
  }

  arrowSettings(dir) {
    const S = this.S;
    const opts = this.settingsOptions();
    const sel = S.setSel;
    if (!sel) {
      const g = dir === 'up' ? GROUPS[GROUPS.length - 1] : GROUPS[0];
      return this.enterGroup(g);
    }
    if (dir === 'up' || dir === 'down') {
      const list = sel.k === 0 ? GROUPS : opts;
      const i = list.findIndex((o) => o.id === sel.id);
      const j = Math.max(0, Math.min(list.length - 1, i + (dir === 'down' ? 1 : -1)));
      if (sel.k === 0) this.enterGroup(list[j]);
      else this.enterOption(list[j]);
    } else if (dir === 'right' && sel.k === 0 && opts.length) {
      this.enterOption(opts[0]);
    } else if (dir === 'left' && sel.k === 1) {
      S.setSel = { k: 0, id: S.group };
      S.optHover = null;
      this.tick();
      this.render();
    } else {
      this.render();
    }
  }

  onEnter(evt) {
    const S = this.S;
    if (S.settings) {
      if (S.setSel && S.setSel.k === 1) {
        const o = this.settingsOptions().find((x) => x.id === S.setSel.id);
        if (o) this.chooseOption(o);
      }
      return;
    }
    if (!S.sel) return;
    const list = this.lists()[S.sel.depth] || [];
    const n = list.find((x) => x.id === S.sel.id);
    if (n) this.openFile(n, evt);
  }

  /* ---------- the file wheel ---------- */

  renderWheel() {
    const S = this.S;
    const lists = this.lists();
    const visible = lists.slice(S.offset, S.offset + 4);
    const active = S.pointer ? activeRing(S.pointer.x, S.pointer.y) : -1;
    const baseY = {};
    for (let k = 0; k < 4; k++) {
      const list = visible[k] || [];
      const depth = S.offset + k;
      const parentY = k > 0 ? baseY[S.path[depth - 1]] : 0;
      let pointerY = active === k ? S.pointer.y : null;
      if (S.keyboard && S.sel && S.sel.depth === depth) {
        const i = list.findIndex((n) => n.id === S.sel.id);
        if (i >= 0) pointerY = lensPointerFor(k, list.length, parentY, i);
      }
      const lay = layoutRing(k, list.length, parentY, pointerY);
      const rows = list.map((n, i) => {
        const it = lay.items[i];
        baseY[n.id] = it.y0;
        return {
          key: 'w:' + n.id,
          label: labelOf(n),
          title: it.fs < 12 ? labelOf(n) : '',
          cls: (n.folder ? 'is-folder ' : 'is-pick ') + (S.path[depth] === n.id ? 'is-open ' : '') + (S.hover === n.id ? 'is-hot' : ''),
          fade: k === 0 && S.offset > 0,
          x: it.x,
          y: it.y,
          fs: it.fs,
          maxw: it.maxw,
          enter: () => this.enterItem(n, depth),
          leave: () => {
            S.hover = null;
            this.render();
          },
          click: (evt) => this.openFile(n, evt),
        };
      });
      this.syncRing(k, rows, 'w' + this.gen[k]);
      this.ringEls[k].classList.toggle('is-on', k === 0 || visible.length > k);
    }
    this.renderTitle();
    this.panel.root.hidden = true;
  }

  renderTitle() {
    const S = this.S;
    const vault = this.model.vaultName();
    // Rebuilt only when it changes: render runs on every pointer move, and a button replaced
    // between mousedown and mouseup would swallow the click.
    const key = !this.awake ? 'door' : S.settings ? 's' : S.offset + '\u0000' + S.path.slice(0, S.offset).join('\u0000');
    if (key === this.titleKey) return;
    this.titleKey = key;
    this.crumbsEl.textContent = '';
    // As a door the wheel is labelled with the vault's name, whatever is open on it.
    if (!this.awake || S.settings || S.offset === 0) {
      this.titleEl.textContent = this.awake && S.settings ? 'Settings' : vault;
      this.titleEl.title = this.awake && S.settings ? '' : vault;
      return;
    }
    // Shifted inward: the title is the folder on ring 1's parent; the levels above it are crumbs.
    const base = this.model.byPath(S.path[S.offset - 1]);
    this.titleEl.textContent = base ? base.name : vault;
    this.titleEl.title = base ? base.id : vault;
    const crumbs = [vault].concat(S.path.slice(0, S.offset - 1).map((p) => p.split('/').pop()));
    crumbs.forEach((name, j) => {
      const b = mk(this.doc, 'button', 'ql-crumb', this.crumbsEl);
      b.type = 'button';
      b.tabIndex = -1;
      b.textContent = name + ' /';
      b.addEventListener('click', () => {
        const target = S.path[j];
        this.setOffset(j);
        const n = this.model.byPath(target);
        if (n) this.enterItem(n, j);
        else this.render();
      });
    });
  }

  /* ---------- settings wheel (same two-ring language) ---------- */

  settingsOptions() {
    const g = this.S.group;
    return g === 'sort' ? SORTS : g === 'sound' ? SOUNDS : [];
  }

  enterGroup(g) {
    const S = this.S;
    S.setSel = { k: 0, id: g.id };
    if (S.group !== g.id) {
      this.tick();
      S.group = g.id;
      S.optHover = null;
      this.gen[1]++;
    }
    this.render();
  }

  enterOption(o) {
    const S = this.S;
    S.setSel = { k: 1, id: o.id };
    if (S.optHover !== o.id) {
      this.tick();
      S.optHover = o.id;
    }
    this.render();
  }

  chooseOption(o) {
    const st = this.settings;
    if (this.S.group === 'sound') {
      st.sound = o.id === 'sound-on';
      if (st.sound) this.tick(true);
    } else if (o.id === st.sort) {
      st.dir = -st.dir; // clicking the active property reverses it
    } else {
      st.sort = o.id;
      st.dir = 1;
    }
    this.host.saveSettings();
    this.render();
  }

  renderSettings() {
    const S = this.S;
    const st = this.settings;
    const g0 = layoutRing(0, GROUPS.length, 0, null, SETTINGS_RING[0]);
    const groupY = {};
    this.syncRing(
      0,
      GROUPS.map((g, i) => {
        const it = g0.items[i];
        groupY[g.id] = it.y0;
        const hot = S.keyboard && S.setSel && S.setSel.k === 0 && S.setSel.id === g.id;
        return {
          key: 'g:' + g.id,
          label: g.label,
          cls: 'is-folder ' + (S.group === g.id ? 'is-open ' : '') + (hot ? 'is-hot' : ''),
          fade: false,
          x: it.x,
          y: it.y,
          fs: it.fs,
          maxw: it.maxw,
          enter: () => this.enterGroup(g),
        };
      }),
      's0'
    );

    const src = this.settingsOptions();
    const isSound = S.group === 'sound';
    const g1 = layoutRing(1, src.length, S.group ? groupY[S.group] : 0, null, SETTINGS_RING[1]);
    this.syncRing(
      1,
      src.map((o, i) => {
        const it = g1.items[i];
        const on = isSound ? o.id === (st.sound ? 'sound-on' : 'sound-off') : o.id === st.sort;
        return {
          key: 'o:' + o.id,
          label: o.label,
          cls: 'is-pick ' + (on ? 'is-open ' : '') + (S.optHover === o.id ? 'is-hot' : ''),
          arrow: !isSound && on ? ((o.up ? st.dir > 0 : st.dir < 0) ? '↑' : '↓') : '',
          x: it.x,
          y: it.y,
          fs: it.fs,
          maxw: it.maxw,
          enter: () => this.enterOption(o),
          leave: () => {
            S.optHover = null;
            this.render();
          },
          click: () => this.chooseOption(o),
        };
      }),
      's1-' + this.gen[1]
    );
    this.syncRing(2, [], 's2');
    this.syncRing(3, [], 's3');
    this.ringEls.forEach((ring, k) => ring.classList.toggle('is-on', k === 0 || (k === 1 && !!S.group)));
    this.renderTitle();

    // Side panel: what the hovered option means and the top-level order it would produce.
    const hs = SORTS.find((o) => o.id === S.optHover);
    const hsound = SOUNDS.find((o) => o.id === S.optHover);
    const peek = hs ? hs.id : st.sort;
    const peekDir = peek === st.sort ? st.dir : 1;
    const po = SORTS.find((o) => o.id === peek);
    this.panel.root.hidden = false;
    this.panel.desc.textContent = hsound ? hsound.desc : (peekDir > 0 ? po.desc : po.rev) + (hs && peek === st.sort ? ' · click to reverse' : '');
    if (hsound) {
      this.panel.sample.textContent = '';
    } else {
      const top = this.model.children(this.model.root(), peek, peekDir);
      this.panel.sample.textContent = top.slice(0, 9).map(labelOf).join('\n') + (top.length > 9 ? '\n…' : '');
    }
  }

  /* ---------- render ---------- */

  render() {
    if (!this.root) return;
    if (this.S.settings) this.renderSettings();
    else this.renderWheel();
  }
}

/* ------------------------------------------------------------------ */
/* 7. Launcher — the desktop overlay: two modes, two doors            */
/* ------------------------------------------------------------------ */

// The parts of the screen that act as doors, in design px (see C.W x C.H).
const ZONE = {
  SIDE: 360, // each door reacts this far in from its edge
  FREE: 80, // the Search door leaves the top and bottom free, so the corner controls stay reachable
};

/*
 * An element attached to <body> that covers the whole Obsidian window (ribbon, sidebars,
 * tabs, status bar). It changes nothing in the layout — closing it shows everything as it was.
 *
 * It owns what the two modes share: the element, the hotkey scope, the keyboard focus (which
 * never leaves the search field, in either mode), the corner controls, the colours, and the
 * rule for switching. The modes themselves are the SearchPanel and the Wheel.
 */
class Launcher {
  constructor(plugin) {
    this.plugin = plugin;
    this.app = plugin.app;
    this.wheel = new Wheel({
      app: plugin.app,
      get settings() { return plugin.settings; },
      saveSettings: () => plugin.saveSettings(),
      openFile: (file, mode) => this.openFile(file, null, mode),
      wake: () => this.setMode('browse'),
    });
    this.el = null;
    this.panel = null;
    this.scope = null;
    this.doc = null;
    this.win = null;
    this.mode = 'search';
    this.zone = undefined;
    this.settingsFrom = null;
    this.prevFocus = null;
    this.prevRange = null;
    this.onFocusIn = null;
    this.onResize = null;
    this.reopenBlocked = false;
    this.handledKeys = new WeakSet();
  }

  isShown() {
    return !!this.el;
  }

  /* ---------- open / close ---------- */

  // instant = no fade-in (at Obsidian startup, so the window underneath does not flash)
  show(instant) {
    if (this.el) {
      this.panel.focusInput();
      return;
    }
    const doc = (typeof activeDocument !== 'undefined' && activeDocument) || document;
    this.doc = doc;
    this.win = doc.defaultView || window;
    // Remember where the cursor was, to return to exactly the same place on close.
    this.prevFocus = doc.activeElement;
    const sel = typeof doc.getSelection === 'function' ? doc.getSelection() : null;
    this.prevRange = sel && sel.rangeCount > 0 ? sel.getRangeAt(0).cloneRange() : null;
    this.mode = 'search';
    this.zone = undefined; // unknown until the pointer first moves
    this.settingsFrom = null;

    // The overlay covers all of Obsidian, so it must never stay on screen half-built:
    // if anything here fails, clean up and show a message.
    try {
      this.build(doc, instant);
    } catch (e) {
      console.error('Qlaunch: could not open', e);
      this.hide(true);
      if (obsidian.Notice) new obsidian.Notice('Qlaunch: could not open. Details in the console (Ctrl+Shift+I).');
      return;
    }

    // Its own isolated hotkey scope (like Obsidian's dialogs): while the overlay is open,
    // global hotkeys are off, so nothing can change the note hidden underneath.
    // If the scope cannot be set up, Esc in the field and the close button still work.
    try {
      const scope = new Scope();
      for (const hk of this.plugin.toggleHotkeys()) {
        scope.register(hk.modifiers, hk.key, (evt) => {
          this.hideByHotkey(evt);
          return false;
        });
      }
      scope.register([], 'Escape', (evt) => {
        this.onEscape(evt);
        return false;
      });
      this.app.keymap.pushScope(scope);
      this.scope = scope;
    } catch (e) {
      console.error('Qlaunch: could not set up the hotkey scope', e);
      this.scope = null;
    }

    const el = this.el;
    // The keyboard focus never leaves the search field: a press anywhere else must not take it
    // (that is what lets typing work from Browse without a click) …
    el.addEventListener('mousedown', (evt) => {
      if (evt.target !== this.panel.inputEl) evt.preventDefault();
    });
    // … and if something took it anyway, a click gives it back.
    el.addEventListener('click', () => {
      if (this.panel) this.panel.focusInput();
    });
    // If Obsidian hands focus to something under the overlay (e.g. the editor), return to the field.
    this.onFocusIn = (evt) => {
      const t = evt.target;
      if (!this.el || !this.panel || !t || this.el.contains(t)) return;
      if (t.closest && t.closest('.app-container')) this.panel.focusInput();
    };
    doc.addEventListener('focusin', this.onFocusIn, true);
    this.onResize = () => this.wheel.render();
    this.win.addEventListener('resize', this.onResize);
    // Capture phase: the pointer position is known before any wheel item handles the event.
    el.addEventListener('mouseover', (evt) => this.wheel.trackPointer(evt), true);
    el.addEventListener('mousemove', (evt) => this.onMouseMove(evt), true);
    el.addEventListener('mouseleave', () => {
      if (this.mode === 'browse') this.wheel.onPointerLeave();
    });
  }

  hide(restoreFocus) {
    const el = this.el;
    if (!el) return;
    this.el = null;
    const doc = this.doc || document;
    if (this.onFocusIn) doc.removeEventListener('focusin', this.onFocusIn, true);
    if (this.onResize && this.win) this.win.removeEventListener('resize', this.onResize);
    this.onFocusIn = null;
    this.onResize = null;
    if (this.scope) {
      try {
        this.app.keymap.popScope(this.scope);
      } catch (e) {
        // scope already removed
      }
    }
    this.scope = null;
    try {
      if (this.panel) this.panel.unmount();
      this.wheel.unmount();
    } catch (e) {
      // the whole element is removed anyway
    }
    this.panel = null;
    el.remove();
    const prev = this.prevFocus;
    const range = this.prevRange;
    this.prevFocus = null;
    this.prevRange = null;
    if (restoreFocus && prev && prev !== doc.body && prev.isConnected && typeof prev.focus === 'function') {
      prev.focus();
      try {
        if (range && range.startContainer.isConnected && prev.contains(range.startContainer)) {
          const sel = doc.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
        }
      } catch (e) {
        // focus is back; only restoring the selection failed
      }
    }
  }

  // Closing by hotkey. While the key is held the system repeats the event — without a guard
  // the overlay would reopen at once.
  hideByHotkey(evt) {
    if (evt && evt.repeat) return;
    const win = this.win || window;
    this.reopenBlocked = true;
    const clear = () => {
      this.reopenBlocked = false;
      win.removeEventListener('keyup', clear, true);
      win.removeEventListener('blur', onBlur);
    };
    // Only the whole window losing focus counts; the search field's own blur (about to happen) does not.
    const onBlur = (e) => {
      if (e.target === win) clear();
    };
    win.addEventListener('keyup', clear, true);
    win.addEventListener('blur', onBlur);
    window.setTimeout(clear, 3000);
    this.hide(true);
  }

  destroy() {
    this.hide(false);
    this.wheel.destroy();
  }

  onVaultChange() {
    if (this.el) this.wheel.onVaultChange();
  }

  /* ---------- DOM ---------- */

  build(doc, instant) {
    const el = mk(doc, 'div', 'qlaunch' + (instant ? ' is-instant' : ''), doc.body);
    this.el = el;
    el.dataset.mode = this.mode;
    this.applyTheme();

    // Browse: the wheel, which doubles as the door on the left while Search is in front.
    // It starts at the note the user is in, so the wheel shows where they are.
    const active = this.app.workspace.getActiveFile ? this.app.workspace.getActiveFile() : null;
    this.wheel.mount(el, active ? active.path : null);

    // The door back to Search, on the right while Browse is in front.
    const door = mk(doc, 'div', 'ql-door', el);
    DOOR_R.forEach((r, i) => {
      mk(doc, 'div', 'ql-arc' + (i === 2 ? ' is-outer' : ''), door).style.cssText = circleStyle(r);
    });
    mk(doc, 'div', 'ql-door-name', el).textContent = 'Search';
    const hint = mk(doc, 'button', 'ql-door-hint ql-door-hint-search', el);
    hint.type = 'button';
    hint.tabIndex = -1;
    hint.textContent = 'Hover or start typing';
    hint.addEventListener('click', () => this.setMode('search'));

    // Search.
    this.panel = new SearchPanel(this.plugin, {
      autoFocus: true,
      trapFocus: true,
      closeOnEscape: true,
      openFile: (file, target, mod) => this.openFile(file, target, mod),
      close: () => this.hide(true),
      onKey: (evt) => this.onKey(evt),
      onInput: () => {
        // Text arrived in the field while the wheel was in front (typing, paste, an IME).
        if (this.mode === 'browse') this.setMode('search');
      },
    });
    this.panel.mount(mk(doc, 'div', '', el));

    // Corner controls: a way out with the mouse that works even if key handling fails.
    const tools = mk(doc, 'div', 'ql-tools', el);
    const tool = (cls, onClick) => {
      const b = mk(doc, 'button', 'ql-tool', tools);
      b.type = 'button';
      b.tabIndex = -1;
      mk(doc, 'span', cls, b);
      b.addEventListener('click', onClick);
      return b;
    };
    this.btnSettings = tool('ql-ico-settings', () => this.toggleSettings());
    mk(doc, 'i', '', this.btnSettings.firstChild);
    mk(doc, 'i', '', this.btnSettings.firstChild);
    this.btnSettings.setAttribute('aria-label', 'Sorting and sound');
    this.btnTheme = tool('ql-ico-theme', () => this.toggleTheme());
    this.btnClose = tool('ql-ico-close', () => {
      if (this.wheel.S.settings) this.toggleSettings();
      else this.hide(true);
    });
    this.syncTools();
  }

  syncTools() {
    if (!this.el) return;
    const settings = this.wheel.S.settings;
    const dark = isDarkTheme(this.plugin.settings, this.doc);
    this.btnSettings.setAttribute('aria-pressed', String(settings));
    this.btnTheme.setAttribute('aria-label', dark ? 'Switch to light mode' : 'Switch to dark mode');
    this.btnClose.setAttribute('aria-label', settings ? 'Close settings' : 'Close Qlaunch');
  }

  applyTheme() {
    if (!this.el) return;
    this.el.dataset.theme = isDarkTheme(this.plugin.settings, this.doc) ? 'dark' : 'light';
    if (this.btnTheme) this.syncTools();
  }

  toggleTheme() {
    const s = this.plugin.settings;
    s.theme = isDarkTheme(s, this.doc) ? 'light' : 'dark';
    this.plugin.saveSettings(); // applies the theme to every open surface
  }

  /* ---------- modes ---------- */

  /*
   * Both modes stay mounted and keep their state across a switch: the text, the pills and
   * the expanded results on one side; the open rings and the selection on the other.
   * Only what is in front changes (styles.css reads data-mode).
   */
  setMode(mode) {
    if (!this.el || mode === this.mode) return;
    if (mode === 'search' && this.wheel.S.settings) {
      this.wheel.setSettings(false);
      this.settingsFrom = null;
    }
    this.mode = mode;
    this.el.dataset.mode = mode;
    this.wheel.setAwake(mode === 'browse');
    this.syncTools();
    this.panel.focusInput();
  }

  // The settings wheel is part of Browse. Closing it returns to where it was opened from.
  toggleSettings() {
    const on = !this.wheel.S.settings;
    if (on) {
      this.settingsFrom = this.mode;
      this.wheel.setSettings(true);
      this.setMode('browse');
    } else {
      const back = this.settingsFrom;
      this.settingsFrom = null;
      this.wheel.setSettings(false);
      if (back === 'search') this.setMode('search');
    }
    this.syncTools();
    if (this.panel) this.panel.focusInput();
  }

  // Which door the pointer is on: 'left' (to Browse), 'right' (to Search) or null.
  zoneAt(evt) {
    const r = this.el.getBoundingClientRect();
    const u = Math.min(r.width / C.W, r.height / C.H) || 1;
    const x = evt.clientX - r.left;
    const y = evt.clientY - r.top;
    if (x < ZONE.SIDE * u) return 'left';
    if (x >= r.width - ZONE.SIDE * u && y >= ZONE.FREE * u && y <= r.height - ZONE.FREE * u) return 'right';
    return null;
  }

  // A door opens when the pointer moves INTO its zone. A pointer that is already resting there
  // does nothing: otherwise switching by keyboard would bounce straight back.
  onMouseMove(evt) {
    this.wheel.trackPointer(evt);
    const zone = this.zoneAt(evt);
    const prev = this.zone;
    this.zone = zone;
    if (prev !== undefined && zone !== prev) {
      if (zone === 'left' && this.mode === 'search') this.setMode('browse');
      else if (zone === 'right' && this.mode === 'browse') {
        this.setMode('search');
        return;
      }
    }
    if (this.mode === 'browse') this.wheel.onPointerMove(evt);
  }

  /* ---------- keyboard ---------- */

  // Every key press arrives here first (the search field always has the focus).
  // Returns true when the key is dealt with and the search field must not act on it.
  onKey(evt) {
    if (evt.key === 'Escape') {
      this.onEscape(evt);
      return true;
    }
    if (this.mode === 'browse') return this.browseKey(evt);
    // ← in an empty field goes to the wheel; anywhere else it moves the caret.
    if (evt.key === 'ArrowLeft' && !this.panel.inputEl.value && !evt.ctrlKey && !evt.metaKey && !evt.altKey && !evt.shiftKey) {
      evt.preventDefault();
      this.setMode('browse');
      return true;
    }
    return false;
  }

  browseKey(evt) {
    const key = evt.key;
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[key];
    if (dir) {
      evt.preventDefault();
      this.wheel.onArrow(dir);
      return true;
    }
    if (key === 'Enter') {
      evt.preventDefault();
      this.wheel.onEnter(evt);
      return true;
    }
    // A printable character: back to Search, and the browser types it at the end of the field.
    if (key.length === 1 && !evt.ctrlKey && !evt.metaKey && !evt.altKey) {
      if (key === ' ') {
        evt.preventDefault(); // a query cannot start with a space
        return true;
      }
      this.setMode('search');
      const input = this.panel.inputEl;
      try {
        input.setSelectionRange(input.value.length, input.value.length);
      } catch (e) {
        // the character still lands where the caret is
      }
      return true;
    }
    // Keys that would edit or move inside a field nobody can see.
    if (['Tab', 'Backspace', 'Delete', 'Home', 'End', 'PageUp', 'PageDown'].indexOf(key) >= 0) evt.preventDefault();
    return true;
  }

  // Esc steps back one thing at a time. It can arrive two ways (the field and Obsidian's
  // hotkey scope) — handle it once.
  onEscape(evt) {
    if (evt) {
      if (this.handledKeys.has(evt)) return;
      this.handledKeys.add(evt);
    }
    if (!this.el || !this.panel) return;
    if (this.mode === 'browse') {
      if (evt) evt.preventDefault();
      if (this.wheel.S.settings) this.toggleSettings();
      else this.setMode('search');
      return;
    }
    this.panel.onEscape(evt);
  }

  /* ---------- opening ---------- */

  // Both modes open files the same way.
  async openFile(file, target, mod) {
    const app = this.app;
    this.hide(false);
    try {
      // No modifier: if the file is already open, go to its tab instead of opening it twice.
      let leaf = mod ? null : findLeafWithFile(app, file);
      const alreadyOpen = !!leaf;
      if (!leaf) leaf = app.workspace.getLeaf(mod || false);
      await openInLeaf(app, leaf, file, target, alreadyOpen);
    } catch (e) {
      console.error('Qlaunch: could not open ' + file.path, e);
      if (obsidian.Notice) new obsidian.Notice('Qlaunch: could not open the file.');
    }
  }
}

/* ------------------------------------------------------------------ */
/* 8. Phone and tablet: a regular tab with Search only                */
/* ------------------------------------------------------------------ */

// NOTE: classes that inherit from Obsidian views contain only methods from its API
// and fields prefixed "ql" — all logic lives in SearchPanel.
class QlaunchView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.qlPlugin = plugin;
    this.qlPanel = null;
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return 'Qlaunch'; }
  getIcon() { return 'search'; }

  async onOpen() {
    const view = this;
    const app = this.app;
    this.contentEl.empty();
    this.contentEl.addClass('ql-tab');
    this.qlApplyTheme();
    this.qlPanel = new SearchPanel(this.qlPlugin, {
      autoFocus: true, // on phones this also brings up the on-screen keyboard
      trapFocus: false,
      closeOnEscape: false,
      openFile: async (file, target, mod) => {
        const leaf = mod ? app.workspace.getLeaf(mod) : view.leaf;
        await openInLeaf(app, leaf, file, target, false);
      },
      close: () => view.leaf.detach(),
    });
    this.qlPanel.mount(this.contentEl.createDiv());
    this.registerEvent(
      app.workspace.on('active-leaf-change', (leaf) => {
        if (leaf === view.leaf && view.qlPanel) view.qlPanel.onShow();
      })
    );
    this.registerEvent(app.workspace.on('css-change', () => view.qlApplyTheme()));
  }

  async onClose() {
    if (this.qlPanel) this.qlPanel.unmount();
    this.qlPanel = null;
    this.contentEl.removeClass('ql-tab');
  }

  qlApplyTheme() {
    this.contentEl.dataset.theme = isDarkTheme(this.qlPlugin.settings, this.contentEl.ownerDocument) ? 'dark' : 'light';
  }
}

/* ------------------------------------------------------------------ */
/* Settings tab                                                       */
/* ------------------------------------------------------------------ */

// Search options live here. Sorting and sound belong to the wheel and are set on the wheel.
class QlaunchSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const { containerEl } = this;
    const settings = this.plugin.settings;
    const save = () => this.plugin.saveSettings();
    containerEl.empty();

    new Setting(containerEl)
      .setName('Keyboard shortcut')
      .setDesc('Alt+Q opens and closes Qlaunch. Change it in Settings → Hotkeys, command "Qlaunch: Open / close".');

    new Setting(containerEl)
      .setName('Open on startup')
      .setDesc('Show Qlaunch when Obsidian starts.')
      .addToggle((t) => t.setValue(settings.openOnStartup).onChange(async (v) => { settings.openOnStartup = v; await save(); }));

    new Setting(containerEl)
      .setName('Stay in front at startup')
      .setDesc('Phones and tablets, with "Open on startup" on: if a home note or another plugin opens while Obsidian starts, bring Qlaunch back to the front. Stops as soon as you touch the screen or type.')
      .addToggle((t) => t.setValue(settings.holdStartup).onChange(async (v) => { settings.holdStartup = v; await save(); }));

    new Setting(containerEl)
      .setName('Appearance')
      .setDesc('Qlaunch has its own light and dark colours. The light/dark switch in its corner sets this too.')
      .addDropdown((d) =>
        d
          .addOption('auto', 'Follow Obsidian')
          .addOption('light', 'Light')
          .addOption('dark', 'Dark')
          .setValue(settings.theme || 'auto')
          .onChange(async (v) => { settings.theme = v === 'auto' ? null : v; await save(); })
      );

    new Setting(containerEl).setName('Search').setHeading();

    new Setting(containerEl)
      .setName('Typo tolerance')
      .setDesc('How forgiving the search is about typos, missing letters and abbreviations.')
      .addDropdown((d) =>
        d
          .addOption('off', 'Off (exact only)')
          .addOption('low', 'Low (1 typo in longer words)')
          .addOption('medium', 'Medium (recommended)')
          .addOption('high', 'High (most forgiving)')
          .setValue(settings.fuzziness)
          .onChange(async (v) => { settings.fuzziness = v; await save(); })
      );

    new Setting(containerEl)
      .setName('Search note text')
      .setDesc('Besides names, aliases, headings and tags, also search inside notes and show every match. In very large vaults the first search may take a moment.')
      .addToggle((t) => t.setValue(settings.searchContent).onChange(async (v) => { settings.searchContent = v; await save(); }));

    new Setting(containerEl)
      .setName('Recently opened items')
      .setDesc('How many recently opened notes, bases and canvases to list under the field before you type. 0 = search field only.')
      .addSlider((s) =>
        s.setLimits(0, 20, 1).setValue(settings.recentCount).setDynamicTooltip().onChange(async (v) => { settings.recentCount = v; await save(); })
      );

    new Setting(containerEl)
      .setName('Maximum results')
      .addSlider((s) =>
        s.setLimits(10, 100, 5).setValue(settings.maxResults).setDynamicTooltip().onChange(async (v) => { settings.maxResults = v; await save(); })
      );

    new Setting(containerEl)
      .setName('File wheel')
      .setDesc('Sorting and the click sound are set on the wheel itself: open Qlaunch and use the sliders icon in the top right corner.')
      .setHeading();

    new Setting(containerEl).setName('Cheat sheet: phrases and functions').setHeading();
    renderCheat(containerEl.createDiv({ cls: 'ql-cheat ql-cheat-settings' }), null);
  }
}

/* ------------------------------------------------------------------ */
/* Plugin                                                             */
/* ------------------------------------------------------------------ */

function normalizeHotkey(h) {
  if (!h || typeof h.key !== 'string' || !h.key) return null;
  let modifiers = h.modifiers;
  if (typeof modifiers === 'string') modifiers = modifiers.split(',').map((m) => m.trim()).filter(Boolean);
  if (!Array.isArray(modifiers)) modifiers = [];
  return { modifiers, key: h.key };
}

class QlaunchPlugin extends Plugin {
  async onload() {
    this.settings = sanitizeSettings(await this.loadData());
    this.engine = new SearchEngine(this.app, this);
    this.launcher = new Launcher(this);

    this.registerView(VIEW_TYPE, (leaf) => new QlaunchView(leaf, this));
    this.addSettingTab(new QlaunchSettingTab(this.app, this));

    this.addRibbonIcon('search', 'Qlaunch', () => this.toggle());
    this.addCommand({
      id: TOGGLE_COMMAND,
      name: 'Open / close',
      hotkeys: [DEFAULT_HOTKEY],
      callback: () => this.toggle(),
    });

    // The search index is rebuilt lazily; the wheel redraws at once if it is on screen.
    const dirty = () => this.engine.markDirty();
    const changed = () => this.launcher.onVaultChange();
    this.registerEvent(this.app.vault.on('create', () => { dirty(); changed(); }));
    this.registerEvent(this.app.vault.on('delete', (f) => { dirty(); this.engine.dropContent(f.path); changed(); }));
    this.registerEvent(this.app.vault.on('rename', (f, oldPath) => { dirty(); this.engine.dropContent(oldPath); changed(); }));
    this.registerEvent(this.app.vault.on('modify', changed)); // "last edit" order
    this.registerEvent(this.app.metadataCache.on('changed', dirty));
    // After startup Obsidian is still loading metadata (tags, aliases, headings); once done, the index must be rebuilt.
    this.registerEvent(this.app.metadataCache.on('resolved', dirty));
    this.registerEvent(this.app.workspace.on('css-change', () => this.launcher.applyTheme()));

    this.register(() => this.launcher.destroy());

    // "Open on startup" is about Obsidian starting; merely enabling the plugin in settings
    // should not cover anything.
    const startingUp = !this.app.workspace.layoutReady;
    this.app.workspace.onLayoutReady(() => {
      if (!this.usesTab()) this.app.workspace.detachLeavesOfType(VIEW_TYPE); // on desktop Qlaunch is an overlay, not a tab
      if (startingUp && this.settings.openOnStartup) {
        try {
          this.open(true);
          if (this.usesTab() && this.settings.holdStartup) this.holdTabInFront();
        } catch (e) {
          console.error('Qlaunch: could not open at startup', e);
        }
      }
    });
  }

  // Phone and tablet: a tab with Search only. Desktop: the full-window overlay with both modes.
  usesTab() {
    return !!(obsidian.Platform && obsidian.Platform.isMobile);
  }

  // Hotkeys assigned to the "Open / close" command (the user's own or the default Alt+Q).
  toggleHotkeys() {
    const id = this.manifest.id + ':' + TOGGLE_COMMAND;
    let list = null;
    try {
      const hm = this.app.hotkeyManager;
      if (hm) {
        const custom = typeof hm.getHotkeys === 'function' ? hm.getHotkeys(id) : undefined;
        if (Array.isArray(custom)) list = custom;
        else if (typeof hm.getDefaultHotkeys === 'function') {
          const defaults = hm.getDefaultHotkeys(id);
          if (Array.isArray(defaults)) list = defaults;
        }
      }
    } catch (e) {
      list = null;
    }
    if (!list) list = [DEFAULT_HOTKEY];
    return list.map(normalizeHotkey).filter(Boolean);
  }

  open(instant) {
    if (this.usesTab()) return this.activateTab();
    this.launcher.show(instant);
  }

  toggle() {
    if (this.usesTab()) return this.toggleTab();
    if (this.launcher.isShown()) this.launcher.hide(true);
    else if (!this.launcher.reopenBlocked) this.launcher.show();
  }

  // Phones and tablets: for a few seconds after startup, if something else takes over the screen
  // (a home note, another plugin), bring the Qlaunch tab back. On desktop the overlay is always on top.
  // Stops at the first touch or key press, so it never fights the user.
  holdTabInFront() {
    const ws = this.app.workspace;
    const doc = document;
    let active = true;
    const stop = () => {
      if (!active) return;
      active = false;
      doc.removeEventListener('pointerdown', stop, true);
      doc.removeEventListener('keydown', stop, true);
    };
    const check = () => {
      if (!active || this.activatingTab) return;
      if (!ws.getActiveViewOfType(QlaunchView)) this.activateTab();
    };
    doc.addEventListener('pointerdown', stop, true);
    doc.addEventListener('keydown', stop, true);
    this.registerEvent(ws.on('active-leaf-change', check));
    this.registerEvent(ws.on('file-open', check));
    this.register(stop);
    window.setTimeout(check, 400);
    window.setTimeout(check, 1500);
    window.setTimeout(stop, 6000);
  }

  async toggleTab() {
    const active = this.app.workspace.getActiveViewOfType(QlaunchView);
    if (active) {
      active.leaf.detach();
      return;
    }
    await this.activateTab();
  }

  async activateTab() {
    if (this.activatingTab) return;
    this.activatingTab = true;
    try {
      const ws = this.app.workspace;
      let leaf = ws.getLeavesOfType(VIEW_TYPE)[0];
      if (!leaf) {
        leaf = ws.getLeavesOfType('empty')[0] || ws.getLeaf('tab');
        await leaf.setViewState({ type: VIEW_TYPE, active: true });
      }
      await ws.revealLeaf(leaf);
      ws.setActiveLeaf(leaf, { focus: true });
      const view = leaf.view;
      if (view instanceof QlaunchView && view.qlPanel) view.qlPanel.onShow();
    } finally {
      this.activatingTab = false;
    }
  }

  eachView(fn) {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) {
      if (leaf.view instanceof QlaunchView) fn(leaf.view);
    }
  }

  // Saves, then brings every open surface in line: results, sorting, colours.
  async saveSettings() {
    await this.saveData(this.settings);
    if (this.launcher.panel) this.launcher.panel.refreshView();
    this.launcher.applyTheme();
    this.launcher.wheel.render();
    this.eachView((view) => {
      view.qlApplyTheme();
      if (view.qlPanel) view.qlPanel.refreshView();
    });
  }
}

// Exposed only for tests outside Obsidian.
QlaunchPlugin._internals = {
  // settings
  DEFAULT_SETTINGS, DEFAULT_HOTKEY, VIEW_TYPE, sanitizeSettings, isDarkTheme,
  // search
  fold, osa, typoDist, subseqMatch, matchToken, makeField, parseQuery, parseAt, parseDatePoint,
  SearchEngine, sortHits, mainTarget, buildCheat, FUZZ,
  shortRange, suggestDates, chunkSpans, tokenParts, trailingToken, planCommit,
  findLeafWithFile, openInLeaf,
  // wheel
  C, activeRing, layoutRing, sortItems, TYPE_ORDER, lensPointerFor,
  typeOfExt, offsetFor, startStateFor, VaultModel, Clicker, CLICK_MP3,
  // interface
  ZONE, DOOR_R, SearchPanel, Wheel, Launcher, QlaunchView, QlaunchSettingTab,
};

module.exports = QlaunchPlugin;
