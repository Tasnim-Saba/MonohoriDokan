// One product row in the seller's product table.
import { escapeHtml } from "./core.js";

export function productRow(product) {
  return `
    <tr>
      <td><span class="product-cell"><img src="${escapeHtml(product.image)}" alt="" onerror="this.src='/images/placeholder.svg'"><span>${escapeHtml(product.name)}<br><span class="muted">${escapeHtml(product.category)}</span></span></span></td>
      <td><input class="cell-input" data-price="${escapeHtml(product.id)}" type="number" min="1" step="1" value="${product.originalPrice}" aria-label="Price for ${escapeHtml(product.name)}"></td>
      <td><input class="cell-input" data-stock="${escapeHtml(product.id)}" type="number" min="0" step="${product.unit === "kg" ? "0.25" : "1"}" value="${product.stock}" aria-label="Stock for ${escapeHtml(product.name)}"> <span class="muted">${product.unit === "kg" ? "kg" : "pcs"}</span></td>
      <td>${product.discountPercent ? `<span class="discount-badge">-${product.discountPercent}%</span>` : '<span class="muted">None</span>'}</td>
      <td class="row-actions"><button class="link-button" data-edit-product="${escapeHtml(product.id)}">Edit</button><button class="link-button" data-delete-product="${escapeHtml(product.id)}">Remove</button></td>
    </tr>`;
}
