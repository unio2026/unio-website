const link = document.querySelector('[data-subscription-checkout]');
const status = document.querySelector('[data-subscription-status]');

async function showCheckout() {
  const response = await fetch('/api/subscription');
  if (!response.ok) return;
  const { checkout } = await response.json();
  if (!checkout) return;

  link.href = checkout;
  link.hidden = false;
  status.hidden = true;
}

showCheckout().catch(() => {
  // Keep the checkout availability message visible when the request fails.
});

async function showProgress() {
  const response = await fetch('/api/subscriber-progress');
  if (!response.ok) return;
  const { count } = await response.json();
  if (!Number.isSafeInteger(count) || count < 0) return;

  const progress = document.querySelector('[data-subscriber-progress]');
  const status = document.querySelector('[data-progress-status]');
  const spanish = document.documentElement.lang === 'es';
  const format = new Intl.NumberFormat(spanish ? 'es-419' : 'en-GB');
  status.textContent = spanish
    ? format.format(count) + ' de ' + format.format(progress.max) + ' suscriptores activos de pago'
    : format.format(count) + ' of ' + format.format(progress.max) + ' active paying subscribers';
  progress.value = Math.min(count, progress.max);
  progress.hidden = false;
}

showProgress().catch(() => {
  // Keep the unverifiable count hidden if Stripe cannot be reached.
});
