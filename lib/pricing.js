// Discount rules. A seller can discount one product, a whole category, or their whole shop.
// The best applicable active discount wins for each product. Prices are whole BDT.

function isActive(discount, now = Date.now()) {
  if (discount.startsAt && Date.parse(discount.startsAt) > now) return false;
  if (discount.endsAt && Date.parse(discount.endsAt) < now) return false;
  return true;
}

function discountApplies(discount, product) {
  if (discount.shopId !== product.shopId) return false;
  if (discount.scope === "shop") return true;
  if (discount.scope === "category") return discount.category === product.category;
  if (discount.scope === "product") return discount.productId === product.id;
  return false;
}

// Product-specific offers beat category offers, which beat shop-wide ones. Ties go to the bigger percentage.
const RANK = { product: 3, category: 2, shop: 1 };

function bestDiscount(store, product, now = Date.now()) {
  const candidates = store.discounts.filter((discount) => isActive(discount, now) && discountApplies(discount, product));
  if (candidates.length === 0) return null;
  return candidates.sort((a, b) => RANK[b.scope] - RANK[a.scope] || b.percent - a.percent)[0];
}

function discountLabel(discount) {
  if (discount.scope === "shop") return "Shop-wide sale";
  if (discount.scope === "category") return `${discount.category} sale`;
  return "Product offer";
}

function priceFor(store, product, now = Date.now()) {
  const discount = bestDiscount(store, product, now);
  const percent = discount ? discount.percent : 0;
  return {
    originalPrice: product.price,
    price: Math.round((product.price * (100 - percent)) / 100),
    discountPercent: percent,
    discountId: discount ? discount.id : null,
    discountLabel: discount ? discountLabel(discount) : null
  };
}

module.exports = { isActive, bestDiscount, priceFor, discountLabel };
