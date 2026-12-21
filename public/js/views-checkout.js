// Checkout steps 2-4: address, payment, and the "ready to ship" confirmation. Step 1 (bag) is in views-bag.js.
import { api, $, escapeHtml, money, notice, refreshBagCount, state } from "./core.js";
import { CARD_RULES, wireCardPreview, animateCardPayment, resetCardAnimation } from "./checkout-card.js";
import { ADDRESS_RULES, DIVISIONS, draft, hasAddress, stepper } from "./checkout-state.js";
import { quoteFor, quoteLines } from "./order-money.js";
import { parcelScene } from "./parcel-animation.js";

export async function renderCheckout(root, { step = "address", orders = "" } = {}) {
  if (!state.user) {
    location.hash = `#/login?next=${encodeURIComponent("#/checkout?step=address")}`;
    return;
  }
  if (state.user.role !== "customer") {
    root.innerHTML = '<p class="empty-state">Checkout is for customer accounts. Seller and admin accounts use the seller console.</p>';
    return;
  }
  if (step === "done") return renderDone(root, orders);

  const bag = await api("/api/bag");
  if (!bag.items.length) {
    location.hash = "#/bag";
    return;
  }
  if (step === "payment") {
    if (!hasAddress()) {
      location.hash = "#/checkout?step=address";
      return;
    }
    return renderPayment(root, bag);
  }
  renderAddress(root, bag);
}

// Step 2: delivery details. Saved to the draft, then step 3 reads them back.
function renderAddress(root, bag) {
  const shopCount = new Set(bag.items.map((item) => item.product.shop?.name)).size;
  root.innerHTML = `
    ${stepper(2)}
    <section class="page-head"><p class="eyebrow">Step 2 of 4</p><h1>Where should it <em>go?</em></h1></section>
    <div class="checkout-layout">
      <form id="address-form" class="checkout-card" novalidate>
        <h2>Address and details</h2>
        <label>Recipient name<input name="recipient" autocomplete="name" value="${escapeHtml(draft.shipping.recipient || state.user.name)}"></label>
        <label>Mobile number<input name="phone" type="tel" autocomplete="tel" inputmode="tel" placeholder="01XXXXXXXXX" value="${escapeHtml(draft.shipping.phone)}"></label>
        <label>Street address<input name="address" autocomplete="street-address" value="${escapeHtml(draft.shipping.address)}"></label>
        <div class="form-row">
          <label>District<input name="district" value="${escapeHtml(draft.shipping.district)}"></label>
          <label>Division<select name="division"><option value="">Choose division</option>${DIVISIONS.map((item) => `<option ${item === draft.shipping.division ? "selected" : ""}>${item}</option>`).join("")}</select></label>
        </div>
        <label>4-digit postal code<input name="postalCode" inputmode="numeric" maxlength="4" placeholder="1205" value="${escapeHtml(draft.shipping.postalCode)}"></label>
        <p id="address-notice" class="notice" role="status"></p>
        <button class="button button-dark wide" type="submit">Continue to payment <span>→</span></button>
        <a class="link-button centered" href="#/bag">← Back to bag</a>
      </form>
      <aside class="checkout-card">
        <h2>In this order</h2>
        <p class="muted">${bag.items.length} ${bag.items.length === 1 ? "item" : "items"} from ${shopCount} ${shopCount === 1 ? "shop" : "shops"}</p>
        <div id="address-quote">${quoteLines(bag, draft.shipping.division)}</div>
        <p class="fine-print">You choose how to pay in the next step.</p>
      </aside>
    </div>`;

  const form = $("#address-form", root);
  form.elements.division.addEventListener("change", () => { $("#address-quote", root).innerHTML = quoteLines(bag, form.elements.division.value); });
  form.addEventListener("input", (event) => event.target.classList.remove("field-invalid"));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = new FormData(form);
    for (const name of Object.keys(ADDRESS_RULES)) draft.shipping[name] = String(values.get(name) || "").trim();
    if (!hasAddress()) {
      for (const [name, rule] of Object.entries(ADDRESS_RULES)) {
        if (!rule(draft.shipping[name])) flagInvalid(form.elements[name]);
      }
      notice($("#address-notice", root), "Please check the highlighted fields.", true);
      return;
    }
    location.hash = "#/checkout?step=payment";
  });
}

