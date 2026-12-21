// Platform admin: dashboard, seller applications, seller accounts, riders, fees, and seller payments.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser, publicUser, endSessionsFor } = require("../session");
const { readAccount, accountIsValid, readPhone, emailTaken } = require("../accounts");
const { passwordRecord } = require("../store");
const { shopFor, isOnSale } = require("../views");
const { paymentSummary, isReadyToPay, orderMoney } = require("../fees");

async function handleAdmin(context) {
  const { store, request, response, pathname, method } = context;
  if (!pathname.startsWith("/api/admin/")) return false;
  if (!requireUser(store, request, response, ["admin"])) return true;

  const route = `${method} ${pathname}`;
  if (route === "GET /api/admin/dashboard") return showDashboard(context);
  if (route === "GET /api/admin/sellers") return listSellers(context);
  if (route === "POST /api/admin/sellers") return addSeller(context);
  if (route === "GET /api/admin/riders") return listRiders(context);
  if (route === "POST /api/admin/riders") return addRider(context);
  if (route === "PUT /api/admin/settings") return saveSettings(context);
  if (route === "POST /api/admin/payouts") return payShop(context);

  const decision = pathname.match(/^\/api\/admin\/applications\/([^/]+)\/(approve|reject)$/);
  if (decision && method === "POST") return decide(context, decision[1], decision[2]);
  const access = pathname.match(/^\/api\/admin\/users\/([^/]+)\/(suspend|activate)$/);
  if (access && method === "POST") return setAccess(context, decodeURIComponent(access[1]), access[2] === "suspend");

  sendJson(response, 404, { error: "API route not found." });
  return true;
}

function sellerRows(store) {
  return store.users.filter((item) => item.role === "seller").map((item) => {
    const shop = shopFor(store, `shop-${item.id}`);
    return {
      ...publicUser(item),
      suspended: Boolean(item.suspended),
      shop,
      productCount: store.products.filter((product) => product.shopId === shop?.id).length,
      payments: paymentSummary(store.orders.filter((order) => order.shopId === shop?.id))
    };
  });
}

const riderRows = (store) => store.users.filter((item) => item.role === "rider").map((item) => ({
  ...publicUser(item),
  phone: item.phone,
  suspended: Boolean(item.suspended),
  activeDeliveries: store.orders.filter((order) => order.riderId === item.id && order.status !== "Delivered").length
}));

function showDashboard({ store, response }) {
  const sellers = sellerRows(store);
  const pending = store.applications.filter((item) => item.status === "pending");
  sendJson(response, 200, {
    totals: {
      products: store.products.filter((item) => isOnSale(store, item)).length,
      shops: sellers.filter((item) => !item.suspended).length,
      customers: store.users.filter((item) => item.role === "customer").length,
      pendingOrders: store.orders.filter((order) => order.status !== "Delivered").length
    },
    payments: paymentSummary(store.orders),
    applications: pending.map(({ id, name, email, phone, shopName, description, createdAt }) => ({ id, name, email, phone, shopName, description, createdAt })),
    sellers,
    riders: riderRows(store),
    payouts: store.payouts.slice(0, 20),
    settings: store.settings
  });
  return true;
}

function listSellers({ store, response }) {
  sendJson(response, 200, { sellers: sellerRows(store), userCount: store.users.length });
  return true;
}

function createSeller(store, { name, email, phone, salt, hash }, shopName, description) {
  const createdAt = new Date().toISOString();
  const seller = { id: crypto.randomUUID(), name, email, phone: phone || "", role: "seller", createdAt, salt, hash };
  const shop = { id: `shop-${seller.id}`, sellerId: seller.id, name: shopName, description, createdAt };
  store.users.push(seller);
  store.shops.push(shop);
  return { ...publicUser(seller), shop };
}

async function addSeller({ store, request, response, persist }) {
  const body = await readJson(request);
  const account = readAccount(body);
  const shopName = cleanText(body.shopName, 80);
  if (!accountIsValid(account) || shopName.length < 2) {
    sendJson(response, 400, { error: "Enter a name, shop name, valid email, and a password." });
    return true;
  }
  const password = await passwordRecord(account.password);
  if (emailTaken(store, account.email)) {
    sendJson(response, 409, { error: "An account or application with that email already exists." });
    return true;
  }
  const seller = createSeller(store, { ...account, ...password }, shopName, cleanText(body.description, 240));
  persist();
  sendJson(response, 201, { seller });
  return true;
}

