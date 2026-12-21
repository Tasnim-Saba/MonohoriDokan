// In-memory login sessions and role checks. Restarting the server signs everyone out (see README).
const crypto = require("node:crypto");
const { sendJson, cookieValue } = require("./http");

const SESSION_COOKIE = "lumina_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const sessions = new Map();

function createSession(userId) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return token;
}

function endSession(request) {
  const token = cookieValue(request, SESSION_COOKIE);
  if (token) sessions.delete(token);
}

// Signs an account out everywhere, for example when the admin suspends it.
function endSessionsFor(userId) {
  for (const [token, session] of sessions) if (session.userId === userId) sessions.delete(token);
}

function sessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

function setSessionCookie(response, token) {
  return { "Set-Cookie": sessionCookie(token, SESSION_TTL_MS / 1000) };
}

function currentUser(store, request) {
  const token = cookieValue(request, SESSION_COOKIE);
  const session = token && sessions.get(token);
  if (!session) return null;
  if (session.expiresAt < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return store.users.find((user) => user.id === session.userId && !user.suspended) || null;
}

function publicUser(user) {
  return user ? { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt } : null;
}

// Sends 401/403 and returns null when the request is not allowed; otherwise returns the user.
function requireUser(store, request, response, roles) {
  const user = currentUser(store, request);
  if (!user) {
    sendJson(response, 401, { error: "Please sign in to continue." });
    return null;
  }
  if (roles && !roles.includes(user.role)) {
    sendJson(response, 403, { error: "Your account does not have access to this action." });
    return null;
  }
  return user;
}

module.exports = { sessions, createSession, endSession, endSessionsFor, setSessionCookie, sessionCookie, currentUser, publicUser, requireUser };
