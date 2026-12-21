// Builds the demo catalogue from real Daraz Bangladesh listings.
// Run once with: node scripts/fetch-daraz-catalog.js
// It saves listing images into public/images/products and writes seed/demo-catalog.json.
// Listing titles, prices and images belong to their Daraz sellers; this is demo data only.
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const IMAGE_DIR = path.join(ROOT, "public", "images", "products");
const OUTPUT = path.join(ROOT, "seed", "demo-catalog.json");
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";

const sellers = [
  { id: "seller-sylhet-garden", email: "sylhet@lumina.local", name: "Rafiq Hossain", shopName: "Sylhet Garden Co.", shopDescription: "Hand-picked Sylhet tea and wildflower honey from small family gardens." },
  { id: "seller-rangpur-spice", email: "rangpur@lumina.local", name: "Nasrin Akter", shopName: "Rangpur Spice Mart", shopDescription: "Golden turmeric and village-style pickles, ground and jarred in small batches." },
  { id: "seller-handloom", email: "handloom@lumina.local", name: "Saiful Islam", shopName: "Handloom Bazaar", shopDescription: "Jute bags and hand-finished tableware from local artisans." }
];

// Each entry asks Daraz for a search term and keeps the best-reviewed listings.
// mustMatch keeps only listings whose title really is the product (e.g. green tea, not a tea bag brand).
const picks = [
  { seller: "seller-sylhet-garden", category: "Pantry", unit: "piece", query: "green tea sylhet", mustMatch: /green\s*tea/i, count: 2, idPrefix: "sylhet-tea" },
  { seller: "seller-sylhet-garden", category: "Pantry", unit: "piece", query: "pure honey", mustMatch: /honey/i, count: 1, idPrefix: "honey" },
  { seller: "seller-rangpur-spice", category: "Pantry", unit: "piece", query: "turmeric powder", mustMatch: /turmeric/i, count: 2, idPrefix: "turmeric" },
  { seller: "seller-rangpur-spice", category: "Pantry", unit: "piece", query: "mango pickle", mustMatch: /pickle/i, count: 1, idPrefix: "pickle" },
  { seller: "seller-handloom", category: "Textiles", unit: "piece", query: "jute bag", mustMatch: /jute/i, count: 2, idPrefix: "jute-bag" },
  { seller: "seller-handloom", category: "Tableware", unit: "piece", query: "ceramic tea cup", mustMatch: /(cup|mug)/i, count: 1, idPrefix: "tea-cup" }
];

async function searchDaraz(query) {
  const url = `https://www.daraz.com.bd/catalog/?ajax=true&q=${encodeURIComponent(query)}`;
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" } });
  if (!response.ok) throw new Error(`Daraz search failed for "${query}": ${response.status}`);
  const data = await response.json();
  return data?.mods?.listItems || [];
}

function usable(item) {
  const price = Number(item.price);
  return item.name && item.image && Number.isFinite(price) && price > 0 && price <= 2000 && item.name.length <= 110;
}

function cleanName(name) {
  return name.replace(/\s+/g, " ").replace(/\s*\(PICTURE UPLOADED\)\s*/i, "").trim();
}

async function downloadImage(url, fileBase) {
  const response = await fetch(url, { headers: { "User-Agent": USER_AGENT } });
  if (!response.ok) throw new Error(`Image download failed: ${url} (${response.status})`);
  const extension = path.extname(new URL(url).pathname).toLowerCase() || ".jpg";
  const fileName = `${fileBase}${extension}`;
  fs.writeFileSync(path.join(IMAGE_DIR, fileName), Buffer.from(await response.arrayBuffer()));
  return `/images/products/${fileName}`;
}

async function main() {
  fs.mkdirSync(IMAGE_DIR, { recursive: true });
  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  const products = [];
  const seen = new Set();

  for (const pick of picks) {
    const candidates = (await searchDaraz(pick.query))
      .filter(usable)
      .filter((item) => pick.mustMatch.test(item.name))
      .filter((item) => !seen.has(cleanName(item.name).toLowerCase()))
      .sort((a, b) => Number(b.review || 0) - Number(a.review || 0));
    if (candidates.length < pick.count) throw new Error(`Not enough Daraz listings for "${pick.query}"`);

    for (let index = 0; index < pick.count; index += 1) {
      const item = candidates[index];
      const name = cleanName(item.name);
      seen.add(name.toLowerCase());
      const id = `${pick.idPrefix}-${index + 1}`;
      const image = await downloadImage(item.image, id);
      products.push({
        id,
        sellerId: pick.seller,
        name: name.length > 100 ? `${name.slice(0, 97)}...` : name,
        category: pick.category,
        unit: pick.unit,
        price: Math.round(Number(item.price)),
        rating: Math.round(Number(item.ratingScore || 0) * 10) / 10 || 4.5,
        stock: pick.unit === "kg" ? 20 : 25,
        image,
        darazItemId: item.itemId ? String(item.itemId) : null,
        searchQuery: pick.query,
        darazReviews: Number(item.review || 0)
      });
    }
  }

  const catalog = { source: "Daraz Bangladesh listings (demo copies of titles, prices, and images)", fetchedAt: new Date().toISOString(), sellers, products };
  fs.writeFileSync(OUTPUT, JSON.stringify(catalog, null, 2));
  console.log(`Saved ${products.length} products and ${sellers.length} sellers to ${path.relative(ROOT, OUTPUT)}`);
  for (const product of products) console.log(`${product.id} | ৳${product.price} | ${product.name}`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
