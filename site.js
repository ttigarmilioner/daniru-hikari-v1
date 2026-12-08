/* Daniru Hikari — поведение сайта. Разметка всех страниц уже собрана (build-pages.mjs),
   здесь только движение и формы: заставка, появление, лента шагов, форматы, фильтр кейсов, заявка. */
(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const root = document.documentElement;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const phase = (v, a, b) => clamp((v - a) / (b - a));
const DRAFT = 'hikari-brief';
const readDraft = () => { try { return JSON.parse(sessionStorage.getItem(DRAFT) || '{}') || {}; } catch { return {}; } };
const writeDraft = patch => { try { sessionStorage.setItem(DRAFT, JSON.stringify({...readDraft(), ...patch})); } catch {} };

/* Старые ссылки вида #work=kardan ведут на страницу кейса */
const legacy = /^#work=([\w-]+)$/.exec(location.hash);
if (legacy && $('#works')) { location.replace('works/' + legacy[1] + '.html'); return; }

/* ── Заставка: тушь растекается по бумаге, потом расходится и открывает сайт ── */
const cover = $('#overture');
function washRenderer(picture) {
  const canvas = $('.wash-surface', cover), context = canvas.getContext('2d');
  if (!context) return null;
  const mask = document.createElement('canvas'), paint = mask.getContext('2d');
  const paper = document.createElement('canvas'); paper.width = paper.height = 48;
  paper.getContext('2d').drawImage(picture, 0, 0, 36, 36, 0, 0, 48, 48);
  const grain = context.createPattern(paper, 'repeat');
  let spread, openings, pixels, drawWidth, drawHeight, screenWidth, screenHeight;
  function prepare() {
    screenWidth = cover.clientWidth; screenHeight = cover.clientHeight;
    const scale = Math.min(1.25, 1500 / Math.max(screenWidth, screenHeight));
    canvas.width = Math.max(1, Math.round(screenWidth * scale));
    canvas.height = Math.max(1, Math.round(screenHeight * scale));
    mask.width = Math.max(2, Math.round(canvas.width * .34)); mask.height = Math.max(2, Math.round(canvas.height * .34));
    drawWidth = Math.max(canvas.width, Math.min(canvas.height * picture.naturalWidth / picture.naturalHeight, canvas.width * 1.18));
    drawHeight = Math.max(canvas.height, drawWidth * picture.naturalHeight / picture.naturalWidth);
    pixels = paint.createImageData(mask.width, mask.height);
    spread = new Float32Array(mask.width * mask.height); openings = new Float32Array(spread.length);
    /* каждая капля смачивает волокна бумаги в своё время */
    const drops = [[.19, .35, 0], [.47, .49, .12], [.77, .84, .14], [.79, .18, .19], [.08, .7, .22], [.89, .56, .24]];
    const aspect = Math.min(1.6, Math.max(.75, canvas.width / canvas.height));
    let lastSpread = 0, lastOpening = 0;
    for (let y = 0; y < mask.height; y++) for (let x = 0; x < mask.width; x++) {
      const u = x / (mask.width - 1), v = y / (mask.height - 1), i = y * mask.width + x;
      const ripple = .026 * Math.sin(u * 23 + Math.sin(v * 15) * 2.3) + .019 * Math.cos(v * 32 + u * 19)
        + .009 * Math.sin(u * 83 - v * 69) + .004 * Math.cos(v * 201 + u * 178);
      let arrival = 2;
      for (const [cx, cy, delay] of drops) arrival = Math.min(arrival, delay + Math.hypot((u - cx) * aspect, v - cy));
      spread[i] = Math.max(.012, arrival + ripple);
      openings[i] = Math.max(.015, Math.min(Math.hypot((u - .49) * aspect, v - .51),
        .13 + Math.hypot((u - .35) * aspect, v - .67), .19 + Math.hypot((u - .68) * aspect, v - .35)) + ripple * 1.65);
      lastSpread = Math.max(lastSpread, spread[i]); lastOpening = Math.max(lastOpening, openings[i]);
    }
    for (let i = 0; i < spread.length; i++) { spread[i] /= lastSpread; openings[i] /= lastOpening; }
  }
  return function draw(progress, revealing) {
    if (screenWidth !== cover.clientWidth || screenHeight !== cover.clientHeight) prepare();
    const w = canvas.width, h = canvas.height;
    context.clearRect(0, 0, w, h);
    context.drawImage(picture, (w - drawWidth) / 2, (h - drawHeight) / 2, drawWidth, drawHeight);
    const field = revealing ? openings : spread;
    for (let i = 0; i < field.length; i++) pixels.data[4 * i + 3] = 255 * clamp((progress * 1.045 - field[i]) / .041);
    paint.putImageData(pixels, 0, 0);
    context.globalCompositeOperation = revealing ? 'destination-out' : 'destination-in';
    context.drawImage(mask, 0, 0, w, h);
    if (!revealing) { context.globalCompositeOperation = 'destination-over'; context.fillStyle = grain; context.fillRect(0, 0, w, h); }
    context.globalCompositeOperation = 'source-over';
  };
}
async function playOverture() {
  if (!cover || !cover.open) return;
  cover.addEventListener('close', () => root.classList.remove('intro-on'), {once: true});
  const source = $('.wash-source', cover), mark = $('.overture-mark', cover), skip = $('.overture-skip', cover);
  let ready = false;
  const heroAssets = $$('.overture-mark img, .brand img, .hero-guide img, .hero-sheet img');
  Promise.allSettled([...heroAssets.map(img => img.decode()), document.fonts && document.fonts.ready]).then(() => { ready = true; });
  setTimeout(() => { ready = true; }, 3500); /* медленная сеть не держит заставку дольше */
  try { await source.decode(); } catch { cover.close(); return; }
  if (!cover.open) return;
  const draw = washRenderer(source);
  if (!draw) { cover.close(); return; }
  const compact = matchMedia('(max-width: 740px)').matches;
  const inkDuration = compact ? 490 : 940, releaseDuration = compact ? 360 : 740;
  const start = performance.now(); let exitStart = null, frame = 0, wasHeld = false;
  function tick(now) {
    if (!cover.open) return;
    if (reduced.matches) { cover.close(); return; }
    const age = now - start;
    if (exitStart === null && ready && age >= (compact ? 570 : 1200)) exitStart = now;
    const release = exitStart === null ? 0 : clamp((now - exitStart) / releaseDuration);
    const uptake = clamp(age / inkDuration);
    if (!wasHeld || release > 0) draw(release > 0 ? phase(release, 0, 1) : 1 - (1 - uptake) ** 1.65, release > 0);
    wasHeld = uptake === 1;
    mark.style.opacity = phase(age, compact ? 140 : 320, compact ? 390 : 690) * (1 - phase(release, 0, .3));
    skip.style.opacity = 1 - phase(release, .2, .76);
    cover.classList.add('painting');
    if (release === 1) { cover.close(); return; }
    frame = requestAnimationFrame(tick);
  }
  cover.addEventListener('close', () => cancelAnimationFrame(frame), {once: true});
  tick(start);
}
playOverture();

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
  const target = parseFloat(el.dataset.count), decimals = (el.dataset.count.split('.')[1] || '').length, suffix = el.dataset.suffix || '';
  const format = v => v.toFixed(decimals).replace('.', ',') + suffix;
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

/* ── Лента шагов: на широком экране закреплена, страница едет вниз — шаги вбок ── */
const proc = $('#process'), rail = $('#rail');
const pinQuery = matchMedia('(min-width: 1024px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)');
let railDist = 0;
function measureRail() {
  if (!proc) return;
  const on = pinQuery.matches;
  proc.classList.toggle('is-pinned', on);
  if (!on) { rail.style.removeProperty('--rail-x'); return; }
  const last = rail.lastElementChild, pad = parseFloat(getComputedStyle(rail).paddingRight) || 0;
  railDist = Math.max(0, Math.round(last.offsetLeft + last.offsetWidth + pad - root.clientWidth));
  proc.style.setProperty('--rail-dist', railDist);
}
function moveRail(vh) {
  if (!proc || !proc.classList.contains('is-pinned')) return;
  const box = proc.getBoundingClientRect(), travel = proc.offsetHeight - vh, hold = Math.max(0, travel - railDist) / 2;
  const p = railDist ? clamp((-box.top - hold) / railDist) : 0;
  rail.style.setProperty('--rail-x', (p * railDist).toFixed(1));
  proc.style.setProperty('--rail-p', p.toFixed(4));
}
if (proc) {
  measureRail();
  pinQuery.addEventListener('change', measureRail);
  let railTimer; addEventListener('resize', () => { clearTimeout(railTimer); railTimer = setTimeout(measureRail, 150); }, {passive: true});
  if (document.fonts) document.fonts.ready.then(measureRail);
  if ('IntersectionObserver' in window) {
    const stepper = new IntersectionObserver(entries => {
      for (const entry of entries) if (entry.isIntersecting) { entry.target.classList.add('is-on'); stepper.unobserve(entry.target); }
    }, {threshold: .55});
    $$('.pstep', rail).forEach(step => stepper.observe(step));
  } else $$('.pstep', rail).forEach(step => step.classList.add('is-on'));
}

/* ── Шапка, полоса прогресса, параллакс ── */
const header = $('.site-header'), hero = $('.hero');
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
  moveRail(vh);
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

/* ── Активный раздел в меню (главная) ── */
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

/* ── Скриншоты сайтов «прокручиваются» при наведении: время зависит от высоты ── */
for (const img of $$('.browser-view img')) {
  const set = () => img.closest('.show, .card')?.style.setProperty('--scroll-time', clamp(img.naturalHeight / img.naturalWidth * 3, 2, 7).toFixed(1));
  if (img.complete && img.naturalWidth) set(); else img.addEventListener('load', set, {once: true});
}

/* ── Форматы: одна полоса раскрыта; на узком экране — аккордеон ── */
const fmts = $('#fmts');
if (fmts) {
  const items = $$('.fmt', fmts), narrow = matchMedia('(max-width: 1180px)');
  const buttonOf = item => $('.fmt-head button', item);
  function setOpen(item, open) {
    item.classList.toggle('is-open', open);
    buttonOf(item).setAttribute('aria-expanded', String(open));
  }
  fmts.addEventListener('click', e => {
    const button = e.target.closest('.fmt-head button');
    if (!button) return;
    const item = button.closest('.fmt'), wasOpen = item.classList.contains('is-open');
    if (wasOpen && !narrow.matches) return;
    items.forEach(other => setOpen(other, other === item && !wasOpen));
    if (narrow.matches && !wasOpen) setTimeout(() => {
      const top = item.getBoundingClientRect().top;
      if (top < 70) scrollBy({top: top - 80, behavior: reduced.matches ? 'auto' : 'smooth'});
    }, 30);
  });
  fmts.addEventListener('keydown', e => {
    const index = items.findIndex(item => buttonOf(item) === document.activeElement);
    if (index < 0 || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length;
    buttonOf(items[next]).focus();
    if (!narrow.matches) items.forEach(other => setOpen(other, other === items[next]));
  });
  /* после перехода на широкий экран всегда что-то раскрыто */
  narrow.addEventListener('change', () => { if (!narrow.matches && !items.some(i => i.classList.contains('is-open'))) setOpen(items[0], true); });
}

/* ── Страница кейсов: фильтр по типу ── */
const cards = $('#cards'), filters = $('#filters');
if (cards && filters) {
  let cat = 'all';
  function layout() {
    let n = 0;
    for (const card of $$('.card', cards)) {
      const on = cat === 'all' || card.dataset.cat === cat;
      card.classList.toggle('is-out', !on);
      card.classList.remove('is-enter');
      if (!on) continue;
      card.dataset.pos = n % 4;
      card.style.setProperty('--n', n);
      card.classList.add('is-in');
      void card.offsetWidth; card.classList.add('is-enter');
      n++;
    }
    for (const chip of $$('.chip', filters)) chip.setAttribute('aria-pressed', String(chip.dataset.cat === cat));
  }
  filters.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip || chip.dataset.cat === cat) return;
    cat = chip.dataset.cat;
    layout();
    history.replaceState(null, '', cat === 'all' ? location.pathname : '#' + cat);
  });
  const start = location.hash.slice(1);
  if (start && $(`.chip[data-cat="${CSS.escape(start)}"]`, filters)) { cat = start; layout(); }
}

