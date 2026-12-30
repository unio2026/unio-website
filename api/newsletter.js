import { createHmac, timingSafeEqual } from 'node:crypto';

const origin = 'https://unio.today';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const copy = {
  en: { title: 'Free UNIO Today email updates', email: 'Email address', join: 'Send confirmation email', check: 'Check your inbox for a confirmation link.', confirm: 'Confirm my subscription', done: 'You’re subscribed to UNIO Today email updates.', bad: 'This link is invalid or expired. Start a new signup.', error: 'Something went wrong. Please try again.', consent: 'Get an email when new writing is published. Unsubscribe at any time.', privacy: 'Privacy', home: 'Back to UNIO Today' },
  es: { title: 'Avisos gratis de UNIO Today', email: 'Correo electrónico', join: 'Enviar correo de confirmación', check: 'Revisa tu bandeja de entrada para confirmar.', confirm: 'Confirmar mi suscripción', done: 'Ya estás en la lista de avisos de UNIO Today.', bad: 'Este enlace no es válido o ya venció. Vuelve a registrarte.', error: 'Algo salió mal. Inténtalo de nuevo.', consent: 'Recibe un correo cuando se publique algo nuevo. Puedes cancelar cuando quieras.', privacy: 'Privacidad', home: 'Volver a UNIO Today' },
};

function signature(payload) {
  return createHmac('sha256', process.env.RESEND_API_KEY).update(payload).digest('base64url');
}

function readToken(token, lang) {
  if (typeof token !== 'string' || !/^[\w-]{1,600}\.[\w-]{43}$/.test(token)) return null;
  const [payload, mac] = token.split('.');
  if (!timingSafeEqual(Buffer.from(mac), Buffer.from(signature(payload)))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.lang === lang && data.exp > Date.now() ? data.email : null;
  } catch {
    return null;
  }
}

async function resend(path, body, idempotencyKey) {
  const key = path === '/emails'
    ? process.env.RESEND_API_KEY
    : process.env.UNIO_RESEND_CONTACTS_API_KEY || process.env.RESEND_API_KEY;
  const headers = { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  return fetch('https://api.resend.com' + path, {
    method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(8000),
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  const lang = req.query.lang === 'es' ? 'es' : 'en';
  const t = copy[lang];
  const home = lang === 'es' ? '/es' : '/';
  const action = '/api/newsletter?lang=' + lang;
  const segment = process.env['UNIO_NEWSLETTER_SEGMENT_' + lang.toUpperCase()];
  const page = (status, content) => res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').end(
    '<!doctype html><html lang="' + lang + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + t.title +
    '</title><style>body{margin:10vh auto;padding:0 1.25rem;max-width:34rem;background:#f4efe6;color:#241e19;font:1.12rem/1.55 system-ui}h1{font:2.6rem Georgia,serif}input,button{font:inherit;padding:.55rem;margin:.5rem 0;max-width:100%;box-sizing:border-box}button{background:#241e19;color:white;border:0}a{color:inherit}</style><main><h1>' +
    t.title + '</h1>' + content + '<p><a href="' + home + '#subscribe">' + t.home + '</a></p></main></html>');
  if (!process.env.RESEND_API_KEY || !segment) return page(503, '<p>' + t.error + '</p>');
  if (req.method === 'GET') {
    const token = req.query.token;
    if (token !== undefined) {
      if (!readToken(token, lang)) return page(400, '<p>' + t.bad + '</p><a href="' + action + '">' + t.join + '</a>');
      return page(200, '<form method="post" action="' + action + '"><input type="hidden" name="token" value="' + token + '"><button>' + t.confirm + '</button></form>');
    }
    return page(200, '<p>' + t.consent + '</p><form method="post" action="' + action + '"><label for="email">' + t.email + '</label><br><input id="email" type="email" name="email" autocomplete="email" maxlength="254" required><br><button>' + t.join + '</button></form><p><a href="/privacy.html">' + t.privacy + '</a></p>');
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }
  if (req.headers.origin !== origin) {
    return page(403, '<p>' + t.error + '</p><p><a href="' + action + '">' + t.join + '</a></p>');
  }
  const body = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {};
  try {
    if (body.token !== undefined) {
      const email = readToken(body.token, lang);
      if (!email) return page(400, '<p>' + t.bad + '</p>');
      const existing = await resend('/contacts/' + encodeURIComponent(email));
      if (existing.ok) {
        const contact = await existing.json();
        // A confirmed request may add a language, but must respect a prior global opt-out.
        if (contact.unsubscribed) return page(409, '<p>' + t.error + '</p>');
        const added = await resend('/contacts/' + encodeURIComponent(contact.id) + '/segments/' + encodeURIComponent(segment), {});
        if (!added.ok && added.status !== 409) throw Error('Resend segment assignment failed (' + added.status + ')');
      } else if (existing.status === 404) {
        const created = await resend('/contacts', { email, segments: [{ id: segment }] });
        if (!created.ok) throw Error('Resend contact creation failed (' + created.status + ')');
      } else {
        throw Error('Resend contact lookup failed (' + existing.status + ')');
      }
      return page(200, '<p>' + t.done + '</p>');
    }
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (email.length > 254 || !emailPattern.test(email)) return page(400, '<p>' + t.error + '</p>');
    const hour = Math.floor(Date.now() / 3600000);
    const payload = Buffer.from(JSON.stringify({ email, lang, exp: (hour + 24) * 3600000 })).toString('base64url');
    const token = payload + '.' + signature(payload);
    const sent = await resend('/emails', {
      from: 'UNIO Today <journal@unio.today>', to: [email], subject: t.confirm,
      text: t.confirm + '\n\n' + origin + action + '&token=' + token,
    }, 'newsletter-confirm/' + signature(payload));
    if (!sent.ok) throw Error('Resend confirmation email failed');
    return page(200, '<p>' + t.check + '</p>');
  } catch (error) {
    console.error('Newsletter provider request failed', /^Resend (?:segment assignment|contact creation|contact lookup) failed \(\d{3}\)$/.test(error.message) ? error.message : error.name);
    return page(502, '<p>' + t.error + '</p>');
  }
}
