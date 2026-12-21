// Messages between a customer and a shop. Customers see every shop; sellers see their own conversations.
import { state, api, $, escapeHtml, notice } from "./core.js";

export async function renderMessages(body) {
  const data = await api("/api/messages");
  body.innerHTML = `
    <div class="message-layout">
      <aside class="thread-list">${data.threads.length ? data.threads.map((thread) => `
        <a href="#/account/messages?thread=${encodeURIComponent(thread.id)}" class="${thread.id === data.selectedThreadId ? "active" : ""}">
          <strong>${escapeHtml(state.user.role === "customer" ? thread.shopName : thread.customerName)}</strong>
          <span class="muted">${escapeHtml(thread.lastMessage ? thread.lastMessage.text.slice(0, 60) : "No messages yet")}</span>
        </a>`).join("") : '<p class="muted">No conversations yet.</p>'}</aside>
      <section class="thread">
        <div id="thread-messages" class="messages-list">${data.messages.map(messageBubble).join("") || '<p class="empty-state">Ask a question about a product or delivery.</p>'}</div>
        <form id="message-form" class="message-form"><input name="text" maxlength="1000" placeholder="Write a message…" required><button class="button button-dark" type="submit">Send</button></form>
        <p id="message-notice" class="notice" role="status"></p>
      </section>
    </div>`;
  const list = $("#thread-messages", body);
  list.scrollTop = list.scrollHeight;
  $("#message-form", body).addEventListener("submit", async (event) => {
    event.preventDefault();
    const input = event.currentTarget.elements.text;
    try {
      await api("/api/messages", { method: "POST", body: { threadId: data.selectedThreadId, text: input.value } });
      input.value = "";
      await renderMessages(body);
    } catch (error) {
      notice($("#message-notice", body), error.message, true);
    }
  });
}

function messageBubble(message) {
  const mine = message.senderId === state.user.id;
  return `<div class="bubble ${mine ? "mine" : ""}">${escapeHtml(message.text)}<span class="bubble-meta">${escapeHtml(message.senderName)} · ${new Date(message.createdAt).toLocaleTimeString("en-BD", { hour: "numeric", minute: "2-digit" })}</span></div>`;
}
