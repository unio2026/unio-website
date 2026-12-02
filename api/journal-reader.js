import { createHmac, timingSafeEqual } from 'node:crypto';

const API_VERSION = '2026-11-18.endive';
const SESSION = '__Host-unio-reader';
const LIFECYCLE_EVENTS = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'customer.subscription.paused',
  'customer.subscription.resumed',
  'invoice.paid',
  'invoice.payment_failed',
]);

class RequestError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function config() {
  const settings = {
    origin: process.env.UNIO_READER_ORIGIN,
    db: process.env.UNIO_READER_SUPABASE_URL,
    publishable: process.env.UNIO_READER_SUPABASE_PUBLISHABLE_KEY,
    service: process.env.UNIO_READER_SUPABASE_SERVICE_KEY,
    stripe: process.env.UNIO_READER_STRIPE_KEY,
    price: process.env.UNIO_READER_STRIPE_PRICE_ID,
    portal: process.env.UNIO_READER_STRIPE_PORTAL_ID,
    webhook: process.env.UNIO_READER_STRIPE_WEBHOOK_SECRET,
  };
  if (process.env.UNIO_READER_ENABLED !== 'true' ||
      Object.values(settings).some(value => !value) ||
      !/^https:\/\/[^/]+$/.test(settings.origin) ||
      !/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(settings.db) ||
      !/^rk_(test|live)_/.test(settings.stripe) ||
      (process.env.VERCEL_ENV === 'production' && !settings.stripe.startsWith('rk_live_')) ||
      (process.env.VERCEL_ENV === 'preview' && !settings.stripe.startsWith('rk_test_'))) {
    throw new RequestError(503, 'unavailable');
  }
  settings.live = settings.stripe.startsWith('rk_live_');
  return settings;
}

async function request(url, options = {}) {
  const response = await fetch(url, { ...options, signal: AbortSignal.timeout(8000) });
  if (!response.ok) {
    const error = new Error('Provider request failed');
    error.providerStatus = response.status;
    throw error;
  }
  return response.json();
}

function provider(settings, path, key, options = {}) {
  return request(settings.db + path, {
    ...options,
    headers: { apikey: key, 'Content-Type': 'application/json', ...options.headers },
  });
}

function auth(settings, path, body, token) {
  return provider(settings, '/auth/v1/' + path, settings.publishable, {
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    ...(token ? { headers: { Authorization: 'Bearer ' + token } } : {}),
  });
}

function database(settings, path, options = {}) {
  const headers = { ...options.headers };
  if (!settings.service.startsWith('sb_secret_')) {
    headers.Authorization = 'Bearer ' + settings.service;
  }
  return provider(settings, '/rest/v1/' + path, settings.service, { ...options, headers });
}

function stripe(settings, path, { query, body, idempotencyKey } = {}) {
  const url = new URL('https://api.stripe.com/v1/' + path);
  if (query) url.search = new URLSearchParams(query);
  const headers = {
    Authorization: 'Bearer ' + settings.stripe,
    'Stripe-Version': API_VERSION,
  };
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  if (body) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  return request(url, {
    headers,
    ...(body ? { method: 'POST', body: new URLSearchParams(body) } : {}),
  });
}

