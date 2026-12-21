// Lumina Market: multi-seller platform server. Dependency-free Node.js HTTP server with local JSON persistence.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { buildInitialStore, loadOrCreateStore, writeStore, UPLOADS_DIR } = require("./lib/store");
const { handleApi } = require("./lib/api");
const { sendJson } = require("./lib/http");

const ROOT = __dirname;
const PUBLIC = path.join(ROOT, "public");
const PORT = Number(process.env.PORT || 3000);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp"
};

let store;

function persist() {
  writeStore(store);
}

function serveStatic(url, response) {
  const requested = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  // Pictures uploaded by sellers live with the saved data; everything else is in public/.
  const uploaded = requested.startsWith("uploads/");
  const folder = uploaded ? UPLOADS_DIR : PUBLIC;
  const filePath = path.resolve(folder, uploaded ? requested.slice("uploads/".length) : requested);
  if (!filePath.startsWith(`${folder}${path.sep}`)) {
    response.writeHead(403);
    response.end("Forbidden");
    return;
  }
  fs.readFile(filePath, (error, contents) => {
    if (error) {
      response.writeHead(404);
      response.end("Not found");
      return;
    }
    response.writeHead(200, { "Content-Type": mimeTypes[path.extname(filePath)] || "application/octet-stream", "X-Content-Type-Options": "nosniff" });
    response.end(contents);
  });
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (url.pathname.startsWith("/api/")) {
      await handleApi({ store, request, response, url, persist });
      return;
    }
    serveStatic(url, response);
  } catch (error) {
    if (error.status) {
      sendJson(response, error.status, { error: error.message });
      return;
    }
    console.error(error);
    sendJson(response, 500, { error: "The server could not complete that request." });
  }
});

async function start() {
  store = loadOrCreateStore() || (await buildInitialStore());
  persist();
  server.listen(PORT, "127.0.0.1", () => console.log(`Lumina Market is ready at http://127.0.0.1:${PORT}`));
}

start().catch((error) => {
  console.error("Could not start the server.", error);
  process.exitCode = 1;
});
