// Progressive enhancement: without JavaScript, every article remains visible.
const panel = document.querySelector('[data-archive-filter]');
const list = document.querySelector('#archive-entries');
if (panel && list) {
  const es = document.documentElement.lang.startsWith('es');
  const topics = panel.querySelector('.archive-topics');
  const status = panel.querySelector('.archive-results');
  const cards = Array.from(list.querySelectorAll('article.entry'));
  const entries = cards.map(card => {
    const topic = card.querySelector('[data-archive-topic]');
    return { card, key: topic?.dataset.archiveTopic || 'other', label: topic?.textContent.trim() || (es ? 'Otros' : 'Other') };
  });
  const options = new Map([['all', es ? 'Todos' : 'All']]);
  for (const entry of entries) options.set(entry.key, entry.label);
  function select(key) {
    let count = 0;
    for (const entry of entries) {
      const visible = key === 'all' || entry.key === key;
      entry.card.hidden = !visible;
      if (visible) count++;
    }
    for (const button of topics.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.topic === key));
    }
    status.textContent = es
      ? count + (count === 1 ? ' artículo' : ' artículos')
      : count + (count === 1 ? ' article' : ' articles');
  }
  for (const [key, label] of options) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.topic = key;
    button.textContent = label;
    button.setAttribute('aria-controls', 'archive-entries');
    button.addEventListener('click', () => select(key));
    topics.append(button);
  }
  select('all');
  if (entries.length) panel.hidden = false;
}
