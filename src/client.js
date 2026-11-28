(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const T = window.TRIP;

  // ── "today" (override with ?today=2027-04-17 to preview trip mode) ──
  const pad = (n) => String(n).padStart(2, '0');
  const local = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const qs = new URLSearchParams(location.search);
  const today = /^\d{4}-\d{2}-\d{2}$/.test(qs.get('today') || '') ? qs.get('today') : local(new Date());
  const daysBetween = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const inTrip = today >= T.start && today <= T.end;
  document.body.classList.add(inTrip ? 'trip-mode' : 'plan-mode');

  // ── day cards: expand / collapse ──
  const toggleDay = (card, open) => {
    const btn = $('.day-head', card);
    const isOpen = open ?? btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(isOpen));
    card.classList.toggle('open', isOpen);
  };
  document.addEventListener('click', (e) => {
    const head = e.target.closest('.day-head');
    if (head) toggleDay(head.closest('.day'));
  });
  const todayCard = $(`#day-${today}`);
  if (todayCard) { todayCard.classList.add('is-today'); toggleDay(todayCard, true); }

  // ── dates: past / soon / overdue ──
  $$('[data-date]').forEach((el) => {
    if (el.classList.contains('day')) return;
    const left = daysBetween(today, el.dataset.date);
    const isTask = el.matches('.k-book, .k-check, .k-prep');
    if (left < 0) el.classList.add(isTask ? 'overdue' : 'past');
    else if (left <= 21) el.classList.add('hot');
    else if (left <= 60) el.classList.add('soon');
    if (left >= 0 && left <= 60) {
      const tag = document.createElement('span');
      tag.className = 'left';
      tag.textContent = left === 0 ? 'היום' : left === 1 ? 'מחר' : `עוד ${left} ימים`;
      (el.querySelector('.when') || el).append(tag);
    } else if (left < 0 && isTask) {
      const tag = document.createElement('span');
      tag.className = 'left';
      tag.textContent = 'באיחור';
      (el.querySelector('.when') || el).append(tag);
    }
  });

  // ── home: what's urgent (overdue tasks first, then the next upcoming) ──
  const tl = $$('#timeline-list > li');
  const overdue = tl.filter((li) => li.classList.contains('overdue'));
  const upcoming = tl.filter((li) => !li.classList.contains('past') && !li.classList.contains('overdue'));
  const urgent = $('#urgent');
  [...overdue, ...upcoming].slice(0, 4).forEach((li) => {
    const c = li.cloneNode(true);
    c.classList.add('card');
    urgent.append(c);
  });
  if (!urgent.children.length) urgent.innerHTML = '<li>אין שום דבר דחוף 🎉</li>';

  // ── countdown ──
  const cd = $('#countdown');
  if (cd) {
    const left = daysBetween(today, T.start);
    cd.innerHTML = left > 0 ? `<b>${left}</b> ימים להמראה` : inTrip ? '<b>אנחנו בקוריאה!</b> 🇰🇷' : '<b>היה מדהים.</b> 💛';
  }

  // ── trip mode: today + tomorrow on home ──
  if (inTrip) {
    const t = $(`#day-${today}`);
    const idx = T.days.indexOf(today);
    const next = T.days[idx + 1] && $(`#day-${T.days[idx + 1]}`);
    if (t) { const c = t.cloneNode(true); c.id = ''; c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); toggleDay(c, true); $('#today').append(c); }
    if (next) { const c = next.cloneNode(true); c.id = ''; c.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); toggleDay(c, false); $('#tomorrow').append(c); }
    else $('#tomorrow').innerHTML = '<p class="dim">זה היום האחרון. 감사합니다 🇰🇷</p>';
  }

  // ── router: #tab or #tab/target ──
  const TABS = ['home', 'plan', 'bookings', 'budget', 'guide'];
  const ALIAS = { modules: 'modules' };
  function route() {
    const [tabRaw, target] = decodeURIComponent(location.hash.slice(1)).split('/');
    const tab = TABS.includes(tabRaw) ? tabRaw : 'home';
    $$('.tab').forEach((s) => s.classList.toggle('active', s.dataset.tab === tab));
    $$('.tabbar a').forEach((a) => a.classList.toggle('active', a.dataset.for === tab));
    let el = null;
    if (target) {
      el = document.getElementById(target) || document.getElementById('booking-' + target)
        || document.getElementById(ALIAS[target] || '') || document.getElementById(target.replace(/^module-/, 'module-story-'));
      if (tab === 'guide' && target.startsWith('module-')) el = document.getElementById('module-story-' + target.slice(7)) || el;
    }
    if (el) {
      if (el.classList.contains('day')) toggleDay(el, true);
      if (el.tagName === 'DETAILS') el.open = true;
      el.closest('details')?.setAttribute('open', '');
      requestAnimationFrame(() => {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        el.classList.add('flash');
        setTimeout(() => el.classList.remove('flash'), 1600);
      });
    } else {
      window.scrollTo(0, 0);
      if (tab === 'plan' && todayCard) requestAnimationFrame(() => todayCard.scrollIntoView({ block: 'start' }));
    }
  }
  window.addEventListener('hashchange', route);
  route();
})();
