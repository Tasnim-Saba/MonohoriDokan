// Product pictures uploaded by sellers. Saved in data/uploads, next to the store file.
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { sendJson, readBytes } = require("../http");
const { UPLOADS_DIR } = require("../store");

const UPLOADED_IMAGE = /^\/uploads\/[\w-]+\.(?:png|jpg|webp)$/;

// The type is read from the file's first bytes, because the name and header can say anything.
function imageType(bytes) {
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return "webp";
  return null;
}

async function saveImage({ request, response }) {
  const bytes = await readBytes(request, 3 * 1024 * 1024, "Pictures can be up to 3 MB.");
  const type = imageType(bytes);
  if (!type) {
    sendJson(response, 400, { error: "Choose a PNG, JPG, or WebP picture." });
    return true;
  }
  const name = `${crypto.randomUUID()}.${type}`;
  await fs.promises.mkdir(UPLOADS_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(UPLOADS_DIR, name), bytes);
  sendJson(response, 201, { image: `/uploads/${name}` });
  return true;
}

module.exports = { saveImage, UPLOADED_IMAGE };
