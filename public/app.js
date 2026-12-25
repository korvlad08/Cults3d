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

/* ---------- мова ---------- */
const params = new URLSearchParams(location.search);
let lang = [params.get('lang'), store.get('lang', ''), /^uk/i.test(navigator.language) ? 'uk' : 'en'].find(v => v === 'uk' || v === 'en');
const L = (uk, en) => (lang === 'en' ? en : uk);
const nameOf = m => L(m.titleUk || m.title, m.title);
const aboutOf = m => L(m.description, m.descriptionEn || m.description) || '';
const guideOf = m => L(m.assembly, m.assemblyEn || m.assembly);
const priceOf = m => {
  if (!m.price) return '';
  if (m.price === 'Безкоштовно') return L(m.price, 'Free');
  return L(m.price, m.price.replace(/^([\d ]+),(\d+) €$/, '€$1.$2'));
};
const siteName = () => L(config.siteName, config.siteNameEn || config.siteName);

function applyLang() {
  document.documentElement.lang = lang;
  for (const el of $$('[data-en]')) { el.dataset.uk ??= el.textContent; el.textContent = L(el.dataset.uk, el.dataset.en); }
  for (const el of $$('[data-en-label]')) { el.dataset.ukLabel ??= el.getAttribute('aria-label'); el.setAttribute('aria-label', L(el.dataset.ukLabel, el.dataset.enLabel)); }
  $('#brand').textContent = $('#brand2').textContent = siteName();
  $('meta[name=description]').content = L('Каталог 3D-моделей для друку з інструкціями зі збірки. Замовте власну модель: опишіть ідею, подивіться ескіз і надішліть заявку.', '3D models for printing with assembly instructions. Order your own: describe the idea, see a sketch and send a request.');
  $$('[data-lang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.lang === lang));
}
const lockLang = on => $$('[data-lang]').forEach(b => { b.disabled = on; });

function setLang(next) {
  if (next === lang) return;
  const change = $('#change')?.value, y = scrollY, opened = $$('details').map(d => d.open);
  lang = next; store.set('lang', next);
  if (params.has('lang')) { params.set('lang', next); history.replaceState(null, '', `?${params}${location.hash}`); }
  $('#toast').innerHTML = '';
  applyLang(); route(true);
  if (change && $('#change')) $('#change').value = change;
  $$('details').forEach((d, i) => { d.open = !!opened[i]; });
  scrollTo({ top: y, behavior: 'instant' });
}

let models = [], loadFailed = false, demo = false;

/* ---------- спільне ---------- */
let toastTimer;
function toast(text, undo) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${undo ? `<button class="link">${L('Повернути', 'Undo')}</button>` : ''}`;
  if (undo) $('button', t).onclick = () => { undo(); t.innerHTML = ''; };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.innerHTML = ''; }, undo ? 9000 : 4500);
}

const picture = (m, build = 1) => (m.image
  ? `<img class="pic" src="${esc(m.image)}" alt="${esc(nameOf(m))}" loading="lazy">`
  : m.shape ? `<canvas class="pic" data-id="${esc(m.id)}" data-build="${build}" role="img" aria-label="${esc(nameOf(m))}"></canvas>` : '<span class="pic"></span>');

function paint() {
  for (const c of $$('canvas[data-id]')) {
    const m = models.find(x => x.id === c.dataset.id);
    if (m) drawSolid(c, m.shape, { build: +c.dataset.build });
  }
}

const card = m => `<li><a class="card" href="#/model/${encodeURIComponent(m.id)}">${picture(m)}
  <h3>${esc(nameOf(m))}</h3><span class="meta"><b>${esc(priceOf(m) || L('Ціна на Cults3D', 'See price on Cults3D'))}</b><span>${m.assembly ? L('Є інструкція', 'Has instructions') : L('Збірка не потрібна', 'No assembly')}</span></span></a></li>`;
const sampleNote = () => (models.some(m => m.sample) ? `<p class="note">${L('Зараз тут моделі-приклади. Їх замінять справжні після синхронізації з Cults3D.', 'These are sample models. Real ones will replace them after syncing with Cults3D.')}</p>` : '');

/* ---------- головна ---------- */
function home() {
  const hero = { h: 1.35, n: 7, lobe: 0.12, twist: 2.2, open: true, p: [[0, 0.34], [0.35, 0.56], [0.75, 0.3], [1, 0.44]], colors: [[0, '#2546f0']] };
  main.innerHTML = `
  <section class="band hero"><div><h1>${L('3D-моделі, готові до друку', '3D models, ready to print')}</h1>
    <p>${L('Оберіть модель з каталогу або замовте власну: опишіть ідею, подивіться ескіз і отримайте файл для друку.', 'Pick a model from the catalogue or order your own: describe the idea, see a sketch and get a file to print.')}</p>
    <div class="row"><a class="btn" href="#/order">${L('Замовити свою модель', 'Order your own model')}</a><a class="btn line" href="#/models">${L('Дивитися каталог', 'Browse the catalogue')}</a></div></div>
    <div><canvas id="hero" role="img" aria-label="${L('Синя ваза, яку друкує 3D-принтер', 'A blue vase being 3D printed')}"></canvas>
    <label class="scrub"><output id="layer"></output><input type="range" id="scrub" min="4" max="90" value="90" aria-label="${L('Показати друк до шару', 'Show the print up to layer')}"></label></div></section>
  <section class="band"><h2>${L('Моделі', 'Models')}</h2>${sampleNote()}${loadFailed ? failed() : `<ul class="grid">${models.slice(0, 6).map(card).join('')}</ul>
    <p style="margin-top:32px"><a class="btn line" href="#/models">${L('Усі моделі', 'All models')} (${models.length})</a></p>`}</section>
  <section class="band blue"><h2>${L('Як замовити власну модель', 'How to order your own model')}</h2><ol class="how">
    <li style="--t:10px"><h3>${L('Опишіть ідею', 'Describe your idea')}</h3><p>${L('Напишіть кілька речень або додайте фото.', 'Write a few sentences or add a photo.')}</p></li>
    <li style="--t:26px"><h3>${L('Подивіться ескіз', 'See a sketch')}</h3><p>${L("Він з'явиться за кілька секунд. Маєте своє фото? Цей крок можна пропустити.", "It appears in a few seconds. Have your own photo? You can skip this step.")}</p></li>
    <li style="--t:42px"><h3>${L('Надішліть заявку', 'Send your request')}</h3><p>${L('Я отримаю її на пошту разом з ескізом і фото.', 'I get it by email together with the sketch and photos.')}</p></li>
    <li style="--t:58px"><h3>${L('Купіть на Cults3D', 'Buy it on Cults3D')}</h3><p>${L("Коли модель буде готова, вона з'явиться там у продажу.", "Once the model is ready, it goes on sale there.")}</p></li></ol>
    <a class="btn" href="#/order">${L('Почати замовлення', 'Start an order')}</a></section>`;
  const canvas = $('#hero'), scrub = $('#scrub');
  const show = () => {
    drawSolid(canvas, hero, { build: scrub.value / 90, layers: 90, nozzle: true, angle: 0.4 });
    $('#layer').textContent = L(`Шар ${scrub.value} із 90`, `Layer ${scrub.value} of 90`);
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
const failed = () => `<div class="empty"><h3>${L('Каталог не завантажився', 'The catalogue did not load')}</h3><p>${L("Перевірте з'єднання з інтернетом і спробуйте ще раз.", "Check your internet connection and try again.")}</p><button class="btn" data-reload>${L('Спробувати ще раз', 'Try again')}</button></div>`;

/* ---------- каталог ---------- */
const filter = { q: '', tag: '', guide: false };
function catalog() {
  const tags = [...new Set(models.flatMap(m => m.tags || []))].slice(0, 12);
  main.innerHTML = `<section class="band"><h1>${L('Моделі', 'Models')}</h1>${sampleNote()}${loadFailed ? failed() : `
    <div class="tools"><input type="search" id="q" placeholder="${L('Пошук, наприклад «ваза»', 'Search, for example “vase”')}" aria-label="${L('Пошук моделей', 'Search models')}" value="${esc(filter.q)}">
    <div class="chips" role="group" aria-label="${L('Фільтри', 'Filters')}"><button class="chip" data-tag="">${L('Усі', 'All')}</button>${tags.map(t => `<button class="chip" data-tag="${esc(t)}">${esc(t)}</button>`).join('')}<button class="chip" id="guide">${L('З інструкцією', 'With instructions')}</button></div></div>
    <p class="note" id="count" role="status"></p><div id="list"></div>`}</section>`;
  if (loadFailed) return;
  const update = () => {
    const q = filter.q.trim().toLowerCase();
    const found = models.filter(m => (!q || `${m.title} ${m.titleUk || ''} ${aboutOf(m)} ${(m.tags || []).join(' ')}`.toLowerCase().includes(q))
      && (!filter.tag || m.tags?.includes(filter.tag)) && (!filter.guide || m.assembly));
    $$('[data-tag]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tag === filter.tag));
    $('#guide').setAttribute('aria-pressed', filter.guide);
    $('#count').textContent = L(`Показано ${found.length} з ${models.length}`, `Showing ${found.length} of ${models.length}`);
    $('#list').innerHTML = found.length ? `<ul class="grid">${found.map(card).join('')}</ul>`
      : `<div class="empty"><h3>${L('Нічого не знайшлося', 'Nothing found')}</h3><p>${L('Спробуйте інше слово, скиньте фільтри або замовте таку модель.', 'Try another word, reset the filters or order such a model.')}</p><div class="row"><button class="btn line" id="reset">${L('Скинути фільтри', 'Reset filters')}</button><a class="btn" href="#/order">${L('Замовити модель', 'Order a model')}</a></div></div>`;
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
    main.innerHTML = `<section class="band"><h1>${L('Такої моделі немає', 'No such model')}</h1><p>${L('Можливо, її перейменували або прибрали з каталогу.', 'It may have been renamed or removed from the catalogue.')}</p><a class="btn" href="#/models">${L('До всіх моделей', 'See all models')}</a></section>`;
    return;
  }
  document.title = `${nameOf(m)} – ${siteName()}`;
  const a = guideOf(m), list = x => (x?.length ? `<ul>${x.map(i => `<li>${esc(i)}</li>`).join('')}</ul>` : `<p>${L('Не потрібні', 'None needed')}</p>`);
  main.innerHTML = `<section class="band"><a class="crumb" href="#/models">← ${L('Усі моделі', 'All models')}</a>
    <div class="detail">${picture(m)}<div><h1>${esc(nameOf(m))}</h1>${m.sample ? `<p class="note">${L('Це приклад, а не справжня модель.', 'This is a sample, not a real model.')}</p>` : ''}
      <p>${esc(aboutOf(m))}</p><p class="price">${esc(priceOf(m) || '')}</p>
      <div class="row"><a class="btn" href="${esc(safeUrl(m.url) || config.cultsUrl)}" target="_blank" rel="noopener">${m.sample ? L('Відкрити Cults3D', 'Open Cults3D') : L('Отримати на Cults3D', 'Get it on Cults3D')} ↗</a>${a ? `<button class="btn line" id="jump">${L('Інструкція зі збірки', 'Assembly instructions')}</button>` : ''}</div>
      <p class="note" style="margin-top:14px">${L('Cults3D відкриється в новій вкладці.', 'Cults3D opens in a new tab.')}${a ? '' : L(' Ця модель друкується цілою, збірка не потрібна.', ' This model prints in one piece, no assembly needed.')}</p>
      <p>${L('Хочете схожу, але інакшу?', 'Want something similar but different?')} <a href="#/order">${L('Замовте свій варіант', 'Order your own version')}</a>.</p></div></div></section>
    ${a ? `<section class="band" id="assembly" style="padding-top:0"><h2>${L('Інструкція зі збірки', 'Assembly instructions')}</h2>
      <div class="kit"><div><h3>${L('Час', 'Time')}</h3><p>${esc(a.time || L('Не вказано', 'Not specified'))}</p></div><div><h3>${L('Деталі', 'Parts')}</h3>${list(a.parts)}</div><div><h3>${L('Інструменти', 'Tools')}</h3>${list(a.tools)}</div></div>
      <div class="row noprint"><span id="done" role="status" style="flex:1 1 200px"></span><button class="btn line small" id="print">${L('Надрукувати інструкцію', 'Print instructions')}</button></div>
      <progress class="noprint" id="bar" max="${a.steps.length}" aria-label="${L('Поступ збірки', 'Assembly progress')}"></progress>
      <ol class="steps">${a.steps.map((s, i) => `<li>${picture({ ...m, title: s.title, titleUk: s.title, image: s.image || (m.shape ? '' : null) }, s.build ?? 1)}<div><h3>${L('Крок', 'Step')} ${i + 1}. ${esc(s.title)}</h3><p>${esc(s.text)}</p><label class="check"><input type="checkbox" data-step="${i}" id="step-${i}">${L('Готово', 'Done')}</label></div></li>`).join('')}</ol></section>` : ''}`;
  if (!a) return;
  const key = `build:${id}`, done = new Set(store.get(key, []));
  const update = () => {
    $$('[data-step]').forEach(b => { b.checked = done.has(+b.dataset.step); b.closest('li').classList.toggle('done', b.checked); });
    $('#bar').value = done.size;
    $('#done').textContent = done.size === a.steps.length ? L('Усе зібрано!', 'All done!') : L(`Виконано кроків: ${done.size} з ${a.steps.length}`, `Steps done: ${done.size} of ${a.steps.length}`);
  };
  $$('[data-step]').forEach(b => { b.onchange = () => { b.checked ? done.add(+b.dataset.step) : done.delete(+b.dataset.step); store.set(key, [...done]); update(); }; });
  $('#jump').onclick = () => $('#assembly').scrollIntoView();
  $('#print').onclick = () => print();
  update();
}

/* ---------- замовлення ---------- */
const SIZES = ['до 5 см', '5–15 см', '15–25 см', 'понад 25 см', 'ще не знаю'];
const SIZES_EN = ['under 5 cm', '5–15 cm', '15–25 cm', 'over 25 cm', 'not sure yet'];
const sizeName = s => L(s, SIZES_EN[SIZES.indexOf(s)] || s);
const EXAMPLES = () => L(['Підставка для навушників у формі кота, що сидить', 'Органайзер для викруток на стіну, 8 отворів', 'Фігурка дракона, який тримає кубик D20'], ['A headphone stand shaped like a sitting cat', 'A wall organiser for screwdrivers, 8 holes', 'A dragon figurine holding a D20 die']);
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
    if (o.photos.length >= 3) { toast(L('Можна додати не більше трьох фото', 'You can add up to three photos')); break; }
    const url = URL.createObjectURL(f);
    try { o.photos.push(await shrink(url, 1600)); } catch { toast(L(`«${f.name}» не відкривається як фото. Підійдуть JPG, PNG або WebP.`, `“${f.name}” does not open as a photo. Use JPG, PNG or WebP.`)); }
    URL.revokeObjectURL(url);
  }
  if ($('#thumbs')) thumbs();
}

function thumbs() {
  $('#thumbs').innerHTML = o.photos.map((p, i) => `<div class="thumb"><img src="${p}" alt="${L('Фото', 'Photo')} ${i + 1}"><button type="button" data-del="${i}" aria-label="${L('Прибрати фото', 'Remove photo')} ${i + 1}">×</button></div>`).join('');
  $('#direct').textContent = o.photos.length ? L('Надіслати моє фото без ескізу', 'Send my photo without a sketch') : L('Надіслати без ескізу', 'Send without a sketch');
  $('#direct-note').hidden = !!o.photos.length;
  if (o.photos.length) fail('#text', '#text-err', '');
  $$('[data-del]').forEach(b => { b.onclick = () => {
    const i = +b.dataset.del, [p] = o.photos.splice(i, 1); thumbs();
    toast(L('Фото прибрано', 'Photo removed'), () => { o.photos.splice(i, 0, p); if ($('#thumbs')) thumbs(); });
  }; });
}

async function api(path, body, signal) {
  let res;
  try {
    res = await fetch(`${path}?lang=${lang}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new Error(L("Немає зв'язку із сервером. Перевірте інтернет і спробуйте ще раз.", "Can't reach the server. Check your connection and try again."));
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(data?.error || L('Сервер не відповів як слід. Спробуйте ще раз.', 'The server did not respond properly. Please try again.'));
  return data;
}