function cookie(res, value, lifetime) {
  res.setHeader('Set-Cookie', SESSION + '=' + value +
    '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + lifetime);
}

async function reader(settings, req) {
  const token = req.headers.cookie?.split(';').map(cookie => cookie.trim())
    .find(cookie => cookie.startsWith(SESSION + '='))?.slice(SESSION.length + 1);
  if (!token || !/^[\w.-]+$/.test(token)) return null;
  try {
    const user = await auth(settings, 'user', null, token);
    return user.email_confirmed_at && user.email ? user : null;
  } catch (error) {
    if ([401, 403].includes(error.providerStatus)) return null;
    throw error;
  }
}

export function hasPaidAccess(subscription, price, live, now = Date.now() / 1000) {
  return subscription.livemode === live && subscription.status === 'active' &&
    !subscription.pause_collection &&
    (!subscription.cancel_at || subscription.cancel_at > now) &&
    subscription.latest_invoice?.status === 'paid' &&
    subscription.latest_invoice.amount_paid > 0 &&
    subscription.items?.data?.some(item => item.current_period_end > now &&
      item.price?.id === price && item.price.currency === 'gbp' &&
      item.price.unit_amount === 500 && item.price.recurring?.interval === 'month' &&
      item.price.recurring.interval_count === 1);
}

async function billing(settings, user) {
  const customers = await stripe(settings, 'customers', {
    query: { email: user.email, limit: '100' },
  });
  if (customers.has_more) throw new RequestError(409, 'billing_review');
  const eligible = customers.data.filter(customer =>
    customer.email === user.email &&
    (!customer.metadata?.unio_reader || customer.metadata.unio_reader === user.id));
  const links = await Promise.all(eligible.map(async customer => {
    const list = await stripe(settings, 'subscriptions', { query: {
      customer: customer.id, price: settings.price, status: 'all', limit: '100',
      'expand[]': 'data.latest_invoice',
    } });
    if (list.has_more) throw new RequestError(409, 'billing_review');
    return { customer, subscriptions: list.data };
  }));
  const active = links.filter(link => link.subscriptions.some(sub =>
    hasPaidAccess(sub, settings.price, settings.live)));
  const manageable = links.filter(link => link.subscriptions.length > 0);
  const ongoing = manageable.filter(link => link.subscriptions.some(sub =>
    !['canceled', 'incomplete_expired'].includes(sub.status)));
  return {
    active: active.length > 0,
    current: ongoing.length > 0,
    portalCustomer: (active.length === 1 ? active[0] :
      ongoing.length === 1 ? ongoing[0] : manageable.length === 1 ? manageable[0] : null)?.customer,
    checkoutCustomer: eligible.find(customer => customer.metadata?.unio_reader === user.id),
  };
}

async function issue(settings, slug, lang, access) {
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug ?? '') || slug.length > 120) {
    throw new RequestError(404, 'missing');
  }
  const select = ['slug', 'cover_path', 'published_at', 'title_' + lang, 'preview_' + lang,
    'cover_alt_' + lang];
  if (access) select.push('body_' + lang);
  const query = new URLSearchParams({
    slug: 'eq.' + slug, select: select.join(','), published_at: 'lte.' + new Date().toISOString(),
  });
  const [entry] = await database(settings, 'journal_personal_issues?' + query);
  if (!entry) throw new RequestError(404, 'missing');
  return {
    title: entry['title_' + lang],
    preview: entry['preview_' + lang],
    cover: entry.cover_path,
    alt: entry['cover_alt_' + lang],
    ...(access ? { paragraphs: entry['body_' + lang] } : {}),
  };
}

async function archive(settings, lang) {
  const query = new URLSearchParams({
    select: ['slug', 'cover_path', 'title_' + lang, 'preview_' + lang, 'cover_alt_' + lang].join(','),
    published_at: 'lte.' + new Date().toISOString(), order: 'published_at.desc,slug.asc',
  });
  const issues = [];
  const pageSize = 100;
  for (let offset = 0; ; offset += pageSize) {
    query.set('offset', String(offset));
    query.set('limit', String(pageSize));
    const page = await database(settings, 'journal_personal_issues?' + query);
    issues.push(...page.map(entry => ({
      slug: entry.slug, title: entry['title_' + lang], preview: entry['preview_' + lang],
      cover: entry.cover_path, alt: entry['cover_alt_' + lang],
    })));
    if (page.length < pageSize) return { issues };
  }
}

async function rawBody(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    const bytes = Buffer.from(chunk);
    size += bytes.length;
    if (size > 256_000) throw new RequestError(413, 'invalid');
    chunks.push(bytes);
  }
  return Buffer.concat(chunks);
}

export function parseStripeEvent(raw, signature, secret, now = Date.now() / 1000) {
  const fields = typeof signature === 'string' ? signature.split(',') : [];
  const timestamp = fields.find(field => /^t=\d+$/.test(field))?.slice(2);
  if (!timestamp || Math.abs(now - Number(timestamp)) > 300) {
    throw new RequestError(400, 'invalid_signature');
  }
  const expected = createHmac('sha256', secret).update(timestamp + '.').update(raw).digest();
  const valid = fields.filter(field => /^v1=[\da-f]{64}$/i.test(field)).some(field =>
    timingSafeEqual(expected, Buffer.from(field.slice(3), 'hex')));
  if (!valid) throw new RequestError(400, 'invalid_signature');
  try {
    return JSON.parse(raw);
  } catch {
    throw new RequestError(400, 'invalid');
  }
}

async function webhook(settings, req) {
  const event = parseStripeEvent(await rawBody(req), req.headers['stripe-signature'], settings.webhook);
  if (event.livemode !== settings.live || !/^evt_[\w]+$/.test(event.id ?? '')) {
    throw new RequestError(400, 'invalid');
  }
  if (LIFECYCLE_EVENTS.has(event.type)) {
    // Entitlements read Stripe's current state. Late events cannot regrant access.
    await database(settings, 'journal_billing_events?on_conflict=event_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify({ event_id: event.id, event_type: event.type }),
    });
  }
  return { received: true };
}

