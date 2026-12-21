// Bag, saved on the customer account (not the browser). Customers only.
const { sendJson, readJson } = require("../http");
const { requireUser } = require("../session");
const { findProduct, isOnSale, bagView, cleanBag, validQuantity, roundQuantity } = require("../views");

async function handleBag({ store, request, response, pathname, method, persist }) {
  if (pathname === "/api/bag" && method === "GET") {
    const user = requireUser(store, request, response, ["customer"]);
    if (!user) return true;
    sendJson(response, 200, bagView(store, user));
    return true;
  }

  if (pathname === "/api/bag" && method === "POST") {
    const user = requireUser(store, request, response, ["customer"]);
    if (!user) return true;
    const body = await readJson(request);
    const product = findProduct(store, body.productId);
    if (!isOnSale(store, product)) {
      sendJson(response, 404, { error: "That product is no longer available." });
      return true;
    }
    const step = product.unit === "kg" ? 0.25 : 1;
    const addition = Number(body.quantity ?? step);
    const bag = cleanBag(store, user);
    const next = roundQuantity((bag[product.id] || 0) + addition);
    if (!validQuantity(addition, product.unit) || !validQuantity(next, product.unit)) {
      sendJson(response, 400, { error: `Quantity must be in ${product.unit === "kg" ? "0.25 kg" : "whole-piece"} steps.` });
      return true;
    }
    if (next > product.stock) {
      sendJson(response, 409, { error: `Only ${product.stock} ${product.unit === "kg" ? "kg" : "pieces"} of ${product.name} are in stock.` });
      return true;
    }
    bag[product.id] = next;
    store.carts[user.id] = bag;
    persist();
    sendJson(response, 200, bagView(store, user));
    return true;
  }

  const bagItem = pathname.match(/^\/api\/bag\/([^/]+)$/);
  if (bagItem && (method === "PATCH" || method === "DELETE")) {
    const user = requireUser(store, request, response, ["customer"]);
    if (!user) return true;
    const productId = decodeURIComponent(bagItem[1]);
    const product = findProduct(store, productId);
    const bag = cleanBag(store, user);
    if (method === "DELETE" || !isOnSale(store, product)) {
      delete bag[productId];
    } else {
      const body = await readJson(request);
      const quantity = roundQuantity(Number(body.quantity));
      if (!validQuantity(quantity, product.unit) || quantity > product.stock) {
        sendJson(response, 400, { error: "Choose a quantity within stock and in the correct step." });
        return true;
      }
      bag[productId] = quantity;
    }
    store.carts[user.id] = bag;
    persist();
    sendJson(response, 200, bagView(store, user));
    return true;
  }

  return false;
}

module.exports = { handleBag };
