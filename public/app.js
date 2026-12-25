import config from './config.js';
import { drawSolid } from './solid.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const safeUrl = u => (/^https:\/\//.test(u || '') ? u : '');
const main = $('#main');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватний режим */ } },
};

let models = [], loadFailed = false, demo = false;

/* ---------- спільне ---------- */
let toastTimer;
function toast(text, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${undo ? '<button class="link">Повернути</button>' : ''}`;
  if (undo) $('button', t).onclick = () => { undo(); t.innerHTML = ''; };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.innerHTML = ''; }, undo ? 9000 : 4500);
}

const picture = (m, build = 1) => (m.image
  ? `<img class="pic" src="${esc(m.image)}" alt="${esc(m.title)}" loading="lazy">`
  : m.shape ? `<canvas class="pic" data-id="${esc(m.id)}" data-build="${build}" role="img" aria-label="${esc(m.title)}"></canvas>` : '<span class="pic"></span>');

function paint() {
  for (const c of $$('canvas[data-id]')) {
    const m = models.find(x => x.id === c.dataset.id);
    if (m) drawSolid(c, m.shape, { build: +c.dataset.build });
  }
}

const card = m => `<li><a class="card" href="#/model/${encodeURIComponent(m.id)}">${picture(m)}
  <h3>${esc(m.title)}</h3><span class="meta"><b>${esc(m.price || 'Ціна на Cults3D')}</b><span>${m.assembly ? 'Є інструкція' : 'Збірка не потрібна'}</span></span></a></li>`;
const sampleNote = () => (models.some(m => m.sample) ? '<p class="note">Зараз тут моделі-приклади. Їх замінять справжні після синхронізації з Cults3D.</p>' : '');

/* ---------- головна ---------- */
function home() {
  const hero = { h: 1.35, n: 7, lobe: 0.12, twist: 2.2, open: true, p: [[0, 0.34], [0.35, 0.56], [0.75, 0.3], [1, 0.44]], colors: [[0, '#2546f0']] };
  main.innerHTML = `
  <section class="band hero"><div><h1>3D-моделі, готові до друку</h1>
    <p>Оберіть модель з каталогу або замовте власну: опишіть ідею, подивіться ескіз і отримайте файл для друку.</p>
    <div class="row"><a class="btn" href="#/order">Замовити свою модель</a><a class="btn line" href="#/models">Дивитися каталог</a></div></div>
    <div><canvas id="hero" role="img" aria-label="Синя ваза, яку друкує 3D-принтер"></canvas>
    <label class="scrub"><output id="layer"></output><input type="range" id="scrub" min="4" max="90" value="90" aria-label="Показати друк до шару"></label></div></section>
  <section class="band"><h2>Моделі</h2>${sampleNote()}${loadFailed ? failed() : `<ul class="grid">${models.slice(0, 6).map(card).join('')}</ul>
    <p style="margin-top:32px"><a class="btn line" href="#/models">Усі моделі (${models.length})</a></p>`}</section>
  <section class="band blue"><h2>Як замовити власну модель</h2><ol class="how">
    <li style="--t:10px"><h3>Опишіть ідею</h3><p>Напишіть кілька речень або додайте фото.</p></li>
    <li style="--t:26px"><h3>Подивіться ескіз</h3><p>Він з'явиться за кілька секунд. Маєте своє фото? Цей крок можна пропустити.</p></li>
    <li style="--t:42px"><h3>Надішліть заявку</h3><p>Я отримаю її на пошту разом з ескізом і фото.</p></li>
    <li style="--t:58px"><h3>Купіть на Cults3D</h3><p>Коли модель буде готова, вона з'явиться там у продажу.</p></li></ol>
    <a class="btn" href="#/order">Почати замовлення</a></section>`;
  const canvas = $('#hero'), scrub = $('#scrub');
  const show = () => {
    drawSolid(canvas, hero, { build: scrub.value / 90, layers: 90, nozzle: true, angle: 0.4 });
    $('#layer').textContent = `Шар ${scrub.value} із 90`;
  };
  let playing = !calm;
  scrub.oninput = () => { playing = false; show(); };
  show();
  if (playing) {
    const start = performance.now();
    const tick = now => {
      if (!playing || !canvas.isConnected) return;
      const k = Math.min(1, (now - start) / 3500);
      scrub.value = Math.round(30 + 60 * k); show();
      if (k < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  redraw = show;
}
let redraw = null;
const failed = () => `<div class="empty"><h3>Каталог не завантажився</h3><p>Перевірте з'єднання з інтернетом і спробуйте ще раз.</p><button class="btn" data-reload>Спробувати ще раз</button></div>`;

/* ---------- каталог ---------- */
const filter = { q: '', tag: '', guide: false };
function catalog() {
  const tags = [...new Set(models.flatMap(m => m.tags || []))].slice(0, 12);
  main.innerHTML = `<section class="band"><h1>Моделі</h1>${sampleNote()}${loadFailed ? failed() : `
    <div class="tools"><input type="search" id="q" placeholder="Пошук, наприклад «ваза»" aria-label="Пошук моделей" value="${esc(filter.q)}">
    <div class="chips" role="group" aria-label="Фільтри"><button class="chip" data-tag="">Усі</button>${tags.map(t => `<button class="chip" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" id="guide">З інструкцією</button></div></div>
    <p class="note" id="count" role="status"></p><div id="list"></div>`}</section>`;
  if (loadFailed) return;
  const update = () => {
    const q = filter.q.trim().toLowerCase();
    const found = models.filter(m => (!q || `${m.title} ${m.description} ${(m.tags || []).join(' ')}`.toLowerCase().includes(q))
      && (!filter.tag || m.tags?.includes(filter.tag)) && (!filter.guide || m.assembly));
    $$('[data-tag]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tag === filter.tag));
    $('#guide').setAttribute('aria-pressed', filter.guide);
    $('#count').textContent = `Показано ${found.length} з ${models.length}`;
    $('#list').innerHTML = found.length ? `<ul class="grid">${found.map(card).join('')}</ul>`
      : `<div class="empty"><h3>Нічого не знайшлося</h3><p>Спробуйте інше слово, скиньте фільтри або замовте таку модель.</p><div class="row"><button class="btn line" id="reset">Скинути фільтри</button><a class="btn" href="#/order">Замовити модель</a></div></div>`;
    if ($('#reset')) $('#reset').onclick = () => { Object.assign(filter, { q: '', tag: '', guide: false }); $('#q').value = ''; update(); $('#q').focus(); };
    paint();
  };
  $('#q').oninput = e => { filter.q = e.target.value; update(); };
  $$('[data-tag]').forEach(b => { b.onclick = () => { filter.tag = b.dataset.tag; update(); }; });
  $('#guide').onclick = () => { filter.guide = !filter.guide; update(); };
  update();
}

/* ---------- сторінка моделі ---------- */
function model(id) {
  const m = models.find(x => x.id === id);
  if (!m) {
    main.innerHTML = `<section class="band"><h1>Такої моделі немає</h1><p>Можливо, її перейменували або прибрали з каталогу.</p><a class="btn" href="#/models">До всіх моделей</a></section>`;
    return;
  }
  document.title = `${m.title} – ${config.siteName}`;
  const a = m.assembly, list = x => (x?.length ? `<ul>${x.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : '<p>Не потрібні</p>');
  main.innerHTML = `<section class="band"><a class="crumb" href="#/models">← Усі моделі</a>
    <div class="detail">${picture(m)}<div><h1>${esc(m.title)}</h1>${m.sample ? '<p class="note">Це приклад, а не справжня модель.</p>' : ''}
      <p>${esc(m.description)}</p><p class="price">${esc(m.price || '')}</p>
      <div class="row"><a class="btn" href="${esc(safeUrl(m.url) || config.cultsUrl)}" target="_blank" rel="noopener">${m.sample ? 'Відкрити Cults3D' : 'Отримати на Cults3D'} ↗</a>${a ? '<button class="btn line" id="jump">Інструкція зі збірки</button>' : ''}</div>
      <p class="note" style="margin-top:14px">Cults3D відкриється в новій вкладці.${a ? '' : ' Ця модель друкується цілою, збірка не потрібна.'}</p>
      <p>Хочете схожу, але інакшу? <a href="#/order">Замовте свій варіант</a>.</p></div></div></section>
    ${a ? `<section class="band" id="assembly" style="padding-top:0"><h2>Інструкція зі збірки</h2>
      <div class="kit"><div><h3>Час</h3><p>${esc(a.time || 'Не вказано')}</p></div><div><h3>Деталі</h3>${list(a.parts)}</div><div><h3>Інструменти</h3>${list(a.tools)}</div></div>
      <div class="row noprint"><span id="done" role="status" style="flex:1 1 200px"></span><button class="btn line small" id="print">Надрукувати інструкцію</button></div>
      <progress class="noprint" id="bar" max="${a.steps.length}" aria-label="Поступ збірки"></progress>
      <ol class="steps">${a.steps.map((s, i) => `<li>${picture({ ...m, title: s.title, image: s.image || (m.shape ? '' : null) }, s.build ?? 1)}<div><h3>Крок ${i + 1}. ${esc(s.title)}</h3><p>${esc(s.text)}</p><label class="check"><input type="checkbox" data-step="${i}" id="step-${i}">Готово</label></div></li>`).join('')}</ol></section>` : ''}`;
  if (!a) return;
  const key = `build:${id}`, done = new Set(store.get(key, []));
  const update = () => {
    $$('[data-step]').forEach(b => { b.checked = done.has(+b.dataset.step); b.closest('li').classList.toggle('done', b.checked); });
    $('#bar').value = done.size;
    $('#done').textContent = done.size === a.steps.length ? 'Усе зібрано!' : `Виконано кроків: ${done.size} з ${a.steps.length}`;
  };
  $$('[data-step]').forEach(b => { b.onchange = () => { b.checked ? done.add(+b.dataset.step) : done.delete(+b.dataset.step); store.set(key, [...done]); update(); }; });
  $('#jump').onclick = () => $('#assembly').scrollIntoView();
  $('#print').onclick = () => print();
  update();
}

/* ---------- замовлення ---------- */
const SIZES = ['до 5 см', '5–15 см', '15–25 см', 'понад 25 см', 'ще не знаю'];
const EXAMPLES = ['Підставка для навушників у формі кота, що сидить', 'Органайзер для викруток на стіну, 8 отворів', 'Фігурка дракона, який тримає кубик D20'];
const blank = () => ({ step: 1, text: '', size: SIZES[4], photos: [], sketches: [], chosen: -1, skip: false, name: '', email: '', comment: '', consent: false, sentId: '' });
const saved = store.get('draft', {});
const o = { ...blank(), ...Object.fromEntries(['text', 'size', 'name', 'email', 'comment'].filter(k => typeof saved[k] === 'string').map(k => [k, saved[k]])) };
let restored = !!o.text, job = null, sending = false;
const saveDraft = () => store.set('draft', { text: o.text, size: o.size, name: o.name, email: o.email, comment: o.comment });

function shrink(src, max) {
  return new Promise((ok, no) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      ok(c.toDataURL('image/jpeg', 0.86));
    };
    img.onerror = no; img.src = src;
  });
}

