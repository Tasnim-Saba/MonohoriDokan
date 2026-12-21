// Shared checkout state: the 4-step indicator, the address draft kept between steps, and the address rules.
export const STEPS = ["Cart", "Address & details", "Payment", "Ready to ship"];

export const DIVISIONS = ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"];

export const ADDRESS_RULES = {
  recipient: (value) => value.trim().length >= 2,
  phone: (value) => /^(?:\+?8801|01)[3-9]\d{8}$/.test(value.replace(/[\s()-]/g, "")),
  address: (value) => value.trim().length >= 5,
  district: (value) => value.trim().length >= 2,
  division: (value) => DIVISIONS.includes(value),
  postalCode: (value) => /^\d{4}$/.test(value.trim())
};

// The delivery details typed in step 2, reused in step 3 so nothing is lost between steps.
export const draft = {
  shipping: { recipient: "", phone: "", address: "", district: "", division: "", postalCode: "" }
};

export function hasAddress() {
  return Object.entries(ADDRESS_RULES).every(([name, rule]) => rule(draft.shipping[name] || ""));
}

// 1-based step number; earlier steps are marked done.
export function stepper(activeStep) {
  return `<ol class="steps" aria-label="Checkout progress">${STEPS.map((label, index) => {
    const number = index + 1;
    const state = number < activeStep ? "done" : number === activeStep ? "current" : "";
    return `<li class="${state}"><span>${number < activeStep ? "✓" : number}</span>${label}</li>`;
  }).join("")}</ol>`;
}