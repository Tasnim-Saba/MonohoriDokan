// Review form for signed-in customers. The server checks that the customer bought the product.
import { state, api, $, notice, toast } from "./core.js";

export function renderReviewForm(root, product) {
  const slot = $("#review-form-slot", root);
  if (!state.user) {
    slot.innerHTML = `<p class="muted"><a href="#/login?next=${encodeURIComponent(`#/product/${product.id}`)}">Sign in</a> to write a review after you buy this product.</p>`;
    return;
  }
  if (state.user.role !== "customer") return;
  slot.innerHTML = `
    <form id="review-form" class="review-form">
      <h3>Write a review</h3>
      <p class="muted">Only customers who bought this product can review it.</p>
      <label>Rating<select name="rating" required><option value="5">5 — Excellent</option><option value="4">4 — Good</option><option value="3">3 — Okay</option><option value="2">2 — Poor</option><option value="1">1 — Bad</option></select></label>
      <label>Your review<textarea name="text" rows="4" maxlength="1000" required placeholder="What did you think?"></textarea></label>
      <button class="button button-dark" type="submit">Post review <span>→</span></button>
      <p id="review-notice" class="notice" role="status"></p>
    </form>`;
  $("#review-form", root).addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    try {
      await api(`/api/products/${encodeURIComponent(product.id)}/reviews`, { method: "POST", body: { rating: Number(form.get("rating")), text: form.get("text") } });
      toast("Thanks for your review!");
      location.hash = `#/product/${product.id}`;
    } catch (error) {
      notice($("#review-notice", root), error.message, true);
    }
  });
}