async function addPhotos(files) {
  for (const f of files) {
    if (o.photos.length >= 3) { toast('Можна додати не більше трьох фото'); break; }
    const url = URL.createObjectURL(f);
    try { o.photos.push(await shrink(url, 1600)); } catch { toast(`«${f.name}» не відкривається як фото. Підійдуть JPG, PNG або WebP.`); }
    URL.revokeObjectURL(url);
  }
  if ($('#thumbs')) thumbs();
}

function thumbs() {
  $('#thumbs').innerHTML = o.photos.map((p, i) => `<div class="thumb"><img src="${p}" alt="Фото ${i + 1}"><button type="button" data-del="${i}" aria-label="Прибрати фото ${i + 1}">×</button></div>`).join('');
  $('#direct').textContent = o.photos.length ? 'Надіслати моє фото без ескізу' : 'Надіслати без ескізу';
  $('#direct-note').hidden = !!o.photos.length;
  if (o.photos.length) fail('#text', '#text-err', '');
  $$('[data-del]').forEach(b => { b.onclick = () => {
    const i = +b.dataset.del, [p] = o.photos.splice(i, 1); thumbs();
    toast('Фото прибрано', () => { o.photos.splice(i, 0, p); if ($('#thumbs')) thumbs(); });
  }; });
}

