// Entry point: a small hash router. Each route renders into <main id="app">.
import { $, state, loadSession, toast } from "./js/core.js";
import { renderShop, renderSellers } from "./js/views-shop.js";
import { renderWelcome } from "./js/views-welcome.js";
import { renderProduct } from "./js/views-product.js";
import { renderBag } from "./js/views-bag.js";
import { renderCheckout } from "./js/views-checkout.js";
import { renderTrack } from "./js/views-track.js";
import { renderAuth } from "./js/views-auth.js";
import { renderSell } from "./js/views-sell.js";
import { renderAccount } from "./js/views-account.js";

function parseHash() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [pathPart, queryPart = ""] = raw.split("?");
  const segments = pathPart.split("/").filter(Boolean);
  return { segments, params: Object.fromEntries(new URLSearchParams(queryPart)) };
}

async function route() {
  const root = $("#app");
  const { segments, params } = parseHash();
  const [first, second] = segments;
  try {
    if (!first) return renderWelcome(root);
    if (first === "shop") return await renderShop(root, params);
    if (first === "sale") return await renderShop(root, { ...params, sale: true });
    if (first === "sell") return await renderSell(root);
    if (first === "sellers") return await renderSellers(root);
    if (first === "product") return await renderProduct(root, { id: decodeURIComponent(second || "") });
    if (first === "bag") return await renderBag(root);
    if (first === "checkout") return await renderCheckout(root, { step: params.step || "address", orders: params.orders || "" });
    if (first === "track") return await renderTrack(root, { id: params.order || "" });
    if (first === "login") return renderAuth(root, { mode: "login", next: params.next || "#/account" });
    if (first === "register") return renderAuth(root, { mode: "register", next: params.next || "#/account" });
    if (first === "account") return await renderAccount(root, { section: second, placed: params.placed || "", thread: params.thread });
    if (first === "orders") return await renderAccount(root, { section: "orders", placed: params.placed || "" });
    if (first === "help") return renderHelp(root);
    root.innerHTML = '<p class="empty-state">That page does not exist. <a href="#/shop">Back to the shop</a>.</p>';
  } catch (error) {
    root.innerHTML = `<p class="empty-state">${error.message}</p>`;
  }
}

function renderHelp(root) {
  root.innerHTML = `
    <section class="page-head"><p class="eyebrow">Help</p><h1>How <em>Lumina</em> works.</h1></section>
    <div class="help-grid">
      <article><h3>Browsing</h3><p>Anyone can browse, search, and read product details and reviews without signing in.</p></article>
      <article><h3>Buying</h3><p>Sign in or create an account to add items to your bag, check out, and review products you bought.</p></article>
      <article><h3>Sellers</h3><p>Each seller has a shop. Sellers manage products and set discounts on one product, a category, or their whole shop. To open one, <a href="#/sell">send an application</a>.</p></article>
      <article><h3>Orders</h3><p>Track each order from processing to delivered in your account. Pay by card or on delivery.</p></article>
    </div>`;
}

window.addEventListener("hashchange", route);

// Show a visible message instead of a blank page if a module fails to load or run.
window.addEventListener("error", (event) => {
  const root = document.getElementById("app");
  if (root && !root.innerHTML.trim()) root.innerHTML = `<p class="empty-state">Something went wrong loading this page: ${String(event.message).replace(/[<>]/g, "")}</p>`;
});

loadSession()
  .catch(() => toast("The marketplace could not load. Is the server running?", true))
  .finally(() => {
    $("#year").textContent = new Date().getFullYear();
    route();
  });

export { state };
