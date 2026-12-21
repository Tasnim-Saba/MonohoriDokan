// "Register as seller": anyone can apply. The account and shop are created only when the admin approves.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { readAccount, accountIsValid, readPhone, emailTaken } = require("../accounts");
const { passwordRecord } = require("../store");

async function handleApplications({ store, request, response, pathname, method, persist }) {
  if (!(pathname === "/api/seller-applications" && method === "POST")) return false;
  const body = await readJson(request);
  const account = readAccount(body);
  const phone = readPhone(body.phone);
  const shopName = cleanText(body.shopName, 80);
  const description = cleanText(body.description, 240);
  if (!accountIsValid(account) || !phone || shopName.length < 2 || !description) {
    sendJson(response, 400, { error: "Enter your name, a valid email, a Bangladesh mobile number, a password, a shop name, and what you sell." });
    return true;
  }
  const password = await passwordRecord(account.password);
  if (emailTaken(store, account.email)) {
    sendJson(response, 409, { error: "That email already has an account or a waiting application. Use another email for your shop." });
    return true;
  }
  // Someone who was turned down may apply again; the new application replaces the old one.
  store.applications = store.applications.filter((item) => item.email !== account.email);
  store.applications.push({
    id: crypto.randomUUID(), name: account.name, email: account.email, phone, shopName, description,
    status: "pending", createdAt: new Date().toISOString(), ...password
  });
  persist();
  sendJson(response, 201, { ok: true });
  return true;
}

module.exports = { handleApplications };
