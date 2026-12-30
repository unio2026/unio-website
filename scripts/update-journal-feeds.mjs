import { readFileSync, writeFileSync } from 'node:fs';

const origin = 'https://unio.today';
const root = new URL('../', import.meta.url);
const sitemap = readFileSync(new URL('sitemap.xml', root), 'utf8');
const paths = [...sitemap.matchAll(/<loc>https:\/\/unio\.today(\/(?:es\/)?journal\/[a-z0-9-]+)<\/loc>/g)]
  .map(([, path]) => path);
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
const escapeXml = value => value.replace(/[&<>"']/g, character => entities[character]);

const editions = [
  { lang: 'en', home: '/', folder: '', description: 'New articles by Cae Schlick at UNIO Today.' },
  { lang: 'es', home: '/es', folder: 'es/', description: 'Nuevos artículos del blog UNIO Today de Cae Schlick.' },
];

for (const { lang, home, folder, description } of editions) {
  // Preserve the original publication timestamp for articles already in the feed.
  const existingFeed = readFileSync(new URL(folder + 'feed.xml', root), 'utf8');
  const publishedAt = new Map([...existingFeed.matchAll(/<item>\s*?[\s\S]*?<guid>([^<]+)<\/guid>[\s\S]*?<pubDate>([^<]+)<\/pubDate>[\s\S]*?<\/item>/g)]
    .map(([, guid, pubDate]) => [guid, pubDate]));
  const entries = paths.filter(path => path.startsWith('/' + folder + 'journal/')).map(path => {
    const html = readFileSync(new URL(path.slice(1) + '.html', root), 'utf8');
    const metadata = [...html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/g)]
      .map(([, json]) => JSON.parse(json))
      .find(entry => entry['@type'] === 'BlogPosting');

    const date = new Date(metadata?.datePublished);
    if (!metadata?.headline || !metadata.description || !Number.isFinite(date.getTime())) {
      throw new Error('Missing publication metadata for ' + path);
    }
    return { path, date, title: metadata.headline, summary: metadata.description };
  });

  const items = entries.sort((a, b) => b.date - a.date).map(({ path, date, title, summary }) => `    <item>
      <title>${escapeXml(title)}</title>
      <link>${origin}${path}</link>
      <guid>${origin}${path}</guid>
      <description>${escapeXml(summary)}</description>
      <pubDate>${publishedAt.get(origin + path) ?? date.toUTCString()}</pubDate>
    </item>`);

  writeFileSync(new URL(folder + 'feed.xml', root), `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>UNIO Today</title>
    <link>${origin}${home}</link>
    <description>${escapeXml(description)}</description>
    <language>${lang}</language>
    <atom:link href="${origin}/${folder}feed.xml" rel="self" type="application/rss+xml"/>
${items.join('\n')}
  </channel>
</rss>
`);
}