function fail(input, box, text) {
  $(box).textContent = text; $(box).hidden = !text;
  if (input) $(input).setAttribute('aria-invalid', !!text);
  return !text;
}

const go = step => { o.step = step; order(); main.focus({ preventScroll: true }); scrollTo(0, 0); };

function order() {
  const names = L(['Ідея', 'Ескіз', 'Заявка'], ['Idea', 'Sketch', 'Request']);
  const head = `<ol class="stepper">${names.map((n, i) => `<li class="${i + 1 === o.step ? 'on' : i + 1 < o.step ? 'was' : ''}"${i + 1 === o.step ? ' aria-current="step"' : ''}>${i === 1 && o.skip && o.step === 3 ? L('2. Без ескізу', '2. No sketch') : i + 1 < o.step ? `<button data-go="${i + 1}">${i + 1}. ${n}</button>` : `${i + 1}. ${n}`}</li>`).join('')}</ol>`;
  main.innerHTML = `<section class="band"><div class="order">${o.sentId ? '' : head}<div id="step"></div></div></section>`;
  $$('[data-go]').forEach(b => { b.onclick = () => { job?.abort(); go(+b.dataset.go); }; });
  (o.sentId ? sent : [idea, sketch, review][o.step - 1])();
}

function idea() {
  $('#step').innerHTML = `<h1>${L('Що змоделювати?', 'What should I model?')}</h1><p>${L('Достатньо опису або фото. Найкраще працює і те, й інше.', 'A description or a photo is enough. Both together work best.')}</p>
    ${restored ? `<p class="note">${L('Ми зберегли текст із минулого разу.', 'We kept your text from last time.')} <button class="link" id="clear">${L('Почати з чистого аркуша', 'Start fresh')}</button></p>` : ''}
    <div class="group"><label for="text">${L('Опис', 'Description')}</label><textarea id="text" maxlength="1500" aria-describedby="text-hint text-err" placeholder="${L('Що це, як виглядає, для чого потрібне', 'What it is, how it looks, what it is for')}">${esc(o.text)}</textarea>
      <div class="hint" id="text-hint"><span>${L('Згадайте форму, деталі та призначення', 'Mention shape, details and purpose')}</span><span id="left"></span></div><p class="err" id="text-err" role="alert" hidden></p>
      <p class="lab" style="margin-top:16px">${L('Приклади, щоб почати', 'Examples to get started')}</p><div class="chips">${EXAMPLES().map(t => `<button class="chip" data-ex="${esc(t)}">${esc(t)}</button>`).join('')}</div></div>
    <div class="group"><span class="lab">${L('Фото, до трьох', 'Photos, up to three')}</span><div class="drop" id="drop"><button class="btn line small" id="choose">${L('Вибрати фото', 'Choose photos')}</button><span class="note">${L('або перетягніть сюди чи вставте Ctrl+V', 'or drop them here, or paste with Ctrl+V')}</span><input type="file" id="file" accept="image/*" multiple hidden></div><div class="thumbs" id="thumbs"></div></div>
    <div class="group" role="group" aria-label="${L('Приблизний розмір', 'Approximate size')}"><span class="lab">${L('Приблизний розмір', 'Approximate size')}</span><div class="chips">${SIZES.map(s => `<button class="chip" data-size="${s}">${sizeName(s)}</button>`).join('')}</div></div>
    <div class="actions"><a class="btn line" href="#/">${L('На головну', 'Home')}</a><div class="row"><button class="btn line" id="direct"></button><button class="btn" id="next">${L('Намалювати ескіз', 'Draw a sketch')}</button></div></div><p class="note" id="direct-note" style="margin-top:16px">${L('Уже маєте зображення? Додайте його вище й надішліть одразу, без генерації.', 'Already have an image? Add it above and send it right away, no sketch needed.')}</p>`;
  const text = $('#text');
  const count = () => { $('#left').textContent = `${text.value.length} / 1500`; };
  const setText = v => { text.value = v; o.text = v; saveDraft(); count(); fail('#text', '#text-err', ''); };
  text.oninput = () => setText(text.value);
  $$('[data-ex]').forEach(b => { b.onclick = () => { const old = o.text; setText(b.dataset.ex); text.focus(); if (old.trim() && old !== b.dataset.ex) toast(L('Опис замінено прикладом', 'Description replaced with the example'), () => { o.text = old; if ($('#text')) setText(old); }); }; });
  if ($('#clear')) $('#clear').onclick = () => { const old = { ...o }; Object.assign(o, blank()); restored = false; saveDraft(); order(); toast(L('Чернетку очищено', 'Draft cleared'), () => { Object.assign(o, old); saveDraft(); if (location.hash === '#/order') order(); }); };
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
    if (!fail('#text', '#text-err', ok ? '' : L('Опишіть ідею хоча б кількома словами або додайте фото.', 'Describe your idea in a few words or add a photo.'))) return text.focus();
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
  g.font = '700 34px Rubik, sans-serif'; g.fillText(L('Тут буде ескіз', 'Your sketch will be here'), 320, 150);
  g.font = '500 25px Onest, sans-serif';
  const lines = [''];
  for (const word of (change ? `${o.text}. ${L('Змінити', 'Change')}: ${change}` : o.text || L('За вашим фото', 'Based on your photo')).split(/\s+/)) {
    const next = `${lines.at(-1)} ${word}`.trim();
    if (g.measureText(next).width > 520) lines.push(word); else lines[lines.length - 1] = next;
  }
  if (lines.length > 8) lines.splice(8, lines.length, '…');
  lines.forEach((l, i) => g.fillText(l, 320, 215 + i * 36, 560));
  g.font = '400 20px Onest, sans-serif'; g.fillText(L('Демо-режим: справжній малюнок', 'Demo mode: the real drawing'), 320, 560); g.fillText(L("з'явиться після публікації сайту", "appears once the site is published"), 320, 588);
  return c.toDataURL('image/png');
}

