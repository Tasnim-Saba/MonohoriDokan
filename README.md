# Lumina Market

Lumina Market is a locally runnable multi-seller marketplace for Bangladesh. Sellers each run a shop, list products, and set discounts. Shoppers browse without an account, and sign in to add to a bag, check out, review products they bought, and message sellers.

## Run locally

Requirements: Node.js 18 or newer. There are no packages to install.

```powershell
node server.js
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The server binds to loopback only; set `PORT` to use another port.

On first start the app creates `data\store.json` with three demo sellers, their shops, and their Daraz-based products. Demo accounts:

- Platform admin: `admin@lumina.local` / `DemoAdmin123!` (set `ADMIN_EMAIL` and `ADMIN_PASSWORD` before the first run to change it)
- Demo sellers (password `DemoPass123!`):
  - `sylhet@lumina.local` — Sylhet Garden Co. (green tea, honey)
  - `rangpur@lumina.local` — Rangpur Spice Mart (turmeric, mango pickle)
  - `handloom@lumina.local` — Handloom Bazaar (jute bags, tea cup)
- Demo rider: `rider@lumina.local` / `DemoPass123!`

Anyone can create a customer account. To sell, send the **Register as a seller** form on the landing page. The admin approves it from the **Platform admin** tab, and the seller can then sign in.

If you already have a `data\store.json` from an earlier version, it keeps working. It has no demo rider, so add one from the **Platform admin** tab, or delete the file to start fresh.

## What each role can do

- **Everyone:** browse, search, filter by category, shop, price, and rating, see discounts, open product details, and read reviews.
- **Customer:** add to a bag (saved to the account), check out in four steps (bag → address → payment → ready to ship), track the order's progress, review products they bought (once each), and message shops.
- **Seller:** apply for a shop; add, edit, and remove products in their own shop, with a name, details, price, picture, and stock; see what they earn and what has been paid; set discounts on one product, a whole category, or the whole shop, with an optional end date; update the status of their shop's orders; reply to customer messages.
- **Rider:** see the parcels the admin gave them, with the address and any cash to collect, and mark them picked up and delivered.
- **Admin:** see total products, shops, pending orders, and money received from cards and cash; approve or turn down seller applications; record seller payments; set fees; add sellers and riders; give orders to riders; suspend and reactivate accounts.

## How the money is split

The buyer pays the item price (after any discount) plus delivery. The seller gets what is left after the delivery fee and the platform fee:

```
seller payment = order total - delivery fee - platform fee
```

Example, a ৳900 item sent within Dhaka division: the buyer pays ৳960. Delivery is ৳60 and the platform fee is 5% of ৳900, which is ৳45, so the seller gets ৳855.

The starting fees are 5%, ৳60 in Dhaka division, and ৳120 elsewhere, for each shop in the order. The admin can change them. Each order keeps the fees it was placed with. A payment is ready for the seller once the order is delivered, and **Mark as paid** records it.

When more than one discount applies to a product, the product-specific offer wins, then the category offer, then the shop-wide offer.

## Demo catalogue (Daraz)

`seed/demo-catalog.json` and `public/images/products/` come from `scripts/fetch-daraz-catalog.js`, which reads Daraz Bangladesh search results and downloads the listing images. Titles, prices, and photos belong to the original Daraz sellers and are used here only for a demo. Do not use them in a public product.

To rebuild the catalogue: `node scripts/fetch-daraz-catalog.js`. It replaces the images, so run `npm run resize-images` afterwards to keep them small, then delete `data\store.json` to reseed.

## Tests

With the server running in another window:

```powershell
node scripts/smoke-test.js
node scripts/check-imports.js
```

The smoke test covers browsing without login, login gates, seller and admin access rules, discount precedence, checkout, reviews, messages, seller applications, picture uploads, fees, riders, seller payments, and suspension. It creates test accounts and orders, so delete `data\store.json` afterwards if you want a clean shop. The import check confirms every front-end module import resolves.

## Project files

- `server.js` — HTTP server and static file serving.
- `lib\` — API routes (`routes\`), discount rules (`pricing.js`), fees and seller payments (`fees.js`), login sessions, storage, and shared helpers.
- `public\` — single-page app: `index.html`, `app.js` (router), `js\` (views), `styles.css`.
- `seed\demo-catalog.json` — demo sellers and products.
- `scripts\` — catalogue importer and tests.
- `E-Commerce_Platform_Project_Proposal-v2.pdf` — the project brief.
- `PROMPTS.md` — prompt log for this project.

## Limits and notes

This is a local demo. It does not provide production security: sessions are held in memory and are lost when the server restarts, there is no HTTPS, no rate limiting, and no account recovery. Payments are simulated: no money is collected from buyers or sent to sellers, and no courier is booked. Messages appear when the page is refreshed, not in real time. Data is stored in a JSON file, not a database, and uploaded pictures are kept in `data\uploads`. There are no automatic backups. Do not expose this server to the internet or use real customer data.
