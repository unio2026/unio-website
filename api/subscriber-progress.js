const PAGE_SIZE = 100;
const MAX_PAGES = 30;

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  const key = process.env.UNIO_STRIPE_READ_KEY?.trim();
  const price = process.env.UNIO_STRIPE_JOURNAL_PRICE_ID?.trim();
  if (!key?.startsWith('rk_live_') || !/^price_[a-zA-Z0-9]+$/.test(price ?? '')) {
    return res.status(200).json({ count: null });
  }

  try {
    const count = await countSubscribers(key, price);
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
    return res.status(200).json({ count });
  } catch {
    return res.status(503).json({ count: null });
  }
}

async function countSubscribers(key, price) {
  const url = new URL('https://api.stripe.com/v1/subscriptions');
  url.search = new URLSearchParams({
    status: 'active',
    price,
    limit: String(PAGE_SIZE),
    'expand[]': 'data.latest_invoice',
  });

  const customers = new Set();
  const headers = { Authorization: 'Bearer ' + key, 'Stripe-Version': '2025-04-30.basil' };
  const signal = AbortSignal.timeout(7000);
  for (let page = 0; page < MAX_PAGES; page++) {
    const response = await fetch(url, { headers, signal });
    if (!response.ok) throw new Error('Stripe request failed');
    const list = await response.json();
    if (!Array.isArray(list.data) || typeof list.has_more !== 'boolean') {
      throw new Error('Incomplete Stripe response');
    }

    for (const subscription of list.data) {
      const invoice = subscription.latest_invoice;
      const eligiblePrice = subscription.items?.data?.some(({ price: item }) =>
        item?.id === price && item.livemode === true && item.currency === 'gbp' &&
        item.unit_amount === 500 && item.recurring?.interval === 'month' &&
        item.recurring.interval_count === 1
      );
      if (eligiblePrice && subscription.livemode === true && subscription.status === 'active' &&
          !subscription.cancel_at_period_end && !subscription.cancel_at && !subscription.canceled_at &&
          !subscription.pause_collection && typeof subscription.customer === 'string' &&
          invoice?.livemode === true && invoice.status === 'paid' &&
          invoice.currency === 'gbp' && invoice.amount_paid > 0) {
        customers.add(subscription.customer);
      }
    }

    if (!list.has_more) return customers.size;
    const cursor = list.data.at(-1)?.id;
    if (!cursor || cursor === url.searchParams.get('starting_after')) {
      throw new Error('Invalid Stripe pagination');
    }
    url.searchParams.set('starting_after', cursor);
  }

  throw new Error('Stripe pagination limit reached');
}
