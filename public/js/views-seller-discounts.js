// Seller discount rules: one product, a whole category, or the whole shop, with an optional end date.
import { api, $, escapeHtml, toast, notice, dateLabel } from "./core.js";

export const CATEGORIES = ["Pantry", "Textiles", "Tableware"];

export function discountRow(discount) {
  const target = discount.scope === "product" ? "one product" : discount.scope === "category" ? discount.category : "whole shop";
  return `<li><span><strong>${discount.percent}%</strong> off ${escapeHtml(target)}${discount.endsAt ? ` · ends ${dateLabel(discount.endsAt)}` : " · no end date"}</span><button class="link-button" data-delete-discount="${escapeHtml(discount.id)}">End</button></li>`;
}

export function wireDiscountForm(body, onSaved) {
  const form = $("#new-discount", body);
  const scope = form.elements.scope;
  const refreshFields = () => {
    body.querySelectorAll("[data-only]").forEach((label) => { label.hidden = label.dataset.only !== scope.value; });
  };
  scope.addEventListener("change", refreshFields);
  refreshFields();
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(form));
    const payload = { scope: values.scope, percent: Number(values.percent), endsAt: values.endsAt ? `${values.endsAt}T23:59:59+06:00` : null };
    if (values.scope === "product") payload.productId = values.productId;
    if (values.scope === "category") payload.category = values.category;
    try {
      await api("/api/seller/discounts", { method: "POST", body: payload });
      toast("Discount is live.");
      await onSaved();
    } catch (error) {
      notice($("#discount-notice", body), error.message, true);
    }
  });
  body.querySelectorAll("[data-delete-discount]").forEach((button) => button.addEventListener("click", async () => {
    try {
      await api(`/api/seller/discounts/${encodeURIComponent(button.dataset.deleteDiscount)}`, { method: "DELETE" });
      toast("Discount ended.");
      await onSaved();
    } catch (error) {
      toast(error.message, true);
    }
  }));
}
