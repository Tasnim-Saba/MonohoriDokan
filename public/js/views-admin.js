// Platform admin: totals, seller applications, seller payments, sellers, riders, and fees.
import { api, $, escapeHtml, money, toast, notice, dateLabel } from "./core.js";

export async function renderAdmin(body) {
  const data = await api("/api/admin/dashboard");
  const { totals, payments, settings } = data;
  body.innerHTML = `
    <div class="stat-row">
      ${stat(totals.products, "Products on sale")}
      ${stat(totals.shops, "Shops")}
      <a class="stat" href="#/account/orders"><strong>${totals.pendingOrders}</strong><span>Pending orders</span></a>
      ${stat(data.applications.length, "Seller applications waiting")}
      ${stat(totals.customers, "Customers")}
    </div>

    <section>
      <h2>Seller applications</h2>
      ${data.applications.length ? `<div class="seller-grid">${data.applications.map(applicationCard).join("")}</div>` : '<p class="muted">No one is waiting for approval.</p>'}
    </section>

    <section>
      <h2>Seller payments</h2>
      <p class="muted">Card money arrives at checkout, and cash arrives on delivery. The seller's payment is the total minus delivery and the platform fee, and is ready once the order is delivered.</p>
      <div class="stat-row">
        ${stat(money(payments.fromCard), "Received from cards")}
        ${stat(money(payments.fromCash), "Received in cash")}
        ${stat(money(payments.deliveryFees), "Delivery fees")}
        ${stat(money(payments.platformFees), "Platform fees")}
        ${stat(money(payments.readyToPay), "Ready to pay sellers")}
        ${stat(money(payments.paidOut), "Paid to sellers")}
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Shop</th><th>From cards</th><th>In cash</th><th>Delivery</th><th>Platform fee</th><th>Seller payment</th><th>Paid</th><th>Ready to pay</th></tr></thead>
        <tbody>${data.sellers.map(paymentRow).join("") || '<tr><td colspan="8">No sellers yet.</td></tr>'}</tbody>
      </table></div>
      ${data.payouts.length ? `<ul class="discount-list">${data.payouts.map((payout) => `<li><span><strong>${money(payout.amount)}</strong> to ${escapeHtml(payout.shopName)} for ${payout.orderIds.length} ${payout.orderIds.length === 1 ? "order" : "orders"}</span><span class="muted">${escapeHtml(payout.id)}, ${dateLabel(payout.createdAt)}</span></li>`).join("")}</ul>` : ""}
    </section>

    <section>
      <h2>Sellers</h2>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Shop</th><th>Seller</th><th>Email</th><th>Products</th><th>Access</th></tr></thead>
        <tbody>${data.sellers.map((seller) => `
          <tr><td>${escapeHtml(seller.shop?.name || "")}</td><td>${escapeHtml(seller.name)}</td><td>${escapeHtml(seller.email)}</td><td>${seller.productCount}</td><td>${accessButton(seller)}</td></tr>`).join("") || '<tr><td colspan="5">No sellers yet.</td></tr>'}</tbody>
      </table></div>
    </section>

    <section>
      <h2>Riders</h2>
      <p class="muted">Give a parcel to a rider from the Orders tab. The rider then marks it as shipped and delivered.</p>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Rider</th><th>Mobile</th><th>Email</th><th>On the road</th><th>Access</th></tr></thead>
        <tbody>${data.riders.map((rider) => `
          <tr><td>${escapeHtml(rider.name)}</td><td>${escapeHtml(rider.phone)}</td><td>${escapeHtml(rider.email)}</td><td>${rider.activeDeliveries}</td><td>${accessButton(rider)}</td></tr>`).join("") || '<tr><td colspan="5">No riders yet.</td></tr>'}</tbody>
      </table></div>
    </section>

    <div class="admin-forms">
      <form id="fees" class="stack-form">
        <h3>Fees</h3>
        <label>Platform fee (% of the item price)<input name="platformFeePercent" type="number" min="0" max="50" step="0.5" required value="${settings.platformFeePercent}"></label>
        <label>Delivery in Dhaka division (৳)<input name="deliveryInsideDhaka" type="number" min="0" max="5000" step="1" required value="${settings.deliveryInsideDhaka}"></label>
        <label>Delivery elsewhere (৳)<input name="deliveryOutsideDhaka" type="number" min="0" max="5000" step="1" required value="${settings.deliveryOutsideDhaka}"></label>
        <p class="fine-print">New fees apply to new orders only.</p>
        <button class="button button-dark" type="submit">Save fees <span>→</span></button>
        <p class="notice" role="status"></p>
      </form>
      <form id="new-rider" class="stack-form">
        <h3>Add a rider</h3>
        <label>Name<input name="name" required minlength="2"></label>
        <label>Mobile number<input name="phone" type="tel" placeholder="01XXXXXXXXX" required></label>
        <label>Email<input name="email" type="email" required></label>
        <label>Password<input name="password" type="password" autocomplete="new-password" required></label>
        <button class="button button-dark" type="submit">Create rider <span>+</span></button>
        <p class="notice" role="status"></p>
      </form>
      <form id="new-seller" class="stack-form">
        <h3>Add a seller</h3>
        <label>Seller name<input name="name" required minlength="2"></label>
        <label>Shop name<input name="shopName" required minlength="2"></label>
        <label>Email<input name="email" type="email" required></label>
        <label>Password<input name="password" type="password" autocomplete="new-password" required></label>
        <button class="button button-dark" type="submit">Create seller <span>+</span></button>
        <p class="notice" role="status"></p>
      </form>
    </div>`;

  const refresh = () => renderAdmin(body);
  wireForm($("#fees", body), "PUT", "/api/admin/settings", "Fees saved.", refresh);
  wireForm($("#new-rider", body), "POST", "/api/admin/riders", "Rider created.", refresh);
  wireForm($("#new-seller", body), "POST", "/api/admin/sellers", "Seller created.", refresh);
  wireButtons(body, "[data-decide]", ({ decide, id }) => [`/api/admin/applications/${id}/${decide}`], (data) => (data.decide === "approve" ? "Seller approved. They can sign in now." : "Application turned down."), refresh);
  wireButtons(body, "[data-access]", ({ access, id }) => [`/api/admin/users/${encodeURIComponent(id)}/${access}`], (data) => (data.access === "suspend" ? "Account suspended." : "Account active again."), refresh);
  wireButtons(body, "[data-pay]", ({ pay, amount }) => ["/api/admin/payouts", { shopId: pay, amount: Number(amount) }], () => "Payment recorded.", refresh);
}

