// Track order: the four delivery stages, the items, and the delivery details.
import { state, api, escapeHtml, money, quantityLabel, dateLabel } from "./core.js";
import { orderMoneyLines } from "./order-money.js";
import { signInPrompt } from "./views-bag.js";

const STAGES = [
  { key: "Processing", title: "Order confirmed", note: "The seller has your order and is preparing it." },
  { key: "Packed", title: "Packed", note: "Your items are packed and waiting for the courier." },
  { key: "Shipped", title: "On the way", note: "The courier has your parcel." },
  { key: "Delivered", title: "Delivered", note: "Handed over to you. Thank you for shopping." }
];

export async function renderTrack(root, { id = "" } = {}) {
  if (!state.user) {
    root.innerHTML = signInPrompt("Sign in to track an order", "Tracking shows the live status of your parcel.", `#/track?order=${encodeURIComponent(id)}`);
    return;
  }
  if (!id) {
    root.innerHTML = '<p class="empty-state">No order selected. <a href="#/orders">See your orders</a>.</p>';
    return;
  }

  let order;
  try {
    order = (await api(`/api/orders/${encodeURIComponent(id)}`)).order;
  } catch (error) {
    root.innerHTML = `<p class="empty-state">${escapeHtml(error.message)} <a href="#/orders">Back to your orders</a></p>`;
    return;
  }

  const current = Math.max(0, STAGES.findIndex((stage) => stage.key === order.status));
  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">Tracking</p>
      <h1>Order <em>${escapeHtml(order.id)}</em></h1>
      <p class="page-lede">Placed ${dateLabel(order.createdAt)} · ${escapeHtml(order.shopName)} · ${escapeHtml(order.payment)}</p>
    </section>
    <div class="checkout-layout">
      <section class="checkout-card">
        <h2>Progress</h2>
        <ol class="track-timeline">
          ${STAGES.map((stage, index) => `
            <li class="${index < current ? "done" : ""}${index === current ? " current" : ""}">
              <span class="track-dot" aria-hidden="true">${index <= current ? "✓" : index + 1}</span>
              <div><strong>${stage.title}</strong><p class="muted">${stage.note}</p></div>
            </li>`).join("")}
        </ol>
        <p class="fine-print">Current status: <strong>${escapeHtml(order.status)}</strong>. <a class="link-button" href="#/track?order=${encodeURIComponent(order.id)}">Refresh</a></p>
      </section>
      <aside class="checkout-card">
        <h2>Order summary</h2>
        <ul class="order-items">${order.items.map((item) => `<li>${escapeHtml(item.name)} — ${quantityLabel(item.quantity, item.unit)} × ${money(item.unitPrice)} = <strong>${money(item.lineTotal)}</strong></li>`).join("")}</ul>
        ${orderMoneyLines(order)}
        <h2>Delivery</h2>
        <p class="muted">${escapeHtml(order.shipping.recipient)}<br>${escapeHtml(order.shipping.phone)}<br>${escapeHtml(order.shipping.address)}<br>${escapeHtml(order.shipping.district)}, ${escapeHtml(order.shipping.division)} ${escapeHtml(order.shipping.postalCode)}</p>
        ${order.riderName ? `<p>Rider: <strong>${escapeHtml(order.riderName)}</strong>, <a href="tel:${escapeHtml(order.riderPhone)}">${escapeHtml(order.riderPhone)}</a></p>` : ""}
        ${state.user.role === "customer" ? '<a class="link-button" href="#/account/messages">Message the seller</a>' : ""}
      </aside>
    </div>`;
}