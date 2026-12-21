// Order money. The buyer pays the items plus delivery. From that total the platform keeps its fee and
// the delivery fee, and the rest is the seller's payment. Amounts are whole BDT.

const DEFAULT_SETTINGS = { platformFeePercent: 5, deliveryInsideDhaka: 60, deliveryOutsideDhaka: 120 };

function deliveryFeeFor(settings, division) {
  return division === "Dhaka" ? settings.deliveryInsideDhaka : settings.deliveryOutsideDhaka;
}

// The rates are saved on the order as amounts, so changing the settings later never changes an old order.
function splitOrder(settings, itemsTotal, division) {
  const deliveryFee = deliveryFeeFor(settings, division);
  const platformFee = Math.round((itemsTotal * settings.platformFeePercent) / 100);
  const total = itemsTotal + deliveryFee;
  return { itemsTotal, deliveryFee, total, platformFee, sellerPayment: total - platformFee - deliveryFee };
}

// Orders placed before fees existed had no delivery or platform fee.
function orderMoney(order) {
  return {
    itemsTotal: order.itemsTotal ?? order.total,
    deliveryFee: order.deliveryFee ?? 0,
    total: order.total,
    platformFee: order.platformFee ?? 0,
    sellerPayment: order.sellerPayment ?? order.total
  };
}

const isCard = (order) => order.payment.startsWith("Paid by card");
// Card money reaches the platform at checkout. Cash reaches it when the parcel is handed over.
const isReceived = (order) => isCard(order) || order.status === "Delivered";
const isReadyToPay = (order) => order.status === "Delivered" && !order.sellerPaidAt;

function sumOf(orders, field) {
  return orders.reduce((sum, order) => sum + orderMoney(order)[field], 0);
}

// Totals for one shop, or for the whole platform when given every order.
function paymentSummary(orders) {
  const received = orders.filter(isReceived);
  return {
    fromCard: sumOf(received.filter(isCard), "total"),
    fromCash: sumOf(received.filter((order) => !isCard(order)), "total"),
    deliveryFees: sumOf(received, "deliveryFee"),
    platformFees: sumOf(received, "platformFee"),
    sellerPayments: sumOf(received, "sellerPayment"),
    readyToPay: sumOf(orders.filter(isReadyToPay), "sellerPayment"),
    paidOut: sumOf(orders.filter((order) => order.sellerPaidAt), "sellerPayment")
  };
}

module.exports = { DEFAULT_SETTINGS, splitOrder, orderMoney, isReadyToPay, paymentSummary };
