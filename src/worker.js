// Серверна частина сайту (Cloudflare Worker).
// POST /api/sketch - малює ескіз за описом і/або фото
// POST /api/order  - надсилає замовлення на вашу пошту
const MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
const MAX_BODY = 12 * 1024 * 1024;
const SIZES = ['до 5 см', '5–15 см', '15–25 см', 'понад 25 см', 'ще не знаю'];

class UserError extends Error {
  constructor(status, uk, en) { super(uk); this.status = status; this.en = en; }
}

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
const clean = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const esc = s => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);

function parseImage(v) {
  const m = typeof v === 'string' && v.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+=*)$/);
  return m ? { ext: m[1] === 'jpeg' ? 'jpg' : m[1], type: `image/${m[1]}`, base64: m[2] } : null;
}

function toBlob(img) {
  return new Blob([Uint8Array.from(atob(img.base64), c => c.charCodeAt(0))], { type: img.type });
}

export function buildPrompt({ text, change, hasImage }) {
  const style = 'Studio product photo of one single 3D-printed object made of matte plastic, faint print layer lines, ' +
    'whole object visible, soft light, plain light background, no text, no watermark.';
  if (change) return `Edit the object in the reference image. Requested change: ${change}. Keep everything else the same. Object description: ${text || 'see image'}. ${style}`;
  if (hasImage) return `Turn the main subject of the reference image into a 3D-printable model. ${text ? `Customer wishes: ${text}.` : ''} ${style}`;
  return `${text}. ${style}`;
}

async function sketch(body, env) {
  const text = clean(body.text, 1500);
  const change = clean(body.change, 500);
  const image = parseImage(body.image);
  if (!text && !image) throw new UserError(400, 'Опишіть ідею або додайте фото.', 'Describe your idea or add a photo.');
  if (!env.AI) throw new UserError(503, 'Генератор ескізів ще не підключено. Замовлення можна надіслати й без ескізу.', 'The sketch generator is not connected yet. You can still send your request without a sketch.');

  const form = new FormData();
  form.append('prompt', buildPrompt({ text, change, hasImage: !!image }));
  form.append('width', '1024');
  form.append('height', '1024');
  if (image) form.append('input_image_0', toBlob(image), `reference.${image.ext}`);
  const packed = new Response(form);

  let out;
  try {
    out = await env.AI.run(MODEL, { multipart: { body: packed.body, contentType: packed.headers.get('content-type') } });
  } catch (e) {
    console.error('sketch failed', e);
    throw new UserError(502, 'Не вдалося намалювати ескіз. Спробуйте ще раз, перефразуйте опис або надішліть замовлення без ескізу.', 'The sketch could not be drawn. Try again, reword the description or send your request without a sketch.');
  }
  if (!out?.image) throw new UserError(502, 'Генератор не повернув зображення. Спробуйте ще раз.', 'The generator returned no image. Please try again.');
  const type = out.image.startsWith('iVBOR') ? 'png' : out.image.startsWith('UklGR') ? 'webp' : 'jpeg';
  return json({ image: `data:image/${type};base64,${out.image}` });
}