async function api(path, body, signal) {
  let res;
  try {
    res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error("Немає зв'язку із сервером. Перевірте інтернет і спробуйте ще раз.");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || 'Сервер не відповів як слід. Спробуйте ще раз.');
  return data;
}

function fail(input, box, text) {
  $(box).textContent = text; $(box).hidden = !text;
  if (input) $(input).setAttribute('aria-invalid', !!text);
  return !text;
}

const go = step => { o.step = step; order(); main.focus({ preventScroll: true }); scrollTo(0, 0); };

function order() {
  const names = ['Ідея', 'Ескіз', 'Заявка'];
  const head = `<ol class="stepper">${names.map((n, i) => `<li class="${i + 1 === o.step ? 'on' : i + 1 < o.step ? 'was' : ''}"${i + 1 === o.step ? ' aria-current="step"' : ''}>${i === 1 && o.skip && o.step === 3 ? '2. Без ескізу' : i + 1 < o.step ? `<button data-go="${i + 1}">${i + 1}. ${n}</button>` : `${i + 1}. ${n}`}</li>`).join('')}</ol>`;
  main.innerHTML = `<section class="band"><div class="order">${o.sentId ? '' : head}<div id="step"></div></div></section>`;
  $$('[data-go]').forEach(b => { b.onclick = () => { job?.abort(); go(+b.dataset.go); }; });
  (o.sentId ? sent : [idea, sketch, review][o.step - 1])();
}

