// Turns the loaded model into one static HTML page with five tabs.
import { dm, longDate } from './load.mjs';

const nis = (n) => '₪' + Math.round(n).toLocaleString('en-US');
const mapUrl = (q) => `https://map.naver.com/p/search/${encodeURIComponent(q)}`;
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const when = (cond, html) => (cond ? html : '');
const list = (arr, fn) => (arr || []).map(fn).join('');

const STATUS_LABEL = { paid: 'שולם', booked: 'סגור', todo: 'להזמין', check: 'לבירור' };
const DAY_STATUS = { locked: ['נעול', 'ok'], open: ['פתוח לשיבוץ', 'open'], tbd: ['טרם נסגר', 'warn'] };
const KIND_ICON = { book: '🗓️', check: '🔎', cancel: '⏰', charge: '💳', prep: '✅' };
const KIND_LABEL = { book: 'להזמין', check: 'לבדוק', cancel: 'דדליין ביטול', charge: 'חיוב', prep: 'הכנה' };

const chip = (cls, text) => `<span class="chip ${cls}">${text}</span>`;
const statusChip = (b) => chip(`st-${b.status}`, STATUS_LABEL[b.status]);

// ── shared pieces ───────────────────────────────────────────────────────
function storyBlock(story, { compact = false } = {}) {
  if (!story?.has) return '';
  return `
    ${when(story.title && !compact, `<h4 class="story-title">${story.title}</h4>`)}
    ${when(story.kids, `<div class="lvl kids"><span class="tag">לקטנים</span>${story.kids}</div>`)}
    ${when(story.teens, `<div class="lvl teens"><span class="tag">לגדולים</span>${story.teens}</div>`)}
    ${list(story.extras, (x) => `<div class="extra"><b>${x.label}:</b> ${x.html.replace(/^<p>|<\/p>\s*$/g, '')}</div>`)}
    ${when(story.word, `<div class="word"><span class="hangul" lang="ko">${story.word?.hangul}</span> ${story.word?.say} <span class="dim">— ${story.word?.meaning}</span></div>`)}`;
}

function scheduleList(m, items) {
  if (!items.length) return '';
  return `<ol class="sched">${list(items, (s) => {
    const b = s.booking ? m.byId.get(s.booking) : null;
    return `<li>
      <span class="t">${esc(s.time)}</span>
      <div class="what">
        <div class="ttl">${s.title}</div>
        ${when(s.note, `<div class="note">${s.note}</div>`)}
        ${when(s.warn, `<div class="warn">⚠️ ${s.warn}</div>`)}
        <div class="links">
          ${when(b, `<a class="mini ${b?.closed ? 'ok' : 'todo'}" href="#bookings/${b?.id}">${b?.closed ? '✓' : '○'} ${esc(b?.title)}</a>`)}
          ${when(s.map, `<a class="mini" href="${mapUrl(s.map)}" target="_blank" rel="noopener">📍 נייבר</a>`)}
        </div>
      </div>
    </li>`;
  })}</ol>`;
}

function moduleCard(m, mod, { inDay = false } = {}) {
  return `<article class="module ${mod.date ? 'assigned' : ''}" id="module-${mod.id}">
    <div class="mod-head">
      <span class="mod-num">${mod.order}</span>
      <div>
        <div class="ttl">${mod.emoji || ''} ${mod.title}</div>
        <div class="dim small">${[mod.area, mod.drive ? `${mod.drive} דק׳ מהווילה` : ''].filter(Boolean).join(' · ')}</div>
      </div>
      ${when(!inDay, mod.date ? chip('ok', `שובץ ל-${dm(mod.date)}`) : chip('open', 'לשיבוץ'))}
    </div>
    <p>${mod.summary || ''}</p>
    ${when(mod.constraint, `<div class="warn">🚧 ${mod.constraint}</div>`)}
    ${when(mod.warn, `<div class="warn">⚠️ ${mod.warn}</div>`)}
    <div class="links">
      ${mod.booking ? (() => { const b = m.byId.get(mod.booking); return `<a class="mini ${b.closed ? 'ok' : 'todo'}" href="#bookings/${b.id}">${b.closed ? '✓' : '○'} ${esc(b.title)}</a>`; })() : ''}
      ${mod.story?.title ? `<a class="mini" href="#guide/module-${mod.id}">📖 ${mod.story.title}</a>` : when(mod.storyTodo, `<span class="mini dim">📖 TODO: ${mod.storyTodo}</span>`)}
    </div>
  </article>`;
}

