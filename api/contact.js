import { createHmac, timingSafeEqual } from 'node:crypto';

const site = 'https://unio.today';
const inbox = 'hello@unio.today';
const emailPattern = /^[A-Za-z0-9.!#$%&'*+/=?^_{|}~-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const copy = {
  en: {
    title: 'Send a message', intro: 'Use this form for questions, feedback or anything you’d like to share with UNIO Today.',
    email: 'Your email', invalidEmail: 'Enter a valid email address.', message: 'Your message', send: 'Send message', sent: 'Thanks. Your message has been sent.',
    invalid: 'Enter a valid email address and a message of up to 4,000 characters.',
    error: 'We couldn’t complete your request. Please try again.', home: 'Back to UNIO Today', privacy: 'Privacy',
    direct: 'Email Cae directly', subscriber: 'Paid subscribers', checkout: 'Use the email address you used to subscribe.',
    verify: 'Send verification link', check: 'If this email has an active paid UNIO Today subscription, we’ll send a verification link.',
    expired: 'This link has expired or is invalid. Request a new one.', reveal: 'Show Cae’s email address',
    subject: 'Verify your UNIO Today subscriber email', back: 'Send a general message',
  },
  es: {
    title: 'Envía un mensaje', intro: 'Usa este formulario para hacer preguntas, dejarnos tus comentarios o compartir algo con UNIO Today.',
    email: 'Tu correo electrónico', invalidEmail: 'Escribe un correo válido.', message: 'Tu mensaje', send: 'Enviar mensaje', sent: 'Gracias. Tu mensaje fue enviado.',
    invalid: 'Escribe un correo válido y un mensaje de hasta 4.000 caracteres.',
    error: 'No pudimos completar tu solicitud. Inténtalo de nuevo.', home: 'Volver a UNIO Today', privacy: 'Privacidad',
    direct: 'Escríbele directamente a Cae', subscriber: 'Suscriptores de pago', checkout: 'Usa el correo electrónico con el que te suscribiste.',
    verify: 'Enviar enlace de verificación', check: 'Si este correo tiene una suscripción de pago activa a UNIO Today, enviaremos un enlace de verificación.',
    expired: 'Este enlace no es válido o ya venció. Solicita uno nuevo.', reveal: 'Ver el correo de Cae',
    subject: 'Verifica tu correo de suscriptor de UNIO Today', back: 'Enviar un mensaje general',
  },
};

const escapeHtml = (value) => value.replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const field = (body, key) => typeof body[key] === 'string' ? body[key].trim() : '';
const validEmail = (email) => email.length <= 254 && emailPattern.test(email);

function sign(value) {
  return createHmac('sha256', process.env.RESEND_API_KEY).update('unio-contact:' + value).digest('base64url');
}

function makeToken(email, lang, window) {
  const payload = Buffer.from(JSON.stringify({ email, lang, expires: (window + 3) * 300000 })).toString('base64url');
  return payload + '.' + sign(payload);
}

function verifiedEmail(token, lang) {
  if (!/^[\w-]{1,600}\.[\w-]{43}$/.test(token)) return null;
  const [payload, signature] = token.split('.');
  if (!timingSafeEqual(Buffer.from(signature), Buffer.from(sign(payload)))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.lang === lang && data.expires > Date.now() && validEmail(data.email) ? data.email : null;
  } catch {
    return null;
  }
}

