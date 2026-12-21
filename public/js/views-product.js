// Product details: photo, price with discount, stock, add-to-bag, reviews, and a review form for buyers.
import { state, api, $, escapeHtml, quantityLabel, stepFor, roundQuantity, starText, priceBlock, toast, notice, dateLabel, refreshBagCount } from "./core.js";
import { productCard, PRODUCT_IMAGE_FALLBACK } from "./views-shop.js";
import { renderReviewForm } from "./views-review.js";

export async function renderProduct(root, { id }) {
  let data;
  try {
    data = await api(`/api/products/${encodeURIComponent(id)}`);
  } catch (error) {
    root.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
    return;
  }
  const product = data.product;
  const step = stepFor(product);
  const soldOut = product.stock < step;
  const summary = data.ratingSummary || { rating: product.rating, reviewCount: product.reviewCount };
  let quantity = step;

  root.innerHTML = `
    <nav class="breadcrumb" aria-label="Breadcrumb"><a href="#/shop">Shop</a> / <span>${escapeHtml(product.category)}</span> / <span>${escapeHtml(product.name)}</span></nav>
    <section class="product-detail">
      <div class="detail-image"><img src="${escapeHtml(product.image || PRODUCT_IMAGE_FALLBACK)}" alt="${escapeHtml(product.name)}" onerror="this.src='${PRODUCT_IMAGE_FALLBACK}'"></div>
      <div class="detail-info">
        <p class="eyebrow">${escapeHtml(product.category)} · <a href="#/shop?shop=${encodeURIComponent(product.shop?.id || "")}">${escapeHtml(product.shop?.name || "")}</a></p>
        <h1>${escapeHtml(product.name)}</h1>
        <p class="stars-line"><span class="stars">${starText(summary.rating)}</span> ${summary.rating} · ${summary.reviewCount} reviews</p>
        <div class="detail-price">${priceBlock(product)} <small>/ ${product.unit === "kg" ? "kg" : "piece"}</small></div>
        ${product.discountLabel ? `<p class="offer-note">${escapeHtml(product.discountLabel)} — ${product.discountPercent}% off</p>` : ""}
        <p class="stock-line">${soldOut ? "<strong>Sold out</strong>" : `In stock: ${escapeHtml(quantityLabel(product.stock, product.unit))}`}</p>
        <p class="description">${escapeHtml(product.description)}</p>
        <div class="qty-row">
          <button type="button" id="qty-down" class="qty-button" aria-label="Decrease">−</button>
          <span id="qty-value" class="qty-value">${quantityLabel(quantity, product.unit)}</span>
          <button type="button" id="qty-up" class="qty-button" aria-label="Increase">+</button>
        </div>
        <button type="button" id="add-bag" class="button button-dark wide" ${soldOut ? "disabled" : ""}>Add to bag <span>→</span></button>
        <p id="bag-notice" class="notice" role="status"></p>
        <dl class="facts">
          <div><dt>Sold by</dt><dd>${escapeHtml(product.shop?.name || "")}</dd></div>
          <div><dt>Sell by</dt><dd>${product.unit === "kg" ? "Kilogram (0.25 kg steps)" : "Whole pieces"}</dd></div>
        </dl>
      </div>
    </section>
    <section class="reviews">
      <div class="section-head"><h2>Customer reviews <span class="count">${data.reviews.length}</span></h2></div>
      <div id="review-list">${data.reviews.length ? data.reviews.map(reviewCard).join("") : '<p class="empty-state">No reviews on the platform yet. Buy this product to be the first to review it.</p>'}</div>
      <div id="review-form-slot"></div>
    </section>
    <section class="related">
      <div class="section-head"><h2>You might also like</h2></div>
      <div class="product-grid">${data.related.map(productCard).join("")}</div>
    </section>`;

  const qtyValue = $("#qty-value", root);
  const refreshQty = () => { qtyValue.textContent = quantityLabel(quantity, product.unit); };
  $("#qty-down", root).addEventListener("click", () => { quantity = Math.max(step, roundQuantity(quantity - step)); refreshQty(); });
  $("#qty-up", root).addEventListener("click", () => { quantity = Math.min(product.stock, roundQuantity(quantity + step)); refreshQty(); });
  $("#add-bag", root).addEventListener("click", () => addToBag({ root, product, quantity, step }));
  renderReviewForm(root, product);
}

// Adds the chosen quantity to the bag on the server. Login is required; the bag lives on the account.
async function addToBag({ root, product, quantity }) {
  if (!state.user) {
    toast("Sign in to add items to your bag.");
    location.hash = `#/login?next=${encodeURIComponent(`#/product/${product.id}`)}`;
    return;
  }
  if (state.user.role !== "customer") {
    toast("Only customer accounts can buy items.", true);
    return;
  }
  try {
    await api("/api/bag", { method: "POST", body: { productId: product.id, quantity: roundQuantity(quantity) } });
    await refreshBagCount();
    notice($("#bag-notice", root), `${quantityLabel(quantity, product.unit)} added to your bag.`);
    toast("Added to your bag.");
  } catch (error) {
    notice($("#bag-notice", root), error.message, true);
  }
}

function reviewCard(review) {
  return `
    <article class="review-card">
      <div class="review-top"><strong>${escapeHtml(review.authorName)}</strong>${review.verified ? '<span class="verified">Verified purchase</span>' : ""}<span class="muted">${dateLabel(review.createdAt)}</span></div>
      <div class="stars">${starText(review.rating)}</div>
      <p>${escapeHtml(review.text)}</p>
    </article>`;
}
