import { cp, mkdir, rm } from "node:fs/promises";

await mkdir("dist", { recursive: true });
await cp("manifest.json", "dist/manifest.json");
await cp("src/icons", "dist/icons", { recursive: true });
await cp("dist/src/popup.html", "dist/popup.html");
await cp("dist/src/editor.html", "dist/editor.html");
await cp("dist/src/settings.html", "dist/settings.html");
await rm("dist/src", { recursive: true, force: true });