async function* stripeList(resource, params) {
  const query = new URLSearchParams({ ...params, limit: '100' });
  for (;;) {
    const response = await fetch('https://api.stripe.com/v1/' + resource + '?' + query, {
      headers: { Authorization: 'Bearer ' + process.env.UNIO_STRIPE_CONTACT_KEY },
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error('Stripe list request failed');
    const page = await response.json();
    yield* page.data;
    if (!page.has_more) return;
    query.set('starting_after', page.data.at(-1).id);
  }
}

async function hasPaidSubscription(email) {
  for await (const customer of stripeList('customers', { email })) {
    for await (const subscription of stripeList('subscriptions', { customer: customer.id, status: 'active' })) {
      if (subscription.livemode && subscription.status === 'active' && !subscription.pause_collection &&
          subscription.items.data.some(({ price }) => price?.id === process.env.UNIO_STRIPE_CONTACT_PRICE)) return true;
    }
  }
  return false;
}

async function sendEmail(message, idempotencyKey) {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: 'Bearer ' + process.env.RESEND_API_KEY,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ from: 'UNIO Today <journal@unio.today>', ...message }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error('Contact email request failed');
}

export default async function handler(req, res) {
  const lang = req.query.lang === 'es' ? 'es' : 'en';
  const t = copy[lang];
  const home = lang === 'es' ? '/es' : '/';
  const privacy = lang === 'es' ? '/privacidad.html' : '/privacy.html';
  const contact = '/api/contact?lang=' + lang;
  const direct = contact + '&mode=subscriber';
  const isDirect = req.query.mode === 'subscriber';
  const action = isDirect ? direct : contact;
  const privateEmail = process.env.UNIO_SUBSCRIBER_CONTACT_EMAIL?.trim() || '';
  const configured = validEmail(privateEmail) && privateEmail.toLowerCase() !== inbox &&
    /^rk_live_/.test(process.env.UNIO_STRIPE_CONTACT_KEY ?? '') &&
    /^price_\w+$/.test(process.env.UNIO_STRIPE_CONTACT_PRICE ?? '');

  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
  const title = isDirect ? t.direct : t.title;
  function page(status, content) {
    return res.status(status).setHeader('Content-Type', 'text/html; charset=utf-8').end(
      `<!doctype html><html lang="${lang}"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${title} · UNIO Today</title><style>
      *{box-sizing:border-box}body{padding:0 1.25rem;margin:8vh auto;max-width:38rem;background:#f4efe6;color:#241e19;font:1.08rem/1.6 system-ui}
      h1,h2{font-family:Georgia,serif;font-weight:normal;line-height:1.15}h1{font-size:clamp(2.4rem,8vw,4rem);margin-bottom:.6em}
      a{color:inherit}label{display:block;margin-top:1rem}input,textarea,button{font:inherit;padding:.65rem;border:1px solid #746456}
      input,textarea{width:100%;background:#fffdf8;color:inherit}textarea{resize:vertical}button{background:#241e19;color:#f4efe6;cursor:pointer;margin-top:1rem}
      .extra{display:none}aside{margin-top:2rem;padding-top:1rem;border-top:1px solid #bbae9e}footer{margin-top:2rem;font-size:.9rem}
      </style><header><a href="${home}">UNIO Today</a></header><main><h1>${title}</h1>${content}</main>
      <footer><a href="${home}">${t.home}</a> · <a href="${privacy}">${t.privacy}</a></footer></html>`);
  }

  function form(notice = '', email = '', message = '') {
    const fields = `<label for="email">${t.email}</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" value="${escapeHtml(email)}" required>
      <div class="extra" aria-hidden="true"><label for="website">Website</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div>`;
    const messageField = `<label for="message">${t.message}</label><textarea id="message" name="message" rows="7" maxlength="4000" required>${escapeHtml(message)}</textarea>`;
    const other = isDirect
      ? `<p><a href="${contact}">${t.back}</a></p>`
      : configured ? `<aside><h2>${t.subscriber}</h2><a href="${direct}">${t.direct}</a></aside>` : '';
    return `<p>${isDirect ? t.checkout : t.intro}</p>${notice ? `<p role="alert">${notice}</p>` : ''}
      <form method="post" action="${action}">${fields}${isDirect ? '' : messageField}<button>${isDirect ? t.verify : t.send}</button></form>${other}`;
  }

  const retry = `<p><a href="${action}">${isDirect ? t.verify : t.title}</a></p>`;
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).end();
  }
  if (!process.env.RESEND_API_KEY || (isDirect && !configured)) {
    return page(503, `<p>${t.error}</p>${isDirect ? `<p><a href="${contact}">${t.back}</a></p>` : ''}`);
  }
  if (req.method === 'GET') {
    if (!isDirect || req.query.token === undefined) return page(200, form());
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    if (!verifiedEmail(token, lang)) return page(400, '<p>' + t.expired + '</p>' + retry);
    return page(200, `<form method="post" action="${direct}"><input type="hidden" name="token" value="${token}"><button>${t.reveal}</button></form>`);
  }
  if (req.headers.origin !== site) return page(403, '<p>' + t.error + '</p>' + retry);
  const body = typeof req.body === 'string' ? Object.fromEntries(new URLSearchParams(req.body)) : req.body || {};
  const email = field(body, 'email');
  const message = field(body, 'message');
  try {
    if (isDirect) {
      if (body.token !== undefined) {
        const verified = verifiedEmail(field(body, 'token'), lang);
        if (!verified || !await hasPaidSubscription(verified)) return page(400, '<p>' + t.expired + '</p>' + retry);
        return page(200, `<p><a href="mailto:${escapeHtml(encodeURIComponent(privateEmail).replace('%40', '@'))}">${escapeHtml(privateEmail)}</a></p>`);
      }
      if (!validEmail(email)) return page(400, form(t.invalidEmail, email.slice(0, 254)));
      if (!field(body, 'website') && await hasPaidSubscription(email)) {
        const token = makeToken(email, lang, Math.floor(Date.now() / 300000));
        await sendEmail({ to: [email], subject: t.subject, text: t.subject + '\n\n' + site + direct + '&token=' + token }, 'subscriber-contact/' + sign(token));
      }
      return page(200, '<p>' + t.check + '</p>');
    }
    if (!validEmail(email) || !message || message.length > 4000) {
      return page(400, form(t.invalid, email.slice(0, 254), message.slice(0, 4000)));
    }
    if (!field(body, 'website')) {
      const key = sign(JSON.stringify([lang, email, message, Math.floor(Date.now() / 86400000)]));
      await sendEmail({ to: [inbox], reply_to: email, subject: 'UNIO website message (' + lang + ')', text: message }, 'general-contact/' + key);
    }
    return page(200, '<p>' + t.sent + '</p>');
  } catch (error) {
    console.error('UNIO contact request failed', error.name);
    return page(502, isDirect ? '<p>' + t.error + '</p>' + retry : form(t.error, email.slice(0, 254), message.slice(0, 4000)));
  }
}
