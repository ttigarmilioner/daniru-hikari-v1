/* Daniru Hikari — поведение сайта. Данные берутся из data.js (window.HIKARI). */
(() => {
'use strict';
const D = window.HIKARI || {cases: [], reviews: [], formats: [], cats: []};
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const icon = (id, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} aria-hidden="true"><use href="#${id}"/></svg>`;
const stars = '<div class="stars" aria-label="Оценка 5 из 5">' + icon('i-star').repeat(5) + '</div>';

/* ── Заставка: один раз за сессию, пропускается любым действием ── */
if (root.classList.contains('intro-on')) {
  const end = () => { root.classList.remove('intro-on'); root.style.removeProperty('--intro-delay'); };
  const timer = setTimeout(end, 1900);
  const skip = () => { clearTimeout(timer); end(); };
  addEventListener('pointerdown', skip, {once: true});
  addEventListener('keydown', skip, {once: true});
  addEventListener('wheel', skip, {once: true, passive: true});
}

/* ── Появление при прокрутке ── */
const revealer = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
  for (const entry of entries) {
    if (!entry.isIntersecting) continue;
    entry.target.classList.add('is-in');
    revealer.unobserve(entry.target);
  }
}, {rootMargin: '0px 0px -7% 0px', threshold: .12}) : null;
function watch(scope = document) {
  const groups = new Map();
  for (const el of $$('[data-reveal]:not(.is-in)', scope)) {
    const n = groups.get(el.parentElement) || 0;
    groups.set(el.parentElement, n + 1);
    el.style.setProperty('--d', Math.min(n, 6) * 80);
    if (revealer) revealer.observe(el); else el.classList.add('is-in');
  }
}

/* ── Счётчики ── */
function countUp(el) {
  const target = parseFloat(el.dataset.count), decimals = (el.dataset.count.split('.')[1] || '').length;
  const format = v => v.toFixed(decimals).replace('.', ',');
  if (reduced.matches) { el.textContent = format(target); return; }
  const start = performance.now(), time = 1400;
  const tick = now => {
    const p = clamp((now - start) / time), eased = 1 - Math.pow(1 - p, 4);
    el.textContent = format(target * eased);
    if (p < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}
if ('IntersectionObserver' in window) {
  const counter = new IntersectionObserver(entries => {
    for (const entry of entries) if (entry.isIntersecting) { countUp(entry.target); counter.unobserve(entry.target); }
  }, {threshold: .6});
  $$('[data-count]').forEach(el => counter.observe(el));
}

/* ── Шапка, полоса прогресса, параллакс ── */
const header = $('.site-header'), hero = $('.hero'), steps = $('#steps');
const parallax = $$('[data-parallax]');
let lastY = scrollY, ticking = false;
function onFrame() {
  ticking = false;
  const y = scrollY, vh = innerHeight;
  header.classList.toggle('is-stuck', y > 24);
  const goingDown = y > lastY + 4, goingUp = y < lastY - 4;
  if (goingDown && y > vh && !header.contains(document.activeElement)) header.classList.add('is-hidden');
  else if (goingUp || y <= vh) header.classList.remove('is-hidden');
  lastY = y;
  root.style.setProperty('--scroll', clamp(y / Math.max(1, root.scrollHeight - vh)).toFixed(4));
  if (hero && y < hero.offsetHeight) hero.style.setProperty('--hero-p', clamp(y / hero.offsetHeight).toFixed(3));
  if (steps) {
    const box = steps.getBoundingClientRect(), line = vh * .62;
    if (box.top < vh && box.bottom > 0) {
      steps.style.setProperty('--progress', clamp((line - box.top - 28) / Math.max(1, box.height - 56)).toFixed(3));
      for (const step of steps.children) step.classList.toggle('is-on', step.getBoundingClientRect().top + 28 < line);
    }
  }
  if (!reduced.matches) for (const el of parallax) {
    const box = el.getBoundingClientRect();
    if (box.bottom < 0 || box.top > vh) continue;
    el.style.setProperty('--par', clamp((box.top + box.height / 2 - vh / 2) / vh, -1, 1).toFixed(3));
  }
}
const requestFrame = () => { if (!ticking) { ticking = true; requestAnimationFrame(onFrame); } };
addEventListener('scroll', requestFrame, {passive: true});
addEventListener('resize', requestFrame, {passive: true});
onFrame();

/* ── Активный раздел в меню ── */
const navLinks = $$('.site-nav a[href^="#"]');
if ('IntersectionObserver' in window && navLinks.length) {
  const spy = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      for (const link of navLinks) {
        if (link.hash === '#' + entry.target.id) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
    }
  }, {rootMargin: '-45% 0px -50% 0px'});
  navLinks.forEach(link => { const section = $(link.hash); if (section) spy.observe(section); });
  if (hero) new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting) navLinks.forEach(link => link.removeAttribute('aria-current'));
  }, {rootMargin: '-45% 0px -50% 0px'}).observe(hero);
}
/* Логотип ведёт в начало и не оставляет хеш в адресе */
document.addEventListener('click', e => {
  const top = e.target.closest('a[href="#top"]');
  if (!top) return;
  e.preventDefault();
  scrollTo({top: 0, behavior: reduced.matches ? 'auto' : 'smooth'});
  history.replaceState(null, '', location.pathname + location.search);
});

/* Переход между состояниями: прерванный переход — не ошибка */
function morph(change) {
  if (!document.startViewTransition || reduced.matches) return change();
  const t = document.startViewTransition(change);
  for (const p of [t.ready, t.finished, t.updateCallbackDone]) p.catch(() => {});
}

/* ── Мобильное меню ── */
const menu = $('#menu'), burger = $('.burger');
if (menu && burger) {
  burger.addEventListener('click', () => { menu.showModal(); burger.setAttribute('aria-expanded', 'true'); });
  menu.addEventListener('close', () => burger.setAttribute('aria-expanded', 'false'));
  menu.addEventListener('click', e => {
    const link = e.target.closest('a');
    if (!link && !e.target.closest('.menu-close')) return;
    menu.close();
    /* якорь на этой же странице: закрываем меню и только потом прокручиваем */
    const target = link && link.pathname === location.pathname && link.hash.length > 1 && !link.hasAttribute('data-contact') ? $(link.hash) : null;
    if (!target) return;
    e.preventDefault();
    history.pushState(null, '', link.hash);
    target.scrollIntoView();
  });
}

/* ── Первый экран: хребты, лепестки, параллакс от курсора ── */
if (hero) {
  const ridges = $('.hero-ridges'), petals = $('.hero-petals');
  let ridgeWidth = 0;
  function drawRidges() {
    const w = hero.clientWidth, h = hero.clientHeight;
    if (w === ridgeWidth && ridges.height) return;
    ridgeWidth = w;
    const ratio = Math.min(devicePixelRatio || 1, 2), ctx = ridges.getContext('2d');
    ridges.width = w * ratio; ridges.height = h * ratio; ctx.scale(ratio, ratio);
    let seed = 77; const rand = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    for (let i = 0; i < w * h / 34; i++) { ctx.fillStyle = rand() > .55 ? 'rgba(232,218,196,.045)' : 'rgba(0,0,0,.1)'; ctx.fillRect(rand() * w, rand() * h, 1, 1); }
    for (let layer = 0; layer < 3; layer++) {
      const base = h * (.88 + layer * .045), peak = w * (.26 - layer * .1), breadth = w * (.14 + layer * .1);
      const ridge = x => base - h * (.12 - layer * .017) * Math.exp(-Math.pow(Math.abs(x - peak) / breadth, 1.25) * 2.4) + h * .011 * Math.sin(x / w * 39 + layer) + h * .006 * Math.sin(x / w * 105);
      ctx.beginPath(); ctx.moveTo(0, h);
      for (let x = 0; x <= w; x += 2) ctx.lineTo(x, ridge(x) + rand() * 1.6);
      ctx.lineTo(w, h); ctx.closePath();
      ctx.fillStyle = ['rgba(20,17,16,.55)', 'rgba(20,17,16,.7)', 'rgba(20,17,16,.9)'][layer]; ctx.fill();
      ctx.beginPath();
      for (let x = 0; x <= w; x += 2) { const y = ridge(x) + rand() * 1.6; if (x) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
      ctx.strokeStyle = ['rgba(167,148,112,.6)', 'rgba(129,115,91,.5)', 'rgba(112,98,74,.5)'][layer]; ctx.lineWidth = .9; ctx.stroke();
      ctx.strokeStyle = 'rgba(163,141,100,.2)';
      for (let i = 0; i < Math.round(w * .3); i++) { const x = rand() * w, y = ridge(x) + rand() * h * .03; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (x < peak ? 1 : -1) * rand() * 12, y + rand() * 6); ctx.stroke(); }
    }
  }
  drawRidges();
  let resizeTimer; addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawRidges, 180); }, {passive: true});

  /* лепестки сакуры */
  let petalsOn = false, petalFrame = 0, flock = [], pw = 0, ph = 0;
  const pctx = petals.getContext('2d');
  function seedPetals() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    pw = hero.clientWidth; ph = hero.clientHeight;
    petals.width = pw * ratio; petals.height = ph * ratio; pctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const count = pw > 900 ? 18 : 9;
    flock = Array.from({length: count}, () => ({x: Math.random() * pw, y: Math.random() * ph, s: 5 + Math.random() * 7, vx: -.25 - Math.random() * .5, vy: .35 + Math.random() * .6, r: Math.random() * 6.28, vr: (Math.random() - .5) * .03, sway: Math.random() * 6.28, a: .35 + Math.random() * .45}));
  }
  function drawPetals() {
    petalFrame = 0;
    if (!petalsOn) return;
    pctx.clearRect(0, 0, pw, ph);
    for (const p of flock) {
      p.sway += .014; p.x += p.vx + Math.sin(p.sway) * .5; p.y += p.vy; p.r += p.vr;
      if (p.y > ph + 20 || p.x < -20) { p.y = -20; p.x = Math.random() * pw * 1.2; }
      pctx.save(); pctx.translate(p.x, p.y); pctx.rotate(p.r); pctx.scale(1, .55 + .4 * Math.sin(p.sway * 1.7));
      pctx.beginPath(); pctx.moveTo(0, -p.s); pctx.bezierCurveTo(p.s * .9, -p.s * .5, p.s * .7, p.s * .8, 0, p.s); pctx.bezierCurveTo(-p.s * .7, p.s * .8, -p.s * .9, -p.s * .5, 0, -p.s);
      pctx.fillStyle = `rgba(236,150,128,${p.a})`; pctx.fill(); pctx.restore();
    }
    petalFrame = requestAnimationFrame(drawPetals);
  }
  function setPetals(on) {
    on = on && !reduced.matches && !document.hidden;
    hero.classList.toggle('is-idle', !on);
    if (on === petalsOn) return;
    petalsOn = on;
    if (on) { if (pw !== hero.clientWidth) seedPetals(); if (!petalFrame) petalFrame = requestAnimationFrame(drawPetals); }
  }
  let heroVisible = true;
  if ('IntersectionObserver' in window) new IntersectionObserver(([entry]) => { heroVisible = entry.isIntersecting; setPetals(heroVisible); }).observe(hero);
  else setPetals(true);
  document.addEventListener('visibilitychange', () => setPetals(heroVisible));
  reduced.addEventListener('change', () => setPetals(heroVisible));

  /* мягкий параллакс от курсора */
  if (finePointer.matches) {
    let tx = 0, ty = 0, cx = 0, cy = 0, moving = 0;
    const ease = () => {
      cx += (tx - cx) * .08; cy += (ty - cy) * .08;
      hero.style.setProperty('--px', cx.toFixed(3)); hero.style.setProperty('--py', cy.toFixed(3));
      moving = Math.abs(tx - cx) + Math.abs(ty - cy) > .002 ? requestAnimationFrame(ease) : 0;
    };
    hero.addEventListener('pointermove', e => {
      if (reduced.matches) return;
      tx = e.clientX / innerWidth * 2 - 1; ty = e.clientY / innerHeight * 2 - 1;
      if (!moving) moving = requestAnimationFrame(ease);
    });
  }
}

/* ── Работы ── */
const grid = $('#works-grid'), filters = $('#filters');
let cat = 'all';
const caseByKey = key => D.cases.find(c => c.key === key);
const reviewOf = c => c.review && D.reviews.find(r => r[0] === c.review);
/* в однофайловой выгрузке (export-site.mjs) картинки подменяются встроенными */
const file = path => window.HIKARI_FILES?.[path] || path;
const shots = c => c.cover ? {full: file(c.cover), small: file(c.coverSmall)} : {full: file(`assets/cases/${c.key}.webp`), small: file(`assets/cases/${c.key}-640.webp`)};
const phoneShot = c => file(`assets/cases/${c.key}-m.webp`);
function firstSentence(text) { const cut = text.split(/(?<=[.!?…])\s/)[0]; return cut.length > 120 ? cut.slice(0, 117).trimEnd() + '…' : cut; }
function workHTML(c) {
  const img = shots(c), review = reviewOf(c);
  const picture = c.cover
    ? `<span class="work-cover"><img src="${img.small}" srcset="${img.small} 800w, ${img.full} 1536w" sizes="(max-width: 767px) 92vw, 50vw" width="1536" height="1024" loading="lazy" decoding="async" alt=""></span>`
    : `<span class="browser"><span class="browser-bar"><i></i><i></i><i></i><span>${esc(c.host)}</span></span><span class="browser-view"><img src="${img.small}" srcset="${img.small} 640w, ${img.full} 1280w" sizes="(max-width: 767px) 86vw, 46vw" width="1280" height="${c.shotHeight || 2600}" loading="lazy" decoding="async" alt=""></span></span><span class="phone"><img src="${phoneShot(c)}" width="360" height="779" loading="lazy" decoding="async" alt=""></span>`;
  return `<article class="work" data-key="${c.key}" data-cat="${c.cat}" data-reveal style="--tone:${c.tone};view-transition-name:work-${c.key}">
    <button class="work-shot" type="button" data-open="${c.key}" aria-label="Открыть кейс «${esc(c.title)}»">${picture}<span class="work-zoom">${icon('i-eye')}Смотреть кейс</span></button>
    <div class="work-body">
      <p class="work-meta"><b>${esc(c.type)}</b><span>${esc(c.year)}</span></p>
      <h3><button type="button" data-open="${c.key}">${esc(c.title)}</button></h3>
      <p>${esc(c.summary)}</p>
      ${review ? `<p class="work-quote">${esc(firstSentence(review[3]))}</p>` : ''}
      <ul class="tags">${c.stack.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
      <div class="work-actions"><button class="link" type="button" data-open="${c.key}">Смотреть кейс${icon('i-arrow')}</button>${c.url ? `<a class="link" href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.host)}${icon('i-out')}</a>` : ''}</div>
    </div></article>`;
}
function layoutWorks() {
  let first = true;
  for (const el of $$('.work', grid)) {
    const on = cat === 'all' || el.dataset.cat === cat;
    el.classList.toggle('is-out', !on);
    el.classList.toggle('work--wide', on && first);
    if (on) { first = false; el.classList.add('is-in'); }
  }
  for (const chip of $$('.chip', filters)) chip.setAttribute('aria-pressed', String(chip.dataset.cat === cat));
}
if (grid) {
  grid.innerHTML = D.cases.map(workHTML).join('');
  filters.innerHTML = D.cats.map(([key, name]) => {
    const count = key === 'all' ? D.cases.length : D.cases.filter(c => c.cat === key).length;
    return count ? `<button class="chip" type="button" data-cat="${key}" aria-pressed="${key === cat}">${esc(name)}<sup>${count}</sup></button>` : '';
  }).join('');
  let first = true;
  for (const el of $$('.work', grid)) { el.classList.toggle('work--wide', first); first = false; }
  filters.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip || chip.dataset.cat === cat) return;
    cat = chip.dataset.cat;
    morph(layoutWorks);
  });
  /* время «прокрутки» скриншота при наведении зависит от его высоты */
  for (const img of $$('.browser-view img', grid)) {
    const set = () => img.closest('.work').style.setProperty('--scroll-time', clamp(img.naturalHeight / img.naturalWidth * 3, 2, 7).toFixed(1));
    if (img.complete && img.naturalWidth) set(); else img.addEventListener('load', set, {once: true});
  }
}

/* ── Разворот кейса ── */
const dlg = $('#case');
let current = null;
const listed = () => D.cases.filter(c => cat === 'all' || c.cat === cat);
function renderCase(c) {
  const media = $('#case-media'), img = shots(c), review = reviewOf(c);
  media.className = 'case-media';
  media.style.setProperty('--tone', c.tone);
  media.innerHTML = c.cover
    ? `<div class="browser"><div class="case-scroll" tabindex="0" aria-label="Изображения концепта"><img src="${img.full}" width="1536" height="1024" alt="${esc(c.title)}: макет на ноутбуке и телефоне">${c.gallery ? `<div class="case-gallery">${c.gallery.map(src => `<img src="${file(src)}" loading="lazy" alt="">`).join('')}</div>` : ''}</div></div>`
    : `<div class="browser"><div class="browser-bar"><i></i><i></i><i></i><span>${esc(c.host)}</span></div><div class="case-scroll" tabindex="0" aria-label="Скриншот сайта ${esc(c.title)}, прокручивается"><img src="${img.full}" width="1280" height="${c.shotHeight || 2600}" alt="Главная страница сайта ${esc(c.title)}"></div></div><div class="phone"><img src="${phoneShot(c)}" width="360" height="779" alt="${esc(c.title)} на телефоне"></div><span class="case-hint">${icon('i-arrow')}Прокрутите экран сайта</span>`;
  const scroller = $('.case-scroll', media);
  scroller.addEventListener('scroll', () => media.classList.toggle('is-scrolled', scroller.scrollTop > 24), {passive: true});
  $('#case-body').innerHTML = `
    <p class="work-meta"><b>${esc(c.type)}</b><span>${esc(c.year)}</span></p>
    <h2 id="case-title">${esc(c.title)}</h2>
    <p class="lead">${esc(c.summary)}</p>
    <dl class="case-facts"><div><dt>Задача</dt><dd>${esc(c.task)}</dd></div><div><dt>Решение</dt><dd>${esc(c.did)}</dd></div><div><dt>Итог</dt><dd>${esc(c.result)}</dd></div></dl>
    <ul class="tags">${c.stack.map(t => `<li>${esc(t)}</li>`).join('')}</ul>
    ${review ? `<div class="case-review">${stars}<blockquote>${esc(review[3])}</blockquote><footer><b>${esc(review[0])}</b><span>${esc(review[1])} · отзыв на Профи.ру</span></footer></div>` : ''}`;
  $('#case-foot').innerHTML = `${c.url ? `<a class="btn btn--ghost" href="${esc(c.url)}" target="_blank" rel="noopener">Открыть сайт${icon('i-out')}</a>` : ''}<button class="btn btn--primary" type="button" data-contact data-kind="${esc(c.kind || '')}" data-ref="${esc(c.title)}">Обсудить похожий сайт</button>`;
  const list = listed(), index = list.indexOf(c);
  $('#case-count').textContent = index > -1 ? `${index + 1} / ${list.length}` : '';
  $('#case-body').scrollTop = 0;
}
function openCase(key) {
  const c = caseByKey(key);
  if (!c || !dlg) return;
  if (cat !== 'all' && c.cat !== cat) { cat = 'all'; layoutWorks(); }
  current = c;
  renderCase(c);
  if (!dlg.open) dlg.showModal();
  if (location.hash !== '#work=' + key) history.replaceState(null, '', '#work=' + key);
}
function closeCase() {
  if (!dlg.open || dlg.classList.contains('is-closing')) return;
  dlg.classList.add('is-closing');
  setTimeout(() => { dlg.classList.remove('is-closing'); dlg.close(); }, reduced.matches ? 0 : 210);
}
function stepCase(dir) {
  const list = listed(), index = list.indexOf(current);
  if (index < 0) return;
  const next = list[(index + dir + list.length) % list.length];
  const swap = () => { current = next; renderCase(next); history.replaceState(null, '', '#work=' + next.key); };
  morph(swap);
}
if (dlg) {
  dlg.addEventListener('cancel', e => { e.preventDefault(); closeCase(); });
  dlg.addEventListener('close', () => { if (location.hash.startsWith('#work=')) history.replaceState(null, '', location.pathname + location.search); });
  dlg.addEventListener('click', e => {
    if (e.target === dlg || e.target.closest('.case-close')) closeCase();
    const step = e.target.closest('[data-case-step]');
    if (step) stepCase(+step.dataset.caseStep);
  });
  dlg.addEventListener('keydown', e => {
    if (e.target.closest('.case-scroll')) return;
    if (e.key === 'ArrowRight') stepCase(1);
    if (e.key === 'ArrowLeft') stepCase(-1);
  });
  document.addEventListener('click', e => { const opener = e.target.closest('[data-open]'); if (opener) openCase(opener.dataset.open); });
  const fromHash = () => { const m = /^#work=([\w-]+)$/.exec(location.hash); if (m) openCase(m[1]); };
  addEventListener('hashchange', fromHash);
  fromHash();
}

/* ── Отзывы ── */
const notes = $('#notes'), notesMore = $('#notes-more'), FIRST = 6;
if (notes) {
  notes.innerHTML = D.reviews.map(([name, date, service, text, cost, reply], i) => {
    const linked = D.cases.find(c => c.review === name);
    const extra = (cost ? `<span>Стоимость работ: ${esc(cost)}</span>` : '') + (linked ? `<button type="button" data-open="${linked.key}">Кейс: ${esc(linked.title)}${icon('i-arrow')}</button>` : '');
    return `<article class="note${i === 0 ? ' note--lead' : ''}" data-reveal${i >= FIRST ? ' hidden' : ''}>${stars}
      <p class="note-text">${esc(text)}</p>
      ${reply ? `<div class="note-reply"><b>Ответ Даниру</b>${esc(reply)}</div>` : ''}
      ${extra ? `<div class="note-extra">${extra}</div>` : ''}
      <footer><span class="note-avatar" aria-hidden="true">${esc(name[0].toUpperCase())}</span><span class="note-name">${esc(name)}</span><span class="note-meta">${esc(date)} · ${esc(service)}</span></footer></article>`;
  }).join('');
  const total = D.reviews.length;
  if (total <= FIRST) notesMore.hidden = true;
  notesMore.textContent = `Показать все ${total} отзыв${total % 10 === 1 && total % 100 !== 11 ? '' : total % 10 > 1 && total % 10 < 5 && (total % 100 < 10 || total % 100 > 20) ? 'а' : 'ов'}`;
  const label = notesMore.textContent;
  notesMore.addEventListener('click', () => {
    const open = notesMore.getAttribute('aria-expanded') !== 'true';
    $$('.note', notes).forEach((note, i) => { if (i >= FIRST) note.hidden = !open; });
    notesMore.setAttribute('aria-expanded', String(open));
    notesMore.textContent = open ? 'Свернуть' : label;
    if (open) watch(notes); else $('#reviews').scrollIntoView();
  });
}

/* ── Форматы ── */
const tabs = $('#format-tabs');
if (tabs && D.formats.length) {
  const pics = $('#format-pics'), panel = $('#format-panel'), caption = $('#format-caption'), count = $('#format-count');
  tabs.innerHTML = D.formats.map((f, i) => `<button class="chip" type="button" role="tab" id="format-tab-${f.key}" aria-controls="format" aria-selected="${!i}" tabindex="${i ? -1 : 0}">${esc(f.name)}</button>`).join('');
  pics.innerHTML = D.formats.map((f, i) => `<img src="${file(`assets/${f.img}-625.webp`)}" width="625" height="625" loading="lazy" decoding="async" alt=""${i ? '' : ' class="is-on"'}>`).join('');
  const buttons = $$('[role="tab"]', tabs), images = $$('img', pics);
  function select(index, focus) {
    const f = D.formats[index];
    buttons.forEach((b, i) => { b.setAttribute('aria-selected', String(i === index)); b.tabIndex = i === index ? 0 : -1; });
    images.forEach((img, i) => img.classList.toggle('is-on', i === index));
    caption.textContent = f.caption;
    count.textContent = String(index + 1).padStart(2, '0') + ' / ' + String(D.formats.length).padStart(2, '0');
    $('#format').setAttribute('aria-labelledby', 'format-tab-' + f.key);
    panel.classList.remove('is-swap');
    panel.innerHTML = `<h3 style="--i:0">${f.title}</h3><p class="lead" style="--i:1">${esc(f.text)}</p>
      <ul class="checks" style="--i:2">${f.items.map(item => `<li>${icon('i-check')}<span>${esc(item)}</span></li>`).join('')}</ul>
      <div class="format-actions" style="--i:3"><button class="btn btn--primary" type="button" data-contact data-kind="${esc(f.kind)}">${esc(f.cta)}${icon('i-arrow', 'arrow')}</button><a class="link" href="prices.html">Цены и сроки${icon('i-arrow')}</a></div>`;
    void panel.offsetWidth; panel.classList.add('is-swap');
    if (focus) buttons[index].focus();
  }
  tabs.addEventListener('click', e => { const b = e.target.closest('[role="tab"]'); if (b) select(buttons.indexOf(b)); });
  tabs.addEventListener('keydown', e => {
    const i = buttons.indexOf(document.activeElement);
    if (i < 0) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') { e.preventDefault(); select((i + 1) % buttons.length, true); }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') { e.preventDefault(); select((i - 1 + buttons.length) % buttons.length, true); }
  });
  select(0);
  panel.classList.remove('is-swap');
}

/* ── Форма заявки ── */
const form = $('#brief');
if (form) {
  const done = $('#brief-done'), ref = $('#brief-ref'), status = $('#done-status');
  const fields = {task: $('#brief-task'), reply: $('#brief-reply')};
  const rules = {
    task: v => v.trim().length < 5 ? 'Опишите в двух словах, какой сайт нужен.' : '',
    reply: v => v.trim().length < 3 ? 'Укажите Telegram, телефон или email для ответа.' : ''
  };
  const DRAFT = 'hikari-brief';
  let reference = '';
  const setReference = title => { reference = title || ''; ref.hidden = !reference; $('b', ref).textContent = reference ? '«' + reference + '»' : ''; };
  $('button', ref).addEventListener('click', () => setReference(''));
  function validate(name) {
    const field = fields[name], message = rules[name](field.value);
    field.setAttribute('aria-invalid', String(!!message));
    $('#' + field.id + '-error').textContent = message;
    return !message;
  }
  for (const name in fields) {
    fields[name].addEventListener('blur', () => { if (fields[name].value) validate(name); });
    fields[name].addEventListener('input', () => { if (fields[name].getAttribute('aria-invalid') === 'true') validate(name); saveDraft(); });
  }
  const saveDraft = () => { try { sessionStorage.setItem(DRAFT, JSON.stringify({task: fields.task.value, reply: fields.reply.value, kind: form.elements.kind.value})); } catch {} };
  form.addEventListener('change', saveDraft);
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT) || 'null');
    if (draft) { fields.task.value = draft.task || ''; fields.reply.value = draft.reply || ''; if (draft.kind) form.elements.kind.value = draft.kind; }
  } catch {}

  const message = () => ['Здравствуйте! Хочу обсудить сайт.', 'Формат: ' + form.elements.kind.value, reference && 'Ориентир из портфолио: «' + reference + '»', 'Задача: ' + fields.task.value.trim(), 'Контакт для ответа: ' + fields.reply.value.trim()].filter(Boolean).join('\n');
  async function deliver() {
    if (!/^https?:$/.test(location.protocol)) return false;
    /* на статическом хостинге принимать заявки некому: сразу показываем путь через Telegram */
    if (location.hostname.endsWith('.github.io')) return false;
    try {
      const response = await fetch('/api/requests', {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: AbortSignal.timeout(7000),
        body: JSON.stringify({id: crypto.randomUUID(), kind: form.elements.kind.value, task: fields.task.value.trim(), reply: fields.reply.value.trim(), reference})});
      return response.status === 201;
    } catch { return false; }
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const bad = Object.keys(fields).filter(name => !validate(name));
    if (bad.length) { fields[bad[0]].focus(); return; }
    const button = $('[type="submit"]', form), text = message();
    button.disabled = true;
    const delivered = await deliver();
    button.disabled = false;
    status.textContent = '';
    $('#done-title').textContent = delivered ? 'Заявка принята' : 'Остался один шаг';
    $('#done-text').textContent = delivered
      ? 'Спасибо за рассказ о проекте. Отвечу на указанный контакт: ' + fields.reply.value.trim() + '.'
      : 'Текст заявки готов. Откройте Telegram — сообщение уже будет в поле ввода, останется нажать «Отправить».';
    $('#done-message').textContent = text; $('#done-message').hidden = delivered;
    $('#done-tg').href = D.telegram + '?text=' + encodeURIComponent(text); $('#done-tg').hidden = delivered;
    $('#done-copy').hidden = delivered;
    form.hidden = true; done.hidden = false; done.focus({preventScroll: true});
    if (delivered) { try { sessionStorage.removeItem(DRAFT); } catch {} form.reset(); setReference(''); }
  });
  $('#done-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#done-message').textContent); status.textContent = 'Текст заявки скопирован.'; }
    catch { const range = document.createRange(); range.selectNodeContents($('#done-message')); getSelection().removeAllRanges(); getSelection().addRange(range); status.textContent = 'Текст выделен — скопируйте его.'; }
  });
  $('#done-new').addEventListener('click', () => { done.hidden = true; form.hidden = false; fields.task.focus(); });

  /* любая кнопка «Обсудить…» ведёт к форме и подставляет формат и ориентир */
  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-contact]');
    if (!trigger) return;
    e.preventDefault();
    if (dlg?.open) dlg.close();
    if (menu?.open) menu.close();
    if (trigger.dataset.kind) { const radio = $$('input[name="kind"]', form).find(r => r.value === trigger.dataset.kind); if (radio) radio.checked = true; }
    if (trigger.dataset.ref) setReference(trigger.dataset.ref);
    done.hidden = true; form.hidden = false;
    $('#contact').scrollIntoView({behavior: reduced.matches ? 'auto' : 'smooth'});
    setTimeout(() => fields.task.focus({preventScroll: true}), reduced.matches ? 0 : 700);
  });
}

watch();
/* Со страницы цен выбранный формат попадает в черновик заявки на главной */
if (!form) document.addEventListener('click', e => {
  const link = e.target.closest('a[data-kind]');
  if (!link) return;
  try {
    const draft = JSON.parse(sessionStorage.getItem('hikari-brief') || '{}');
    draft.kind = link.dataset.kind;
    sessionStorage.setItem('hikari-brief', JSON.stringify(draft));
  } catch {}
});
})();