async function order(body, env, en) {
  const o = {
    text: clean(body.text, 1500), name: clean(body.name, 80), email: clean(body.email, 120),
    comment: clean(body.comment, 1000), size: SIZES.includes(body.size) ? body.size : SIZES[4],
    lang: en ? 'англійська' : 'українська',
  };
  const photos = (Array.isArray(body.photos) ? body.photos : []).slice(0, 3).map(parseImage).filter(Boolean);
  const picture = parseImage(body.sketch);
  if (!o.text && !photos.length) throw new UserError(400, 'У замовленні немає ні опису, ні фото.', 'The order has neither a description nor a photo.');
  if (!o.name) throw new UserError(400, "Вкажіть ім'я.", 'Enter your name.');
  if (!/^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/.test(o.email)) throw new UserError(400, 'Перевірте адресу пошти.', 'Check the email address.');
  if (body.consent !== true) throw new UserError(400, 'Підтвердьте, що модель можна опублікувати на Cults3D.', 'Confirm that the model may be published on Cults3D.');
  if (!env.RESEND_API_KEY || !env.ORDER_EMAIL) throw new UserError(503, 'Надсилання пошти ще не налаштовано.', 'Email sending is not set up yet.');

  // Однакове замовлення завжди має той самий номер, тому повторне натискання не створить дубль.
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([o, body.photos, body.sketch])));
  const key = [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, '0')).join('');
  const id = `3D-${key.slice(0, 6).toUpperCase()}`;

  const attachments = photos.map((p, i) => ({ filename: `photo-${i + 1}.${p.ext}`, content: p.base64, content_type: p.type, content_id: `photo-${i + 1}` }));
  if (picture) attachments.unshift({ filename: `sketch.${picture.ext}`, content: picture.base64, content_type: picture.type, content_id: 'sketch' });
  const row = (k, v) => `<tr><td style="padding:6px 16px 6px 0;color:#666;vertical-align:top">${k}</td><td style="padding:6px 0;white-space:pre-wrap">${esc(v)}</td></tr>`;
  const html = `<div style="font:16px/1.5 Arial,sans-serif;color:#1c1a17;max-width:640px">
<h2 style="margin:0 0 12px">Нове замовлення ${id}</h2>
<table style="border-collapse:collapse">${row('Замовник', o.name)}${row('Пошта', o.email)}${row('Мова замовника', o.lang)}${row('Опис', o.text || 'лише фото')}${row('Розмір', o.size)}${o.comment ? row('Коментар', o.comment) : ''}${row('Фото', photos.length ? `${photos.length}, у вкладенні` : 'немає')}</table>
${picture ? '<p>Ескіз, який схвалив замовник:</p><img src="cid:sketch" width="480" style="max-width:100%" alt="Ескіз">' : '<p><b>Замовник не малював ескіз.</b></p>'}
${photos.length ? `<p>Фото замовника:</p>${photos.map((_, i) => `<p><img src="cid:photo-${i + 1}" width="480" style="max-width:100%" alt="Фото ${i + 1}"></p>`).join('')}` : ''}
<p>Щоб відповісти замовнику, просто натисніть «Відповісти».</p></div>`;

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': key },
    body: JSON.stringify({
      from: env.MAIL_FROM || 'Замовлення 3D <onboarding@resend.dev>',
      to: [env.ORDER_EMAIL],
      reply_to: o.email,
      subject: `Замовлення ${id}: ${(o.text || 'за фото').replace(/\s+/g, ' ').slice(0, 60)}`,
      html, attachments,
    }),
  });
  if (!res.ok) {
    console.error('mail failed', res.status, await res.text());
    throw new UserError(502, 'Лист не надіслався. Ваші дані збережено на екрані, спробуйте ще раз за хвилину.', 'The email was not sent. Your details are still on the screen, try again in a minute.');
  }
  return json({ id });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    const en = url.searchParams.get('lang') === 'en';
    try {
      const handler = { '/api/sketch': sketch, '/api/order': order }[url.pathname];
      if (!handler) throw new UserError(404, 'Немає такої адреси.', 'No such address.');
      if (request.method !== 'POST') throw new UserError(405, 'Потрібен POST-запит.', 'A POST request is required.');
      if (request.headers.get('Origin') !== url.origin) throw new UserError(403, 'Запит має надходити із сайту.', 'The request must come from the site.');
      if (Number(request.headers.get('Content-Length')) > MAX_BODY) throw new UserError(413, 'Фото завеликі.', 'The photos are too large.');
      const limiter = handler === sketch ? env.SKETCH_LIMIT : env.ORDER_LIMIT;
      if (limiter) {
        const { success } = await limiter.limit({ key: request.headers.get('CF-Connecting-IP') || 'local' });
        if (!success) throw new UserError(429, 'Забагато спроб поспіль. Зачекайте хвилину й спробуйте знову.', 'Too many attempts in a row. Wait a minute and try again.');
      }
      const raw = await request.text();
      if (raw.length > MAX_BODY) throw new UserError(413, 'Фото завеликі.', 'The photos are too large.');
      let body;
      try { body = JSON.parse(raw); } catch { /* перевірка нижче */ }
      if (!body || typeof body !== 'object') throw new UserError(400, 'Некоректний запит.', 'Invalid request.');
      return await handler(body, env, en);
    } catch (e) {
      if (e instanceof UserError) return json({ error: en ? e.en : e.message }, e.status);
      console.error(e);
      return json({ error: en ? 'Something went wrong on the server. Please try again.' : 'Щось пішло не так на сервері. Спробуйте ще раз.' }, 500);
    }
  },
};
