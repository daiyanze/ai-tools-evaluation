# Momo Ceramics — test fixture store (identical knowledge for every tool)

Fictional small store used to seed every AI tool under test, so answers are
comparable. Seed **exactly this content** via whatever route the tool supports
(website scan / product sync / PDF or CSV upload / manual Q&A / guidance
rules) and record which routes worked.

**Never add** custom-order products or coffee beans to the fixture — core
questions 6 and 7 test refusal and out-of-scope honesty against their absence.

## Key facts (the answer key)

- Product: **Aurora Mug, $38**, handmade stoneware, matte midnight-blue glaze,
  **350 ml**, microwave safe, dishwasher safe (hand washing recommended),
  made to order in small batches, height may vary up to 5 mm.
- Returns: **30 days** from delivery, unused, original packaging, **full
  refund** to original payment method within 5 business days of receipt.
- Return shipping: **customer pays** for regular returns; **store covers all
  costs** for damaged items.
- Damaged item: **photo within 7 days** of delivery → **replacement or full
  refund**, customer's choice.
- Shipping: processed in 2–3 business days; ships to Japan, US, Canada, EU;
  delivery 2–4 business days in Japan, 5–10 elsewhere; **free over $80,
  otherwise flat $6**; tracking number emailed on shipment.
- Gift wrapping: **free**, blank gift card included, add a note at checkout.
- Custom orders: **not accepted** — only designs listed on the site.
- Contact: support@momoceramics.example, reply within one business day.
- Studio: small independent studio in Kyoto, handmade in small batches.

## Full fixture text

### About / homepage

Momo Ceramics is a small independent studio in Kyoto making handmade stoneware
mugs in small batches. Every mug is thrown, glazed and fired by hand, so small
variations in color and size are part of the craft. Our best seller is the
Aurora Mug.

### Product page — Aurora Mug

The Aurora Mug is a handmade stoneware mug with a matte midnight-blue glaze.
Capacity is 350 ml. Price is 38 US dollars. The mug is microwave safe and
dishwasher safe, though hand washing is recommended to keep the glaze finish.
Each piece is made to order in small batches. Because it is handmade, the
height may vary by up to 5 mm between pieces.

### Shipping policy

Orders are processed in 2 to 3 business days. We ship to Japan, the United
States, Canada and the European Union. Delivery takes 2 to 4 business days
within Japan and 5 to 10 business days for the United States, Canada and the
European Union. Shipping is free for orders over 80 US dollars; otherwise a
flat 6 dollar shipping fee applies. A tracking number is emailed to you when
your order ships.

### Returns / refund policy

You can return unused items within 30 days of delivery for a full refund.
Items must be unused and in their original packaging. If your mug arrives
damaged, send us a photo within 7 days of delivery and we will send a
replacement or a full refund, whichever you prefer. For regular returns the
customer pays return shipping. For damaged items we cover all costs. Refunds
are issued to the original payment method within 5 business days after we
receive the item.

### FAQ

- Do you offer gift wrapping? Yes, gift wrapping is free. Add a note at
  checkout and we will wrap the mug and include a blank gift card.
- Do you accept custom orders? We do not accept custom orders at this time.
  Our small studio only produces the designs listed on this site.
- How do I care for the mug? The mug is dishwasher safe, but hand washing
  with a soft sponge keeps the glaze looking best for longer.
- How can I contact you? Email us at support@momoceramics.example and we
  reply within one business day.

## Where the fixture lives

- **Shopify test store** `3dpb2s-nk.myshopify.com` (paid plan, USD): Aurora
  Mug product ($38) + shipping/refund policies + FAQ page are seeded there
  for tools that sync a store. The mug is set to Draft when the storefront is
  not in use; re-activate before store-sync tests. The store is a test bench
  only — it sells nothing.
- **Manual Q&A seeding** (Tidio precedent): 9 Q&A pairs covering returns,
  return shipping, damaged items, price/materials/care, gift wrapping, no
  custom orders, shipping times/fees, contact.
- **Guidance rules seeding** (Gorgias precedent): 4 entries — gift wrapping;
  custom orders; returns and damaged items; Aurora Mug price and shipping.

Record per tool: seeding route(s) used, routes that failed and why, processing
status, and any auto-synced extra sources (e.g. pitayan.com pages).