function idea() {
  $('#step').innerHTML = `<h1>Що змоделювати?</h1><p>Достатньо опису або фото. Найкраще працює і те, й інше.</p>
    ${restored ? '<p class="note">Ми зберегли текст із минулого разу. <button class="link" id="clear">Почати з чистого аркуша</button></p>' : ''}
    <div class="group"><label for="text">Опис</label><textarea id="text" maxlength="1500" aria-describedby="text-hint text-err" placeholder="Що це, як виглядає, для чого потрібне">${esc(o.text)}</textarea>
      <div class="hint" id="text-hint"><span>Згадайте форму, деталі та призначення</span><span id="left"></span></div><p class="err" id="text-err" role="alert" hidden></p>
      <p class="lab" style="margin-top:16px">Приклади, щоб почати</p><div class="chips">${EXAMPLES.map(t => `<button class="chip" data-ex="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
    <div class="group"><span class="lab">Фото, до трьох</span><div class="drop" id="drop"><button class="btn line small" id="choose">Вибрати фото</button><span class="note">або перетягніть сюди чи вставте Ctrl+V</span><input type="file" id="file" accept="image/*" multiple hidden></div><div class="thumbs" id="thumbs"></div></div>
    <div class="group" role="group" aria-label="Приблизний розмір"><span class="lab">Приблизний розмір</span><div class="chips">${SIZES.map(s => `<button class="chip" data-size="${s}">${s}</button>`).join('')}</div></div>
    <div class="actions"><a class="btn line" href="#/">На головну</a><div class="row"><button class="btn line" id="direct"></button><button class="btn" id="next">Намалювати ескіз</button></div></div><p class="note" id="direct-note" style="margin-top:16px">Уже маєте зображення? Додайте його вище й надішліть одразу, без генерації.</p>`;
  const text = $('#text');
  const count = () => { $('#left').textContent = `${text.value.length} / 1500`; };
  const setText = v => { text.value = v; o.text = v; saveDraft(); count(); fail('#text', '#text-err', ''); };
  text.oninput = () => setText(text.value);
  $$('[data-ex]').forEach(b => { b.onclick = () => { const old = o.text; setText(b.dataset.ex); text.focus(); if (old.trim() && old !== b.dataset.ex) toast('Опис замінено прикладом', () => { o.text = old; if ($('#text')) setText(old); }); }; });
  if ($('#clear')) $('#clear').onclick = () => { const old = { ...o }; Object.assign(o, blank()); restored = false; saveDraft(); order(); toast('Чернетку очищено', () => { Object.assign(o, old); saveDraft(); if (location.hash === '#/order') order(); }); };
  const sizes = () => $$('[data-size]').forEach(b => b.setAttribute('aria-pressed', b.dataset.size === o.size));
  $$('[data-size]').forEach(b => { b.onclick = () => { o.size = b.dataset.size; saveDraft(); sizes(); }; });
  $('#choose').onclick = () => $('#file').click();
  $('#file').onchange = e => { addPhotos([...e.target.files]); e.target.value = ''; };
  const drop = $('#drop');
  drop.ondragover = e => { e.preventDefault(); drop.classList.add('over'); };
  drop.ondragleave = () => drop.classList.remove('over');
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove('over'); addPhotos([...e.dataTransfer.files]); };
  const proceed = skip => {
    const ok = o.photos.length || o.text.trim().length >= 10;
    if (!fail('#text', '#text-err', ok ? '' : 'Опишіть ідею хоча б кількома словами або додайте фото.')) return text.focus();
    o.skip = skip;
    if (skip) o.chosen = -1;
    go(skip ? 3 : 2);
  };
  $('#next').onclick = () => proceed(false);
  $('#direct').onclick = () => proceed(true);
  count(); sizes(); thumbs();
}

// На комп'ютері генератора немає, тому показуємо заглушку з описом, а не випадкову фігуру.
function demoSketch(change) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = c.height = 640;
  g.fillStyle = '#ffcf24'; g.fillRect(0, 0, 640, 640);
  g.fillStyle = '#1c1a17'; g.textAlign = 'center';
  g.font = '700 34px Rubik, sans-serif'; g.fillText('Тут буде ескіз', 320, 150);
  g.font = '500 25px Onest, sans-serif';
  const lines = [''];
  for (const word of (change ? `${o.text}. Змінити: ${change}` : o.text || 'За вашим фото').split(/\s+/)) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (g.measureText(next).width > 520) lines.push(word); else lines[lines.length - 1] = next;
  }
  if (lines.length > 8) lines.splice(8, lines.length, '…');
  lines.forEach((l, i) => g.fillText(l, 320, 215 + i * 36, 560));
  g.font = '400 20px Onest, sans-serif'; g.fillText('Демо-режим: справжній малюнок', 320, 560); g.fillText("з'явиться після публікації сайту", 320, 588);
  return c.toDataURL('image/png');
}

async function generate(change = '') {
  if (job) return;
  const ctl = job = new AbortController(), since = Date.now();
  const inputs = JSON.stringify([o.text, o.photos.map(p => p.length)]);
  $('#stage').innerHTML = `<div class="wait"><progress aria-label="Малюємо ескіз"></progress><p role="status">Малюємо ескіз…</p><p class="note" id="sec">Зазвичай до 20 секунд</p><button class="btn line small" id="stop">Скасувати</button></div>`;
  $('#problem').innerHTML = '';
  $('#stop').onclick = () => ctl.abort();
  $$('[data-idle]').forEach(b => { b.disabled = true; });
  const clock = setInterval(() => { if ($('#sec')) $('#sec').textContent = `Минуло ${Math.round((Date.now() - since) / 1000)} с`; }, 1000);
  try {
    let image;
    if (demo) {
      await new Promise((ok, no) => { setTimeout(ok, 1800); ctl.signal.onabort = () => no(new DOMException('', 'AbortError')); });
      image = demoSketch(change);
    } else {
      const ref = change && o.sketches[o.chosen] ? o.sketches[o.chosen].image : o.photos[0];
      ({ image } = await api('/api/sketch', { text: o.text, change, image: ref ? await shrink(ref, 504) : undefined }, ctl.signal));
    }
    if (ctl.signal.aborted) return;
    o.sketches.push({ image, inputs }); o.chosen = o.sketches.length - 1;
  } catch (e) {
    if (e.name !== 'AbortError' && $('#problem')) $('#problem').innerHTML = `<div class="alert" role="alert"><p>${esc(e.message)}</p></div>`;
  } finally {
    clearInterval(clock); job = null;
    if ($('#stage')) sketchState();
  }
}

function sketchState() {
  const s = o.sketches[o.chosen];
  $('#stage').innerHTML = s ? `<img src="${s.image}" alt="Ескіз ${o.chosen + 1} за вашим описом">` : '<div class="wait"><p>Ескізу ще немає.</p><button class="btn" id="first">Намалювати ескіз</button></div>';
  if ($('#first')) $('#first').onclick = () => generate();
  $('#variants').innerHTML = o.sketches.length > 1 ? `<span class="lab" style="margin-top:16px">Ваші варіанти</span><div class="row">${o.sketches.map((x, i) => `<button class="pick" data-pick="${i}" aria-pressed="${i === o.chosen}" aria-label="Варіант ${i + 1}"><img src="${x.image}" alt=""></button>`).join('')}</div>` : '';
  $$('[data-pick]').forEach(b => { b.onclick = () => { o.chosen = +b.dataset.pick; sketchState(); }; });
  $$('[data-idle]').forEach(b => { b.disabled = false; });
  $('#ok').disabled = $('#apply').disabled = $('#again').disabled = !s;
}

function sketch() {
  $('#step').innerHTML = `<h1>Так це може виглядати</h1><p>Ескіз малює штучний інтелект. Він показує загальну ідею, а деталі готової моделі можуть відрізнятися.</p><div id="problem"></div>
    <div class="duo"><div><div class="stage" id="stage"></div><div id="variants"></div></div>
    <div><div class="group"><label for="change">Що змінити?</label><textarea id="change" maxlength="500" style="min-height:100px" placeholder="Наприклад: зроби вуха довшими й додай підставку"></textarea><p class="err" id="change-err" role="alert" hidden></p>
      <div class="row" style="margin-top:12px"><button class="btn line small" id="apply" data-idle>Змінити ескіз</button><button class="btn line small" id="again" data-idle>Інший варіант</button></div></div>
      <p class="note">Попередні варіанти не зникають: до них можна повернутися.</p></div></div>
    <div class="actions"><button class="btn line" id="back">Назад до опису</button><div class="row"><button class="link" id="skip-sketch" data-idle>Надіслати без ескізу</button><button class="btn" id="ok" data-idle>Подобається, далі</button></div></div>`;
  $('#back').onclick = () => { job?.abort(); go(1); };
  $('#ok').onclick = () => go(3);
  $('#skip-sketch').onclick = () => { o.chosen = -1; go(3); };
  $('#again').onclick = () => generate();
  $('#change').oninput = () => fail('#change', '#change-err', '');
  $('#apply').onclick = () => { const v = $('#change').value.trim(); if (!fail('#change', '#change-err', v ? '' : 'Напишіть, що саме змінити.')) return $('#change').focus(); generate(v); };
  sketchState();
  const inputs = JSON.stringify([o.text, o.photos.map(p => p.length)]);
  if (!o.sketches.length || (o.chosen >= 0 && o.sketches.at(-1).inputs !== inputs)) generate();
}

function review() {
  const s = o.sketches[o.chosen];
  $('#step').innerHTML = `<h1>Перевірте й надішліть</h1><div id="problem"></div><form class="duo" id="form" novalidate><div>
      <div class="group"><label for="name">Ваше ім'я</label><input class="field" id="name" autocomplete="name" maxlength="80" value="${esc(o.name)}" aria-describedby="name-err"><p class="err" id="name-err" role="alert" hidden></p></div>
      <div class="group"><label for="email">Електронна пошта</label><input class="field" id="email" type="email" autocomplete="email" maxlength="120" value="${esc(o.email)}" aria-describedby="email-hint email-err"><p class="hint" id="email-hint">Сюди я напишу про ціну й готовність моделі</p><p class="err" id="email-err" role="alert" hidden></p></div>
      <div class="group"><label for="comment">Коментар, за бажанням</label><textarea id="comment" maxlength="1000" style="min-height:90px">${esc(o.comment)}</textarea></div>
      <div class="group"><label class="agree" style="font-weight:400"><input type="checkbox" id="consent"${o.consent ? ' checked' : ''} aria-describedby="consent-err"><span>Розумію, що готову модель буде опубліковано на Cults3D, де її зможу купити я та інші люди.</span></label><p class="err" id="consent-err" role="alert" hidden></p></div></div>
    <aside class="sum"><h3>Ваше замовлення</h3>${s ? `<img src="${s.image}" alt="Обраний ескіз">` : o.photos.length ? `<p>Без ескізу, за вашим фото</p>${o.photos.map((p, i) => `<img src="${p}" alt="Ваше фото ${i + 1}">`).join('')}` : '<p>Без ескізу</p>'}<dl><dt>Опис</dt><dd>${esc(o.text || 'Лише фото')}</dd><dt>Розмір</dt><dd>${esc(o.size)}</dd><dt>Фото</dt><dd>${o.photos.length || 'немає'}</dd></dl><button type="button" class="link" id="edit">Змінити опис</button></aside></form>
    <div class="actions"><button class="btn line" id="back">${o.skip ? 'Назад до опису' : 'Назад до ескізу'}</button><button class="btn" id="send" form="form">Надіслати заявку</button></div>`;
  for (const k of ['name', 'email', 'comment']) $(`#${k}`).oninput = e => { o[k] = e.target.value; saveDraft(); if ($(`#${k}-err`)) fail(`#${k}`, `#${k}-err`, ''); };
  $('#consent').onchange = e => { o.consent = e.target.checked; fail('#consent', '#consent-err', ''); };
  $('#edit').onclick = () => go(1);
  $('#back').onclick = () => go(o.skip ? 1 : 2);
  $('#form').onsubmit = async e => {
    e.preventDefault();
    if (sending) return;
    const checks = [
      ['name', o.name.trim() ? '' : "Вкажіть ім'я, щоб було зрозуміло, як до вас звертатися."],
      ['email', /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(o.email.trim()) ? '' : 'Перевірте адресу. Вона має виглядати як ivan@gmail.com.'],
      ['consent', o.consent ? '' : 'Поставте позначку, щоб продовжити.'],
    ];
    checks.forEach(([k, msg]) => fail(`#${k}`, `#${k}-err`, msg));
    const bad = checks.find(c => c[1]);
    if (bad) return $(`#${bad[0]}`).focus();
    sending = true; $('#send').disabled = true; $('#send').textContent = 'Надсилаємо…'; $('#problem').innerHTML = '';
    const locked = $$('#form input, #form textarea, #edit, #back, [data-go]'); locked.forEach(x => { x.disabled = true; });
    try {
      if (demo) await new Promise(r => setTimeout(r, 900));
      const { id } = demo ? { id: '3D-ДЕМО' } : await api('/api/order', { text: o.text, size: o.size, name: o.name, email: o.email, comment: o.comment, consent: o.consent, photos: o.photos, sketch: s?.image });
      const keep = { name: o.name, email: o.email };
      Object.assign(o, blank(), keep, { sentId: id }); restored = false; saveDraft();
      if (location.hash === '#/order') go(1); else toast(`Заявку ${id} надіслано`);
    } catch (err) {
      if (!$('#send')) return toast('Заявку не надіслано. Поверніться до замовлення й спробуйте ще раз.');
      locked.forEach(x => { x.disabled = false; }); $('#send').disabled = false; $('#send').textContent = 'Надіслати ще раз';
      $('#problem').innerHTML = `<div class="alert" role="alert"><p>${esc(err.message)}</p>${config.contactEmail ? `<p>Або напишіть на <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>.</p>` : ''}</div>`;
      scrollTo(0, 0);
    } finally { sending = false; }
  };
}