async function generate(change = '') {
  if (job) return;
  const ctl = job = new AbortController(), since = Date.now();
  const inputs = JSON.stringify([o.text, o.photos.map(p => p.length)]);
  $('#stage').innerHTML = `<div class="wait"><progress aria-label="${L('Малюємо ескіз', 'Drawing the sketch')}"></progress><p role="status">${L('Малюємо ескіз…', 'Drawing the sketch…')}</p><p class="note" id="sec">${L('Зазвичай до 20 секунд', 'Usually under 20 seconds')}</p><button class="btn line small" id="stop">${L('Скасувати', 'Cancel')}</button></div>`;
  $('#problem').innerHTML = '';
  $('#stop').onclick = () => ctl.abort();
  $$('[data-idle]').forEach(b => { b.disabled = true; });
  lockLang(true);
  const clock = setInterval(() => { if ($('#sec')) $('#sec').textContent = L(`Минуло ${Math.round((Date.now() - since) / 1000)} с`, `${Math.round((Date.now() - since) / 1000)} s elapsed`); }, 1000);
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
    clearInterval(clock); job = null; lockLang(false);
    if ($('#stage')) sketchState();
  }
}

function sketchState() {
  const s = o.sketches[o.chosen];
  $('#stage').innerHTML = s ? `<img src="${s.image}" alt="${L('Ескіз за вашим описом, варіант', 'Sketch from your description, version')} ${o.chosen + 1}">` : `<div class="wait"><p>${L('Ескізу ще немає.', 'No sketch yet.')}</p><button class="btn" id="first">${L('Намалювати ескіз', 'Draw a sketch')}</button></div>`;
  if ($('#first')) $('#first').onclick = () => generate();
  $('#variants').innerHTML = o.sketches.length > 1 ? `<span class="lab" style="margin-top:16px">${L('Ваші варіанти', 'Your versions')}</span><div class="row">${o.sketches.map((x, i) => `<button class="pick" data-pick="${i}" aria-pressed="${i === o.chosen}" aria-label="${L('Варіант', 'Version')} ${i + 1}"><img src="${x.image}" alt=""></button>`).join('')}</div>` : '';
  $$('[data-pick]').forEach(b => { b.onclick = () => { o.chosen = +b.dataset.pick; sketchState(); }; });
  $$('[data-idle]').forEach(b => { b.disabled = false; });
  $('#ok').disabled = $('#apply').disabled = $('#again').disabled = !s;
}

