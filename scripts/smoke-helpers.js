// Helpers for scripts/smoke-test.js: a tiny fetch wrapper that keeps the session cookie and tallies results.
const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const results = [];

function check(name, condition, detail = "") {
  results.push(`${condition ? "PASS" : "FAIL"} ${name}${detail ? ` - ${detail}` : ""}`);
}

async function call(method, route, { body, cookie } = {}) {
  const response = await fetch(`${BASE}${route}`, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  const setCookie = response.headers.get("set-cookie") || "";
  const token = (setCookie.match(/lumina_session=([^;]+)/) || [])[1];
  return { status: response.status, data: await response.json().catch(() => ({})), cookie: token ? `lumina_session=${token}` : null };
}

function finish() {
  const failed = results.filter((line) => line.startsWith("FAIL")).length;
  console.log([...results, `\n${results.length - failed} passed, ${failed} failed`].join("\n"));
  process.exitCode = failed ? 1 : 0;
}

module.exports = { BASE, check, call, results, finish };