const stat = (value, label) => `<div class="stat"><strong>${value}</strong><span>${label}</span></div>`;

function applicationCard(item) {
  return `
    <article class="seller-card">
      <h2>${escapeHtml(item.shopName)}</h2>
      <p>${escapeHtml(item.description)}</p>
      <p class="muted">${escapeHtml(item.name)}<br>${escapeHtml(item.phone)}<br>${escapeHtml(item.email)}<br>Applied ${dateLabel(item.createdAt)}</p>
      <div class="cta-row">
        <button class="button button-dark" type="button" data-decide="approve" data-id="${escapeHtml(item.id)}">Approve</button>
        <button class="button" type="button" data-decide="reject" data-id="${escapeHtml(item.id)}" data-confirm="Turn down ${escapeHtml(item.shopName)}?">Turn down</button>
      </div>
    </article>`;
}

function paymentRow(seller) {
  const p = seller.payments;
  return `
    <tr><td>${escapeHtml(seller.shop?.name || seller.name)}</td><td>${money(p.fromCard)}</td><td>${money(p.fromCash)}</td><td>${money(p.deliveryFees)}</td><td>${money(p.platformFees)}</td><td>${money(p.sellerPayments)}</td><td>${money(p.paidOut)}</td>
    <td>${p.readyToPay > 0 ? `<strong>${money(p.readyToPay)}</strong><button class="link-button" data-pay="${escapeHtml(seller.shop.id)}" data-amount="${p.readyToPay}" data-confirm="Record ${money(p.readyToPay)} as paid to ${escapeHtml(seller.shop.name)}?">Mark as paid</button>` : money(0)}</td></tr>`;
}

function accessButton(user) {
  return user.suspended
    ? `<span class="discount-badge">Suspended</span><button class="link-button" data-access="activate" data-id="${escapeHtml(user.id)}">Activate</button>`
    : `Active<button class="link-button" data-access="suspend" data-id="${escapeHtml(user.id)}" data-confirm="Suspend ${escapeHtml(user.name)}? They will be signed out.">Suspend</button>`;
}

function wireForm(form, method, url, done, refresh) {
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await api(url, { method, body: Object.fromEntries(new FormData(form)) });
      toast(done);
      await refresh();
    } catch (error) {
      notice($(".notice", form), error.message, true);
    }
  });
}

function wireButtons(body, selector, request, done, refresh) {
  body.querySelectorAll(selector).forEach((button) => button.addEventListener("click", async () => {
    if (button.dataset.confirm && !confirm(button.dataset.confirm)) return;
    const [url, payload] = request(button.dataset);
    button.disabled = true;
    try {
      await api(url, { method: "POST", body: payload });
      toast(done(button.dataset));
    } catch (error) {
      toast(error.message, true);
    }
    await refresh();
  }));
}