// ── HOME ────────────────────────────────────────────────────────────────
function home(m) {
  const { trip, status, open } = m;
  const KIND_GROUP = { flight: 'טיסות פנים', car: 'רכב', transfer: 'רכב', activity: 'אטרקציות', lodging: 'לינה' };
  const todoNames = [...new Set(status.todo.map((b) => KIND_GROUP[b.kind] || b.title))].join(', ');
  return `
  <section class="tab" id="tab-home" data-tab="home">
    <header class="hero">
      <img class="logo" src="/logo.png" alt="BZ❤K">
      <p class="kor" lang="ko">${trip.korean}</p>
      <h1>${trip.title}</h1>
      <p class="dates">14–29 באפריל 2027 · ${trip.fieldDays} ימים בשטח</p>
      <div class="stats">
        <div><b>${trip.fieldDays}</b><span>ימים</span></div>
        <div><b>${trip.travelers.count}</b><span>נפשות</span></div>
        <div><b>${trip.segments.length}</b><span>בסיסי לינה</span></div>
        <div><b>∞</b><span>כיף</span></div>
      </div>
      <div class="countdown" id="countdown" data-start="${trip.start}T23:45:00+03:00"></div>
    </header>

    <!-- planning mode -->
    <div class="mode-plan">
      <div class="banner">
        <span>${status.flights ? '✅' : '⏳'} טיסות שולמו</span>
        <span>${status.lodgingClosed === status.lodgingTotal ? '✅' : '⏳'} ${status.lodgingClosed === status.lodgingTotal ? 'שלושת מקומות הלינה סגורים' : `לינה ${status.lodgingClosed}/${status.lodgingTotal}`}</span>
        ${when(status.todo.length, `<span>⏳ נותרו: ${todoNames}</span>`)}
      </div>

      <h2 class="h">⏰ מה דחוף עכשיו</h2>
      <ol id="urgent" class="timeline"><!-- filled by client from #timeline --></ol>
      <a class="more" href="#bookings/timeline">ללוח הזמנים המלא ←</a>

      <h2 class="h">🔴 פתוח (${open.length})</h2>
      <ul class="open-list">${list(open.slice(0, 3), (o) => `<li><b>${o.title}</b></li>`)}</ul>
      <a class="more" href="#bookings/open">לכל הנקודות הפתוחות ←</a>

      <h2 class="h">🗺️ המבנה</h2>
      <div class="segs">${list(trip.segments, (s) => `<a class="seg seg-${s.id}" href="#plan/seg-${s.id}">
        <b>${s.name}</b><span>${dm(s.from)}–${dm(s.to)} · ${s.nights} לילות</span><span class="dim">${esc(m.byId.get(s.lodging).title)}</span></a>`)}</div>
    </div>

    <!-- trip mode -->
    <div class="mode-trip">
      <h2 class="h" id="today-label">היום</h2>
      <div id="today"></div>
      <h2 class="h">מחר</h2>
      <div id="tomorrow"></div>
    </div>
  </section>`;
}

// ── PLAN (itinerary) ────────────────────────────────────────────────────
function flexLine(d) {
  const why = d.fixed ? (d.flexWhy.length ? d.flexWhy : d.pesach ? ['ליל הסדר'] : []) : [];
  if (d.fixed) return `<p class="flex-why">🔒 לא זז: ${why.map(esc).join(' · ') || 'נקבע ידנית'}</p>`;
  const pend = d.flexPending.length ? ` יהפוך ללא גמיש אחרי שנקנה: ${d.flexPending.map(esc).join(' · ')}` : '';
  return `<p class="flex-why">↔ אפשר להחליף עם יום גמיש אחר באותו מקטע.${pend}</p>`;
}

