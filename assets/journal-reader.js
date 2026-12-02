const url = new URL(location.href);
const lang = url.searchParams.get('lang') === 'es' ? 'es' : 'en';
const slug = url.searchParams.get('issue');
const t = lang === 'es' ? {
  account: 'Tu cuenta', archive: 'Publicaciones para suscriptores', email: 'Correo electrónico', code: 'Código de seis dígitos',
  send: 'Enviarme un código', verify: 'Iniciar sesión',
  sent: 'Revisa tu correo para encontrar el código de acceso.',
  sign_in: 'Inicia sesión con tu correo. Si ya pagas, usa el mismo correo de tu suscripción.',
  paywall: 'Este artículo es para suscriptores. Inicia sesión o suscríbete para seguir leyendo.',
  active: 'Tu suscripción está activa.',
  inactive: 'Suscríbete para leer las publicaciones personales y apoyar a UNIO.',
  current: 'Revisa el estado de tu suscripción en Stripe.',
  checkout: 'Suscríbete por £5 al mes', portal: 'Gestionar suscripción', logout: 'Cerrar sesión',
  privacy: 'Privacidad', invalid_code: 'El código es incorrecto o venció.',
  invalid_email: 'Introduce un correo electrónico válido.',
  already_subscribed: 'Ya tienes una suscripción. Revisa su estado en Stripe.',
  billing_review: 'No pude identificar tu suscripción. Escríbenos a hello@unio.today.',
  slow_down: 'Espera un momento antes de intentar de nuevo.',
  missing: 'Esta publicación no está disponible.',
  unavailable: 'El acceso para suscriptores no está disponible en este momento.',
} : {
  account: 'Your account', archive: 'Subscriber publications', email: 'Email address', code: 'Six-digit code',
  send: 'Email me a code', verify: 'Sign in', sent: 'Check your inbox for your sign-in code.',
  sign_in: 'Sign in by email. If you already pay, use the same email as your subscription.',
  paywall: 'This article is for subscribers. Sign in or subscribe to keep reading.',
  active: 'Your subscription is active.',
  inactive: 'Subscribe to read personal publications and support UNIO.',
  current: 'Check your subscription status in Stripe.',
  checkout: 'Subscribe for £5 a month', portal: 'Manage subscription', logout: 'Sign out',
  privacy: 'Privacy', invalid_code: 'The code is incorrect or has expired.',
  invalid_email: 'Enter a valid email address.',
  already_subscribed: 'You already have a subscription. Check its status in Stripe.',
  billing_review: 'I couldn’t identify your subscription. Email us at hello@unio.today.',
  slow_down: 'Wait a moment before trying again.',
  missing: 'This publication is unavailable.',
  unavailable: 'Subscriber access is currently unavailable.',
};

const byId = id => document.getElementById(id);
const status = byId('status');
const controls = document.querySelectorAll('button');
const alternate = lang === 'es' ? 'en' : 'es';
url.searchParams.set('lang', alternate);
url.searchParams.delete('checkout');
document.documentElement.lang = lang;
document.title = t.account + ' · UNIO';
byId('language').href = url;
byId('language').lang = alternate;
byId('language').textContent = alternate === 'en' ? 'English' : 'Español';
byId('home').href = lang === 'es' ? '/es' : '/';
byId('privacy').href = lang === 'es' ? '/privacidad.html' : '/privacy.html';
for (const [id, key] of Object.entries({
  heading: 'account', 'archive-title': 'archive', 'email-label': 'email', 'code-label': 'code', submit: 'send',
  checkout: 'checkout', portal: 'portal', logout: 'logout', privacy: 'privacy',
})) byId(id).textContent = t[key];

async function api(action, body, query = {}) {
  const params = new URLSearchParams({ action, lang, ...query });
  const response = await fetch('/api/journal-reader?' + params, body ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, lang }),
  } : {});
  const result = await response.json();
  if (!response.ok) throw Error(result.error);
  return result;
}

async function refresh() {
  byId('body').replaceChildren();
  const account = await api('status');
  byId('sign-in').hidden = account.signedIn;
  byId('logout').hidden = !account.signedIn;
  byId('portal').hidden = !account.canManage;
  byId('checkout').hidden = !account.signedIn || account.current;
  status.textContent = !account.signedIn ? t.sign_in :
    account.active ? t.active : account.current ? t.current : t.inactive;
  if (!slug) {
    const { issues } = await api('archive');
    const cards = issues.map(issue => {
      const article = document.createElement('article');
      const title = document.createElement('h3');
      const link = document.createElement('a');
      link.href = '/reader.html?' + new URLSearchParams({ lang, issue: issue.slug });
      link.textContent = issue.title;
      title.append(link);
      const image = document.createElement('img');
      image.src = issue.cover;
      image.alt = issue.alt;
      image.width = 480;
      image.height = 320;
      image.style.cssText = 'max-width:100%;height:auto';
      image.loading = 'lazy';
      const preview = document.createElement('p');
      preview.textContent = issue.preview;
      article.append(title, image, preview);
      return article;
    });
    byId('archive-entries').replaceChildren(...cards);
    byId('archive').hidden = cards.length === 0;
    return;
  }
  const issue = await api('issue', null, { slug });
  byId('heading').textContent = issue.title;
  document.title = issue.title + ' · UNIO';
  byId('preview').textContent = issue.preview;
  byId('cover').src = issue.cover;
  byId('cover').alt = issue.alt;
  byId('issue').hidden = false;
  if (!issue.paragraphs) {
    status.textContent = account.signedIn ? t.paywall : t.paywall + ' ' + t.sign_in;
    return;
  }
  for (const text of issue.paragraphs) {
    const paragraph = document.createElement('p');
    paragraph.textContent = text;
    byId('body').append(paragraph);
  }
}
async function run(task) {
  controls.forEach(button => { button.disabled = true; });
  try {
    await task();
  } catch (error) {
    status.textContent = Object.hasOwn(t, error.message) ? t[error.message] : t.unavailable;
  } finally {
    controls.forEach(button => { button.disabled = false; });
  }
}
byId('sign-in').addEventListener('submit', event => {
  event.preventDefault();
  run(async () => {
    const code = byId('code');
    const email = byId('email').value;
    if (code.required) {
      await api('verify', { email, code: code.value });
      code.value = '';
      code.required = false;
      byId('verification').hidden = true;
      byId('submit').textContent = t.send;
      await refresh();
      return;
    }
    await api('otp', { email });
    byId('verification').hidden = false;
    code.required = true;
    byId('submit').textContent = t.verify;
    status.textContent = t.sent;
    code.focus();
  });
});
for (const action of ['checkout', 'portal']) {
  byId(action).addEventListener('click', () => run(async () => {
    const { url } = await api(action, {});
    location.assign(url);
  }));
}
byId('logout').addEventListener('click', () => run(async () => {
  byId('body').replaceChildren();
  await api('logout', {});
  await refresh();
}));
window.addEventListener('pageshow', event => { if (event.persisted) run(refresh); });
run(refresh);
