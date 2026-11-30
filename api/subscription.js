export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  // Use the public Payment Link for UNIO's live £5 GBP monthly price.
  const url = process.env.UNIO_SUBSCRIPTION_PAYMENT_LINK?.trim();
  const livePaymentLink = /^https:\/\/buy\.stripe\.com\/(?!test_)[A-Za-z0-9]+$/;
  return res.status(200).json({ checkout: livePaymentLink.test(url ?? '') ? url : null });
}