function dayCard(m, d) {
  const [stLabel, stCls] = d.status === 'open' && d.modules.length ? ['שובץ', 'ok'] : DAY_STATUS[d.status];
  const clean = (t) => t.replace(/^[\p{Extended_Pictographic}\u200d\ufe0f\s]+/u, '');
  const anchors = d.schedule.filter((s) => !/^(צ׳ק|שינה|יציאה|חזרה|צהריים|כניסה)/.test(clean(s.title))).map((s) => clean(s.title));
  const summary = d.status === 'open'
    ? (d.modules.length ? d.modules.map((x) => x.title).join(' · ') : d.constraint ? `🚧 ${d.constraint}` : 'אחד המודולים למטה')
    : anchors.slice(0, 3).join(' · ');
  return `<article class="day st-${d.status} ${d.pesach ? 'pesach' : ''}" id="day-${d.date}" data-date="${d.date}">
    <button class="day-head" aria-expanded="false">
      <span class="date">${d.index === 0 ? '✈️' : d.dm}</span>
      <span class="mid">
        <span class="dow">${d.index === 0 ? `${d.dm} · ` : ''}יום ${d.dow}${d.index > 0 ? ` · יום ${d.index}` : ''} ${d.fixed ? '<span class="flex fx-fixed">🔒 יום לא גמיש</span>' : '<span class="flex fx-flex">↔ יום גמיש</span>'}</span>
        <span class="ttl">${d.pesach ? '🍷 ' : ''}${d.title}</span>
        <span class="sum">${summary}</span>
      </span>
      ${d.status === 'locked' ? '' : chip(stCls, stLabel)}
    </button>
    <div class="day-body">
      ${flexLine(d)}
      ${when(d.constraint, `<div class="warn">🚧 ${d.constraint}</div>`)}
      ${when(d.note, `<div class="callout">${d.note}</div>`)}
      ${scheduleList(m, d.schedule)}
      ${when(d.status === 'open', d.modules.length ? list(d.modules, (x) => moduleCard(m, x, { inDay: true })) : `<p class="dim">עדיין לא שובץ. בוחרים מתוך <a href="#plan/modules">ששת המודולים</a>.</p>`)}
      ${when(d.story.has, `<a class="story-link" href="#guide/story-${d.date}">📖 הסיפור של היום: <b>${d.story.title}</b></a>`)}
    </div>
  </article>`;
}

function plan(m) {
  const { trip, days, modules } = m;
  const pre = days.filter((d) => !d.segment);
  const seg = (s) => {
    const sd = days.filter((d) => d.segment?.id === s.id);
    const lod = m.byId.get(s.lodging);
    const open = sd.filter((d) => d.status === 'open');
    return `<div class="segment seg-${s.id}" id="seg-${s.id}">
      <div class="seg-head">
        <h2>${s.name}</h2>
        <span>${dm(s.from)}–${dm(s.to)} · ${s.nights} לילות · <a href="#bookings/${lod.id}">${esc(lod.title)}</a></span>
      </div>
      ${sd.map((d) => {
        if (d.status !== 'open') return dayCard(m, d);
        if (d !== open[0]) return '';
        return `<div class="open-days">${list(open, (x) => dayCard(m, x))}</div>${modulesBoard(m, modules)}`;
      }).join('')}
    </div>`;
  };
  return `
  <section class="tab" id="tab-plan" data-tab="plan">
    <h1 class="page-title">המסלול</h1>
    <p class="lead">לוחצים על יום כדי לפתוח. ✓ = הוזמן, ○ = עוד צריך להזמין.</p>
    ${list(pre, (d) => dayCard(m, d))}
    ${list(trip.segments, seg)}

    <details class="box" id="principles">
      <summary>🧭 איך אנחנו מטיילים — 8 כללים</summary>
      <ol class="principles">${list(trip.principles, (p) => `<li><b>${p.title}.</b> ${p.text}</li>`)}</ol>
    </details>
    <details class="box" id="disqualified">
      <summary>🚫 מה נפסל ולמה</summary>
      <ul class="plain">${list(trip.disqualified, (x) => `<li><b>${x.name}</b> — ${x.why}</li>`)}</ul>
    </details>
  </section>`;
}

function modulesBoard(m, modules) {
  const { trip } = m;
  return `<div class="modules" id="modules">
    <div class="band">
      <h3>🧩 מודולי ג׳ג׳ו · 22–25.4</h3>
      <p>4 ימים, 6 מודולים. כל מודול עומד בפני עצמו — כשמחליטים, מצמידים אותו לתאריך.</p>
    </div>
    ${list(modules, (x) => moduleCard(m, x))}
    <details class="box">
      <summary>🚗 מרחקים מהווילה</summary>
      <ul class="dist">${list([...trip.jejuDistances].sort((a, b) => a.min - b.min), (x) => `<li><span>${x.name}${x.note ? ` <i class="dim">(${x.note})</i>` : ''}</span><b>${x.approx ? '~' : ''}${x.min} דק׳</b></li>`)}</ul>
    </details>
  </div>`;
}

