import { createHmac } from 'node:crypto';
import { Readable } from 'node:stream';
import assert from 'node:assert/strict';
import test from 'node:test';
import handler, { hasPaidAccess, parseStripeEvent } from '../api/journal-reader.js';

const price = 'price_test';
const subscription = {
  livemode: false, status: 'active',
  latest_invoice: { status: 'paid', amount_paid: 500 },
  items: { data: [{ current_period_end: 200, price: {
    id: price, currency: 'gbp', unit_amount: 500,
    recurring: { interval: 'month', interval_count: 1 },
  } }] },
};

test('paid access follows the eligible price, paid period and current Stripe state', () => {
  const allows = (changes, now = 100) => hasPaidAccess({ ...subscription, ...changes }, price, false, now);
  assert.equal(allows({}), true);
  assert.equal(allows({ cancel_at: 150 }), true);
  for (const changes of [
    { status: 'past_due' }, { status: 'unpaid' }, { status: 'canceled' },
    { livemode: true }, { pause_collection: {} }, { cancel_at: 100 },
    { latest_invoice: { status: 'paid', amount_paid: 0 } },
    { latest_invoice: { status: 'open', amount_paid: 0 } },
  ]) assert.equal(allows(changes), false);
  assert.equal(allows({}, 200), false);
  assert.equal(hasPaidAccess(subscription, 'price_other', false, 100), false);
});

test('validates the exact signed webhook payload and rejects stale or invalid signatures', () => {
  const secret = 'fixture';
  const raw = Buffer.from('{"id":"evt_fixture","livemode":false}');
  const digest = createHmac('sha256', secret).update('1000.').update(raw).digest('hex');
  const signature = 't=1000,v1=' + digest;
  assert.equal(parseStripeEvent(raw, signature, secret, 1001).id, 'evt_fixture');
  assert.throws(() => parseStripeEvent(raw, signature, secret, 1301), /invalid_signature/);
  assert.throws(() => parseStripeEvent(Buffer.concat([raw, Buffer.from(' ')]), signature, secret, 1001), /invalid_signature/);
});

test('body travels only in a subscriber response and responses cannot be cached', async t => {
  const variables = {
    UNIO_READER_ENABLED: 'true', UNIO_READER_ORIGIN: 'https://preview.example',
    UNIO_READER_SUPABASE_URL: 'https://fixture.supabase.co',
    UNIO_READER_SUPABASE_PUBLISHABLE_KEY: 'fixture', UNIO_READER_SUPABASE_SERVICE_KEY: 'fixture',
    UNIO_READER_STRIPE_KEY: 'rk_test_fixture', UNIO_READER_STRIPE_PRICE_ID: price,
    UNIO_READER_STRIPE_PORTAL_ID: 'fixture', UNIO_READER_STRIPE_WEBHOOK_SECRET: 'fixture',
  };
  const original = Object.fromEntries(Object.keys(variables).map(key => [key, process.env[key]]));
  Object.assign(process.env, variables);
  t.after(() => {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  let subscribed = false;
  const dbQueries = [];
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input);
    if (url.pathname.endsWith('/user')) {
      return Response.json({ id: 'account', email: 'fixture@example.com', email_confirmed_at: 'yes' });
    }
    if (url.pathname.endsWith('/customers')) {
      return Response.json({ data: [{ id: 'cus_test', email: 'fixture@example.com' }], has_more: false });
    }
    if (url.pathname.endsWith('/subscriptions')) {
      const livePeriod = { ...subscription, items: { data: [{
        ...subscription.items.data[0], current_period_end: Date.now() / 1000 + 1000,
      }] } };
      return Response.json({ data: subscribed ? [livePeriod] : [], has_more: false });
    }
    dbQueries.push(url.searchParams.get('select'));
    return Response.json([{ title_en: 'Title', preview_en: 'Preview', cover_path: '/assets/covers/cover.webp',
      cover_alt_en: 'Cover', body_en: ['private fixture'] }]);
  });
  const call = async session => {
    const response = {
      headers: {}, setHeader(key, value) { this.headers[key] = value; },
      status(code) { this.code = code; return this; },
      json(data) { this.data = data; },
    };
    const req = Readable.from([]);
    req.url = '/api/journal-reader?action=issue&slug=example';
    req.method = 'GET';
    req.headers = { cookie: session ? '__Host-unio-reader=session' : '' };
    await handler(req, response);
    assert.equal(response.code, 200);
    assert.match(response.headers['Cache-Control'], /no-store/);
    return response.data;
  };
  assert.equal((await call(false)).paragraphs, undefined);
  assert.equal((await call(true)).paragraphs, undefined);
  subscribed = true;
  assert.deepEqual((await call(true)).paragraphs, ['private fixture']);
  assert.deepEqual(dbQueries.map(query => query.includes('body_en')), [false, false, true]);
});
