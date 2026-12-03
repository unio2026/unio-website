function showLink(linkSelector, statusSelector, url) {
  if (!url) return;
  const link = document.querySelector(linkSelector);
  const status = document.querySelector(statusSelector);
  if (!link || !status) return;

  link.href = url;
  link.hidden = false;
  status.hidden = true;
}

async function showSubscriptionOptions() {
  const response = await fetch('/api/subscription');
  if (!response.ok) return;

  const { checkout, newsletter } = await response.json();
  const language = document.documentElement.lang.startsWith('es') ? 'es' : 'en';
  showLink('[data-subscription-checkout]', '[data-subscription-status]', checkout);
  showLink('[data-newsletter-signup]', '[data-newsletter-status]', newsletter?.[language]);
}

showSubscriptionOptions().catch(() => {
  // Keep the availability messages visible when the request fails.
});
