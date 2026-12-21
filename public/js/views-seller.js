// Seller console: shop summary and product management. Discounts are in views-seller-discounts.js.
import { api, $, escapeHtml, money, toast } from "./core.js";
import { CATEGORIES, wireDiscountForm, discountRow } from "./views-seller-discounts.js";
import { productRow } from "./views-seller-rows.js";
import { productForm, wireProductForm } from "./views-seller-form.js";

export async function renderSellerTools(body, editingId = null) {
  const [summary, products, discounts] = await Promise.all([
    api("/api/seller/summary"),
    api("/api/seller/products"),
    api("/api/seller/discounts")
  ]);
  const editing = products.products.find((item) => item.id === editingId) || null;
  const { payments, settings } = summary;
  body.innerHTML = `
    <div class="stat-row">
      <div class="stat"><strong>${summary.productCount}</strong><span>Products</span></div>
      <div class="stat"><strong>${summary.orderCount}</strong><span>Orders</span></div>
      <div class="stat"><strong>${money(payments.sellerPayments)}</strong><span>Your payment so far</span></div>
      <div class="stat"><strong>${money(payments.readyToPay)}</strong><span>Waiting to be paid</span></div>
      <div class="stat"><strong>${money(payments.paidOut)}</strong><span>Paid to you</span></div>
      <div class="stat"><strong>${summary.lowStock.length}</strong><span>Low stock</span></div>
    </div>
    <p class="muted">Your payment is the order total minus the delivery fee and the ${settings.platformFeePercent}% platform fee. It is paid after delivery.</p>
    <div class="seller-columns">
      <section>
        <h2>Your products</h2>
        <div class="table-wrap"><table class="table">
          <thead><tr><th>Product</th><th>Price</th><th>Stock</th><th>Offer</th><th><span class="sr-only">Actions</span></th></tr></thead>
          <tbody>${products.products.map(productRow).join("") || '<tr><td colspan="5">No products yet.</td></tr>'}</tbody>
        </table></div>
        ${productForm(editing, settings)}
      </section>
      <section>
        <h2>Give a sale (discount)</h2>
        <form id="new-discount" class="stack-form">
          <label>Apply to<select name="scope"><option value="product">One product</option><option value="category">A category</option><option value="shop">Whole shop</option></select></label>
          <label data-only="product">Product<select name="productId">${products.products.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.name)}</option>`).join("")}</select></label>
          <label data-only="category" hidden>Category<select name="category">${CATEGORIES.map((item) => `<option>${item}</option>`).join("")}</select></label>
          <div class="form-row">
            <label>Discount %<input name="percent" type="number" min="1" max="90" step="1" required></label>
            <label>Ends on (optional)<input name="endsAt" type="date"></label>
          </div>
          <button class="button button-dark" type="submit">Create discount <span>+</span></button>
          <p id="discount-notice" class="notice" role="status"></p>
        </form>
        <ul class="discount-list">${discounts.discounts.map(discountRow).join("") || '<li class="muted">No discounts yet.</li>'}</ul>
      </section>
    </div>`;

  const refresh = () => renderSellerTools(body);
  wireProductForm(body, editing, { onSaved: refresh, onCancel: refresh });
  if (editing) $("#product-form", body).scrollIntoView({ block: "center" });
  body.querySelectorAll("[data-edit-product]").forEach((button) => button.addEventListener("click", () => renderSellerTools(body, button.dataset.editProduct).catch((error) => toast(error.message, true))));
  wireDiscountForm(body, refresh);
  body.querySelectorAll("[data-stock]").forEach((input) => input.addEventListener("change", () => updateProduct(input.dataset.stock, { stock: Number(input.value) }, refresh)));
  body.querySelectorAll("[data-price]").forEach((input) => input.addEventListener("change", () => updateProduct(input.dataset.price, { price: Number(input.value) }, refresh)));
  body.querySelectorAll("[data-delete-product]").forEach((button) => button.addEventListener("click", () => removeProduct(button.dataset.deleteProduct, refresh)));
}

async function updateProduct(id, change, refresh) {
  try {
    await api(`/api/seller/products/${encodeURIComponent(id)}`, { method: "PATCH", body: change });
    toast("Saved.");
    await refresh();
  } catch (error) {
    toast(error.message, true);
  }
}

async function removeProduct(id, refresh) {
  if (!confirm("Remove this product from your shop?")) return;
  try {
    await api(`/api/seller/products/${encodeURIComponent(id)}`, { method: "DELETE" });
    toast("Product removed.");
    await refresh();
  } catch (error) {
    toast(error.message, true);
  }
}
