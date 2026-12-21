// Public storefront: shop listing with filters, and the sellers page.
import { state, api, $, escapeHtml, priceBlock, starText, toast } from "./core.js";

export const PRODUCT_IMAGE_FALLBACK = "/images/placeholder.svg";

export function productCard(product) {
  const soldOut = product.stock <= 0;
  return `
    <article class="product-card">
      <a class="product-thumb" href="#/product/${encodeURIComponent(product.id)}" aria-label="View ${escapeHtml(product.name)}">
        <img src="${escapeHtml(product.image || PRODUCT_IMAGE_FALLBACK)}" alt="${escapeHtml(product.name)}" loading="lazy" onerror="this.src='${PRODUCT_IMAGE_FALLBACK}'">
        ${product.discountPercent ? `<span class="product-tag sale">${escapeHtml(product.discountLabel)}</span>` : `<span class="product-tag">${escapeHtml(product.category)}</span>`}
        ${soldOut ? '<span class="sold-out-tag">Sold out</span>' : ""}
      </a>
      <div class="product-info">
        <a class="product-title" href="#/product/${encodeURIComponent(product.id)}">${escapeHtml(product.name)}</a>
        <div class="product-price-row">${priceBlock(product)} <small>/ ${product.unit === "kg" ? "kg" : "piece"}</small></div>
        <div class="product-meta"><span class="stars" aria-label="${product.rating} out of 5">${starText(product.rating)}</span> ${product.reviewCount} reviews</div>
        <div class="product-shop">Sold by ${escapeHtml(product.shop?.name || "Lumina seller")}</div>
      </div>
    </article>`;
}

export async function renderShop(root, params = {}) {
  const sale = params.sale === true;
  const presetShop = params.shop || "";
  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">${sale ? "Sale" : "The marketplace"}</p>
      <h1>${sale ? "Discounted <em>finds.</em>" : "Find something <em>lovely.</em>"}</h1>
      <p class="page-lede">Browse products from independent sellers. Prices are in taka. Sign in to add items to your bag.</p>
    </section>
    <form id="filters" class="filters" role="search">
      <input name="q" type="search" placeholder="Search products or shops" aria-label="Search products">
      <select name="category" aria-label="Category"><option value="">All categories</option></select>
      <select name="shop" aria-label="Shop"><option value="">All shops</option></select>
      <select name="maxPrice" aria-label="Maximum price">
        <option value="">Any price</option><option value="300">Under ৳300</option><option value="500">Under ৳500</option><option value="1000">Under ৳1,000</option>
      </select>
      <select name="minRating" aria-label="Minimum rating">
        <option value="0">Any rating</option><option value="4">4★ and up</option><option value="4.5">4.5★ and up</option>
      </select>
      <select name="sort" aria-label="Sort">
        <option value="featured">Featured</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option><option value="rating">Top rated</option>
      </select>
      <label class="check"><input type="checkbox" name="onSale" value="1" ${sale ? "checked" : ""}> On sale only</label>
    </form>
    <p id="result-count" class="result-count">Loading products…</p>
    <div id="product-grid" class="product-grid"></div>`;

  const form = $("#filters", root);
  const data = await api("/api/products");
  state.categories = data.categories;
  state.shops = data.shops;
  for (const category of data.categories) form.category.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(category)}">${escapeHtml(category)}</option>`);
  for (const shop of data.shops) form.shop.insertAdjacentHTML("beforeend", `<option value="${escapeHtml(shop.id)}">${escapeHtml(shop.name)}</option>`);
  if (presetShop) form.shop.value = presetShop;

  const load = async () => {
    const values = Object.fromEntries(new FormData(form));
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(values)) if (value) query.set(key, value);
    const result = await api(`/api/products?${query.toString()}`);
    $("#result-count", root).textContent = `${result.products.length} ${result.products.length === 1 ? "product" : "products"}`;
    $("#product-grid", root).innerHTML = result.products.length
      ? result.products.map(productCard).join("")
      : '<p class="empty-state">No products match these filters yet. Try clearing a filter.</p>';
  };
  form.addEventListener("input", () => load().catch((error) => toast(error.message, true)));
  form.addEventListener("change", () => load().catch((error) => toast(error.message, true)));
  form.addEventListener("submit", (event) => event.preventDefault());
  await load();
}

export async function renderSellers(root) {
  const data = await api("/api/products");
  root.innerHTML = `
    <section class="page-head">
      <p class="eyebrow">Our sellers</p>
      <h1>Shops on <em>Lumina.</em></h1>
    </section>
    <div class="seller-grid">
      ${data.shops.map((shop) => `
        <article class="seller-card">
          <h2>${escapeHtml(shop.name)}</h2>
          <p>${escapeHtml(shop.description || "")}</p>
          <a class="button button-dark" href="#/shop?shop=${encodeURIComponent(shop.id)}">Shop ${escapeHtml(shop.name)} <span>→</span></a>
        </article>`).join("")}
    </div>`;
}