/* ── Форма заявки ── */
const form = $('#brief');
/* 10 цифр номера без кода страны: «+7», «7» или «8» в начале — это код */
function phoneDigits(v) {
  v = v.trim();
  const d = v.replace(/\D/g, '');
  return (v.startsWith('+7') || /^[78]/.test(d) && (v.startsWith('8') || v.startsWith('7') || d.length > 10) ? d.slice(1) : d).slice(0, 10);
}
function formatPhone(v, final = false) {
  const d = phoneDigits(v);
  if (!d) return !final && /\d/.test(v) ? '+7 (' : '';
  let out = '+7 (' + d.slice(0, 3);
  if (d.length >= 3) out += ') ' + d.slice(3, 6);
  if (d.length >= 6) out += '-' + d.slice(6, 8);
  if (d.length >= 8) out += '-' + d.slice(8, 10);
  return out;
}
const tgName = v => v.trim().replace(/^(https?:\/\/)?(t\.me|telegram\.me)\//i, '').replace(/^@/, '');
if (form) {
  const done = $('#brief-done'), ref = $('#brief-ref'), status = $('#done-status');
  const name = $('#brief-name'), phone = $('#brief-phone'), tg = $('#brief-tg'), task = $('#brief-task');
  const telegram = form.dataset.telegram;
  let reference = '';
  const kind = () => form.elements.kind.value;
  const setReference = title => { reference = title || ''; ref.hidden = !reference; $('b', ref).textContent = reference ? '«' + reference + '»' : ''; };
  $('button', ref).addEventListener('click', () => { setReference(''); writeDraft({ref: ''}); });

  function checkName() {
    const message = name.value.trim().length < 2 ? 'Напишите, как к вам обращаться.' : '';
    name.setAttribute('aria-invalid', String(!!message));
    $('#brief-name-error').textContent = message;
    return !message;
  }
  function checkContact() {
    const p = phone.value.trim(), t = tgName(tg.value);
    const phoneBad = p && phoneDigits(p).length !== 10, tgBad = t && !/^[A-Za-z0-9_]{5,32}$/.test(t);
    let message = '';
    if (!p && !t) message = 'Оставьте телефон или Telegram — по нему я свяжусь.';
    else if (phoneBad) message = 'Проверьте номер: после +7 нужно 10 цифр.';
    else if (tgBad) message = 'Ник в Telegram — от 5 символов: латиница, цифры и «_».';
    phone.setAttribute('aria-invalid', String(!p && !t || !!phoneBad));
    tg.setAttribute('aria-invalid', String(!p && !t || !!tgBad));
    $('#brief-contact-error').textContent = message;
    return !message;
  }
  phone.addEventListener('input', e => {
    if (e.inputType && e.inputType.startsWith('delete')) return;
    phone.value = formatPhone(phone.value);
  });
  phone.addEventListener('blur', () => { if (phone.value) phone.value = formatPhone(phone.value, true); if (phone.value || tg.value) checkContact(); });
  tg.addEventListener('blur', () => { const t = tgName(tg.value); tg.value = t ? '@' + t : ''; if (phone.value || tg.value) checkContact(); });
  name.addEventListener('blur', () => { if (name.value) checkName(); });
  for (const field of [name, phone, tg, task]) field.addEventListener('input', () => {
    if (field === name && name.getAttribute('aria-invalid') === 'true') checkName();
    if ((field === phone || field === tg) && $('#brief-contact-error').textContent) checkContact();
    save();
  });
  const save = () => writeDraft({name: name.value, phone: phone.value, tg: tg.value, task: task.value, kind: kind(), ref: reference});
  form.addEventListener('change', save);
  const draft = readDraft();
  name.value = draft.name || ''; phone.value = draft.phone || ''; tg.value = draft.tg || ''; task.value = draft.task || '';
  if (draft.kind) { const radio = $$('input[name="kind"]', form).find(r => r.value === draft.kind); if (radio) radio.checked = true; }
  if (draft.ref) setReference(draft.ref);

  const contacts = () => [phone.value.trim() && 'тел. ' + phone.value.trim(), tgName(tg.value) && 'Telegram @' + tgName(tg.value)].filter(Boolean);
  const message = () => ['Здравствуйте! Хочу обсудить сайт.', 'Имя: ' + name.value.trim(),
    phone.value.trim() && 'Телефон: ' + phone.value.trim(), tgName(tg.value) && 'Telegram: @' + tgName(tg.value),
    kind() && 'Формат: ' + kind(), reference && 'Ориентир из портфолио: «' + reference + '»', task.value.trim() && 'Задача: ' + task.value.trim()].filter(Boolean).join('\n');
  async function deliver() {
    if (!/^https?:$/.test(location.protocol)) return false;
    /* на статическом хостинге принимать заявки некому: сразу показываем путь через Telegram */
    if (location.hostname.endsWith('.github.io')) return false;
    try {
      const reply = (name.value.trim() + '; ' + contacts().join('; ')).slice(0, 150);
      const response = await fetch('/api/requests', {method: 'POST', headers: {'Content-Type': 'application/json'}, signal: AbortSignal.timeout(7000),
        body: JSON.stringify({id: crypto.randomUUID(), kind: kind() || 'Пока не знаю', task: task.value.trim() || 'Без комментария', reply, reference})});
      return response.status === 201;
    } catch { return false; }
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const okName = checkName(), okContact = checkContact();
    if (!okName) { name.focus(); return; }
    if (!okContact) { (phone.value || !tg.value ? phone : tg).focus(); return; }
    const button = $('[type="submit"]', form), text = message();
    button.disabled = true;
    const delivered = await deliver();
    button.disabled = false;
    status.textContent = '';
    $('#done-title').textContent = delivered ? 'Заявка принята' : 'Остался один шаг';
    $('#done-text').textContent = delivered
      ? `Спасибо, ${name.value.trim()}! Свяжусь с вами: ${contacts().join(', ')}.`
      : 'Заявка собрана. Откройте Telegram — текст уже будет в поле ввода, останется нажать «Отправить». Если Telegram нет, скопируйте текст и пришлите на Профи.ру.';
    $('#done-message').textContent = text; $('#done-message').hidden = delivered;
    $('#done-tg').href = telegram + '?text=' + encodeURIComponent(text); $('#done-tg').hidden = delivered;
    $('#done-copy').hidden = delivered;
    form.hidden = true; done.hidden = false; done.focus({preventScroll: true});
    if (delivered) { try { sessionStorage.removeItem(DRAFT); } catch {} form.reset(); setReference(''); }
  });
  $('#done-copy').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#done-message').textContent); status.textContent = 'Текст заявки скопирован.'; }
    catch { const range = document.createRange(); range.selectNodeContents($('#done-message')); getSelection().removeAllRanges(); getSelection().addRange(range); status.textContent = 'Текст выделен — скопируйте его.'; }
  });
  $('#done-new').addEventListener('click', () => { done.hidden = true; form.hidden = false; name.focus(); });

  /* любая кнопка «Обсудить…» ведёт к форме и подставляет формат и ориентир */
  document.addEventListener('click', e => {
    const trigger = e.target.closest('[data-contact]');
    if (!trigger) return;
    e.preventDefault();
    if (menu?.open) menu.close();
    if (trigger.dataset.kind) { const radio = $$('input[name="kind"]', form).find(r => r.value === trigger.dataset.kind); if (radio) radio.checked = true; }
    if (trigger.dataset.ref) setReference(trigger.dataset.ref);
    save();
    done.hidden = true; form.hidden = false;
    $('#contact').scrollIntoView({behavior: reduced.matches ? 'auto' : 'smooth'});
    setTimeout(() => name.focus({preventScroll: true}), reduced.matches ? 0 : 700);
  });
}

/* Со страниц цен и кейсов выбранный формат и кейс попадают в черновик заявки на главной */
if (!form) document.addEventListener('click', e => {
  const link = e.target.closest('a[data-kind], a[data-ref]');
  if (!link) return;
  writeDraft({kind: link.dataset.kind || '', ref: link.dataset.ref || ''});
});

watch();
})();
