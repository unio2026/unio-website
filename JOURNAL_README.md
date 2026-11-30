# UNIO Journal

The English and Spanish Journal homepages are `index.html` (/) and `es.html` (/es). The former Journal index URLs redirect to these homepages. Article URLs stay under /journal/ and /es/journal/.

For each publication, add both article pages and their rewrites in `vercel.json`, update the featured article and archive on both homepages, and add both URLs to `sitemap.xml`. Keep the other archive entries accessible. Preserve the voluntary subscription sections (/#subscribe and /es#suscribete), reader contact and project resources. Update subscriber figures only from verified billing data.

The editorial focus is the relationship between the founder and the reader. Cover the founder’s motivations, the philosophy behind UNIO, worked examples, operating rules, failures and trade-offs. Treat questions and corrections from readers as material to revisit in later issues. Publish in both English and natural Latin American Spanish.

To enable checkout, configure `UNIO_SUBSCRIPTION_PAYMENT_LINK` in the production Vercel project with the live Stripe Payment Link for the UNIO Journal’s £5 GBP monthly recurring price, then redeploy. Confirm the price, billing interval, cancellation arrangements, and merchant on the hosted checkout before enabling it.
