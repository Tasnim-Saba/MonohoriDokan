// Shared client state, the API client, and small helpers used by every view.
export const state = { user: null, shop: null, bagCount: 0, categories: [], shops: [] };

const currency = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 0 });
const quantityNumber = new Intl.NumberFormat("en-BD", { maximumFractionDigits: 2 });

export const $ = (selector, root = document) => root.querySelector(selector);

export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character]);
}

export function money(amount) {
  return `৳${currency.format(amount)}`;
}

export function quantityLabel(quantity, unit) {
  if (unit === "kg") return `${quantityNumber.format(quantity)} kg`;
  return `${quantityNumber.format(quantity)} ${quantity === 1 ? "piece" : "pieces"}`;
}

export function stepFor(product) {
  return product.unit === "kg" ? 0.25 : 1;
}

export function roundQuantity(value) {
  return Math.round(value * 100) / 100;
}

let toastTimer;
export function toast(message, isError = false) {
  const element = $("#toast");
  element.textContent = message;
  element.classList.toggle("error", isError);
  element.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => element.classList.remove("show"), 2600);
}

export function notice(element, message, isError = false) {
  if (!element) return;
  element.textContent = message;
  element.classList.toggle("error", isError);
}

// Calls the JSON API. Throws an Error with the server's message on failure.
export async function api(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error || "Something went wrong. Please try again.");
    error.status = response.status;
    throw error;
  }
  return data;
}

// Sends a picture as it is (not JSON) and returns its address on this site.
export async function uploadImage(file) {
  const response = await fetch("/api/seller/images", { method: "POST", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The picture could not be uploaded.");
  return data.image;
}

export async function loadSession() {
  const session = await api("/api/session");
  state.user = session.user;
  state.shop = session.shop;
  await refreshBagCount();
  renderHeader();
  return session;
}

export async function refreshBagCount() {
  if (!state.user || state.user.role !== "customer") {
    state.bagCount = 0;
  } else {
    const bag = await api("/api/bag");
    state.bagCount = bag.items.length;
  }
  const badge = $("#bag-count");
  if (badge) badge.textContent = state.bagCount;
}

export function renderHeader() {
  const account = $("#nav-account");
  const label = $("#account-label");
  if (state.user) {
    label.textContent = `Hi, ${state.user.name.split(" ")[0]}`;
    account.textContent = "♧";
    account.href = "#/account";
    account.setAttribute("aria-label", "Your account");
  } else {
    label.textContent = "";
    account.textContent = "♙";
    account.href = "#/login";
    account.setAttribute("aria-label", "Sign in");
  }
  $("#nav-sell").hidden = Boolean(state.user && state.user.role !== "customer");
  $("#nav-bag").hidden = Boolean(state.user && state.user.role !== "customer");
}

// Discount badge and price block used on cards and detail pages.
export function priceBlock(product) {
  if (product.discountPercent > 0) {
    return `<span class="price-now">${money(product.price)}</span> <s class="price-was">${money(product.originalPrice)}</s> <span class="discount-badge">-${product.discountPercent}%</span>`;
  }
  return `<span class="price-now">${money(product.price)}</span>`;
}

export function starText(rating) {
  const full = Math.round(Number(rating) || 0);
  return "★".repeat(full) + "☆".repeat(Math.max(0, 5 - full));
}

export function dateLabel(value) {
  return new Date(value).toLocaleDateString("en-BD", { year: "numeric", month: "short", day: "numeric" });
}
