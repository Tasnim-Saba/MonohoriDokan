// The form for adding a product or editing one: name, category, price, unit, stock, description, and picture.
import { api, $, escapeHtml, money, toast, notice, uploadImage } from "./core.js";
import { CATEGORIES } from "./views-seller-discounts.js";
import { deliveryText } from "./order-money.js";

const option = (value, label, selected) => `<option value="${escapeHtml(value)}" ${selected ? "selected" : ""}>${escapeHtml(label)}</option>`;

export function productForm(product, settings) {
  return `
    <form id="product-form" class="stack-form">
      <h3>${product ? `Edit ${escapeHtml(product.name)}` : "Add a product"}</h3>
      <label>Name<input name="name" required minlength="2" maxlength="100" value="${escapeHtml(product?.name || "")}"></label>
      <label>Details<textarea name="description" rows="3" required maxlength="240">${escapeHtml(product?.description || "")}</textarea></label>
      <div class="form-row">
        <label>Category<select name="category">${CATEGORIES.map((item) => option(item, item, item === product?.category)).join("")}</select></label>
        <label>Price (৳)<input name="price" type="number" min="1" step="1" required value="${product ? product.originalPrice : ""}"></label>
      </div>
      <div class="form-row">
        <label>Sell by<select name="unit" ${product ? "disabled" : ""}>${option("piece", "Piece", product?.unit === "piece")}${option("kg", "Kilogram (kg)", product?.unit === "kg")}</select></label>
        <label>Quantity in stock<input name="stock" type="number" min="0" step="${product?.unit === "kg" ? "0.25" : "1"}" required value="${product ? product.stock : ""}"></label>
      </div>
      <div class="picture-row">
        <img id="picture-preview" src="${escapeHtml(product?.image || "/images/placeholder.svg")}" alt="Product picture">
        <label>Picture<input name="picture" type="file" accept="image/png,image/jpeg,image/webp"><span class="fine-print">PNG, JPG, or WebP, up to 3 MB.</span></label>
      </div>
      <div id="earnings" class="earnings" aria-live="polite" data-percent="${settings.platformFeePercent}" data-discount="${product?.discountPercent || 0}"></div>
      <p class="fine-print">${deliveryText(settings)} The buyer pays it on top of your price.</p>
      <button class="button button-dark" type="submit">${product ? "Save product" : "Add product"} <span>${product ? "→" : "+"}</span></button>
      ${product ? '<button class="link-button" type="button" id="cancel-edit">Cancel</button>' : ""}
      <p id="product-notice" class="notice" role="status"></p>
    </form>`;
}

export function wireProductForm(body, product, { onSaved, onCancel }) {
  const form = $("#product-form", body);
  const earnings = $("#earnings", form);
  const showEarnings = () => {
    const listed = Math.round(Number(form.elements.price.value));
    if (!(listed > 0)) {
      earnings.textContent = "";
      return;
    }
    const price = Math.round((listed * (100 - Number(earnings.dataset.discount))) / 100);
    const fee = Math.round((price * Number(earnings.dataset.percent)) / 100);
    earnings.innerHTML = `Buyer pays ${money(price)} plus delivery. Platform fee ${money(fee)}. <strong>You get ${money(price - fee)}.</strong>`;
  };
  form.elements.price.addEventListener("input", showEarnings);
  showEarnings();
  form.elements.unit.addEventListener("change", () => { form.elements.stock.step = form.elements.unit.value === "kg" ? "0.25" : "1"; });

  let previewUrl = null;
  form.elements.picture.addEventListener("change", () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const file = form.elements.picture.files[0];
    previewUrl = file ? URL.createObjectURL(file) : null;
    $("#picture-preview", form).src = previewUrl || product?.image || "/images/placeholder.svg";
  });
  $("#cancel-edit", form)?.addEventListener("click", onCancel);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector('[type="submit"]');
    const { elements } = form;
    button.disabled = true;
    try {
      const values = {
        name: elements.name.value, description: elements.description.value, category: elements.category.value,
        price: Number(elements.price.value), stock: Number(elements.stock.value)
      };
      const file = elements.picture.files[0];
      if (file) values.image = await uploadImage(file);
      if (!product) values.unit = elements.unit.value;
      await api(`/api/seller/products${product ? `/${encodeURIComponent(product.id)}` : ""}`, { method: product ? "PATCH" : "POST", body: values });
      toast(product ? "Product saved." : "Product added.");
      await onSaved();
    } catch (error) {
      button.disabled = false;
      notice($("#product-notice", form), error.message, true);
    }
  });
}
