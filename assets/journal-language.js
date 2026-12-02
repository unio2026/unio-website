const languageLink = document.querySelector('[data-journal-language]');
const destination = new URL(languageLink.href);
const translatedSection = { '#subscribe': '#suscribete', '#suscribete': '#subscribe' };

function updateLanguageLink() {
  const section = window.location.hash;
  destination.hash = translatedSection[section] ?? section;
  languageLink.href = destination.href;
}

updateLanguageLink();
window.addEventListener('hashchange', updateLanguageLink);
