// Public catalogue: search, filters, product details, and reviews. No login needed to browse.
const { sendJson, cleanText } = require("../http");
const { productView, ratingSummary, isOnSale, openShops } = require("../views");

const CATEGORIES = ["Pantry", "Textiles", "Tableware"];

async function handleCatalogue({ store, url, response, pathname, method }) {
  const now = Date.now();
  const onShelf = store.products.filter((product) => isOnSale(store, product));

  if (method === "GET" && pathname === "/api/products") {
    const query = cleanText(url.searchParams.get("q") || "", 80).toLowerCase();
    const category = url.searchParams.get("category") || "";
    const shopId = url.searchParams.get("shop") || "";
    const maxPrice = Number(url.searchParams.get("maxPrice")) || Infinity;
    const minRating = Number(url.searchParams.get("minRating")) || 0;
    const sort = url.searchParams.get("sort") || "featured";
    const onSale = url.searchParams.get("onSale") === "1";
    let products = onShelf.map((product) => productView(store, product, now)).filter((product) =>
      (!category || product.category === category) &&
      (!shopId || product.shop?.id === shopId) &&
      product.price <= maxPrice &&
      product.rating >= minRating &&
      (!onSale || product.discountPercent > 0) &&
      `${product.name} ${product.category} ${product.shop?.name || ""}`.toLowerCase().includes(query)
    );
    if (sort === "price-low") products.sort((a, b) => a.price - b.price);
    if (sort === "price-high") products.sort((a, b) => b.price - a.price);
    if (sort === "rating") products.sort((a, b) => b.rating - a.rating);
    sendJson(response, 200, { products, categories: CATEGORIES, shops: openShops(store).map((shop) => ({ id: shop.id, name: shop.name, description: shop.description })) });
    return true;
  }

  // Public counts for the welcome page. No customer or order details are included.
  if (method === "GET" && pathname === "/api/stats") {
    const categories = CATEGORIES.map((category) => ({ name: category, count: onShelf.filter((item) => item.category === category).length }));
    const onSale = onShelf.filter((item) => productView(store, item, now).discountPercent > 0).length;
    sendJson(response, 200, {
      shops: openShops(store).length,
      products: onShelf.length,
      categories,
      onSale,
      reviews: store.reviews.length,
      fees: store.settings
    });
    return true;
  }

  const match = pathname.match(/^\/api\/products\/([^/]+)$/);
  if (match && method === "GET") {
    const product = onShelf.find((item) => item.id === decodeURIComponent(match[1]));
    if (!product) {
      sendJson(response, 404, { error: "Product not found." });
      return true;
    }
    const reviews = store.reviews
      .filter((review) => review.productId === product.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((review) => ({ id: review.id, authorName: review.authorName, rating: review.rating, text: review.text, createdAt: review.createdAt, verified: review.verified }));
    const related = onShelf
      .filter((item) => item.id !== product.id && (item.category === product.category || item.shopId === product.shopId))
      .slice(0, 4)
      .map((item) => productView(store, item, now));
    sendJson(response, 200, { product: productView(store, product, now), reviews, ratingSummary: ratingSummary(store, product), related });
    return true;
  }

  return false;
}

module.exports = { handleCatalogue, CATEGORIES };
