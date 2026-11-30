# UNIO Journal

The English and Spanish Journal homepages are `index.html` (/) and `es.html` (/es). The former Journal index URLs redirect to these homepages. Article URLs stay under /journal/ and /es/journal/.

For each publication, add both article pages and their rewrites in `vercel.json`, update the featured article and archive on both homepages, and add both URLs to `sitemap.xml`. Keep the other archive entries accessible. Preserve the voluntary subscription sections (/#subscribe and /es#suscribete), reader contact and project resources. Update subscriber figures only from verified billing data.

The editorial focus is the relationship between the founder and the reader. Cover the founder’s motivations, the philosophy behind UNIO, worked examples, operating rules, failures and trade-offs. Treat questions and corrections from readers as material to revisit in later issues. Publish in both English and natural Latin American Spanish.

To enable checkout, configure `UNIO_SUBSCRIPTION_PAYMENT_LINK` in the production Vercel project with the live Stripe Payment Link for the UNIO Journal’s £5 GBP monthly recurring price, then redeploy. Confirm the price, billing interval, cancellation arrangements, and merchant on the hosted checkout before enabling it.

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
before posting. Use the existing weekly automation and existing account routes.

## Paying subscriber count

`/api/subscriber-progress` uses Vercel-only `UNIO_STRIPE_READ_KEY` (a live
restricted read key with access to subscriptions and their latest invoices)
and `UNIO_STRIPE_JOURNAL_PRICE_ID` (the dedicated live Stripe Price ID behind
the existing UNIO Journal £5 monthly Payment Link). Verify that this price ID
is exclusive to the Journal before configuring it. Never add the key to source
control or the browser. The endpoint returns only the aggregate or null.
It counts distinct Stripe customers with an active eligible subscription and
a paid, positive latest invoice, and excludes scheduled cancellations, paused
collections and non-live records. If Stripe is unavailable, pagination is
incomplete or configuration is absent, the site shows a localized verification
message and keeps the number and bar hidden. Successful counts are cached for
five minutes. Checkout stays independent of the count.
