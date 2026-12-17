/* МаВи v3 — интерактив: меню, сезоны, лента, календарь, вопросы */
(function () {
  'use strict';
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ---------- Заявки с сайта ---------- */
  const SITE_BOOKING_ENDPOINT = (location.hostname === '127.0.0.1' || location.hostname === 'localhost' || location.protocol === 'file:')
    ? 'http://127.0.0.1:8765/api/site-booking'
    : 'https://mavi-pult.tailc00853.ts.net/api/site-booking';
  const digitsOf = (v) => String(v || '').replace(/\D/g, '');
  function formatPhone(v) {
    let d = digitsOf(v);
    if (!d) return '';
    if (d[0] === '8') d = '7' + d.slice(1);
    if (d[0] !== '7') d = '7' + d;
    d = d.slice(0, 11);
    let out = '+7';
    if (d.length > 1) out += ' ' + d.slice(1, 4);
    if (d.length > 4) out += '-' + d.slice(4, 7);
    if (d.length > 7) out += '-' + d.slice(7, 9);
    if (d.length > 9) out += '-' + d.slice(9, 11);
    return out;
  }
  function phoneValid(v) {
    const d = digitsOf(v);
    return d.length === 11 && (d[0] === '7' || d[0] === '8');
  }
  function attachPhoneMask(input) {
    if (!input) return;
    input.addEventListener('input', () => {
      const d = digitsOf(input.value);
      input.value = d ? formatPhone(input.value) : '';
      input.classList.remove('invalid');
      input.removeAttribute('aria-invalid');
    });
    input.addEventListener('focus', () => { if (!input.value) input.value = '+7 '; });
    input.addEventListener('blur', () => { if (digitsOf(input.value).length <= 1) input.value = ''; });
  }
  async function postSiteBooking(payload) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12000);
    try {
      let res;
      try {
        res = await fetch(SITE_BOOKING_ENDPOINT, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: ctrl.signal,
          mode: 'cors',
          credentials: 'omit',
        });
      } catch (e) {
        throw new Error('нет связи с сервером заявок');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data || !data.ok) throw new Error((data && data.error) || 'сервер не принял заявку');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /* ---------- Шапка ---------- */
  const header = $('#header');
  if (header) {
    const onScroll = () => header.classList.toggle('scrolled', window.scrollY > 30);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  /* ---------- Полноэкранное меню ---------- */
  const burger = $('#burger');
  const fullmenu = $('#fullmenu');
  if (burger && fullmenu) {
    const setMenu = (open) => {
      burger.classList.toggle('open', open);
      fullmenu.classList.toggle('open', open);
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
      document.documentElement.style.overflow = open ? 'hidden' : '';
    };
    burger.addEventListener('click', () => setMenu(!fullmenu.classList.contains('open')));
    $$('a', fullmenu).forEach((a) => a.addEventListener('click', () => setMenu(false)));
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') setMenu(false); });
  }

  /* ---------- Появление блоков ---------- */
  const rvs = $$('.rv');
  if ('IntersectionObserver' in window && rvs.length) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -40px 0px' });
    rvs.forEach((el) => io.observe(el));
  } else {
    rvs.forEach((el) => el.classList.add('in'));
  }

  /* ---------- Переключатель «Зима / Лето» на всём сайте ---------- */
  const SEASON_KEY = 'maviSeason';
  function readSeason() {
    try {
      const s = localStorage.getItem(SEASON_KEY);
      return s === 'summer' ? 'summer' : 'winter';
    } catch (e) { return 'winter'; }
  }
  function applySeason(season, persist) {
    if (season !== 'summer') season = 'winter';
    document.documentElement.dataset.season = season;
    $$('.season-btn').forEach((b) => {
      const on = b.dataset.season === season;
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $$('.season-panel').forEach((p) => p.classList.toggle('active', p.dataset.season === season));
    $$('[data-season-text]').forEach((el) => {
      const val = el.dataset[season];
      if (typeof val === 'string') el.textContent = val;
    });
    $$('[data-season-show]').forEach((el) => {
      const show = String(el.dataset.seasonShow || '').split(/\s+/).includes(season);
      el.hidden = !show;
      el.style.display = show ? '' : 'none';
    });
    $$('img[data-winter-src][data-summer-src]').forEach((img) => {
      const src = season === 'summer' ? img.dataset.summerSrc : img.dataset.winterSrc;
      const alt = season === 'summer' ? (img.dataset.summerAlt || img.alt) : (img.dataset.winterAlt || img.alt);
      if (src && img.getAttribute('src') !== src) img.setAttribute('src', src);
      if (alt) img.setAttribute('alt', alt);
    });
    if (persist) {
      try { localStorage.setItem(SEASON_KEY, season); } catch (e) {}
    }
  }
  applySeason(readSeason(), false);
  $$('.season-btn').forEach((btn) => {
    btn.addEventListener('click', () => applySeason(btn.dataset.season, true));
  });

  /* ---------- Горизонтальная лента + лайтбокс ---------- */
  const rail = $('#rail');
  const railCards = $$('.rail-card:not(.rail-text)');
  const lightbox = $('#lightbox');
  if (rail && lightbox && railCards.length) {
    const lbImg = $('img', lightbox);
    const lbCaption = $('.lb-caption', lightbox);
    let current = null;
    let dragMoved = false, down = false, startX = 0, startScroll = 0;

    const railBar = $('#railBar');
    const railCount = $('#railCount');
    const pad = (n) => String(n).padStart(2, '0');

    const updateRail = () => {
      const max = rail.scrollWidth - rail.clientWidth;
      const ratio = max > 0 ? rail.scrollLeft / max : 0;
      if (railBar) railBar.style.width = Math.max(8, Math.round(ratio * 100)) + '%';
      if (railCount) {
        const rect = rail.getBoundingClientRect();
        const center = rect.left + rect.width / 2;
        let best = 0, bestDist = Infinity;
        railCards.forEach((c, i) => {
          const r = c.getBoundingClientRect();
          const d = Math.abs((r.left + r.width / 2) - center);
          if (d < bestDist) { bestDist = d; best = i; }
        });
        railCount.textContent = pad(best + 1) + ' / ' + pad(railCards.length);
      }
    };
    rail.addEventListener('scroll', updateRail, { passive: true });
    window.addEventListener('resize', updateRail);
    setTimeout(updateRail, 100);

    rail.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      down = true; dragMoved = false;
      startX = e.clientX; startScroll = rail.scrollLeft;
      rail.classList.add('dragging');
    });
    window.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 5) dragMoved = true;
      if (dragMoved) rail.scrollLeft = startScroll - dx;
    });
    window.addEventListener('pointerup', () => {
      if (!down) return;
      down = false;
      rail.classList.remove('dragging');
      setTimeout(() => { dragMoved = false; }, 30);
    });

    const showCard = (card) => {
      if (!card) return;
      current = card;
      const img = $('img', card);
      const cap = $('figcaption', card);
      lbImg.src = img ? img.src : '';
      lbImg.alt = img ? (img.alt || '') : '';
      lbCaption.textContent = cap ? cap.textContent.replace(/\s+/g, ' ').trim() : (img ? img.alt : '');
    };
    const openLightbox = (card) => {
      showCard(card);
      lightbox.classList.add('open');
      document.documentElement.style.overflow = 'hidden';
    };
    const closeLightbox = () => {
      lightbox.classList.remove('open');
      document.documentElement.style.overflow = '';
      current = null;
    };
    const step = (dir) => {
      if (!current) return;
      const i = railCards.indexOf(current);
      showCard(railCards[(i + dir + railCards.length) % railCards.length]);
    };
    railCards.forEach((card) => {
      card.addEventListener('click', () => { if (!dragMoved) openLightbox(card); });
    });
    $('.lb-close', lightbox).addEventListener('click', closeLightbox);
    $('.lb-prev', lightbox).addEventListener('click', () => step(-1));
    $('.lb-next', lightbox).addEventListener('click', () => step(1));
    lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });
    document.addEventListener('keydown', (e) => {
      if (!lightbox.classList.contains('open')) return;
      if (e.key === 'Escape') closeLightbox();
      if (e.key === 'ArrowLeft') step(-1);
      if (e.key === 'ArrowRight') step(1);
    });
  }

  /* ---------- Видео ---------- */
  const videoModal = $('#videoModal');
  if (videoModal) {
    const frame = $('iframe', videoModal);
    const openVideo = (id) => {
      frame.src = 'https://rutube.ru/play/embed/' + id + '/';
      videoModal.classList.add('open');
      document.documentElement.style.overflow = 'hidden';
    };
    const closeVideo = () => {
      videoModal.classList.remove('open');
      frame.src = '';
      document.documentElement.style.overflow = '';
    };
    $$('[data-video]').forEach((btn) => {
      btn.addEventListener('click', (e) => { e.preventDefault(); openVideo(btn.dataset.video); });
    });
    $('.vm-close', videoModal).addEventListener('click', closeVideo);
    videoModal.addEventListener('click', (e) => { if (e.target === videoModal) closeVideo(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeVideo(); });
  }

  /* ---------- Календарь бронирования ---------- */
  const calRoot = $('#bookingCalendar');
  if (calRoot) {
    const MONTHS_RU = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
    const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
    const pad = (n) => String(n).padStart(2, '0');
    const keyOf = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const parseKey = (k) => { const p = k.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };
    const addDays = (d, n) => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() + n); return x; };
    const sameDay = (a, b) => a && b && keyOf(a) === keyOf(b);
    const fmtFull = (d) => d.getDate() + ' ' + MONTHS_GEN[d.getMonth()] + ' ' + d.getFullYear();
    const fmtMoney = (n) => n.toLocaleString('ru-RU') + ' ₽';

    const today = new Date(); today.setHours(0, 0, 0, 0);
    const BUSY = new Set();
    // Занятые даты приходят из assets/data/bookings.json (единый источник: пульт/Авито).
    // Если файл недоступен — календарь работает как раньше (все даты свободны).
    fetch('assets/data/bookings.json?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data || !Array.isArray(data.busy)) return;
        data.busy.forEach((b) => {
          if (!b || !b.from || !b.to) return;
          for (let d = parseKey(b.from); d < parseKey(b.to); d = addDays(d, 1)) BUSY.add(keyOf(d));
        });
        renderCalendar();
        updateSummary('');
      })
      .catch(() => {});
    const PRICE_OVERRIDES = new Map();
    const setRange = (from, to, price) => {
      for (let d = parseKey(from); d <= parseKey(to); d = addDays(d, 1)) PRICE_OVERRIDES.set(keyOf(d), price);
    };
    setRange('2026-12-18', '2026-12-23', 10000);
    setRange('2026-12-24', '2026-12-28', 12000);
    setRange('2026-12-29', '2027-01-03', 15000);
    setRange('2027-01-04', '2027-01-07', 12000);
    setRange('2027-01-08', '2027-01-10', 9000);
    setRange('2027-02-23', '2027-02-23', 12000);
    setRange('2027-03-08', '2027-03-08', 12000);
    // Лето — май–сентябрь: будни 4 000 ₽, выходные (пятница, суббота) 7 000 ₽.
    // Зима — остальные месяцы: будни 5 000 ₽, выходные 8 000 ₽.
    const isSummer = (d) => { const m = d.getMonth(); return m >= 4 && m <= 8; };
    const isHoliday = (d) => PRICE_OVERRIDES.has(keyOf(d));
    const isNewYear = (d) => {
      const k = keyOf(d);
      return k >= '2026-12-29' && k <= '2027-01-03';
    };
    const nightPrice = (d) => {
      const k = keyOf(d);
      if (PRICE_OVERRIDES.has(k)) return PRICE_OVERRIDES.get(k);
      const wd = d.getDay();
      const weekend = (wd === 5 || wd === 6);
      if (isSummer(d)) return weekend ? 7000 : 4000;
      return weekend ? 8000 : 5000;
    };
    // В праздничные даты вторая ночь дешевле: на Новый год (29.12–3.01) — на 1 000 ₽,
    // в остальные праздничные даты — на 500 ₽.
    function stayCalc(a, b) {
      const nights = Math.round((b - a) / 86400000);
      let total = 0, discount = 0, idx = 0;
      for (let d = new Date(a); d < b; d = addDays(d, 1)) {
        let p = nightPrice(d);
        idx += 1;
        if (idx === 2) {
          if (isNewYear(d)) { discount = 1000; p -= 1000; }
          else if (isHoliday(d)) { discount = 500; p -= 500; }
        }
        total += p;
      }
      return { nights: nights, total: total, discount: discount };
    }

    let view = new Date(today.getFullYear(), today.getMonth(), 1);
    let start = null, end = null;

    const els = {
      months: $('#calMonths'), prev: $('#calPrev'), next: $('#calNext'),
      startEl: $('#bsStart'), endEl: $('#bsEnd'), totalEl: $('#bsTotal'), nightsEl: $('#bsNights'),
      format: $('#bsFormat'), guestsMinus: $('#guestsMinus'), guestsPlus: $('#guestsPlus'), guestsVal: $('#guestsVal'),
      name: $('#bsName'), tel: $('#bsTel'), website: $('#bsWebsite'),
      submit: $('#bsSubmit'), hint: $('#bsHint'), phone: $('#bsPhone'),
      fallback: $('#bsTgFallback'), fallbackNote: $('#bsFallbackNote'),
    };
    attachPhoneMask(els.tel);
    let guests = 2;

    function renderMonth(base, node) {
      const y = base.getFullYear(), m = base.getMonth();
      node.innerHTML = '';
      const title = document.createElement('h4');
      title.textContent = MONTHS_RU[m] + ' ' + y;
      node.appendChild(title);
      const week = document.createElement('div');
      week.className = 'cal-week';
      WEEKDAYS.forEach((w) => { const s = document.createElement('span'); s.textContent = w; week.appendChild(s); });
      node.appendChild(week);
      const days = document.createElement('div');
      days.className = 'cal-days';
      const lead = (new Date(y, m, 1).getDay() + 6) % 7;
      for (let i = 0; i < lead; i++) { const e = document.createElement('div'); e.className = 'cal-day empty'; days.appendChild(e); }
      const totalDays = new Date(y, m + 1, 0).getDate();
      for (let day = 1; day <= totalDays; day++) {
        const date = new Date(y, m, day);
        const k = keyOf(date);
        const btn = document.createElement('button');
        btn.type = 'button'; btn.className = 'cal-day'; btn.dataset.date = k;
        const num = document.createElement('span'); num.className = 'd'; num.textContent = String(day); btn.appendChild(num);
        const price = document.createElement('span'); price.className = 'p';
        if (date < today) { btn.classList.add('disabled'); btn.disabled = true; }
        else if (BUSY.has(k)) { btn.classList.add('busy'); btn.disabled = true; price.textContent = 'занято'; }
        else { price.textContent = fmtMoney(nightPrice(date)); }
        if (sameDay(date, today)) btn.classList.add('today');
        if (start && sameDay(date, start)) btn.classList.add('start');
        if (end && sameDay(date, end)) btn.classList.add('end');
        if (start && end && date > start && date < end) btn.classList.add('in-range');
        btn.appendChild(price);
        days.appendChild(btn);
      }
      node.appendChild(days);
    }

    function renderCalendar() {
      const month2 = new Date(view.getFullYear(), view.getMonth() + 1, 1);
      let m1 = $('.cal-month.first', els.months);
      let m2 = $('.cal-month.second', els.months);
      if (!m1) {
        m1 = document.createElement('div'); m1.className = 'cal-month first';
        m2 = document.createElement('div'); m2.className = 'cal-month second';
        els.months.appendChild(m1); els.months.appendChild(m2);
      }
      renderMonth(view, m1); renderMonth(month2, m2);
    }

    function rangeValid(a, b) {
      for (let d = new Date(a); d < b; d = addDays(d, 1)) { if (BUSY.has(keyOf(d))) return false; }
      return true;
    }
    function nightsCount() { return (start && end) ? Math.round((end - start) / 86400000) : 0; }

    function updateSummary(message) {
      els.startEl.textContent = start ? fmtFull(start) : 'выберите дату';
      els.endEl.textContent = end ? fmtFull(end) : 'выберите дату';
      const nights = nightsCount();
      const fmt = els.format ? els.format.value : 'dome-night';
      els.nightsEl.textContent = nights > 0 ? nights + ' ' + (nights === 1 ? 'ночь' : (nights < 5 ? 'ночи' : 'ночей')) : '—';
      if (nights > 0 && fmt === 'dome-night') {
        const calc = stayCalc(start, end);
        els.totalEl.textContent = fmtMoney(calc.total);
        if (!message && calc.discount > 0) message = 'Вторая ночь дешевле — скидка ' + fmtMoney(calc.discount) + '.';
      } else if (nights > 0) {
        els.totalEl.textContent = 'уточним';
      } else {
        els.totalEl.textContent = fmt === 'camping' ? 'от 500 ₽' : '—';
      }
      if (els.hint) els.hint.textContent = message || '';
      updateTgFallback();
    }

    calRoot.addEventListener('click', (e) => {
      const cell = e.target.closest('.cal-day');
      if (!cell || cell.disabled || cell.classList.contains('empty')) return;
      const date = parseKey(cell.dataset.date);
      if (!start || (start && end)) { start = date; end = null; }
      else if (date <= start) { start = date; end = null; }
      else {
        if (!rangeValid(start, date)) {
          start = date; end = null;
          renderCalendar();
          updateSummary('В выбранный период есть занятые даты — выберите другие.');
          return;
        }
        end = date;
      }
      renderCalendar();
      updateSummary('');
    });

    els.prev.addEventListener('click', () => {
      const min = new Date(today.getFullYear(), today.getMonth(), 1);
      const prev = new Date(view.getFullYear(), view.getMonth() - 1, 1);
      if (prev >= min) view = prev;
      renderCalendar();
    });
    els.next.addEventListener('click', () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); renderCalendar(); });

    if (els.guestsMinus && els.guestsPlus) {
      const upd = () => { els.guestsVal.textContent = guests + ' ' + (guests === 1 ? 'гость' : (guests < 5 ? 'гостя' : 'гостей')); updateTgFallback(); };
      els.guestsMinus.addEventListener('click', () => { guests = Math.max(1, guests - 1); upd(); });
      els.guestsPlus.addEventListener('click', () => { guests = Math.min(6, guests + 1); upd(); });
      upd();
    }
    if (els.format) els.format.addEventListener('change', () => updateSummary(''));

    function buildMessage() {
      const opt = els.format && els.format.options[els.format.selectedIndex];
      const lines = ['Здравствуйте! Хочу забронировать отдых в МаВи.', ''];
      lines.push('Формат: ' + (opt ? opt.text : ''));
      lines.push('Даты: ' + (start ? fmtFull(start) : 'не выбраны') + (end ? ' — ' + fmtFull(end) : ''));
      if (start && end) lines.push('Ночей: ' + nightsCount());
      lines.push('Гостей: ' + guests);
      if (els.totalEl.textContent !== '—' && els.totalEl.textContent !== 'уточним') lines.push('Предварительная стоимость: ' + els.totalEl.textContent);
      const name = els.name && els.name.value.trim();
      if (name) lines.push('Имя: ' + name);
      const phone = els.tel && els.tel.value.trim();
      if (phone) lines.push('Телефон: ' + phone);
      return lines.join('\n');
    }

    function updateTgFallback() {
      if (els.fallback) {
        els.fallback.href = 'https://t.me/MaViVaM_bot?text=' + encodeURIComponent(buildMessage());
      }
    }

    function buildPayload() {
      const opt = els.format && els.format.options[els.format.selectedIndex];
      const totalText = els.totalEl.textContent;
      return {
        kind: 'booking',
        name: (els.name && els.name.value.trim()) || '',
        phone: (els.tel && els.tel.value.trim()) || '',
        format: els.format ? els.format.value : '',
        formatLabel: opt ? opt.text : '',
        dates: start ? fmtFull(start) + (end ? ' — ' + fmtFull(end) : '') : '',
        checkin: start ? keyOf(start) : '',
        checkout: end ? keyOf(end) : '',
        nights: nightsCount() ? String(nightsCount()) : '',
        guests: String(guests),
        total: (totalText !== '—' && totalText !== 'уточним') ? totalText : '',
        page: location.origin + location.pathname + '#booking',
        website: (els.website && els.website.value) || '',
      };
    }

    els.submit.addEventListener('click', async () => {
      if (!start || !end) {
        updateSummary('Сначала выберите дату заезда и выезда в календаре.');
        calRoot.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      const name = (els.name && els.name.value.trim()) || '';
      if (!name) {
        if (els.fallbackNote) els.fallbackNote.classList.remove('urgent');
        updateSummary('Укажите имя.');
        if (els.name) { els.name.classList.add('invalid'); els.name.focus(); }
        return;
      }
      if (els.name) els.name.classList.remove('invalid');
      const phone = (els.tel && els.tel.value.trim()) || '';
      if (!phoneValid(phone)) {
        if (els.tel) { els.tel.classList.add('invalid'); els.tel.setAttribute('aria-invalid', 'true'); els.tel.focus(); }
        updateSummary('Укажите телефон в формате +7 ___-___-__.');
        return;
      }
      if (els.tel) { els.tel.classList.remove('invalid'); els.tel.removeAttribute('aria-invalid'); }
      const originalHtml = els.submit.innerHTML;
      els.submit.disabled = true;
      els.submit.style.opacity = '.7';
      if (els.fallbackNote) els.fallbackNote.classList.remove('urgent');
      updateSummary('Отправляем заявку…');
      try {
        const res = await postSiteBooking(buildPayload());
        updateSummary('Заявка отправлена! Мы получили ваш телефон и свяжемся в течение дня.' + (res && res.id ? ' Номер заявки: ' + res.id + '.' : ''));
      } catch (err) {
        const msg = err && err.message ? err.message : 'нет связи';
        updateSummary('Не получилось отправить с сайта (' + msg + '). Откройте Телеграм с готовым текстом — ссылка ниже.');
        if (els.fallbackNote) els.fallbackNote.classList.add('urgent');
        updateTgFallback();
      } finally {
        els.submit.disabled = false;
        els.submit.style.opacity = '';
        els.submit.innerHTML = originalHtml;
      }
    });
    if (els.name) els.name.addEventListener('input', () => { els.name.classList.remove('invalid'); updateTgFallback(); });
    if (els.tel) els.tel.addEventListener('input', updateTgFallback);

    if (els.phone) {
      els.phone.addEventListener('click', () => {
        const text = buildMessage();
        if (navigator.clipboard) navigator.clipboard.writeText(text).catch(() => {});
        updateSummary('Текст заявки скопирован — его можно вставить в сообщение. Сейчас откроется звонок.');
      });
    }

    renderCalendar();
    updateSummary('');
  }

  /* ---------- Карточка «Задать вопрос» ---------- */
  const qForm = $('#questionForm');
  if (qForm) {
    const qText = $('#qText', qForm);
    const qName = $('#qName', qForm);
    const qTel = $('#qTel', qForm);
    const qWebsite = $('#qWebsite', qForm);
    const qHint = $('#qHint', qForm);
    const qStatus = $('#qStatus', qForm);
    const qFallback = $('#qTgFallback', qForm);
    const chips = $$('.ask-chip', qForm);
    attachPhoneMask(qTel);
    function questionFallbackUrl(question) {
      const lines = ['Вопрос с сайта МаВи', ''];
      const name = qName && qName.value.trim();
      const phone = qTel && qTel.value.trim();
      if (name) lines.push('Имя: ' + name);
      if (phone) lines.push('Телефон: ' + phone);
      lines.push(question || '');
      return 'https://t.me/MaViVaM_bot?text=' + encodeURIComponent(lines.join('\n'));
    }
    function updateQuestionFallback() {
      if (qFallback) qFallback.href = questionFallbackUrl((qText && qText.value.trim()) || '');
    }
    function setQuestionHint(text, fallback) {
      if (!qStatus) return;
      qStatus.textContent = text + (fallback ? ' ' : '');
      if (fallback) {
        const a = document.createElement('a');
        a.href = questionFallbackUrl((qText && qText.value.trim()) || '');
        a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'Открыть Телеграм с вопросом';
        qStatus.appendChild(a);
        qStatus.appendChild(document.createTextNode('.'));
      }
    }
    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        chips.forEach((c) => c.classList.toggle('active', c === chip));
        if (qText) { qText.value = chip.dataset.question || chip.textContent; qText.focus(); updateQuestionFallback(); }
      });
    });
    if (qText) qText.addEventListener('input', updateQuestionFallback);
    if (qName) qName.addEventListener('input', () => { qName.classList.remove('invalid'); updateQuestionFallback(); });
    if (qTel) qTel.addEventListener('input', updateQuestionFallback);
    updateQuestionFallback();
    qForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const question = (qText && qText.value.trim()) || '';
      if (!question) { setQuestionHint('Напишите вопрос, например: свободны ли даты на выходные?'); if (qText) { qText.focus(); qText.placeholder = 'Напишите вопрос, например: свободны ли даты на выходные?'; } return; }
      const name = (qName && qName.value.trim()) || '';
      if (!name) {
        if (qName) { qName.classList.add('invalid'); qName.setAttribute('aria-invalid', 'true'); qName.focus(); }
        setQuestionHint('Укажите имя.');
        return;
      }
      qName.classList.remove('invalid'); qName.removeAttribute('aria-invalid');
      const phone = (qTel && qTel.value.trim()) || '';
      if (!phoneValid(phone)) {
        if (qTel) { qTel.classList.add('invalid'); qTel.setAttribute('aria-invalid', 'true'); qTel.focus(); }
        setQuestionHint('Укажите телефон в формате +7 ___-___-__.');
        return;
      }
      qTel.classList.remove('invalid'); qTel.removeAttribute('aria-invalid');
      const submitBtn = qForm.querySelector('button[type="submit"]');
      const originalHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) { submitBtn.disabled = true; submitBtn.style.opacity = '.7'; }
      setQuestionHint('Отправляем вопрос…');
      try {
        await postSiteBooking({
          kind: 'question',
          name: name,
          phone: phone,
          question: question,
          page: location.origin + location.pathname + '#voprosy',
          website: (qWebsite && qWebsite.value) || '',
        });
        setQuestionHint('Вопрос отправлен! Мы получили ваш телефон и ответим в течение дня.');
      } catch (err) {
        const msg = err && err.message ? err.message : 'нет связи';
        setQuestionHint('Не получилось отправить с сайта (' + msg + ').', true);
      } finally {
        if (submitBtn) { submitBtn.disabled = false; submitBtn.style.opacity = ''; submitBtn.innerHTML = originalHtml; }
      }
    });
  }

  /* ---------- Год ---------- */
  $$('[data-year]').forEach((el) => { el.textContent = new Date().getFullYear(); });
})();
