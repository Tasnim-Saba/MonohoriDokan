// Seller application, approval, pictures, fees, riders, seller payments, and suspension for scripts/smoke-test.js.
const { check, call, BASE } = require("./smoke-helpers");

const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(24)]);
const shippingTo = (division) => ({ recipient: "Fee Buyer", phone: "01712345678", address: "House 9, Road 4", district: division, division, postalCode: "1205" });

async function upload(cookie, bytes) {
  const response = await fetch(`${BASE}/api/seller/images`, { method: "POST", headers: { Cookie: cookie, "Content-Type": "image/png" }, body: bytes });
  return { status: response.status, data: await response.json() };
}

async function sellerJourney() {
  const stamp = Date.now();
  const admin = (await call("POST", "/api/login", { body: { email: "admin@lumina.local", password: "DemoAdmin123!" } })).cookie;
  const settings = { platformFeePercent: 5, deliveryInsideDhaka: 60, deliveryOutsideDhaka: 120 };
  const oldSettings = (await call("GET", "/api/admin/dashboard", { cookie: admin })).data.settings;
  await call("PUT", "/api/admin/settings", { cookie: admin, body: settings });

  // Apply, wait, get approved, sign in.
  const login = { email: `apply${stamp}@example.com`, password: "ApplyPass1" };
  const form = { ...login, name: "Mina Begum", phone: "01812345678", shopName: "Mina Pitha Ghor", description: "Homemade pitha" };
  check("application needs a valid mobile number", (await call("POST", "/api/seller-applications", { body: { ...form, phone: "123" } })).status === 400);
  check("anyone can apply to sell", (await call("POST", "/api/seller-applications", { body: form })).status === 201);
  check("the same email cannot apply twice", (await call("POST", "/api/seller-applications", { body: form })).status === 409);
  const early = await call("POST", "/api/login", { body: login });
  check("applicant cannot sign in before approval", early.status === 403 && !early.cookie);
  check("a wrong password does not reveal the application", (await call("POST", "/api/login", { body: { ...login, password: "nope" } })).status === 401);
  const before = (await call("GET", "/api/admin/dashboard", { cookie: admin })).data;
  const application = before.applications.find((item) => item.email === login.email);
  check("admin sees the application, without password data", Boolean(application) && !("hash" in application) && !("salt" in application));
  check("only the admin can approve", (await call("POST", `/api/admin/applications/${application.id}/approve`)).status === 401);
  check("admin approves", (await call("POST", `/api/admin/applications/${application.id}/approve`, { cookie: admin })).status === 200);
  const signedIn = await call("POST", "/api/login", { body: login });
  check("approved applicant signs in as a seller", signedIn.status === 200 && signedIn.data.user.role === "seller");
  const seller = signedIn.cookie;

  const second = { ...form, email: `no${stamp}@example.com`, shopName: "Second Shop" };
  await call("POST", "/api/seller-applications", { body: second });
  const waiting = (await call("GET", "/api/admin/dashboard", { cookie: admin })).data.applications.find((item) => item.email === second.email);
  await call("POST", `/api/admin/applications/${waiting.id}/reject`, { cookie: admin });
  check("a rejected applicant cannot sign in", (await call("POST", "/api/login", { body: { email: second.email, password: second.password } })).status === 403);
  check("a rejected applicant can apply again", (await call("POST", "/api/seller-applications", { body: second })).status === 201);

  // Add a product with a picture, then edit it.
  check("a file that is not a picture is refused", (await upload(seller, Buffer.from("<script>alert(1)</script>"))).status === 400);
  const picture = await upload(seller, PNG);
  check("seller uploads a picture", picture.status === 201 && (await fetch(BASE + picture.data.image)).status === 200, picture.data.error);
  const details = { name: "Bhapa pitha", description: "Rice cake with gur", category: "Pantry", unit: "piece", price: 500, stock: 10 };
  check("a picture address from elsewhere is refused", (await call("POST", "/api/seller/products", { cookie: seller, body: { ...details, image: "https://example.com/x.png" } })).status === 400);
  const added = (await call("POST", "/api/seller/products", { cookie: seller, body: { ...details, image: picture.data.image } })).data.product;
  check("new product keeps its picture", added.image === picture.data.image);
  const edited = await call("PATCH", `/api/seller/products/${added.id}`, { cookie: seller, body: { name: "Bhapa pitha box", price: 1000, stock: 8, category: "Tableware" } });
  check("seller edits name, price, stock, and category", edited.data.product.name === "Bhapa pitha box" && edited.data.product.price === 1000 && edited.data.product.stock === 8 && edited.data.product.category === "Tableware");
  await call("PATCH", `/api/seller/products/${added.id}`, { cookie: seller, body: { price: 5, category: "Nothing" } });
  check("a refused edit changes nothing", (await call("GET", `/api/products/${added.id}`)).data.product.price === 1000);
  await call("POST", "/api/seller/discounts", { cookie: seller, body: { scope: "product", percent: 10, productId: added.id } });

  // Price 1000, 10% off = 900. Dhaka delivery 60, platform fee 5% of 900 = 45, seller gets 855.
  const buyer = (await call("POST", "/api/register", { body: { name: "Fee Buyer", email: `fee${stamp}@example.com`, password: "FeePass1" } })).cookie;
  await call("POST", "/api/bag", { cookie: buyer, body: { productId: added.id, quantity: 1 } });
  const { quote } = (await call("GET", "/api/bag", { cookie: buyer })).data;
  check("the bag quotes delivery for both areas", quote.insideDhaka.total === 960 && quote.outsideDhaka.total === 1020);
  const pay = { shipping: shippingTo("Dhaka"), paymentMethod: "card", cardLast4: "4242" };
  check("checkout stops when the total has changed", (await call("POST", "/api/checkout", { cookie: buyer, body: { ...pay, expectedTotal: 900 } })).status === 409);
  const placed = (await call("POST", "/api/checkout", { cookie: buyer, body: { ...pay, expectedTotal: 960 } })).data.orders[0];
  check("buyer pays items plus delivery", placed.itemsTotal === 900 && placed.deliveryFee === 60 && placed.total === 960);
  check("buyer does not see the platform fee", !("platformFee" in placed) && !("sellerPayment" in placed));
  const sold = (await call("GET", "/api/orders", { cookie: seller })).data.orders[0];
  check("seller payment is the total minus delivery and platform fee", sold.platformFee === 45 && sold.sellerPayment === 855 && sold.total - sold.deliveryFee - sold.platformFee === sold.sellerPayment);
  await call("PUT", "/api/admin/settings", { cookie: admin, body: { ...settings, platformFeePercent: 20 } });
  check("changing fees leaves old orders alone", (await call("GET", "/api/orders", { cookie: seller })).data.orders[0].platformFee === 45);
  check("only the admin changes fees", (await call("PUT", "/api/admin/settings", { cookie: seller, body: settings })).status === 403);
  await call("PUT", "/api/admin/settings", { cookie: admin, body: oldSettings });

  // Rider delivers.
  const riderLogin = { email: `rider${stamp}@example.com`, password: "RiderPass1" };
  const rider = (await call("POST", "/api/admin/riders", { cookie: admin, body: { ...riderLogin, name: "Test Rider", phone: "01912345678" } })).data.rider;
  const riderCookie = (await call("POST", "/api/login", { body: riderLogin })).cookie;
  const orderUrl = `/api/orders/${encodeURIComponent(placed.id)}`;
  check("a rider cannot open an order that is not theirs", (await call("GET", orderUrl, { cookie: riderCookie })).status === 404);
  check("admin gives the order to a rider", (await call("PUT", `${orderUrl}/rider`, { cookie: admin, body: { riderId: rider.id } })).status === 200);
  const status = (cookie, value) => call("PATCH", orderUrl, { cookie, body: { status: value } });
  check("rider waits until the order is packed", (await status(riderCookie, "Shipped")).status === 409);
  await status(seller, "Packed");
  check("seller cannot mark a rider's order delivered", (await status(seller, "Delivered")).status === 409);

  const shopId = `shop-${signedIn.data.user.id}`;
  const payments = async () => (await call("GET", "/api/admin/dashboard", { cookie: admin })).data.sellers.find((item) => item.shop.id === shopId).payments;
  const waitingPay = await payments();
  check("card money is received but not payable before delivery", waitingPay.fromCard === 960 && waitingPay.readyToPay === 0);
  await status(riderCookie, "Shipped");
  check("rider delivers", (await status(riderCookie, "Delivered")).data.order?.status === "Delivered");
  check("seller payment is ready after delivery", (await payments()).readyToPay === 855);

  check("a wrong payment amount is refused", (await call("POST", "/api/admin/payouts", { cookie: admin, body: { shopId, amount: 1 } })).status === 409);
  check("admin records the seller payment", (await call("POST", "/api/admin/payouts", { cookie: admin, body: { shopId, amount: 855 } })).status === 201);
  check("the same order cannot be paid twice", (await call("POST", "/api/admin/payouts", { cookie: admin, body: { shopId, amount: 855 } })).status === 409);
  check("a paid order's status is final", (await status(admin, "Processing")).status === 409);
  check("seller sees the payment", (await call("GET", "/api/seller/summary", { cookie: seller })).data.payments.paidOut === 855);

  // Suspension.
  const userId = encodeURIComponent(signedIn.data.user.id);
  await call("POST", "/api/bag", { cookie: buyer, body: { productId: added.id, quantity: 1 } });
  await call("POST", `/api/admin/users/${userId}/suspend`, { cookie: admin });
  check("suspending signs the seller out", (await call("GET", "/api/seller/summary", { cookie: seller })).status === 401);
  check("suspended sellers cannot sign in", (await call("POST", "/api/login", { body: login })).status === 403);
  check("their products leave the shop and bags", (await call("GET", `/api/products/${added.id}`)).status === 404 && (await call("GET", "/api/bag", { cookie: buyer })).data.items.length === 0);
  await call("POST", `/api/admin/users/${userId}/activate`, { cookie: admin });
  check("activating brings them back", (await call("POST", "/api/login", { body: login })).status === 200 && (await call("GET", `/api/products/${added.id}`)).status === 200);
  check("path tricks cannot read the data file", (await fetch(`${BASE}/uploads/..%2Fstore.json`)).status === 403);
}

module.exports = { sellerJourney };
