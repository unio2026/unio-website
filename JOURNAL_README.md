# UNIO · Cae Schlick’s personal blog

The English and Spanish Journal homepages are `index.html` (/) and `es.html` (/es). The former Journal index URLs redirect to these homepages. Article URLs stay under /journal/ and /es/journal/.

For each publication, add both article pages and their rewrites in `vercel.json`, update the featured article and archive on both homepages, and add both URLs to `sitemap.xml`. Keep the other archive entries accessible. Preserve the voluntary subscription sections (/#subscribe and /es#suscribete), reader contact and project resources. Keep subscriber milestones and progress counters off the Journal.

## Editorial direction

UNIO is Cae Schlick’s bilingual personal blog at unio.today. Cae is the author and the reason to return. Follow what he has a firm observation, argument, or good question about this week. Money, business, films, cars, society, Venezuela, music, philosophy, and other interests can each carry an issue. UNIO is a project Cae is building and can be the subject when there is something specific to say about it. Keep the project resources section hidden on both homepages. Keep the internal list of subjects out of the public navigation and homepage.

For the next issue, choose a public subject outside the UNIO project to establish the broader direction.

## Editorial voice

Write as Cae talking to one reader across a table. Use plain English and natural Latin American Spanish with a light Venezuelan inflection where it fits. Give the opening a concrete scene, a specific observation, or a question the reader can picture. Get to the idea early and let one real tension carry the piece.

- Give the headline a specific stake and deliver on it in the article. The homepage teaser should add a detail or question the headline leaves open.
- Make the argument tangible with one well-chosen example, calculation, or piece of evidence. Mark hypothetical examples and proposals plainly.
- Say where Cae stands when the position is established. Give the strongest reasonable objection room and name the trade-off. Use dry humour where it comes naturally.
- End on a consequence or a genuine question worth answering. Avoid forced questions, stock introductions, and claims about the reader or Cae that you cannot verify.
- Public themes can range across life and ideas. Personal experiences, intimate views, and their public previews require founder approval. Keep public articles free and the £5 monthly subscription voluntary.

To enable checkout, configure `UNIO_SUBSCRIPTION_PAYMENT_LINK` in the production Vercel project with the live Stripe Payment Link for the UNIO Journal’s £5 GBP monthly recurring price, then redeploy. Confirm the price, billing interval, cancellation arrangements, and merchant on the hosted checkout before enabling it.

Use the localized general contact links `/api/contact?lang=en` and `/api/contact?lang=es` for reader replies. The form uses `RESEND_API_KEY` to deliver to the general UNIO inbox. Subscriber contact is enabled only when production also has `UNIO_SUBSCRIBER_CONTACT_EMAIL`, `UNIO_STRIPE_CONTACT_PRICE` (the live £5 monthly price ID), and `UNIO_STRIPE_CONTACT_KEY` (a live restricted key with read access to Customers and Subscriptions).

## Issue layout and cover artwork

Use the two versions of `what-i-owe-you-as-a-reader.html` as the article template.
Keep the shared classes (`issue-header`, `issue-cover`, `article` and `issue-reply`),
reciprocal language links, and localized metadata. Publish a unique 3:2 cover in
`assets/covers/<slug>-480.webp` and `assets/covers/<slug>-960.webp`, with a
localized alt description of what is visible. Use that image in the article,
featured issue, archive, Open Graph and BlogPosting metadata. Keep eager
loading for the featured and article covers, and lazy loading for archive
thumbnails. When moving the previous lead into the archive, keep its own cover
and use the existing archive sizes and loading attributes.

Choose a concrete scene from the issue, favour natural light and muted
charcoal, sand and terracotta tones, and frame the subject for a crop. Treat
generated scenes as illustrations, not evidence from the pilot. For Instagram,
derive both editions from the same article art, with a crop suitable for the
feed and localized captions and alt text. Publish only after both articles are
confirmed live. Check both the scheduled and published queues for the slug
before posting. Use the existing twice-weekly automation and existing account routes.

## Free new-post emails

When publishing an issue, run `node scripts/update-journal-feeds.mjs` after updating the sitemap and commit both generated feeds with the article pages. Feeds use the public article metadata and original publication date so edits to an existing article keep the same item ID.

Connect the English (`https://unio.today/feed.xml`) and Spanish (`https://unio.today/es/feed.xml`) feeds to their respective mailing lists. Configure the email service to send a short notice with an article link for each new item, require signup confirmation, and include an unsubscribe link. Start each automation with new items only. Before enabling the signup links, confirm delivery and unsubscribe on each list using addresses you control, and update the privacy notices to identify the provider and how it handles subscriber data.

Set `UNIO_NEWSLETTER_SIGNUP_EN` and `UNIO_NEWSLETTER_SIGNUP_ES` in production to the corresponding hosted HTTPS signup pages and redeploy. The Journal shows a pending message for any language without an active signup URL.