function sent() {
  $('#step').innerHTML = `<h1>${demo ? 'Так виглядатиме підтвердження' : 'Заявку надіслано'}</h1><p class="num">${esc(o.sentId)}</p><p>Збережіть цей номер: він знадобиться, якщо захочете щось уточнити.</p>
    <h2>Що далі</h2><ol><li>Я перегляну заявку й напишу на ${esc(o.email)}.</li><li>Зроблю модель для друку.</li><li>Опублікую її на Cults3D і надішлю посилання для покупки.</li></ol>
    <div class="actions"><button class="btn line" id="more">Замовити ще одну</button><a class="btn" href="#/models">Дивитися моделі</a></div>`;
  $('#more').onclick = () => { o.sentId = ''; go(1); };
}

/* ---------- допомога ---------- */
function help() {
  const faq = [
    ['Скільки коштує модель на замовлення?', 'Ціна залежить від складності. Після заявки я напишу вам на пошту, і лише тоді ви вирішуєте, чи купувати.'],
    ['Де я отримаю файл?', 'На Cults3D. Коли модель готова, я публікую її там і надсилаю вам посилання. Оплата й завантаження відбуваються на Cults3D.'],
    ['Чи побачать мою модель інші?', "Так, готова модель з'являється у відкритому продажу на Cults3D. Якщо вам потрібна приватна модель, напишіть про це в коментарі до заявки."],
    ['Чи буде модель точно такою, як ескіз?', 'Ескіз показує ідею. Деякі деталі доведеться змінити, щоб модель надійно друкувалася.'],
    ['Ескіз не подобається. Що робити?', 'Напишіть, що змінити, або попросіть інший варіант. Можна також надіслати заявку без ескізу.'],
    ['Де інструкція зі збірки?', "На сторінці моделі, під описом. У каталозі натисніть «З інструкцією», щоб побачити всі такі моделі."],
    ['Чи можна надіслати своє зображення без генерації?', 'Так. Додайте фото на першому кроці й натисніть «Надіслати моє фото без ескізу».'],
    ['Що відбувається з моїми фото?', "Якщо ви малюєте ескіз, перше фото обробляє сервіс Cloudflare. Після надсилання заявки всі фото приходять мені на пошту. На сайті вони не публікуються."],
  ];
  main.innerHTML = `<section class="band"><div class="order"><h1>Допомога</h1>${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
    <p style="margin-top:32px">${config.contactEmail ? `Не знайшли відповіді? Напишіть на <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>.` : `Не знайшли відповіді? Напишіть мені через <a href="${esc(config.cultsUrl)}" target="_blank" rel="noopener">Cults3D</a>.`}</p></div></section>`;
}

