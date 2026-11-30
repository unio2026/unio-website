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
