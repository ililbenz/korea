// Loads everything in content/, validates it, and derives the computed model
// (weekdays, segments, budget totals, deadlines, statuses). No rendering here.
import fs from 'node:fs';
import path from 'node:path';
import YAML from 'yaml';
import { marked } from 'marked';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const C = (...p) => path.join(ROOT, 'content', ...p);

const readYaml = (f) => YAML.parse(fs.readFileSync(C(f), 'utf8'));

const HEB_DOW = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
const HEB_DOW_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
const HEB_MONTH = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

export const isoDate = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '').slice(0, 10));
const asDate = (iso) => new Date(iso + 'T12:00:00Z');
export const dm = (iso) => { const d = asDate(iso); return `${d.getUTCDate()}.${d.getUTCMonth() + 1}`; };
export const longDate = (iso) => { const d = asDate(iso); return `${d.getUTCDate()} ב${HEB_MONTH[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };
const addDays = (iso, n) => { const d = asDate(iso); d.setUTCDate(d.getUTCDate() + n); return isoDate(d); };

// ── markdown file with YAML front matter + story sections ──────────────
function parseStoryFile(file) {
  const raw = fs.readFileSync(file, 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) throw new Error(`${path.relative(ROOT, file)}: חסר בלוק --- בראש הקובץ`);
  const meta = YAML.parse(m[1]) || {};
  const story = parseStory(m[2]);
  return { meta, story };
}

function parseStory(body) {
  const story = { title: '', kids: '', teens: '', extras: [], word: null };
  const t = body.match(/^#\s+(.+)$/m);
  if (t) story.title = t[1].trim();
  const parts = body.split(/^##\s+/m).slice(1);
  for (const part of parts) {
    const nl = part.indexOf('\n');
    const head = (nl < 0 ? part : part.slice(0, nl)).trim();
    const text = (nl < 0 ? '' : part.slice(nl + 1)).trim();
    const html = marked.parse(text);
    if (head === 'לקטנים') story.kids = html;
    else if (head === 'לגדולים') story.teens = html;
    else if (head === 'מילה') {
      const [hangul, say, meaning] = text.split('|').map((s) => s.trim());
      story.word = { hangul, say, meaning };
    } else if (head.startsWith('+')) story.extras.push({ label: head.slice(1).trim(), html });
  }
  story.has = Boolean(story.title || story.kids || story.extras.length);
  return story;
}

// ── load + validate ─────────────────────────────────────────────────────
export function load() {
  const errors = [];
  const err = (msg) => errors.push(msg);

  const trip = readYaml('trip.yaml');
  const bookings = readYaml('bookings.yaml');
  const budget = readYaml('budget.yaml');
  const open = readYaml('open.yaml') || [];
  const prep = readYaml('prep.yaml') || [];
  const pesach = readYaml('pesach.yaml');
  const food = readYaml('food.yaml');

  trip.start = isoDate(trip.start);
  trip.end = isoDate(trip.end);
  for (const s of trip.segments) { s.from = isoDate(s.from); s.to = isoDate(s.to); }

  // bookings
  const byId = new Map();
  const DATE_BOUND = ['flight', 'lodging', 'car', 'transfer'];
  const FLEX_LABEL = { flight: 'טיסה', lodging: 'מעבר לינה', car: 'רכב שכור', transfer: 'הסעה' };
const STATUSES = ['paid', 'booked', 'todo', 'check'];
  const catIds = new Set(budget.categories.map((c) => c.id));
  for (const b of bookings) {
    if (!b.id) { err(`bookings.yaml: הזמנה בלי id (${b.title})`); continue; }
    if (byId.has(b.id)) err(`bookings.yaml: id כפול — ${b.id}`);
    byId.set(b.id, b);
    if (!STATUSES.includes(b.status)) err(`bookings.yaml: ${b.id} — status לא מוכר "${b.status}" (${STATUSES.join(' / ')})`);
    if (b.budget && !catIds.has(b.budget)) err(`bookings.yaml: ${b.id} — קטגוריית תקציב לא קיימת "${b.budget}"`);
    if ((b.status === 'paid' || b.status === 'booked') && b.cost == null && b.budget && budget.categories.find((c) => c.id === b.budget)?.type === 'items')
      err(`bookings.yaml: ${b.id} סגור אבל אין לו cost`);
    b.days = (b.days || []).map(isoDate);
    b.deadlines = (b.deadlines || []).map((d) => ({ ...d, date: isoDate(d.date) }));
    if (b.bookBy) b.bookBy.due = isoDate(b.bookBy.due);
    b.closed = b.status === 'paid' || b.status === 'booked';
    if (b.checkIn) b.checkIn = isoDate(b.checkIn);
    if (b.checkOut) b.checkOut = isoDate(b.checkOut);
  }
  for (const s of trip.segments) if (!byId.has(s.lodging)) err(`trip.yaml: מקטע ${s.id} מפנה ללינה לא קיימת "${s.lodging}"`);

  // modules
  const modDir = C('modules');
  const modules = fs.readdirSync(modDir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { meta, story } = parseStoryFile(path.join(modDir, f));
    const date = meta.date ? isoDate(meta.date) : null;
    return { ...meta, date, story, file: f };
  }).sort((a, b) => (a.order ?? 99) - (b.order ?? 99));
  const modById = new Map(modules.map((m) => [m.id, m]));
  for (const m of modules) {
    if (!m.id) err(`modules/${m.file}: חסר id`);
    if (m.booking && !byId.has(m.booking)) err(`modules/${m.file}: booking לא קיים "${m.booking}"`);
  }
  for (const b of bookings) if (b.module && !modById.has(b.module)) err(`bookings.yaml: ${b.id} — מודול לא קיים "${b.module}"`);

  // days
  const dayDir = C('days');
  const days = fs.readdirSync(dayDir).filter((f) => f.endsWith('.md')).sort().map((f) => {
    const { meta, story } = parseStoryFile(path.join(dayDir, f));
    const date = isoDate(meta.date);
    if (f !== `${date}.md`) err(`days/${f}: שם הקובץ לא תואם ל-date (${date})`);
    return { ...meta, date, story, file: f, schedule: meta.schedule || [] };
  });
  const dayByDate = new Map(days.map((d) => [d.date, d]));
  for (let d = trip.start; d <= trip.end; d = addDays(d, 1)) if (!dayByDate.has(d)) err(`days/: חסר קובץ ליום ${d}`);
  for (const d of days) {
    if (d.date < trip.start || d.date > trip.end) err(`days/${d.file}: התאריך מחוץ לטיול`);
    if (!['locked', 'open', 'tbd'].includes(d.status)) err(`days/${d.file}: status לא מוכר "${d.status}" (locked / open / tbd)`);
    if (d.flex != null && !['fixed', 'flexible'].includes(d.flex)) err(`days/${d.file}: flex לא מוכר "${d.flex}" (fixed / flexible)`);
    for (const s of d.schedule) if (s.booking && !byId.has(s.booking)) err(`days/${d.file}: booking לא קיים "${s.booking}" (${s.title})`);
  }
  for (const m of modules) if (m.date && !dayByDate.has(m.date)) err(`modules/${m.file}: date ${m.date} לא קיים במסלול`);
  for (const m of modules) if (m.date && dayByDate.get(m.date)?.status === 'locked') err(`modules/${m.file}: שובץ ליום נעול ${m.date}`);
  for (const o of open) if (o.link && o.link !== 'modules' && !dayByDate.has(isoDate(o.link)) && !modById.has(o.link) && !byId.has(o.link)) err(`open.yaml: link לא מוכר "${o.link}"`);

  if (errors.length) {
    const e = new Error('נמצאו בעיות בתוכן:\n  • ' + errors.join('\n  • '));
    e.contentErrors = errors;
    throw e;
  }

  // ── derive ────────────────────────────────────────────────────────────
  const segOf = (iso) => {
    // a transition day belongs to the segment you wake up in
    for (const s of trip.segments) if (iso >= s.from && iso < s.to) return s;
    return iso >= trip.segments.at(-1).to ? trip.segments.at(-1) : null;
  };
  days.forEach((d, i) => {
    const wd = asDate(d.date).getUTCDay();
    d.dow = HEB_DOW[wd];
    d.dowShort = HEB_DOW_SHORT[wd];
    d.dm = dm(d.date);
    d.index = i; // 0 = takeoff day
    d.segment = segOf(d.date);
    d.modules = modules.filter((m) => m.date === d.date);
    const refs = new Set(d.schedule.map((s) => s.booking).filter(Boolean));
    d.bookings = bookings.filter((b) => refs.has(b.id) || b.days.includes(d.date));
    if (d.status === 'open' && d.modules.length) d.assigned = true;
    // flexibility: a day is fixed by a closed date-bound booking (transport, lodging, or `dated: true`)
    const bound = d.bookings.filter((b) => b.days.includes(d.date) && (DATE_BOUND.includes(b.kind) || b.dated));
    const locks = bound.filter((b) => b.closed);
    const why = (b) => FLEX_LABEL[b.kind] || b.title;
    d.flexWhy = [...new Set(locks.map(why))];
    d.flexPending = [...new Set(bound.filter((b) => !b.closed).map((b) => b.title))];
    d.fixed = d.flex ? d.flex === 'fixed' : locks.length > 0;
  });

  // deadlines/timeline: everything that has a date we care about
  const timeline = [];
  for (const b of bookings) {
    if (!b.closed && b.bookBy) timeline.push({ date: b.bookBy.due, when: b.bookBy.label, kind: b.status === 'check' ? 'check' : 'book', title: b.title, text: b.summary || '', ref: b.id });
    if (b.closed) for (const d of b.deadlines) timeline.push({ date: d.date, when: longDate(d.date), kind: d.type, title: d.label, ref: b.id });
  }
  for (const p of prep) if (!p.done && p.due) timeline.push({ date: isoDate(p.due), when: p.when || longDate(isoDate(p.due)), kind: 'prep', title: p.title, text: p.text });
  timeline.sort((a, b) => a.date.localeCompare(b.date));

  // budget
  const cats = budget.categories.map((c) => {
    const items = bookings.filter((b) => b.budget === c.id);
    const locked = items.filter((b) => b.closed).reduce((s, b) => s + (b.cost || 0), 0);
    let forecast;
    if (c.type === 'items') forecast = items.length && items.every((b) => b.closed) ? locked : Math.max(c.planned, locked);
    else forecast = Math.max(c.planned, locked);
    return { ...c, locked, forecast, expected: forecast - locked, items };
  });
  const totals = {
    locked: cats.reduce((s, c) => s + c.locked, 0),
    forecast: cats.reduce((s, c) => s + c.forecast, 0),
  };
  totals.expected = totals.forecast - totals.locked;

  // status banner
  const lodging = bookings.filter((b) => b.kind === 'lodging');
  const status = {
    flights: byId.get('flights')?.closed,
    lodgingClosed: lodging.filter((b) => b.closed).length,
    lodgingTotal: lodging.length,
    todo: bookings.filter((b) => b.status === 'todo'),
  };

  return { trip, bookings, byId, budget, cats, totals, open, prep, pesach, food, modules, modById, days, dayByDate, timeline, status };
}
