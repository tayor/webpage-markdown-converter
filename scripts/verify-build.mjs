import { readFile, stat } from "node:fs/promises";
import { spawn } from "node:child_process";

const requiredFiles = [
  "dist/manifest.json",
  "dist/popup.html",
  "dist/editor.html",
  "dist/settings.html",
  "dist/assets/background.js",
  "dist/assets/content.js",
  "dist/assets/popup.js",
  "dist/assets/editor.js",
  "dist/assets/settings.js",
  "release/webpage-markdown-converter-extension.zip"
];

for (const file of requiredFiles) {
  await stat(file);
}

const manifest = JSON.parse(await readFile("dist/manifest.json", "utf8"));
assert(manifest.manifest_version === 3, "manifest must be MV3");
assert(manifest.name === "Webpage Markdown Converter", "manifest name mismatch");
assert(manifest.action.default_popup === "popup.html", "popup path mismatch");
assert(manifest.options_page === "settings.html", "settings path mismatch");
assert(manifest.background.service_worker === "assets/background.js", "background worker path mismatch");
assert(Array.isArray(manifest.permissions), "permissions missing");
assert(!manifest.permissions.includes("tabs"), "tabs permission should not be requested");
assert(!manifest.permissions.includes("clipboardRead"), "clipboardRead permission should not be requested");
assert(JSON.stringify(manifest.host_permissions) === "[]", "host permissions should be empty for MVP");

const popup = await readFile("dist/popup.html", "utf8");
const editor = await readFile("dist/editor.html", "utf8");
const settings = await readFile("dist/settings.html", "utf8");
const contentScript = await readFile("dist/assets/content.js", "utf8");
const backgroundScript = await readFile("dist/assets/background.js", "utf8");

assert(!/^\s*import\s|\bimport\{/.test(contentScript), "content script must be a classic script without imports");
assert(!contentScript.includes("from\"./"), "content script must not depend on chunk imports");
assert(!backgroundScript.includes("DOMParser"), "background service worker must not use DOMParser");

for (const [name, html, ids] of [
  ["popup", popup, ["convertButton", "copyButton", "downloadButton", "editorButton", "preserveHeadings", "keepLinks", "includeImages", "removeClutter"]],
  ["editor", editor, ["markdownEditor", "sourcePreview", "cleanupButton", "downloadButton", "settingsButton", "wordCount", "renderedPreview"]],
  ["settings", settings, ["defaultMarkdownStyle", "filenamePattern", "stripTrackingLinks", "includeImages", "outputFolder", "privacy"]]
]) {
  for (const id of ids) assert(html.includes(`id="${id}"`), `${name} missing #${id}`);
  assert(!/Markflow|markflow/.test(html), `${name} contains old placeholder brand`);
  assert(/\/assets\/.+\.js/.test(html), `${name} missing built script reference`);
}

const zipList = await run("unzip", ["-l", "release/webpage-markdown-converter-extension.zip"]);
for (const file of ["manifest.json", "popup.html", "editor.html", "settings.html", "assets/background.js", "assets/content.js"]) {
  assert(zipList.includes(file), `package missing ${file}`);
}

console.log("Build verification passed: manifest, permissions, pages, assets, and package contents are consistent.");

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function run(command, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve(stdout) : reject(new Error(stderr || `${command} exited ${code}`))));
  });
}
