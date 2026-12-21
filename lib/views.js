// Shapes data for the API: product cards with discounts, the bag, and message threads.
const { priceFor } = require("./pricing");
const { orderMoney, splitOrder } = require("./fees");

function findProduct(store, id) {
  return store.products.find((item) => item.id === id) || null;
}

function shopFor(store, shopId) {
  return store.shops.find((shop) => shop.id === shopId) || null;
}

// Products of a suspended seller stay saved but cannot be seen or bought.
function isOnSale(store, product) {
  const shop = product && shopFor(store, product.shopId);
  return Boolean(shop) && !store.users.find((user) => user.id === shop.sellerId)?.suspended;
}

const openShops = (store) => store.shops.filter((shop) => isOnSale(store, { shopId: shop.id }));

// What each side may see of an order. The platform fee is between the platform and the seller.
function orderView(user, order) {
  const view = { ...order, ...orderMoney(order) };
  if (user.role === "customer" || user.role === "rider") {
    for (const field of ["platformFee", "sellerPayment", "sellerPaidAt"]) delete view[field];
  }
  return view;
}

// Average combines the seed Daraz rating with rating from reviews written on the platform.
function ratingSummary(store, product) {
  const reviews = store.reviews.filter((review) => review.productId === product.id);
  const seedCount = product.seedReviewCount || 0;
  const seedRating = product.seedRating || 0;
  const total = reviews.reduce((sum, review) => sum + review.rating, 0) + seedRating * seedCount;
  const count = reviews.length + seedCount;
  return { rating: count ? Math.round((total / count) * 10) / 10 : 0, reviewCount: count };
}

function productView(store, product, now = Date.now()) {
  const shop = shopFor(store, product.shopId);
  const summary = ratingSummary(store, product);
  return {
    id: product.id,
    name: product.name,
    category: product.category,
    unit: product.unit,
    description: product.description,
    image: product.image,
    stock: product.stock,
    shop: shop ? { id: shop.id, name: shop.name } : null,
    rating: summary.rating,
    reviewCount: summary.reviewCount,
    darazItemId: product.darazItemId || null,
    ...priceFor(store, product, now),
    createdAt: product.createdAt
  };
}

function roundMoney(value) {
  return Math.round(value * 100) / 100;
}

function roundQuantity(value) {
  return Number(value.toFixed(2));
}

function validQuantity(value, unit) {
  if (!Number.isFinite(value) || value <= 0 || value > 99) return false;
  return unit === "kg" ? Math.abs(value * 4 - Math.round(value * 4)) < 1e-8 : Number.isInteger(value);
}

function validStock(value, unit) {
  if (!Number.isFinite(value) || value < 0) return false;
  return unit === "kg" ? Math.abs(value * 4 - Math.round(value * 4)) < 1e-8 : Number.isInteger(value);
}

// Removes bag entries for products that were deleted or taken off sale since they were added.
function cleanBag(store, user) {
  const bag = store.carts[user.id] || {};
  const clean = {};
  for (const [productId, quantity] of Object.entries(bag)) {
    if (isOnSale(store, findProduct(store, productId)) && quantity > 0) clean[productId] = quantity;
  }
  return clean;
}

// Bag items grouped by shop, because each shop becomes its own order with its own delivery.
function itemsByShop(items) {
  const byShop = new Map();
  for (const item of items) byShop.set(item.product.shop.id, [...(byShop.get(item.product.shop.id) || []), item]);
  return byShop;
}

const wholeTotal = (items) => Math.round(items.reduce((sum, item) => sum + item.lineTotal, 0));

function quoteFor(store, items, division) {
  const quote = { itemsTotal: 0, deliveryFee: 0, total: 0 };
  for (const group of itemsByShop(items).values()) {
    const order = splitOrder(store.settings, wholeTotal(group), division);
    for (const field of Object.keys(quote)) quote[field] += order[field];
  }
  return quote;
}

function bagView(store, user, now = Date.now()) {
  const items = Object.entries(cleanBag(store, user)).map(([productId, quantity]) => {
    const product = findProduct(store, productId);
    const view = productView(store, product, now);
    return { productId, quantity, product: view, lineTotal: roundMoney(view.price * quantity) };
  });
  return {
    items,
    total: roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0)),
    shopCount: itemsByShop(items).size,
    fees: store.settings,
    quote: { insideDhaka: quoteFor(store, items, "Dhaka"), outsideDhaka: quoteFor(store, items, "") }
  };
}

// Threads are "customerId:shopId". Customers see every shop; sellers and admins see threads that already have messages.
function threadsFor(store, user) {
  if (user.role === "customer") {
    return openShops(store).map((shop) => {
      const id = `${user.id}:${shop.id}`;
      return { id, shopId: shop.id, shopName: shop.name, customerId: user.id, customerName: user.name, lastMessage: lastMessage(store, id) };
    });
  }
  const ids = [...new Set(store.messages.map((message) => message.threadId))];
  return ids
    .map((id) => {
      const [customerId, shopId] = id.split(":");
      const shop = shopFor(store, shopId);
      const customer = store.users.find((item) => item.id === customerId);
      return { id, shopId, shopName: shop ? shop.name : "Shop", customerId, customerName: customer ? customer.name : "Customer", lastMessage: lastMessage(store, id) };
    })
    .filter((thread) => user.role === "admin" || (shopFor(store, thread.shopId) || {}).sellerId === user.id);
}

function lastMessage(store, threadId) {
  const list = store.messages.filter((message) => message.threadId === threadId);
  return list.length ? list[list.length - 1] : null;
}

// Returns the thread only when this user is allowed to read and write it.
function allowedThread(store, user, threadId) {
  const [customerId, shopId] = String(threadId || "").split(":");
  const shop = shopFor(store, shopId);
  if (!customerId || !shop) return null;
  const customer = store.users.find((item) => item.id === customerId && item.role === "customer");
  if (!customer) return null;
  const allowed = user.role === "customer" ? customerId === user.id : user.role === "admin" || shop.sellerId === user.id;
  return allowed ? { id: `${customerId}:${shopId}`, shopId, customerId } : null;
}

module.exports = { findProduct, shopFor, isOnSale, openShops, orderView, wholeTotal, quoteFor, productView, roundMoney, roundQuantity, validQuantity, validStock, cleanBag, bagView, threadsFor, allowedThread, ratingSummary };
