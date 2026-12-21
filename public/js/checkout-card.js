// Card payment: validation rules, the engraved 3D card preview that follows typing, and the payment animation.
import { $ } from "./core.js";

export const CARD_RULES = {
  cardNumber: (value) => value.replace(/\D/g, "").length === 16,
  cardName: (value) => value.trim().length >= 2,
  cardExpiry: (value) => /^(0[1-9]|1[0-2])\/\d{2}$/.test(value) && expiryIsFuture(value),
  cardCvv: (value) => /^\d{3,4}$/.test(value)
};

function expiryIsFuture(value) {
  const [month, year] = value.split("/").map(Number);
  const expires = new Date(2000 + year, month, 1); // first day after the expiry month
  return expires > new Date();
}

// Updates the engraved card as the buyer types. Digits are grouped in fours; the CVV side flips on focus.
export function wireCardPreview(form) {
  const number = form.elements.cardNumber;
  const expiry = form.elements.cardExpiry;
  const cvv = form.elements.cardCvv;
  const name = form.elements.cardName;

  number.addEventListener("input", () => {
    const digits = number.value.replace(/\D/g, "").slice(0, 16);
    number.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
    const padded = (digits + "•".repeat(16)).slice(0, 16);
    $("#card-preview-number").textContent = padded.replace(/(.{4})(?=.)/g, "$1 ");
  });
  expiry.addEventListener("input", () => {
    const digits = expiry.value.replace(/\D/g, "").slice(0, 4);
    expiry.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
    $("#card-preview-expiry").textContent = expiry.value || "MM/YY";
  });
  cvv.addEventListener("input", () => {
    cvv.value = cvv.value.replace(/\D/g, "").slice(0, 4);
    $("#card-preview-cvv").textContent = cvv.value ? "•".repeat(cvv.value.length) : "•••";
  });
  cvv.addEventListener("focus", () => $("#payment-card").classList.add("flipped"));
  cvv.addEventListener("blur", () => $("#payment-card").classList.remove("flipped"));
  name.addEventListener("input", () => {
    $("#card-preview-name").textContent = name.value.trim().toUpperCase() || "YOUR NAME";
  });
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The card lifts, slides across, and a progress bar fills while the payment runs.
export async function animateCardPayment() {
  const card = document.getElementById("payment-card");
  card.classList.remove("paid");
  card.classList.add("paying");
  await wait(1700);
  card.classList.remove("paying");
  card.classList.add("paid");
  await wait(500);
}

export function resetCardAnimation() {
  const card = document.getElementById("payment-card");
  card?.classList.remove("paying", "paid", "flipped");
}
