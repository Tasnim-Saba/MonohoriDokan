// Verifies every named import in public/ resolves to an export of the imported module.
// Usage: node scripts/check-imports.js
const fs = require("node:fs");
const path = require("node:path");

const PUBLIC = path.join(__dirname, "..", "public");
const files = [path.join(PUBLIC, "app.js"), ...fs.readdirSync(path.join(PUBLIC, "js")).map((name) => path.join(PUBLIC, "js", name))];

const exportsByFile = new Map();
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  const names = new Set([...text.matchAll(/export\s+(?:async\s+)?(?:function|const|let)\s+([A-Za-z_$][\w$]*)/g)].map((match) => match[1]));
  exportsByFile.set(path.resolve(file), names);
}

const problems = [];
for (const file of files) {
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']([^"']+)["']/g)) {
    const target = path.resolve(path.dirname(file), match[2].replace(/^\//, "../"));
    const names = match[1].split(",").map((name) => name.trim()).filter(Boolean);
    const available = exportsByFile.get(target);
    if (!available) {
      problems.push(`${path.basename(file)}: cannot find module ${match[2]}`);
      continue;
    }
    for (const name of names) {
      if (!available.has(name)) problems.push(`${path.basename(file)}: "${name}" is not exported by ${path.basename(target)}`);
    }
  }
}

console.log(problems.length ? problems.join("\n") : "All imports resolve.");
process.exitCode = problems.length ? 1 : 0;