function decide({ store, response, persist }, id, action) {
  const application = store.applications.find((item) => item.id === id && item.status === "pending");
  if (!application) {
    sendJson(response, 404, { error: "That application is no longer waiting." });
    return true;
  }
  let seller = null;
  if (action === "approve") {
    seller = createSeller(store, application, application.shopName, application.description);
    // The account now holds the password, so the application is no longer needed.
    store.applications = store.applications.filter((item) => item.id !== id);
  } else {
    application.status = "rejected";
  }
  persist();
  sendJson(response, 200, { seller });
  return true;
}

async function addRider({ store, request, response, persist }) {
  const body = await readJson(request);
  const account = readAccount(body);
  const phone = readPhone(body.phone);
  if (!accountIsValid(account) || !phone) {
    sendJson(response, 400, { error: "Enter a name, valid email, Bangladesh mobile number, and a password." });
    return true;
  }
  const password = await passwordRecord(account.password);
  if (emailTaken(store, account.email)) {
    sendJson(response, 409, { error: "An account or application with that email already exists." });
    return true;
  }
  const rider = { id: crypto.randomUUID(), name: account.name, email: account.email, phone, role: "rider", createdAt: new Date().toISOString(), ...password };
  store.users.push(rider);
  persist();
  sendJson(response, 201, { rider: publicUser(rider) });
  return true;
}

function listRiders({ store, response }) {
  sendJson(response, 200, { riders: riderRows(store) });
  return true;
}

// A suspended seller or rider cannot sign in, and a suspended seller's products leave the shop pages.
function setAccess({ store, response, persist }, id, suspended) {
  const user = store.users.find((item) => item.id === id && ["seller", "rider"].includes(item.role));
  if (!user) {
    sendJson(response, 404, { error: "Account not found." });
    return true;
  }
  user.suspended = suspended;
  if (suspended) endSessionsFor(user.id);
  persist();
  sendJson(response, 200, { ok: true });
  return true;
}

async function saveSettings({ store, request, response, persist }) {
  const body = await readJson(request);
  const percent = Number(body.platformFeePercent);
  const inside = Number(body.deliveryInsideDhaka);
  const outside = Number(body.deliveryOutsideDhaka);
  const isFee = (value) => Number.isInteger(value) && value >= 0 && value <= 5000;
  if (!Number.isFinite(percent) || percent < 0 || percent > 50 || !isFee(inside) || !isFee(outside)) {
    sendJson(response, 400, { error: "The platform fee must be 0% to 50%, and delivery fees whole taka up to ৳5,000." });
    return true;
  }
  store.settings = { platformFeePercent: percent, deliveryInsideDhaka: inside, deliveryOutsideDhaka: outside };
  persist();
  sendJson(response, 200, { settings: store.settings });
  return true;
}

// Records that a shop has been paid for its delivered orders. No real money moves in this demo.
async function payShop({ store, request, response, persist }) {
  const body = await readJson(request);
  const shop = shopFor(store, body.shopId);
  const orders = shop ? store.orders.filter((order) => order.shopId === shop.id && isReadyToPay(order)) : [];
  if (!orders.length) {
    sendJson(response, 409, { error: "This shop has no delivered orders waiting for payment." });
    return true;
  }
  const amount = orders.reduce((sum, order) => sum + orderMoney(order).sellerPayment, 0);
  if (Number(body.amount) !== amount) {
    sendJson(response, 409, { error: "The amount has changed since you opened this page. Check it and try again." });
    return true;
  }
  const paidAt = new Date().toISOString();
  const payout = { id: `PAY-${crypto.randomBytes(4).toString("hex").toUpperCase()}`, shopId: shop.id, shopName: shop.name, amount, orderIds: orders.map((order) => order.id), createdAt: paidAt };
  for (const order of orders) order.sellerPaidAt = paidAt;
  store.payouts.unshift(payout);
  persist();
  sendJson(response, 201, { payout });
  return true;
}

module.exports = { handleAdmin };
