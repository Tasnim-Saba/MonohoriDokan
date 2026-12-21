// Shared wording and rows for order money: delivery, platform fee, and the seller's payment.
import { money } from "./core.js";

export function deliveryText(fees) {
  return `Delivery is ${money(fees.deliveryInsideDhaka)} in Dhaka division and ${money(fees.deliveryOutsideDhaka)} elsewhere, for each shop.`;
}

// The bag comes with a ready total for both delivery areas; this picks the one for the chosen division.
export function quoteFor(bag, division) {
  return division === "Dhaka" ? bag.quote.insideDhaka : bag.quote.outsideDhaka;
}

export function quoteLines(bag, division) {
  const quote = quoteFor(bag, division);
  return `
    <dl class="money-lines">
      <div><dt>Items</dt><dd>${money(quote.itemsTotal)}</dd></div>
      <div><dt>Delivery${bag.shopCount > 1 ? ` from ${bag.shopCount} shops` : ""}</dt><dd>${money(quote.deliveryFee)}</dd></div>
    </dl>
    <div class="order-total"><span>To pay</span><strong>${money(quote.total)}</strong></div>`;
}

// For the buyer and rider: items, delivery, total. The seller and admin also see how the total is shared.
export function orderMoneyLines(order) {
  const shared = order.sellerPayment !== undefined;
  return `
    <dl class="money-lines">
      <div><dt>Items</dt><dd>${money(order.itemsTotal)}</dd></div>
      <div><dt>Delivery</dt><dd>${money(order.deliveryFee)}</dd></div>
      <div class="sum"><dt>Total</dt><dd>${money(order.total)}</dd></div>
      ${shared ? `
      <div><dt>Delivery fee</dt><dd>−${money(order.deliveryFee)}</dd></div>
      <div><dt>Platform fee</dt><dd>−${money(order.platformFee)}</dd></div>
      <div class="sum"><dt>Seller payment${order.sellerPaidAt ? " (paid)" : ""}</dt><dd>${money(order.sellerPayment)}</dd></div>` : ""}
    </dl>`;
}
