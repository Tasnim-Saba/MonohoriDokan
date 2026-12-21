// Local JSON persistence, password hashing, and the seed catalogue loader.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { DEFAULT_SETTINGS } = require("./fees");

const ROOT = path.resolve(__dirname, "..");
const DATA_DIR = path.join(ROOT, "data");
const DATA_FILE = path.join(DATA_DIR, "store.json");
const UPLOADS_DIR = path.join(DATA_DIR, "uploads");
const SEED_FILE = path.join(ROOT, "seed", "demo-catalog.json");

// Demo passwords for seeded accounts. They are printed on first run and documented in README.
const DEMO_PASSWORD = "DemoPass123!";

function hashPassword(password, salt) {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, 64, (error, derivedKey) => {
      if (error) reject(error);
      else resolve(derivedKey.toString("hex"));
    });
  });
}

async function passwordRecord(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { salt, hash: await hashPassword(password, salt) };
}

function loadSeed() {
  return JSON.parse(fs.readFileSync(SEED_FILE, "utf8"));
}

async function buildInitialStore() {
  const seed = loadSeed();
  const adminEmail = (process.env.ADMIN_EMAIL || "admin@lumina.local").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || "DemoAdmin123!";
  const createdAt = new Date().toISOString();

  const users = [
    { id: "u-admin", name: "Platform Admin", email: adminEmail, role: "admin", createdAt, ...(await passwordRecord(adminPassword)) }
  ];
  const shops = [];
  for (const seller of seed.sellers) {
    users.push({ id: seller.id, name: seller.name, email: seller.email, role: "seller", createdAt, ...(await passwordRecord(DEMO_PASSWORD)) });
    shops.push({ id: `shop-${seller.id}`, sellerId: seller.id, name: seller.shopName, description: seller.shopDescription, createdAt });
  }
  const products = seed.products.map((product) => ({
    id: product.id,
    shopId: `shop-${product.sellerId}`,
    name: product.name,
    category: product.category,
    unit: product.unit,
    price: product.price,
    stock: product.stock,
    description: product.description || `${product.name}. Sold by ${shopName(shops, product.sellerId)}.`,
    image: product.image,
    darazItemId: product.darazItemId || null,
    // Seed rating and review count come from the Daraz listing and are shown until real reviews arrive.
    seedRating: product.rating || 4.5,
    seedReviewCount: product.darazReviews || 0,
    createdAt
  }));
  users.push({ id: "u-rider", name: "Karim Mia", email: "rider@lumina.local", phone: "01712345678", role: "rider", createdAt, ...(await passwordRecord(DEMO_PASSWORD)) });
  return withDefaults({ users, shops, products, discounts: [], reviews: [], carts: {}, orders: [], messages: [] });
}

function shopName(shops, sellerId) {
  return shops.find((shop) => shop.sellerId === sellerId)?.name || "a Lumina seller";
}

// Adds the parts that a data file saved by an earlier version does not have yet.
function withDefaults(store) {
  store.applications ??= [];
  store.payouts ??= [];
  store.settings = { ...DEFAULT_SETTINGS, ...store.settings };
  return store;
}

// Returns the saved store, or null when a fresh one must be created.
// A data file from the earlier single-shop version is archived, not reused.
function loadOrCreateStore() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DATA_FILE)) return null;
  const existing = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
  if (Array.isArray(existing.shops)) return withDefaults(existing);
  const archive = path.join(DATA_DIR, `store.legacy-${Date.now()}.json`);
  fs.renameSync(DATA_FILE, archive);
  return null;
}

function writeStore(store) {
  const temporary = `${DATA_FILE}.tmp`;
  fs.writeFileSync(temporary, JSON.stringify(store, null, 2));
  fs.renameSync(temporary, DATA_FILE);
}

module.exports = {
  DEMO_PASSWORD,
  hashPassword,
  passwordRecord,
  buildInitialStore,
  loadOrCreateStore,
  writeStore,
  DATA_FILE,
  UPLOADS_DIR
};
