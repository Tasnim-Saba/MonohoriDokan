// Seller discounts: one product, a whole category, or the whole shop. Optional end date.
const crypto = require("node:crypto");
const { sendJson, readJson } = require("../http");
const { discountLabel } = require("../pricing");

const DISCOUNT_SCOPES = ["product", "category", "shop"];
const CATEGORIES = ["Pantry", "Textiles", "Tableware"];

async function handleDiscounts({ store, request, response, pathname, method, persist, shop }) {
  if (pathname === "/api/seller/discounts" && method === "GET") {
    const discounts = store.discounts.filter((item) => item.shopId === shop.id).map((item) => ({ ...item, label: discountLabel(item) }));
    const products = store.products.filter((item) => item.shopId === shop.id).map((item) => ({ id: item.id, name: item.name, category: item.category }));
    sendJson(response, 200, { discounts, categories: CATEGORIES, products });
    return true;
  }

  if (pathname === "/api/seller/discounts" && method === "POST") {
    const body = await readJson(request);
    const percent = Number(body.percent);
    const endsAt = body.endsAt ? new Date(body.endsAt) : null;
    if (!DISCOUNT_SCOPES.includes(body.scope) || !Number.isInteger(percent) || percent < 1 || percent > 90) {
      sendJson(response, 400, { error: "Choose a scope and a whole-number discount between 1% and 90%." });
      return true;
    }
    if (endsAt && Number.isNaN(endsAt.getTime())) {
      sendJson(response, 400, { error: "Enter a valid end date." });
      return true;
    }
    const discount = { id: crypto.randomUUID(), shopId: shop.id, scope: body.scope, percent, startsAt: new Date().toISOString(), endsAt: endsAt ? endsAt.toISOString() : null, createdAt: new Date().toISOString() };
    if (body.scope === "product") {
      const product = store.products.find((item) => item.id === body.productId && item.shopId === shop.id);
      if (!product) {
        sendJson(response, 400, { error: "Choose one of your products for a product discount." });
        return true;
      }
      discount.productId = product.id;
    }
    if (body.scope === "category") {
      if (!CATEGORIES.includes(body.category)) {
        sendJson(response, 400, { error: "Choose a category for a category discount." });
        return true;
      }
      discount.category = body.category;
    }
    store.discounts.push(discount);
    persist();
    sendJson(response, 201, { discount: { ...discount, label: discountLabel(discount) } });
    return true;
  }

  const discountMatch = pathname.match(/^\/api\/seller\/discounts\/([^/]+)$/);
  if (discountMatch && method === "DELETE") {
    const id = decodeURIComponent(discountMatch[1]);
    const before = store.discounts.length;
    store.discounts = store.discounts.filter((item) => !(item.id === id && item.shopId === shop.id));
    if (store.discounts.length === before) {
      sendJson(response, 404, { error: "Discount not found." });
      return true;
    }
    persist();
    sendJson(response, 200, { ok: true });
    return true;
  }

  return false;
}

module.exports = { handleDiscounts, CATEGORIES };