function flagInvalid(element) {
  element.classList.remove("field-invalid", "shake");
  void element.offsetWidth; // restart the animation if it was already running
  element.classList.add("field-invalid", "shake");
  element.addEventListener("animationend", () => element.classList.remove("shake"), { once: true });
}

function validate(form, rules) {
  let valid = true;
  for (const [name, rule] of Object.entries(rules)) {
    if (!rule(form.elements[name].value)) {
      valid = false;
      flagInvalid(form.elements[name]);
    }
  }
  return valid;
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Step 3: payment. Card details stay in the browser; only the last four digits are sent.
function renderPayment(root, bag) {
  const shipping = draft.shipping;
  root.innerHTML = `
    ${stepper(3)}
    <section class="page-head"><p class="eyebrow">Step 3 of 4</p><h1>How would you like to <em>pay?</em></h1></section>
    <div class="checkout-layout">
      <form id="payment-form" class="checkout-card" novalidate>
        <h2>Payment</h2>
        <div class="pay-options" role="radiogroup" aria-label="Payment method">
          <label class="pay-option"><input type="radio" name="paymentMethod" value="cod" checked><span>Cash on delivery</span></label>
          <label class="pay-option"><input type="radio" name="paymentMethod" value="card"><span>Debit / credit card</span></label>
        </div>
        <div id="card-panel" class="card-panel" hidden>
          <div class="card-stage" aria-hidden="true">
            <div id="payment-card" class="pay-card">
              <div class="pay-card-face pay-card-front">
                <div class="pay-chip"></div>
                <div id="card-preview-number" class="pay-number">•••• •••• •••• ••••</div>
                <div class="pay-card-row">
                  <div><small>Card holder</small><span id="card-preview-name">YOUR NAME</span></div>
                  <div><small>Expires</small><span id="card-preview-expiry">MM/YY</span></div>
                </div>
              </div>
              <div class="pay-card-face pay-card-back">
                <div class="pay-stripe"></div>
                <div class="pay-cvv"><small>CVV</small><span id="card-preview-cvv">•••</span></div>
              </div>
            </div>
          </div>
          <label>Card number<input name="cardNumber" inputmode="numeric" autocomplete="cc-number" placeholder="4242 4242 4242 4242" maxlength="19"></label>
          <div class="form-row">
            <label>Expiry (MM/YY)<input name="cardExpiry" inputmode="numeric" autocomplete="cc-exp" placeholder="MM/YY" maxlength="5"></label>
            <label>CVV<input name="cardCvv" inputmode="numeric" autocomplete="cc-csc" placeholder="123" maxlength="4" type="password"></label>
          </div>
          <label>Name on card<input name="cardName" autocomplete="cc-name"></label>
        </div>
        <div class="order-total"><span>To pay</span><strong>${money(quoteFor(bag, shipping.division).total)}</strong></div>
        <button id="place-order" class="button button-dark wide pay-button" type="submit"><span class="pay-label">Place order</span> <span>→</span></button>
        <p id="payment-notice" class="notice" role="status"></p>
        <a class="link-button centered" href="#/checkout?step=address">← Back to address</a>
      </form>
      <aside class="checkout-card">
        <h2>Deliver to</h2>
        <p class="muted">${escapeHtml(shipping.recipient)}<br>${escapeHtml(shipping.phone)}<br>${escapeHtml(shipping.address)}<br>${escapeHtml(shipping.district)}, ${escapeHtml(shipping.division)} ${escapeHtml(shipping.postalCode)}</p>
        <a class="link-button" href="#/checkout?step=address">Change address</a>
        ${quoteLines(bag, shipping.division)}
        <p class="fine-print">Your order is split by shop, so each seller ships their own items.</p>
      </aside>
    </div>`;

  const form = $("#payment-form", root);
  wireCardPreview(form);
  form.addEventListener("input", (event) => event.target.classList.remove("field-invalid"));
  form.addEventListener("change", (event) => {
    event.target.classList.remove("field-invalid");
    if (event.target.name === "paymentMethod") syncPayment(form);
  });
  form.addEventListener("submit", (event) => placeOrder(event, root, quoteFor(bag, shipping.division).total));
  syncPayment(form);
}

function syncPayment(form) {
  const isCard = form.elements.paymentMethod.value === "card";
  $("#card-panel", form).hidden = !isCard;
  form.querySelector(".pay-label").textContent = isCard ? "Pay now" : "Place order";
  if (!isCard) resetCardAnimation();
}

async function placeOrder(event, root, expectedTotal) {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("#place-order");
  if (button.dataset.busy === "true") return;
  const notified = $("#payment-notice", root);
  notice(notified, "");

  const isCard = form.elements.paymentMethod.value === "card";
  if (isCard && !validate(form, CARD_RULES)) {
    notice(notified, "Please check the highlighted card details.", true);
    return;
  }

  button.dataset.busy = "true";
  button.disabled = true;
  button.classList.add("is-loading");
  button.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>${isCard ? "Processing payment…" : "Placing your order…"}</span>`;
  const body = { shipping: draft.shipping, paymentMethod: isCard ? "card" : "cod", expectedTotal };
  if (isCard) body.cardLast4 = String(form.elements.cardNumber.value).replace(/\D/g, "").slice(-4);

  try {
    if (isCard) await animateCardPayment();
    else await wait(600);
    const result = await api("/api/checkout", { method: "POST", body });
    await refreshBagCount();
    showDone(button, isCard ? "Payment done" : "Order placed");
    await wait(900);
    location.hash = `#/checkout?step=done&orders=${encodeURIComponent(result.orders.map((order) => order.id).join(","))}`;
  } catch (error) {
    resetCardAnimation();
    button.dataset.busy = "false";
    button.disabled = false;
    button.classList.remove("is-loading", "is-success");
    button.innerHTML = `<span class="pay-label">${isCard ? "Pay now" : "Place order"}</span> <span>→</span>`;
    notice(notified, error.message, true);
  }
}