function sketch() {
  $('#step').innerHTML = `<h1>${L('Так це може виглядати', 'This is how it could look')}</h1><p>${L('Ескіз малює штучний інтелект. Він показує загальну ідею, а деталі готової моделі можуть відрізнятися.', 'The sketch is drawn by AI. It shows the general idea, and details of the finished model may differ.')}</p><div id="problem"></div>
    <div class="duo"><div><div class="stage" id="stage"></div><div id="variants"></div></div>
    <div><div class="group"><label for="change">${L('Що змінити?', 'What should change?')}</label><textarea id="change" maxlength="500" style="min-height:100px" placeholder="${L('Наприклад: зроби вуха довшими й додай підставку', 'For example: make the ears longer and add a base')}"></textarea><p class="err" id="change-err" role="alert" hidden></p>
      <div class="row" style="margin-top:12px"><button class="btn line small" id="apply" data-idle>${L('Змінити ескіз', 'Change the sketch')}</button><button class="btn line small" id="again" data-idle>${L('Інший варіант', 'Another version')}</button></div></div>
      <p class="note">${L('Попередні варіанти не зникають: до них можна повернутися.', 'Earlier versions are kept, so you can go back to them.')}</p></div></div>
    <div class="actions"><button class="btn line" id="back">${L('Назад до опису', 'Back to description')}</button><div class="row"><button class="link" id="skip-sketch" data-idle>${L('Надіслати без ескізу', 'Send without a sketch')}</button><button class="btn" id="ok" data-idle>${L('Подобається, далі', 'I like it, continue')}</button></div></div>`;
  $('#back').onclick = () => { job?.abort(); go(1); };
  $('#ok').onclick = () => go(3);
  $('#skip-sketch').onclick = () => { o.chosen = -1; go(3); };
  $('#again').onclick = () => generate();
  $('#change').oninput = () => fail('#change', '#change-err', '');
  $('#apply').onclick = () => { const v = $('#change').value.trim(); if (!fail('#change', '#change-err', v ? '' : L('Напишіть, що саме змінити.', 'Tell us what to change.'))) return $('#change').focus(); generate(v); };
  sketchState();
  const inputs = JSON.stringify([o.text, o.photos.map(p => p.length)]);
  if (!o.sketches.length || (o.chosen >= 0 && o.sketches.at(-1).inputs !== inputs)) generate();
}

