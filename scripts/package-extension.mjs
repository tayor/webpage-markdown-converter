import { mkdir, rm } from "node:fs/promises";
import { basename } from "node:path";
import { spawn } from "node:child_process";

await mkdir("release", { recursive: true });

const artifact = "release/webpage-markdown-converter-extension.zip";
await rm(artifact, { force: true });
await rm("release/site-to-markdown-extension.zip", { force: true });

async function hasCommand(command) {
  return new Promise((resolve) => {
    const child = spawn(command, ["--version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("exit", (code) => resolve(code === 0));
  });
}

if (await hasCommand("zip")) {
  await new Promise((resolve, reject) => {
    const child = spawn("zip", ["-qr", `../${artifact}`, "."], {
      cwd: "dist",
      stdio: "inherit"
    });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve(undefined) : reject(new Error(`zip exited ${code}`))));
  });
} else {
  throw new Error("The `zip` command is required to create the Chrome Web Store upload artifact.");
}

console.log(`Packaged ${basename(artifact)} in release/`);
