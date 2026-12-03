export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).end();
  }

  // Use the public Payment Link for UNIO's live £5 GBP monthly price.
  const url = process.env.UNIO_SUBSCRIPTION_PAYMENT_LINK?.trim();
  const livePaymentLink = /^https:\/\/buy\.stripe\.com\/(?!test_)[A-Za-z0-9]+$/;
  return res.status(200).json({
    checkout: livePaymentLink.test(url ?? '') ? url : null,
    newsletter: {
      en: signupUrl(process.env.UNIO_NEWSLETTER_SIGNUP_EN) ?? nativeSignup('en'),
      es: signupUrl(process.env.UNIO_NEWSLETTER_SIGNUP_ES) ?? nativeSignup('es'),
    },
  });
}

function signupUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.href;
  } catch {
    // Leave signup unavailable when its hosted URL is missing or malformed.
  }
  return null;
}

function nativeSignup(lang) {
  const segment = process.env['UNIO_NEWSLETTER_SEGMENT_' + lang.toUpperCase()];
  return process.env.RESEND_API_KEY && segment ? '/api/newsletter?lang=' + lang : null;
}