function review() {
  const s = o.sketches[o.chosen];
  $('#step').innerHTML = `<h1>${L('Перевірте й надішліть', 'Check and send')}</h1><div id="problem"></div><form class="duo" id="form" novalidate><div>
      <div class="group"><label for="name">${L("Ваше ім'я", "Your name")}</label><input class="field" id="name" autocomplete="name" maxlength="80" value="${esc(o.name)}" aria-describedby="name-err"><p class="err" id="name-err" role="alert" hidden></p></div>
      <div class="group"><label for="email">${L('Електронна пошта', 'Email')}</label><input class="field" id="email" type="email" autocomplete="email" maxlength="120" value="${esc(o.email)}" aria-describedby="email-hint email-err"><p class="hint" id="email-hint">${L('Сюди я напишу про ціну й готовність моделі', 'I will write here about the price and when the model is ready')}</p><p class="err" id="email-err" role="alert" hidden></p></div>
      <div class="group"><label for="comment">${L('Коментар, за бажанням', 'Comment, optional')}</label><textarea id="comment" maxlength="1000" style="min-height:90px">${esc(o.comment)}</textarea></div>
      <div class="group"><label class="agree" style="font-weight:400"><input type="checkbox" id="consent"${o.consent ? ' checked' : ''} aria-describedby="consent-err"><span>${L('Розумію, що готову модель буде опубліковано на Cults3D, де її зможу купити я та інші люди.', 'I understand that the finished model will be published on Cults3D, where I and other people can buy it.')}</span></label><p class="err" id="consent-err" role="alert" hidden></p></div></div>
    <aside class="sum"><h3>${L('Ваше замовлення', 'Your order')}</h3>${s ? `<img src="${s.image}" alt="${L('Обраний ескіз', 'Chosen sketch')}">` : o.photos.length ? `<p>${L('Без ескізу, за вашим фото', 'No sketch, based on your photo')}</p>${o.photos.map((p, i) => `<img src="${p}" alt="${L('Ваше фото', 'Your photo')} ${i + 1}">`).join('')}` : `<p>${L('Без ескізу', 'No sketch')}</p>`}<dl><dt>${L('Опис', 'Description')}</dt><dd>${esc(o.text || L('Лише фото', 'Photo only'))}</dd><dt>${L('Розмір', 'Size')}</dt><dd>${esc(sizeName(o.size))}</dd><dt>${L('Фото', 'Photos')}</dt><dd>${o.photos.length || L('немає', 'none')}</dd></dl><button type="button" class="link" id="edit">${L('Змінити опис', 'Edit description')}</button></aside></form>
    <div class="actions"><button class="btn line" id="back">${o.skip ? L('Назад до опису', 'Back to description') : L('Назад до ескізу', 'Back to sketch')}</button><button class="btn" id="send" form="form">${L('Надіслати заявку', 'Send request')}</button></div>`;
  for (const k of ['name', 'email', 'comment']) $(`#${k}`).oninput = e => { o[k] = e.target.value; saveDraft(); if ($(`#${k}-err`)) fail(`#${k}`, `#${k}-err`, ''); };
  $('#consent').onchange = e => { o.consent = e.target.checked; fail('#consent', '#consent-err', ''); };
  $('#edit').onclick = () => go(1);
  $('#back').onclick = () => go(o.skip ? 1 : 2);
  $('#form').onsubmit = async e => {
    e.preventDefault();
    if (sending) return;
    const checks = [
      ['name', o.name.trim() ? '' : L("Вкажіть ім'я, щоб було зрозуміло, як до вас звертатися.", "Enter your name so I know how to address you.")],
      ['email', /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(o.email.trim()) ? '' : L('Перевірте адресу. Вона має виглядати як ivan@gmail.com.', 'Check the address. It should look like john@gmail.com.')],
      ['consent', o.consent ? '' : L('Поставте позначку, щоб продовжити.', 'Tick the box to continue.')],
    ];
    checks.forEach(([k, msg]) => fail(`#${k}`, `#${k}-err`, msg));
    const bad = checks.find(c => c[1]);
    if (bad) return $(`#${bad[0]}`).focus();
    sending = true; lockLang(true); $('#send').disabled = true; $('#send').textContent = L('Надсилаємо…', 'Sending…'); $('#problem').innerHTML = '';
    const locked = $$('#form input, #form textarea, #edit, #back, [data-go]'); locked.forEach(x => { x.disabled = true; });
    try {
      if (demo) await new Promise(r => setTimeout(r, 900));
      const { id } = demo ? { id: L('3D-ДЕМО', '3D-DEMO') } : await api('/api/order', { text: o.text, size: o.size, name: o.name, email: o.email, comment: o.comment, consent: o.consent, photos: o.photos, sketch: s?.image });
      const keep = { name: o.name, email: o.email };
      Object.assign(o, blank(), keep, { sentId: id }); restored = false; saveDraft();
      if (location.hash === '#/order') go(1); else toast(L(`Заявку ${id} надіслано`, `Request ${id} sent`));
    } catch (err) {
      if (!$('#send')) return toast(L('Заявку не надіслано. Поверніться до замовлення й спробуйте ще раз.', 'Your request was not sent. Go back to the order and try again.'));
      locked.forEach(x => { x.disabled = false; }); $('#send').disabled = false; $('#send').textContent = L('Надіслати ще раз', 'Send again');
      $('#problem').innerHTML = `<div class="alert" role="alert"><p>${esc(err.message)}</p>${config.contactEmail ? `<p>${L('Або напишіть на', 'Or write to')} <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>.</p>` : ''}</div>`;
      scrollTo(0, 0);
    } finally { sending = false; lockLang(false); }
  };
}

