// Shared rules for creating accounts: registration, seller applications, and accounts made by the admin.
const { cleanText } = require("./http");

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^(?:\+?8801|01)[3-9]\d{8}$/;

function readAccount(body) {
  return {
    name: cleanText(body.name, 70),
    email: cleanText(body.email, 160).toLowerCase(),
    password: typeof body.password === "string" ? body.password : ""
  };
}

const accountIsValid = ({ name, email, password }) => name.length >= 2 && EMAIL.test(email) && password.length > 0;

function readPhone(value) {
  const phone = cleanText(value, 24).replace(/[\s()-]/g, "");
  return PHONE.test(phone) ? phone : null;
}

// An email belongs to an account, or to an application that is still waiting.
function emailTaken(store, email) {
  return store.users.some((user) => user.email === email) ||
    store.applications.some((item) => item.email === email && item.status === "pending");
}

module.exports = { readAccount, accountIsValid, readPhone, emailTaken };
