// Order history (customers see their own, sellers see their shop's, admins see all) and reviews.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser } = require("../session");
const { findProduct, orderView } = require("../views");

// Says why this user may not set this status, or null when they may.
function statusProblem(user, order, status) {
  if (order.sellerPaidAt) return "The seller has been paid for this order, so its status is final.";
  if (user.role === "seller" && order.riderId && ["Shipped", "Delivered"].includes(status)) return `${order.riderName} is delivering this order and will update it.`;
  if (user.role === "rider" && ORDER_STATUSES.indexOf(status) !== ORDER_STATUSES.indexOf(order.status) + 1) return "Update the delivery one step at a time.";
  if (user.role === "rider" && !["Shipped", "Delivered"].includes(status)) return "Wait for the seller to pack this order.";
  return null;
}

const ORDER_STATUSES = ["Processing", "Packed", "Shipped", "Delivered"];

async function handleOrders({ store, request, response, pathname, method, persist }) {
  if (pathname === "/api/orders" && method === "GET") {
    const user = requireUser(store, request, response);
    if (!user) return true;
    let orders = store.orders;
    if (user.role === "customer") orders = orders.filter((order) => order.userId === user.id);
    if (user.role === "seller") orders = orders.filter((order) => order.shopId === `shop-${user.id}`);
    if (user.role === "rider") orders = orders.filter((order) => order.riderId === user.id);
    sendJson(response, 200, { orders: orders.map((order) => orderView(user, order)) });
    return true;
  }

  const orderMatch = pathname.match(/^\/api\/orders\/([^/]+)$/);
  // A single order, for the track-order page. Only its buyer, its shop's seller, its rider, or an admin may read it.
  if (orderMatch && method === "GET") {
    const user = requireUser(store, request, response);
    if (!user) return true;
    const order = store.orders.find((item) => item.id === decodeURIComponent(orderMatch[1]));
    const allowed = order && (user.role === "admin" ||
      (user.role === "customer" && order.userId === user.id) ||
      (user.role === "seller" && order.shopId === `shop-${user.id}`) ||
      (user.role === "rider" && order.riderId === user.id));
    if (!allowed) {
      sendJson(response, 404, { error: "Order not found." });
      return true;
    }
    sendJson(response, 200, { order: orderView(user, order) });
    return true;
  }

  // The admin gives a parcel to a rider, or takes it back with riderId: null.
  const riderMatch = pathname.match(/^\/api\/orders\/([^/]+)\/rider$/);
  if (riderMatch && method === "PUT") {
    const user = requireUser(store, request, response, ["admin"]);
    if (!user) return true;
    const body = await readJson(request);
    const order = store.orders.find((item) => item.id === decodeURIComponent(riderMatch[1]));
    const rider = body.riderId ? store.users.find((item) => item.id === body.riderId && item.role === "rider" && !item.suspended) : null;
    if (!order || (body.riderId && !rider)) {
      sendJson(response, 404, { error: "That order or rider was not found." });
      return true;
    }
    if (order.status === "Delivered") {
      sendJson(response, 409, { error: "This order has already been delivered." });
      return true;
    }
    Object.assign(order, { riderId: rider?.id || null, riderName: rider?.name || null, riderPhone: rider?.phone || null });
    persist();
    sendJson(response, 200, { order: orderView(user, order) });
    return true;
  }

  if (orderMatch && method === "PATCH") {
    const user = requireUser(store, request, response, ["seller", "admin", "rider"]);
    if (!user) return true;
    const order = store.orders.find((item) => item.id === decodeURIComponent(orderMatch[1]));
    if (!order || (user.role === "seller" && order.shopId !== `shop-${user.id}`) || (user.role === "rider" && order.riderId !== user.id)) {
      sendJson(response, 404, { error: "Order not found." });
      return true;
    }
    const body = await readJson(request);
    if (!ORDER_STATUSES.includes(body.status)) {
      sendJson(response, 400, { error: "Choose a valid order status." });
      return true;
    }
    const problem = statusProblem(user, order, body.status);
    if (problem) {
      sendJson(response, 409, { error: problem });
      return true;
    }
    order.status = body.status;
    persist();
    sendJson(response, 200, { order: orderView(user, order) });
    return true;
  }

  return handleReview({ store, request, response, pathname, method, persist });
}

// Only a customer who bought the product can review it, and only once.
async function handleReview({ store, request, response, pathname, method, persist }) {
  const match = pathname.match(/^\/api\/products\/([^/]+)\/reviews$/);
  if (!(match && method === "POST")) return false;
  const user = requireUser(store, request, response, ["customer"]);
  if (!user) return true;
  const productId = decodeURIComponent(match[1]);
  if (!findProduct(store, productId)) {
    sendJson(response, 404, { error: "Product not found." });
    return true;
  }
  const purchased = store.orders.some((order) => order.userId === user.id && order.items.some((item) => item.productId === productId));
  if (!purchased) {
    sendJson(response, 403, { error: "Only customers who bought this product can review it." });
    return true;
  }
  if (store.reviews.some((review) => review.productId === productId && review.userId === user.id)) {
    sendJson(response, 409, { error: "You have already reviewed this product." });
    return true;
  }
  const body = await readJson(request);
  const rating = Number(body.rating);
  const text = cleanText(body.text, 1000);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || text.length < 3) {
    sendJson(response, 400, { error: "Give a 1 to 5 star rating and a short review." });
    return true;
  }
  const review = { id: crypto.randomUUID(), productId, userId: user.id, authorName: user.name, rating, text, verified: true, createdAt: new Date().toISOString() };
  store.reviews.push(review);
  persist();
  sendJson(response, 201, { review });
  return true;
}

module.exports = { handleOrders, ORDER_STATUSES };