function sent() {
  $('#step').innerHTML = `<h1>${demo ? L('Так виглядатиме підтвердження', 'This is how the confirmation will look') : L('Заявку надіслано', 'Request sent')}</h1><p class="num">${esc(o.sentId)}</p><p>${L('Збережіть цей номер: він знадобиться, якщо захочете щось уточнити.', 'Keep this number in case you want to ask about your order.')}</p>
    <h2>${L('Що далі', 'What happens next')}</h2><ol><li>${L('Я перегляну заявку й напишу на', 'I will review your request and write to')} ${esc(o.email)}.</li><li>${L('Зроблю модель для друку.', 'I will make the printable model.')}</li><li>${L('Опублікую її на Cults3D і надішлю посилання для покупки.', 'I will publish it on Cults3D and send you the link to buy it.')}</li></ol>
    <div class="actions"><button class="btn line" id="more">${L('Замовити ще одну', 'Order another one')}</button><a class="btn" href="#/models">${L('Дивитися моделі', 'Browse models')}</a></div>`;
  $('#more').onclick = () => { o.sentId = ''; go(1); };
}

/* ---------- допомога ---------- */
function help() {
  const faq = L([
    ['Скільки коштує модель на замовлення?', 'Ціна залежить від складності. Після заявки я напишу вам на пошту, і лише тоді ви вирішуєте, чи купувати.'],
    ['Де я отримаю файл?', 'На Cults3D. Коли модель готова, я публікую її там і надсилаю вам посилання. Оплата й завантаження відбуваються на Cults3D.'],
    ['Чи побачать мою модель інші?', "Так, готова модель з'являється у відкритому продажу на Cults3D. Якщо вам потрібна приватна модель, напишіть про це в коментарі до заявки."],
    ['Чи буде модель точно такою, як ескіз?', 'Ескіз показує ідею. Деякі деталі доведеться змінити, щоб модель надійно друкувалася.'],
    ['Ескіз не подобається. Що робити?', 'Напишіть, що змінити, або попросіть інший варіант. Можна також надіслати заявку без ескізу.'],
    ['Де інструкція зі збірки?', "На сторінці моделі, під описом. У каталозі натисніть «З інструкцією», щоб побачити всі такі моделі."],
    ['Чи можна надіслати своє зображення без генерації?', 'Так. Додайте фото на першому кроці й натисніть «Надіслати моє фото без ескізу».'],
    ['Що відбувається з моїми фото?', "Якщо ви малюєте ескіз, перше фото обробляє сервіс Cloudflare. Після надсилання заявки всі фото приходять мені на пошту. На сайті вони не публікуються."],
  ], [
    ['How much does a custom model cost?', 'It depends on complexity. After your request I will email you, and only then do you decide whether to buy.'],
    ['Where do I get the file?', 'On Cults3D. When the model is ready, I publish it there and send you the link. Payment and download happen on Cults3D.'],
    ['Will other people see my model?', 'Yes, the finished model goes on public sale on Cults3D. If you need a private model, say so in the comment to your request.'],
    ['Will the model look exactly like the sketch?', 'The sketch shows the idea. Some details have to change so that the model prints reliably.'],
    ['I do not like the sketch. What can I do?', 'Say what to change or ask for another version. You can also send your request without a sketch.'],
    ['Where are the assembly instructions?', 'On the model page, below the description. In the catalogue, press “With instructions” to see all such models.'],
    ['Can I send my own image without generating one?', 'Yes. Add a photo in the first step and press “Send my photo without a sketch”.'],
    ['What happens to my photos?', 'If you draw a sketch, the first photo is processed by Cloudflare. After you send the request, all photos are emailed to me. They are not published on this site.'],
  ]);
  main.innerHTML = `<section class="band"><div class="order"><h1>${L('Допомога', 'Help')}</h1>${faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join('')}
    <p style="margin-top:32px">${config.contactEmail ? `${L('Не знайшли відповіді? Напишіть на', 'Did not find an answer? Write to')} <a href="mailto:${esc(config.contactEmail)}">${esc(config.contactEmail)}</a>.` : `${L('Не знайшли відповіді? Напишіть мені через', 'Did not find an answer? Message me on')} <a href="${esc(config.cultsUrl)}" target="_blank" rel="noopener">Cults3D</a>.`}</p></div></section>`;
}

/* ---------- навігація ---------- */
function route(first) {
  const [, page = '', arg = ''] = location.hash.split('/');
  job?.abort(); redraw = null;
  document.title = `${{ models: L('Моделі', 'Models'), order: L('Замовити модель', 'Order a model'), help: L('Допомога', 'Help') }[page] || L('3D-моделі для друку', '3D models for printing')} – ${siteName()}`;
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
$$('[data-lang]').forEach(b => { b.onclick = () => setLang(b.dataset.lang); });
applyLang();
$('#cults').href = config.cultsUrl;
if (config.contactEmail) { $('#mail').href = `mailto:${config.contactEmail}`; $('#mail').hidden = false; }

if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) {
  demo = (await fetch('/api/sketch', { method: 'POST', body: '{}' }).catch(() => ({ status: 404 }))).status === 404;
  $('#demo').hidden = !demo;
}
await load();
route(true);