function showDone(button, label) {
  button.classList.remove("is-loading");
  button.classList.add("is-success");
  button.innerHTML = `
    <svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="check-stroke" d="M5 13l4 4L19 7"/></svg>
    <span>${label}</span>`;
}

// Step 4: the confirmed orders, ready to ship, with a link to the tracking page.
async function renderDone(root, ordersParam) {
  const ids = ordersParam ? ordersParam.split(",").filter(Boolean) : [];
  const orders = [];
  for (const id of ids) {
    try {
      orders.push((await api(`/api/orders/${encodeURIComponent(id)}`)).order);
    } catch {
      // A missing order simply drops out of the summary.
    }
  }
  root.innerHTML = `
    ${stepper(4)}
    <section class="success-panel">
      <div class="success-mark" aria-hidden="true">
        <svg class="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path class="check-stroke" d="M5 13l4 4L19 7"/></svg>
      </div>
      <h1>${orders.some((order) => order.payment === "Cash on delivery") ? "Order placed." : "Payment done."} <em>Ready to ship.</em></h1>
      <p class="page-lede">${ids.length ? `Order${ids.length > 1 ? "s" : ""} ${ids.map(escapeHtml).join(", ")} confirmed.` : "Your order is confirmed."} The seller packs it next, and you can follow every step on the tracking page.</p>
      ${parcelScene()}
      <div class="done-orders">${orders.map((order) => `
        <div class="done-order">
          <div><strong>${escapeHtml(order.id)}</strong><br><span class="muted">${escapeHtml(order.shopName)}</span></div>
          <span class="status-pill">${escapeHtml(order.status)}</span>
          <strong>${money(order.total)}</strong>
        </div>`).join("")}</div>
      <div class="cta-row centered-row">
        ${orders[0] ? `<a class="button button-dark" href="#/track?order=${encodeURIComponent(orders[0].id)}">Track order <span>→</span></a>` : ""}
        <a class="button" href="#/shop">Continue shopping <span>↗</span></a>
      </div>
      ${orders[0] ? '<p class="fine-print">Opening the tracking page…</p>' : ""}
    </section>`;

  // Hand over to the tracking page after the packing animation, unless the buyer has already moved on.
  if (orders[0]) {
    const here = location.hash;
    setTimeout(() => {
      if (location.hash === here) location.hash = `#/track?order=${encodeURIComponent(orders[0].id)}`;
    }, 9000);
  }
}