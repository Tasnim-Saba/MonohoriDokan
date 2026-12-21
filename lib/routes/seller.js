// Seller tools: summary, and products in their own shop. Discounts live in discounts.js.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser } = require("../session");
const { productView, validStock, shopFor } = require("../views");
const { handleDiscounts, CATEGORIES } = require("./discounts");
const { saveImage, UPLOADED_IMAGE } = require("./images");
const { paymentSummary } = require("../fees");

async function handleSeller({ store, request, response, pathname, method, persist }) {
  if (!pathname.startsWith("/api/seller/")) return false;
  const user = requireUser(store, request, response, ["seller"]);
  if (!user) return true;
  const shop = shopFor(store, `shop-${user.id}`);
  if (!shop) {
    sendJson(response, 404, { error: "Your shop could not be found." });
    return true;
  }

  if (pathname === "/api/seller/summary" && method === "GET") {
    const orders = store.orders.filter((order) => order.shopId === shop.id);
    const products = store.products.filter((item) => item.shopId === shop.id);
    const lowStock = products.filter((item) => item.stock <= 2).map((item) => ({ id: item.id, name: item.name, stock: item.stock, unit: item.unit }));
    sendJson(response, 200, { shop, productCount: products.length, orderCount: orders.length, payments: paymentSummary(orders), lowStock, settings: store.settings });
    return true;
  }

  if (pathname === "/api/seller/products" && method === "GET") {
    sendJson(response, 200, { products: store.products.filter((item) => item.shopId === shop.id).map((item) => productView(store, item)) });
    return true;
  }

  if (pathname === "/api/seller/products" && method === "POST") {
    return createProduct({ store, request, response, persist, shop });
  }

  if (pathname === "/api/seller/images" && method === "POST") return saveImage({ request, response });

  const productMatch = pathname.match(/^\/api\/seller\/products\/([^/]+)$/);
  if (productMatch && (method === "PATCH" || method === "DELETE")) {
    return updateProduct({ store, request, response, persist, shop, method, productId: decodeURIComponent(productMatch[1]) });
  }

  return handleDiscounts({ store, request, response, pathname, method, persist, shop });
}

async function createProduct({ store, request, response, persist, shop }) {
  const body = await readJson(request);
  const name = cleanText(body.name, 100);
  const price = Number(body.price);
  const stock = Number(body.stock);
  const unit = body.unit;
  const description = cleanText(body.description, 240);
  const category = cleanText(body.category, 40);
  const image = body.image || "/images/placeholder.svg";
  if (body.image && !UPLOADED_IMAGE.test(body.image)) {
    sendJson(response, 400, { error: "Upload the picture again." });
    return true;
  }
  if (name.length < 2 || !CATEGORIES.includes(category) || !description || !Number.isFinite(price) || price <= 0 || !["kg", "piece"].includes(unit) || !validStock(stock, unit)) {
    sendJson(response, 400, { error: "Enter a name, category, description, a positive BDT price, a unit, and stock in that unit." });
    return true;
  }
  const product = { id: crypto.randomUUID(), shopId: shop.id, name, category, price: Math.max(1, Math.round(price)), stock, unit, description, image, darazItemId: null, seedRating: 0, seedReviewCount: 0, createdAt: new Date().toISOString() };
  store.products.unshift(product);
  persist();
  sendJson(response, 201, { product: productView(store, product) });
  return true;
}

async function updateProduct({ store, request, response, persist, shop, method, productId }) {
  const product = store.products.find((item) => item.id === productId && item.shopId === shop.id);
  if (!product) {
    sendJson(response, 404, { error: "Product not found in your shop." });
    return true;
  }
  if (method === "DELETE") {
    store.products = store.products.filter((item) => item.id !== product.id);
    store.discounts = store.discounts.filter((discount) => discount.productId !== product.id);
    persist();
    sendJson(response, 200, { ok: true });
    return true;
  }
  const body = await readJson(request);
  // Everything is checked before anything is saved, so a refused edit changes nothing.
  const change = {};
  if (Object.hasOwn(body, "stock")) {
    const stock = Number(body.stock);
    if (!validStock(stock, product.unit)) {
      sendJson(response, 400, { error: `Stock must use ${product.unit === "kg" ? "0.25 kg" : "whole-piece"} steps.` });
      return true;
    }
    change.stock = stock;
  }
  if (Object.hasOwn(body, "price")) {
    const price = Number(body.price);
    if (!Number.isFinite(price) || price <= 0) {
      sendJson(response, 400, { error: "Price must be a positive BDT amount." });
      return true;
    }
    change.price = Math.max(1, Math.round(price));
  }
  if (Object.hasOwn(body, "category")) {
    if (!CATEGORIES.includes(body.category)) {
      sendJson(response, 400, { error: "Choose a category." });
      return true;
    }
    change.category = body.category;
  }
  if (Object.hasOwn(body, "image")) {
    if (body.image !== product.image && !UPLOADED_IMAGE.test(String(body.image))) {
      sendJson(response, 400, { error: "Upload the picture again." });
      return true;
    }
    change.image = body.image;
  }
  if (Object.hasOwn(body, "name")) change.name = cleanText(body.name, 100) || product.name;
  if (Object.hasOwn(body, "description")) change.description = cleanText(body.description, 240) || product.description;
  Object.assign(product, change);
  persist();
  sendJson(response, 200, { product: productView(store, product) });
  return true;
}

module.exports = { handleSeller };
