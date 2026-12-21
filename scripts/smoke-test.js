// End-to-end API check against a running server (node server.js). Usage: node scripts/smoke-test.js
const { check, call, finish } = require("./smoke-helpers");
const { customerFlow, adminAndSession, cardPaymentChecks } = require("./smoke-flows");
const { sellerJourney } = require("./smoke-seller-flow");

async function main() {
  const stats = await call("GET", "/api/stats");
  check("welcome stats load without login", stats.status === 200 && stats.data.shops >= 3 && Array.isArray(stats.data.categories));
  check("stats expose no customer data", !("users" in stats.data) && !("orders" in stats.data));
  const shortPassword = await call("POST", "/api/register", { body: { name: "Short Pass", email: `short${Date.now()}@example.com`, password: "abc123" } });
  check("short passwords are accepted", shortPassword.status === 201, shortPassword.data.error);
  const emptyPassword = await call("POST", "/api/register", { body: { name: "No Pass", email: `nopass${Date.now()}@example.com`, password: "" } });
  check("an empty password is still refused", emptyPassword.status === 400);
  const catalogue = await call("GET", "/api/products");
  check("public catalogue loads without login", catalogue.status === 200 && catalogue.data.products.length >= 9, `products=${catalogue.data.products?.length}`);
  const product = catalogue.data.products[0];
  const detail = await call("GET", `/api/products/${product.id}`);
  check("product details load without login", detail.status === 200 && detail.data.product.id === product.id);
  check("product has image and shop", Boolean(detail.data.product.image) && Boolean(detail.data.product.shop?.name));

  const anonBag = await call("POST", "/api/bag", { body: { productId: product.id, quantity: 1 } });
  check("adding to bag needs login (401)", anonBag.status === 401);
  const anonCheckout = await call("POST", "/api/checkout", { body: {} });
  check("checkout needs login (401)", anonCheckout.status === 401);

  const seller = await call("POST", "/api/login", { body: { email: "sylhet@lumina.local", password: "DemoPass123!" } });
  check("seller can sign in", seller.status === 200 && seller.data.user.role === "seller");
  const sellerProducts = await call("GET", "/api/seller/products", { cookie: seller.cookie });
  check("seller sees only own shop products", sellerProducts.status === 200 && sellerProducts.data.products.every((item) => item.shop.id === "shop-seller-sylhet-garden"));

  const shopDiscount = await call("POST", "/api/seller/discounts", { cookie: seller.cookie, body: { scope: "shop", percent: 10 } });
  check("seller creates a shop-wide discount", shopDiscount.status === 201, shopDiscount.data.error);
  const sylhetTea = sellerProducts.data.products.find((item) => item.name.toLowerCase().includes("green tea"));
  const productDiscount = await call("POST", "/api/seller/discounts", { cookie: seller.cookie, body: { scope: "product", percent: 20, productId: sylhetTea.id } });
  check("seller creates a product discount", productDiscount.status === 201, productDiscount.data.error);
  const discounted = await call("GET", `/api/products/${sylhetTea.id}`);
  check("product offer (20%) beats shop-wide (10%)", discounted.data.product.discountPercent === 20, `pct=${discounted.data.product.discountPercent}`);
  check("discounted price is calculated", discounted.data.product.price === Math.round(discounted.data.product.originalPrice * 0.8));

  await customerFlow({ seller, product, sylhetTea });
  await cardPaymentChecks();
  await adminAndSession({ seller });
  await sellerJourney();
  finish();
}

main().catch((error) => {
  console.error("Smoke test crashed:", error);
  process.exitCode = 1;
});
