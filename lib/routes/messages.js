// Messages between a customer and a shop. Login required. Customers see their own threads; sellers see their shop's; admins see all.
const crypto = require("node:crypto");
const { sendJson, readJson, cleanText } = require("../http");
const { requireUser } = require("../session");
const { threadsFor, allowedThread } = require("../views");

async function handleMessages({ store, request, response, url, pathname, method, persist }) {
  if (pathname === "/api/messages" && method === "GET") {
    const user = requireUser(store, request, response);
    if (!user) return true;
    const threads = threadsFor(store, user);
    const requested = url.searchParams.get("thread");
    const selected = threads.find((thread) => thread.id === requested) || threads[0] || null;
    const messages = selected ? store.messages.filter((message) => message.threadId === selected.id) : [];
    sendJson(response, 200, { threads, selectedThreadId: selected ? selected.id : null, messages });
    return true;
  }

  if (pathname === "/api/messages" && method === "POST") {
    const user = requireUser(store, request, response);
    if (!user) return true;
    const body = await readJson(request);
    const text = cleanText(body.text, 1000);
    if (!text) {
      sendJson(response, 400, { error: "Write a message before sending." });
      return true;
    }
    // A customer starts a thread with a shop by sending its shopId; others reply on an existing thread id.
    const threadId = body.threadId || (user.role === "customer" && body.shopId ? `${user.id}:${body.shopId}` : "");
    const thread = allowedThread(store, user, threadId);
    if (!thread) {
      sendJson(response, 403, { error: "You cannot message that conversation." });
      return true;
    }
    const message = { id: crypto.randomUUID(), threadId: thread.id, senderId: user.id, senderName: user.name, senderRole: user.role, text, createdAt: new Date().toISOString() };
    store.messages.push(message);
    persist();
    sendJson(response, 201, { message });
    return true;
  }

  return false;
}

module.exports = { handleMessages };
