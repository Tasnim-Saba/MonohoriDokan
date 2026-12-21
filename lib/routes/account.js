// Registration, sign-in, sign-out, and the current session.
const crypto = require("node:crypto");
const { passwordRecord, hashPassword } = require("../store");
const { sendJson, readJson } = require("../http");
const { createSession, endSession, setSessionCookie, sessionCookie, currentUser, publicUser } = require("../session");
const { readAccount, accountIsValid, emailTaken } = require("../accounts");
const { shopFor } = require("../views");

async function handleAccount({ store, request, response, pathname, method, persist }) {
  if (method === "GET" && pathname === "/api/session") {
    const user = currentUser(store, request);
    const shop = user && user.role === "seller" ? shopFor(store, `shop-${user.id}`) : null;
    sendJson(response, 200, { user: publicUser(user), shop });
    return true;
  }

  if (method === "POST" && pathname === "/api/register") {
    const account = readAccount(await readJson(request));
    if (!accountIsValid(account)) {
      sendJson(response, 400, { error: "Enter your name, a valid email, and a password." });
      return true;
    }
    const password = await passwordRecord(account.password);
    if (emailTaken(store, account.email)) {
      sendJson(response, 409, { error: "An account with that email already exists." });
      return true;
    }
    // Public sign-up always creates a customer. Sellers apply at /api/seller-applications and need approval.
    const user = { id: crypto.randomUUID(), name: account.name, email: account.email, role: "customer", createdAt: new Date().toISOString(), ...password };
    store.users.push(user);
    persist();
    sendJson(response, 201, { user: publicUser(user) }, setSessionCookie(response, createSession(user.id)));
    return true;
  }

  if (method === "POST" && pathname === "/api/login") {
    const { email, password } = readAccount(await readJson(request));
    const application = store.applications.find((entry) => entry.email === email);
    const user = store.users.find((entry) => entry.email === email) || application;
    const candidate = user ? await hashPassword(password, user.salt) : "";
    const valid = user && candidate.length === user.hash.length && crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(user.hash));
    if (!valid) {
      sendJson(response, 401, { error: "Email or password is incorrect." });
      return true;
    }
    // Shown only after the right password, so nobody else learns about the application.
    if (user === application) {
      sendJson(response, 403, { error: application.status === "pending"
        ? "Your seller application is waiting for admin approval. You can sign in once it is approved."
        : "Your seller application was not approved. You can send a new one from the Sell page." });
      return true;
    }
    if (user.suspended) {
      sendJson(response, 403, { error: "This account has been suspended by the platform admin." });
      return true;
    }
    sendJson(response, 200, { user: publicUser(user) }, setSessionCookie(response, createSession(user.id)));
    return true;
  }

  if (method === "POST" && pathname === "/api/logout") {
    endSession(request);
    sendJson(response, 200, { ok: true }, { "Set-Cookie": sessionCookie("", 0) });
    return true;
  }

  return false;
}

module.exports = { handleAccount };
