// Account hub: orders and messages for everyone, plus the seller console and the admin panel by role.
import { state, api, $, escapeHtml, money, quantityLabel, toast, dateLabel } from "./core.js";
import { orderMoneyLines } from "./order-money.js";
import { renderSellerTools } from "./views-seller.js";
import { renderAdmin } from "./views-admin.js";
import { logout } from "./views-auth.js";
import { renderMessages } from "./views-messages.js";

const STATUSES = ["Processing", "Packed", "Shipped", "Delivered"];

export async function renderAccount(root, { section = "", placed = "" } = {}) {
  if (!state.user) {
    location.hash = "#/login?next=%23%2Faccount";
    return;
  }
  const role = state.user.role;
  const tabs = role === "rider" ? [["orders", "Deliveries"]] : [["orders", "Orders"], ["messages", "Messages"]];
  if (role === "seller") tabs.push(["seller", "My shop"]);
  if (role === "admin") tabs.push(["admin", "Platform admin"]);
  const home = { seller: "seller", admin: "admin" }[role] || "orders";
  const active = tabs.some(([id]) => id === section) ? section : home;

  root.innerHTML = `
    <section class="page-head account-head">
      <div><p class="eyebrow">${role === "customer" ? "Your account" : role === "seller" ? "Seller account" : role === "rider" ? "Rider account" : "Admin account"}</p><h1>${escapeHtml(state.user.name)}</h1><p class="muted">${escapeHtml(state.user.email)}</p></div>
      <button id="logout" class="text-button" type="button">Sign out ↗</button>
    </section>
    <nav class="tabs" role="tablist">${tabs.map(([id, label]) => `<a role="tab" href="#/account/${id}" class="${id === active ? "active" : ""}">${label}</a>`).join("")}</nav>
    <div id="account-body"></div>`;
  $("#logout", root).addEventListener("click", () => logout().catch((error) => toast(error.message, true)));

  const body = $("#account-body", root);
  if (active === "orders") await renderOrders(body, placed);
  if (active === "messages") await renderMessages(body);
  if (active === "seller") await renderSellerTools(body);
  if (active === "admin") await renderAdmin(body);
}

async function renderOrders(body, placed) {
  const role = state.user.role;
  const [data, riders] = await Promise.all([api("/api/orders"), role === "admin" ? api("/api/admin/riders").then((result) => result.riders) : []]);
  const placedIds = placed ? placed.split(",") : [];
  const banner = placedIds.length ? `<p class="success-banner">Order${placedIds.length > 1 ? "s" : ""} ${placedIds.map(escapeHtml).join(", ")} placed. We’ll update the status as your parcel moves.</p>` : "";
  body.innerHTML = `${banner}${data.orders.length ? data.orders.map((order) => orderCard(order, role, riders)).join("") : `<p class="empty-state">${{ rider: "No parcels for you yet. The admin gives you deliveries.", customer: 'No orders yet. <a href="#/shop">Start shopping</a>.' }[role] || "No orders yet."}</p>`}`;
  body.querySelectorAll("[data-status]").forEach((select) => select.addEventListener(select.tagName === "BUTTON" ? "click" : "change", async () => {
    try {
      await api(`/api/orders/${encodeURIComponent(select.dataset.status)}`, { method: "PATCH", body: { status: select.value } });
      toast("Order status updated.");
    } catch (error) {
      toast(error.message, true);
    }
    await renderOrders(body, placed);
  }));
  body.querySelectorAll("[data-rider]").forEach((select) => select.addEventListener("change", async () => {
    try {
      await api(`/api/orders/${encodeURIComponent(select.dataset.rider)}/rider`, { method: "PUT", body: { riderId: select.value || null } });
      toast(select.value ? "Rider assigned." : "Rider removed.");
    } catch (error) {
      toast(error.message, true);
    }
    await renderOrders(body, placed);
  }));
}

// Sellers and the admin choose a status. A rider only gets the next step of the delivery.
function statusControlFor(order, role) {
  const pill = `<span class="status-pill">${escapeHtml(order.status)}</span>`;
  if (role === "rider") {
    const next = { Packed: ["Shipped", "I have picked it up"], Shipped: ["Delivered", "Mark as delivered"] }[order.status];
    return next ? `${pill}<button class="button button-dark" type="button" data-status="${escapeHtml(order.id)}" value="${next[0]}">${next[1]}</button>` : pill;
  }
  if (role === "customer" || order.sellerPaidAt) return pill;
  const withRider = role === "seller" && order.riderId;
  if (withRider && ["Shipped", "Delivered"].includes(order.status)) return pill;
  const choices = withRider ? ["Processing", "Packed"] : STATUSES;
  return `<select data-status="${escapeHtml(order.id)}" aria-label="Status of ${escapeHtml(order.id)}">${choices.map((status) => `<option ${status === order.status ? "selected" : ""}>${status}</option>`).join("")}</select>`;
}

function riderLine(order, role, riders) {
  if (role === "rider") return "";
  if (role !== "admin" || order.status === "Delivered") return order.riderName ? `<p class="muted">Rider: ${escapeHtml(order.riderName)}, ${escapeHtml(order.riderPhone)}</p>` : "";
  const choices = riders.filter((rider) => !rider.suspended || rider.id === order.riderId);
  return `<label class="rider-pick">Rider <select data-rider="${escapeHtml(order.id)}"><option value="">Not assigned</option>${choices.map((rider) => `<option value="${escapeHtml(rider.id)}" ${rider.id === order.riderId ? "selected" : ""}>${escapeHtml(rider.name)}</option>`).join("")}</select></label>`;
}

function orderCard(order, role, riders) {
  const address = role === "customer" ? "" : `<p class="muted">${escapeHtml(order.shipping.phone)}, ${escapeHtml(order.shipping.address)}</p>`;
  const collect = role === "rider" && order.payment === "Cash on delivery" && order.status !== "Delivered" ? `<p class="offer-note">Collect ${money(order.total)} in cash</p>` : "";
  return `
    <article class="order-card">
      <div class="order-top"><strong>${escapeHtml(order.id)}</strong><span class="muted">${escapeHtml(order.shopName)} · ${dateLabel(order.createdAt)}</span>${statusControlFor(order, role)}</div>
      <ul class="order-items">${order.items.map((item) => `<li>${escapeHtml(item.name)} — ${quantityLabel(item.quantity, item.unit)} × ${money(item.unitPrice)}${item.discountPercent ? ` <span class="discount-badge">-${item.discountPercent}%</span>` : ""} = <strong>${money(item.lineTotal)}</strong></li>`).join("")}</ul>
      ${orderMoneyLines(order)}
      <p class="order-foot">Deliver to ${escapeHtml(order.shipping.recipient)}, ${escapeHtml(order.shipping.district)} ${escapeHtml(order.shipping.postalCode)} · ${escapeHtml(order.payment)}</p>
      ${address}${collect}${riderLine(order, role, riders)}
      <a class="link-button" href="#/track?order=${encodeURIComponent(order.id)}">Track order</a>
    </article>`;
}