/* ---------- навігація ---------- */
function route(first) {
  const [, page = '', arg = ''] = location.hash.split('/');
  job?.abort(); redraw = null;
  document.title = `${{ models: 'Моделі', order: 'Замовити модель', help: 'Допомога' }[page] || '3D-моделі для друку'} – ${config.siteName}`;
  let id = arg; try { id = decodeURIComponent(arg); } catch { /* лишаємо як є */ }
  ({ models: catalog, order, help, model: () => model(id) }[page] || home)();
  $$('[data-nav]').forEach(a => (a.dataset.nav === page ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  paint();
  if (first !== true) { scrollTo({ top: 0, behavior: 'instant' }); main.focus({ preventScroll: true }); }
}

async function load() {
  try { const r = await fetch('models.json', { cache: 'no-cache' }); if (!r.ok) throw 0; models = await r.json(); loadFailed = false; } catch { loadFailed = true; }
}

addEventListener('hashchange', route);
let resizeTimer;
addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => { paint(); redraw?.(); }, 120); });
addEventListener('paste', e => {
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length && $('#thumbs')) { e.preventDefault(); addPhotos(files); }
});
addEventListener('keydown', e => { if (e.key === '/' && $('#q') && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); $('#q').focus(); } });
addEventListener('beforeunload', e => { if (sending || (!o.sentId && (o.photos.length || o.sketches.length))) e.preventDefault(); });
main.addEventListener('click', async e => { if (e.target.closest('[data-reload]')) { await load(); route(); } });
$('#skip').onclick = () => { main.focus(); main.scrollIntoView(); };
$('#brand').textContent = $('#brand2').textContent = config.siteName;
$('#cults').href = config.cultsUrl;
if (config.contactEmail) { $('#mail').href = `mailto:${config.contactEmail}`; $('#mail').hidden = false; }

if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  demo = (await fetch('/api/sketch', { method: 'POST', body: '{}' }).catch(() => ({ status: 404 }))).status === 404;
  $('#demo').hidden = !demo;
}
await load();
route(true);
