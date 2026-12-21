// Routes the /api/* requests to the route groups in lib/routes. Each group returns true when it handled the request.
const { sendJson } = require("./http");
const { handleAccount } = require("./routes/account");
const { handleCatalogue } = require("./routes/catalogue");
const { handleBag } = require("./routes/bag");
const { handleCheckout } = require("./routes/checkout");
const { handleOrders } = require("./routes/orders");
const { handleMessages } = require("./routes/messages");
const { handleSeller } = require("./routes/seller");
const { handleAdmin } = require("./routes/admin");
const { handleApplications } = require("./routes/applications");

const groups = [handleAccount, handleCatalogue, handleBag, handleCheckout, handleOrders, handleMessages, handleSeller, handleAdmin, handleApplications];

// Every route group receives the same context, with the method and pathname read once from the request.
async function handleApi(context) {
  const full = {
    ...context,
    method: context.request.method,
    pathname: context.url.pathname
  };
  for (const group of groups) {
    if (await group(full)) return;
  }
  sendJson(context.response, 404, { error: "API route not found." });
}

module.exports = { handleApi };
