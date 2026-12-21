// Checkout turns the bag into one order per shop, then clears the bag. Customers only.
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser } = require("../session");
const { findProduct, bagView, roundQuantity, roundMoney, shopFor, orderView, wholeTotal, quoteFor } = require("../views");

const { splitOrder } = require("../fees");

const DIVISIONS = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"];

function readShipping(body) {
  return {
    recipient: cleanText(body.shipping?.recipient, 80),
    phone: cleanText(body.shipping?.phone, 24),
    address: cleanText(body.shipping?.address, 160),
    district: cleanText(body.shipping?.district, 80),
    division: cleanText(body.shipping?.division, 30),
    postalCode: cleanText(body.shipping?.postalCode, 4)
  };
}

function shippingIsValid(shipping) {
  const phone = shipping.phone.replace(/[\s()-]/g, "");
  return !Object.values(shipping).some((value) => !value) &&
    /^(?:\+?8801|01)[3-9]\d{8}$/.test(phone) &&
    /^\d{4}$/.test(shipping.postalCode) &&
    DIVISIONS.includes(shipping.division);
}

// Records how the order is paid. Card numbers never reach the server; only the last four digits are stored.
function paymentLabel(body) {
  if (body.paymentMethod === "card") {
    const lastFour = String(body.cardLast4 || "").replace(/\D/g, "");
    if (!/^\d{4}$/.test(lastFour)) return null;
    return `Paid by card · ending ${lastFour}`;
  }
  return "Cash on delivery";
}

async function handleCheckout({ store, request, response, pathname, method, persist }) {
  if (!(pathname === "/api/checkout" && method === "POST")) return false;
  const user = requireUser(store, request, response, ["customer"]);
  if (!user) return true;
  const body = await readJson(request);
  const shipping = readShipping(body);
  if (!shippingIsValid(shipping)) {
    sendJson(response, 400, { error: "Complete every delivery field with a valid Bangladesh mobile number and 4-digit postal code." });
    return true;
  }
  const bag = bagView(store, user);
  if (bag.items.length === 0) {
    sendJson(response, 400, { error: "Your bag is empty." });
    return true;
  }
  // Re-check stock on the server, since another buyer may have taken the last items.
  for (const item of bag.items) {
    if (item.quantity > item.product.stock) {
      sendJson(response, 409, { error: `${item.product.name} now has only ${item.product.stock} left.` });
      return true;
    }
  }
  const payment = paymentLabel(body);
  if (!payment) {
    sendJson(response, 400, { error: "Enter the last four digits of the card." });
    return true;
  }
  // The buyer must pay exactly what the page showed, even if a price or fee changed in the meantime.
  const quoted = quoteFor(store, bag.items, shipping.division).total;
  if (Object.hasOwn(body, "expectedTotal") && Number(body.expectedTotal) !== quoted) {
    sendJson(response, 409, { error: "A price or fee has changed. Go back to your bag to see the new total." });
    return true;
  }
  const orders = createOrders(store, user, bag, shipping, payment);
  store.carts[user.id] = {};
  persist();
  sendJson(response, 201, { orders: orders.map((order) => orderView(user, order)), total: roundMoney(orders.reduce((sum, order) => sum + order.total, 0)) });
  return true;
}

// One order per shop, so each seller only fulfils their own items. Stock is reduced here.
function createOrders(store, user, bag, shipping, payment) {
  const byShop = new Map();
  for (const item of bag.items) {
    const product = findProduct(store, item.productId);
    const group = byShop.get(product.shopId) || [];
    group.push({
      productId: product.id,
      name: product.name,
      image: product.image,
      quantity: item.quantity,
      unit: product.unit,
      unitPrice: item.product.price,
      originalUnitPrice: item.product.originalPrice,
      discountPercent: item.product.discountPercent,
      discountLabel: item.product.discountLabel,
      lineTotal: item.lineTotal
    });
    byShop.set(product.shopId, group);
    product.stock = roundQuantity(product.stock - item.quantity);
  }
  const stamp = Date.now().toString(36).toUpperCase();
  const orders = [];
  for (const [shopId, items] of byShop) {
    const order = {
      id: `LM-${stamp}-${orders.length + 1}`,
      userId: user.id,
      buyerName: user.name,
      shopId,
      shopName: shopFor(store, shopId)?.name || "Shop",
      items,
      ...splitOrder(store.settings, wholeTotal(items), shipping.division),
      shipping,
      status: "Processing",
      payment,
      createdAt: new Date().toISOString()
    };
    store.orders.unshift(order);
    orders.push(order);
  }
  return orders;
}

module.exports = { handleCheckout, DIVISIONS };