// ── BOOKINGS (logistics) ────────────────────────────────────────────────
function bookingsTab(m) {
  const { bookings, timeline, prep, open, pesach } = m;
  const flights = bookings.filter((b) => b.kind === 'flight');
  const lodging = bookings.filter((b) => b.kind === 'lodging');
  const cars = bookings.filter((b) => b.kind === 'car' || b.kind === 'transfer');
  const acts = bookings.filter((b) => b.kind === 'activity');

  const bookingCard = (b) => `<details class="booking st-${b.status}" id="booking-${b.id}">
    <summary>
      <span class="ttl">${b.title}</span>
      ${statusChip(b)}
      <span class="meta">${[b.cost ? nis(b.cost) : b.estimate ? `~${nis(b.estimate)}` : '', b.bookBy && !b.closed ? b.bookBy.label : '', b.area || ''].filter(Boolean).join(' · ')}</span>
    </summary>
    <div class="b-body">
      ${when(b.ref, `<div class="ref">קוד הזמנה <b dir="ltr">${b.ref}</b></div>`)}
      ${when(b.summary, `<p>${b.summary}</p>`)}
      ${when(b.legs, `<ul class="legs">${list(b.legs, (l) => `<li><b dir="ltr">${l.code}</b> ${l.from} → ${l.to}<br><span class="dim">${dm(l.depart.slice(0, 10))} ${l.depart.slice(11)} → ${dm(l.arrive.slice(0, 10))} ${l.arrive.slice(11)}${l.note ? ` · ${l.note}` : ''}</span></li>`)}</ul>`)}
      ${when(b.checkIn, `<p><b>${dm(b.checkIn)}–${dm(b.checkOut)}</b> · ${b.nights} לילות${b.times ? ` · ${b.times}` : ''}</p>`)}
      ${when(b.facts, `<ul class="plain">${list(b.facts, (f) => `<li>${f}</li>`)}</ul>`)}
      ${when(b.why, `<p class="callout"><b>למה:</b> ${b.why}</p>`)}
      ${when(b.nearby, `<p><b>בסביבה:</b> ${b.nearby}</p>`)}
      ${when(b.priceNote, `<p class="dim small">${b.priceNote}</p>`)}
      ${when(b.vendor, `<p class="dim small">${b.vendor}</p>`)}
      ${when(b.locked, `<p class="dim small">🔒 ${b.locked}</p>`)}
      ${when(b.deadlines.length, `<ul class="deadlines">${list(b.deadlines, (d) => `<li data-date="${d.date}">${KIND_ICON[d.type]} <b>${longDate(d.date)}</b> — ${d.label}</li>`)}</ul>`)}
      ${when(b.days.length, `<div class="links">${list(b.days, (d) => `<a class="mini" href="#plan/day-${d}">${dm(d)}</a>`)}</div>`)}
    </div>
  </details>`;

  return `
  <section class="tab" id="tab-bookings" data-tab="bookings">
    <h1 class="page-title">הזמנות ולוגיסטיקה</h1>
    <nav class="subnav">
      <a href="#bookings/timeline">לוח זמנים</a><a href="#bookings/flights">טיסות</a><a href="#bookings/lodging">לינה</a><a href="#bookings/cars">רכב</a><a href="#bookings/activities">אטרקציות</a><a href="#bookings/prep">הכנות</a><a href="#bookings/open">פתוח</a><a href="#bookings/pesach">פסח</a>
    </nav>

    <h2 class="h" id="timeline">🗓️ לוח הזמנים</h2>
    <p class="lead">מסודר לפי תאריך. מה שעבר מתעמעם, מה שקרוב מודגש.</p>
    <ol class="timeline" id="timeline-list">${list(timeline, (t) => `<li class="k-${t.kind}" data-date="${t.date}">
      <span class="when">${t.when}</span>
      <div><span class="kind">${KIND_ICON[t.kind]} ${KIND_LABEL[t.kind]}</span> <b>${t.title}</b>${t.text ? `<div class="dim small">${t.text}</div>` : ''}
      ${t.ref ? `<a class="mini" href="#bookings/${t.ref}">לפרטים</a>` : ''}</div>
    </li>`)}</ol>

    <h2 class="h" id="flights">✈️ טיסות</h2>${list(flights, bookingCard)}
    <h2 class="h" id="lodging">🏠 לינה</h2>
    <div class="callout">🔒 שלושת מקומות הלינה סגורים ולא נפתחים מחדש — אלא אם עולה דגל אדום אמיתי.</div>
    ${list(lodging, bookingCard)}
    <h2 class="h" id="cars">🚗 רכב והעברות</h2>${list(cars, bookingCard)}
    <h2 class="h" id="activities">🎢 אטרקציות</h2>${list(acts, bookingCard)}

    <h2 class="h" id="prep">🎒 הכנות</h2>
    <ul class="checklist">${list(prep, (p) => `<li class="${p.done ? 'done' : ''}"><span class="e">${p.emoji || '•'}</span><div><b>${p.title}</b>${p.when ? ` <span class="dim small">· ${p.when}</span>` : ''}<div>${p.text}</div></div></li>`)}</ul>

    <h2 class="h" id="open">🔴 נקודות פתוחות</h2>
    <ol class="open-full">${list(open, (o) => {
      const href = !o.link ? '' : o.link === 'modules' ? '#plan/modules' : m.dayByDate.has(String(o.link)) ? `#plan/day-${o.link}` : m.modById.has(o.link) ? `#plan/module-${o.link}` : `#bookings/${o.link}`;
      return `<li><b>${o.title}</b><div>${o.text}</div>${href ? `<a class="mini" href="${href}">לפרטים</a>` : ''}</li>`;
    })}</ol>

    <h2 class="h" id="pesach">🍷 ${pesach.title}</h2>
    <div class="box pesach-box"><ul class="plain">${list(pesach.points, (p) => `<li>${p}</li>`)}</ul>
      <a class="mini" href="#plan/day-${pesach.date instanceof Date ? pesach.date.toISOString().slice(0, 10) : pesach.date}">ליום 21.4 במסלול</a></div>
  </section>`;
}

// ── BUDGET ──────────────────────────────────────────────────────────────
function budgetTab(m) {
  const { cats, totals, trip, budget } = m;
  const pct = (n) => ((n / totals.forecast) * 100).toFixed(1);
  return `
  <section class="tab" id="tab-budget" data-tab="budget">
    <h1 class="page-title">תקציב</h1>
    <div class="total">
      <span class="dim">צפי כולל</span>
      <b>${nis(totals.forecast)}</b>
    </div>
    <div class="bar" role="img" aria-label="נעול ${nis(totals.locked)} מתוך ${nis(totals.forecast)}">
      <span class="locked" style="width:${pct(totals.locked)}%"></span>
    </div>
    <div class="bar-legend">
      <span><i class="sw locked"></i>נעול ושולם <b>${nis(totals.locked)}</b></span>
      <span><i class="sw expected"></i>צפוי <b>${nis(totals.expected)}</b></span>
    </div>

    <div class="box control">
      <h3>🎯 נקודות שליטה</h3>
      <ul class="plain">${list(budget.controlPoints, (c) => `<li>${c}</li>`)}</ul>
    </div>

    <table class="cats">
      <thead><tr><th>סעיף</th><th>נעול</th><th>צפוי</th></tr></thead>
      <tbody>${list(cats, (c) => `<tr class="${c.expected === 0 ? 'done' : ''}">
        <td>${c.label}${c.note ? ` <span class="dim small">(${c.note})</span>` : ''}</td>
        <td>${c.locked ? nis(c.locked) : '—'}</td>
        <td>${c.expected ? nis(c.expected) : '✓'}</td></tr>`)}</tbody>
      <tfoot><tr><td>סה״כ</td><td>${nis(totals.locked)}</td><td>${nis(totals.expected)}</td></tr></tfoot>
    </table>
    <p class="dim small">דולר: ${trip.fx.usd} (נכון ל-${dm(String(trip.fx.asOf))}.${String(trip.fx.asOf).slice(2, 4)}) · טווח שנתי ${trip.fx.range}. "נעול" מתעדכן לבד כשהזמנה נסגרת.</p>
  </section>`;
}

// ── GUIDE ───────────────────────────────────────────────────────────────
function guide(m) {
  const { days, modules, food } = m;
  const storyDays = days.filter((d) => d.story.has);
  const storyMods = modules.filter((x) => x.story.has);
  return `
  <section class="tab" id="tab-guide" data-tab="guide">
    <h1 class="page-title">מדריך</h1>
    <nav class="subnav"><a href="#guide/stories">סיפור לכל יום</a><a href="#guide/food">אוכל</a><a href="/about">קוריאה ב-9 פרקים</a></nav>

    <h2 class="h" id="stories">📖 סיפור לכל יום</h2>
    <p class="lead">סיפור אחד ליום — עם התחלה, תפנית וסוף, לספר בקול בזמן שהולכים. <b class="c-kids">ירוק</b> לקטנים, <b class="c-teens">סגול</b> לגדולים.</p>
    <nav class="rail">${list(storyDays, (d) => `<a href="#guide/story-${d.date}">${d.index === 0 ? 'במטוס' : d.dm}</a>`)}<a class="flag" href="#guide/story-modules">ג׳ג׳ו</a></nav>
    ${list(storyDays, (d) => `<article class="story" id="story-${d.date}">
      <div class="stamp"><span class="date">${d.index === 0 ? '0' : d.dm}</span><span class="dim">${d.index === 0 ? 'בטיסה' : `יום ${d.dow}`}</span><a class="mini" href="#plan/day-${d.date}">ליום במסלול</a></div>
      <h3>${d.story.title}</h3>
      ${storyBlock(d.story, { compact: true })}
    </article>`)}
    <div class="band" id="story-modules"><h3>מודולי ג׳ג׳ו · 22–25.4</h3><p>הסיפורים האלה ילכו עם היום שבו המודול ישובץ.</p></div>
    ${list(storyMods, (x) => `<article class="story module-story" id="module-story-${x.id}">
      <div class="stamp"><span class="date small">${x.emoji || ''}</span><span class="dim">${x.title}${x.date ? ` · ${dm(x.date)}` : ''}</span><a class="mini" href="#plan/module-${x.id}">למודול</a></div>
      ${x.story.title ? `<h3>${x.story.title}</h3>` : ''}
      ${storyBlock(x.story, { compact: true })}
      ${when(x.storyTodo, `<p class="dim small">TODO: ${x.storyTodo}</p>`)}
    </article>`)}

    <h2 class="h" id="food">🍜 מדריך האוכל</h2>
    <p class="callout">${food.intro}</p>
    ${list(food.groups, (g) => `<h3 class="sub">${g.title}</h3><div class="foods">${list(g.items, (f) => `<div class="food"><span class="e">${f.emoji}</span><div><b>${f.name}</b> <span class="dim" lang="ko">${f.ko}</span><p>${f.text}</p><span class="price">${f.price}</span></div></div>`)}</div>`)}

    <a class="about-link" href="/about">📚 קוריאה ב-9 פרקים — הסיפור המלא, לקריאה במטוס ←</a>
  </section>`;
}

// ── page ────────────────────────────────────────────────────────────────
export function render(m, { css, js, builtAt }) {
  const { trip, todo } = { trip: m.trip, todo: m.status.todo };
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${trip.title} · BZ❤K</title>
<meta name="description" content="הטיול המשפחתי לקוריאה · 14–29 באפריל 2027">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
<meta name="theme-color" content="#0B2559">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;900&family=Noto+Serif+KR:wght@700&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<main class="wrap">
${home(m)}
${plan(m)}
${bookingsTab(m)}
${budgetTab(m)}
${guide(m)}
<footer>
  <p><span lang="ko" class="kor">화이팅!</span> · BZ❤K</p>
  <p>עודכן ${builtAt} · ${m.status.flights ? 'טיסות ולינה סגורים' : ''}${todo.length ? ` · נותרו ${todo.length} הזמנות` : ''}</p>
</footer>
</main>
<nav class="tabbar" aria-label="ניווט ראשי">
  <a href="#home" data-for="home"><span>🏠</span>בית</a>
  <a href="#plan" data-for="plan"><span>🗓️</span>מסלול</a>
  <a href="#bookings" data-for="bookings"><span>✈️</span>הזמנות</a>
  <a href="#budget" data-for="budget"><span>💰</span>תקציב</a>
  <a href="#guide" data-for="guide"><span>📖</span>מדריך</a>
</nav>
<script>window.TRIP=${JSON.stringify({ start: trip.start, end: trip.end, days: m.days.map((d) => d.date) })};</script>
<script>${js}</script>
</body>
</html>`;
}