async function post(settings, req, res, action) {
  if (req.headers.origin !== settings.origin) throw new RequestError(403, 'wrong_origin');
  let input;
  try {
    input = JSON.parse((await rawBody(req)).toString());
  } catch (error) {
    if (error instanceof RequestError) throw error;
    throw new RequestError(400, 'invalid');
  }
  const lang = input?.lang === 'es' ? 'es' : 'en';
  const returnUrl = settings.origin + '/reader.html?lang=' + lang;
  if (action === 'logout') {
    cookie(res, '', 0);
    return {};
  }
  if (action === 'otp' || action === 'verify') {
    const email = typeof input?.email === 'string' ? input.email.trim().toLowerCase() : '';
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new RequestError(400, 'invalid_email');
    }
    if (action === 'otp') {
      try {
        await auth(settings, 'otp', { email, create_user: true, data: { journal_language: lang } });
      } catch (error) {
        if (error.providerStatus === 429) throw new RequestError(429, 'slow_down');
        throw error;
      }
      return {};
    }
    if (!/^\d{6}$/.test(input?.code ?? '')) throw new RequestError(400, 'invalid_code');
    let session;
    try {
      session = await auth(settings, 'verify', { email, token: input.code, type: 'email' });
    } catch (error) {
      if ([400, 401, 403, 422].includes(error.providerStatus)) throw new RequestError(400, 'invalid_code');
      if (error.providerStatus === 429) throw new RequestError(429, 'slow_down');
      throw error;
    }
    if (!session.access_token || !session.expires_in) throw new Error('Invalid auth session');
    cookie(res, session.access_token, Math.min(3600, session.expires_in));
    return {};
  }
  if (!['checkout', 'portal'].includes(action)) throw new RequestError(404, 'missing');
  const user = await reader(settings, req);
  if (!user) throw new RequestError(401, 'sign_in');
  const account = await billing(settings, user);
  if (action === 'portal') {
    if (!account.portalCustomer) throw new RequestError(409, 'billing_review');
    const session = await stripe(settings, 'billing_portal/sessions', { body: {
      customer: account.portalCustomer.id, configuration: settings.portal,
      return_url: returnUrl, locale: lang,
    } });
    return { url: session.url };
  }
  if (account.current) throw new RequestError(409, 'already_subscribed');
  const customer = account.checkoutCustomer ?? await stripe(settings, 'customers', {
    idempotencyKey: 'unio-customer-' + user.id + '-' + user.email,
    body: { email: user.email, 'metadata[unio_reader]': user.id },
  });
  const open = await stripe(settings, 'checkout/sessions', { query: {
    customer: customer.id, status: 'open', limit: '100',
  } });
  if (open.has_more) throw new RequestError(409, 'billing_review');
  const existing = open.data.find(session => session.mode === 'subscription' &&
    session.client_reference_id === user.id);
  if (existing) return { url: existing.url };
  const attempt = Math.floor(Date.now() / (30 * 60 * 1000));
  const session = await stripe(settings, 'checkout/sessions', {
    idempotencyKey: 'unio-checkout-' + customer.id + '-' + attempt,
    body: {
      customer: customer.id, mode: 'subscription', locale: 'auto',
      integration_identifier: 'unio_journal_checkout_mcrqsfpa',
      client_reference_id: user.id, 'subscription_data[metadata][unio_reader]': user.id,
      'line_items[0][price]': settings.price, 'line_items[0][quantity]': '1',
      success_url: returnUrl + '&checkout=complete', cancel_url: returnUrl,
    },
  });
  return { url: session.url };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  try {
    const settings = config();
    const url = new URL(req.url, settings.origin);
    const { searchParams } = url;
    const action = searchParams.get('action') ?? 'status';
    if (req.method === 'POST') {
      const result = action === 'webhook' ? await webhook(settings, req) :
        await post(settings, req, res, action);
      return res.status(200).json(result);
    }
    if (req.method !== 'GET') throw new RequestError(405, 'invalid');
    const lang = searchParams.get('lang') === 'es' ? 'es' : 'en';
    if (action === 'archive') return res.status(200).json(await archive(settings, lang));
    if (!['status', 'issue'].includes(action)) throw new RequestError(404, 'missing');
    const user = await reader(settings, req);
    const account = user ? await billing(settings, user) : null;
    if (action === 'issue') {
      const slug = searchParams.get('slug');
      return res.status(200).json(await issue(settings, slug, lang, account?.active));
    }
    return res.status(200).json({
      signedIn: Boolean(user), active: Boolean(account?.active),
      current: Boolean(account?.current), canManage: Boolean(account?.portalCustomer),
    });
  } catch (error) {
    if (error instanceof RequestError) return res.status(error.status).json({ error: error.code });
    return res.status(503).json({ error: 'unavailable' });
  }
}
