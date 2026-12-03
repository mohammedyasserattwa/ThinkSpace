import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

async function filesIn(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const groups = await Promise.all(entries.map((entry) => {
    const file = path.join(directory, entry.name);
    return entry.isDirectory() ? filesIn(file) : [file];
  }));
  return groups.flat();
}

const publicFiles = (await filesIn("public"))
  .filter((file) => !["sw.js", "pwa-assets.js"].includes(path.basename(file)));
const staticFiles = (await filesIn(".next/static")).filter((file) => !file.endsWith(".map"));
const assets = [
  "/", "/documents", "/manifest.webmanifest",
  ...publicFiles.map((file) => "/" + path.relative("public", file).split(path.sep).join("/")),
  ...staticFiles.map((file) => "/_next/" + path.relative(".next", file).split(path.sep).join("/")),
].sort();
const hash = createHash("sha256").update(await readFile(".next/BUILD_ID"));
for (const file of [...publicFiles, ...staticFiles].sort()) {
  hash.update(file).update(await readFile(file));
}
const version = hash.digest("hex").slice(0, 20);
await writeFile(
  "public/pwa-assets.js",
  `self.__THINKSPACE_PRECACHE = ${JSON.stringify({ version, assets })};\n`,
);
console.log(`Generated offline asset list: ${assets.length} public app-shell assets (${version}).`);
