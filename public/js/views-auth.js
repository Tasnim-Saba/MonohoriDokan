// Sign in and create customer accounts. Sellers apply from the Sell page (views-sell.js).
import { state, api, $, notice, toast, loadSession } from "./core.js";

export function renderAuth(root, { mode = "login", next = "#/account" } = {}) {
  const isRegister = mode === "register";
  root.innerHTML = `
    <section class="auth-wrap">
      <form id="auth-form" class="auth-card">
        <p class="eyebrow">Welcome to the little things</p>
        <h1>${isRegister ? "Let’s make it <em>yours.</em>" : "Come on <em>in.</em>"}</h1>
        <div class="auth-switch">
          <a href="#/login?next=${encodeURIComponent(next)}" class="${isRegister ? "" : "selected"}">Sign in</a>
          <a href="#/register?next=${encodeURIComponent(next)}" class="${isRegister ? "selected" : ""}">Create account</a>
        </div>
        ${isRegister ? '<label>Your name<input name="name" autocomplete="name" required minlength="2"></label>' : ""}
        <label>Email<input name="email" type="email" autocomplete="email" required></label>
        <label>Password<input name="password" type="password" autocomplete="${isRegister ? "new-password" : "current-password"}" required></label>
        <button class="button button-dark wide" type="submit">${isRegister ? "Create account" : "Sign in"} <span>→</span></button>
        <p class="fine-print">Want to open a shop? <a href="#/sell">Register as a seller</a></p>
        <p id="auth-notice" class="notice" role="status"></p>
      </form>
    </section>`;

  $("#auth-form", root).addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = { email: form.get("email"), password: form.get("password") };
    if (isRegister) body.name = form.get("name");
    try {
      const result = await api(`/api/${isRegister ? "register" : "login"}`, { method: "POST", body });
      state.user = result.user;
      await loadSession();
      toast(`Welcome, ${result.user.name.split(" ")[0]}.`);
      location.hash = safeNext(next, result.user.role);
    } catch (error) {
      notice($("#auth-notice", root), error.message, true);
    }
  });
}

// Only in-app hashes are allowed, so the redirect cannot send people off-site.
function safeNext(next, role) {
  if (typeof next === "string" && /^#\/[a-z0-9/?=&%._-]*$/i.test(next)) return next;
  return role === "customer" ? "#/shop" : "#/account";
}

export function logout() {
  return api("/api/logout", { method: "POST" }).then(() => loadSession()).then(() => {
    location.hash = "#/";
    toast("You’ve signed out.");
  });
}
