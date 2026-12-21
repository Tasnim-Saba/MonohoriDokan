// "Sell on Lumina": how it works, what it costs, and the application form. The admin approves each application.
import { api, $, escapeHtml, money, notice, state } from "./core.js";
import { deliveryText } from "./order-money.js";

export async function renderSell(root) {
  if (state.user?.role === "seller") {
    location.hash = "#/account/seller";
    return;
  }
  const { fees } = await api("/api/stats");
  const example = 1000;
  const fee = Math.round((example * fees.platformFeePercent) / 100);
  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">Sell on Lumina</p>
      <h1>Open your own <em>shop.</em></h1>
      <p class="page-lede">Send this form. Once the platform admin approves it, sign in with the same email and password and start adding products.</p>
    </section>
    <div class="checkout-layout">
      <form id="sell-form" class="checkout-card">
        <h2>Register as a seller</h2>
        <label>Your name<input name="name" autocomplete="name" required minlength="2" maxlength="70"></label>
        <label>Mobile number<input name="phone" type="tel" autocomplete="tel" placeholder="01XXXXXXXXX" required></label>
        <label>Email<input name="email" type="email" autocomplete="email" required maxlength="160"></label>
        <label>Password<input name="password" type="password" autocomplete="new-password" required></label>
        <label>Shop name<input name="shopName" required minlength="2" maxlength="80"></label>
        <label>What will you sell?<textarea name="description" rows="3" required maxlength="240"></textarea></label>
        <button class="button button-dark wide" type="submit">Send application <span>→</span></button>
        <p id="sell-notice" class="notice" role="status"></p>
      </form>
      <aside class="checkout-card">
        <h2>What you earn</h2>
        <p class="muted">The buyer pays your price plus delivery. We keep a ${fees.platformFeePercent}% platform fee and the delivery fee. The rest is yours.</p>
        <dl class="money-lines">
          <div><dt>Product price</dt><dd>${money(example)}</dd></div>
          <div><dt>Delivery in Dhaka division</dt><dd>${money(fees.deliveryInsideDhaka)}</dd></div>
          <div class="sum"><dt>Buyer pays</dt><dd>${money(example + fees.deliveryInsideDhaka)}</dd></div>
          <div><dt>Delivery fee</dt><dd>−${money(fees.deliveryInsideDhaka)}</dd></div>
          <div><dt>Platform fee (${fees.platformFeePercent}%)</dt><dd>−${money(fee)}</dd></div>
          <div class="sum"><dt>Your payment</dt><dd>${money(example - fee)}</dd></div>
        </dl>
        <p class="fine-print">${deliveryText(fees)} You are paid after an order is delivered.</p>
        <p class="muted">Already approved? <a class="link-button" href="#/login?next=%23%2Faccount%2Fseller">Sign in as a seller</a></p>
      </aside>
    </div>`;

  $("#sell-form", root).addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const button = form.querySelector("button");
    const values = Object.fromEntries(new FormData(form));
    button.disabled = true;
    try {
      await api("/api/seller-applications", { method: "POST", body: values });
      form.outerHTML = `
        <section class="checkout-card" id="sell-sent" tabindex="-1">
          <h2>Application sent</h2>
          <p>The admin will look at your application for <strong>${escapeHtml(values.shopName)}</strong>. After approval, sign in with <strong>${escapeHtml(values.email)}</strong> and your password.</p>
          <a class="button" href="#/shop">Browse the shop <span>→</span></a>
        </section>`;
      $("#sell-sent", root).focus();
    } catch (error) {
      button.disabled = false;
      notice($("#sell-notice", root), error.message, true);
    }
  });
}
