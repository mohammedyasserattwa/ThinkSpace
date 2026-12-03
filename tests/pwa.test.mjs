import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

const root = new URL("../", import.meta.url);
const source = await readFile(new URL("public/sw.js", root), "utf8");
const origin = "https://thinkspace.example";
const cacheName = "thinkspace-offline-v2-test";
const assets = ["/", "/documents", "/offline.html", "/_next/static/chunk.js", "/icons/icon-192.png"];

function worker({ fetchImpl = async () => new Response("online") } = {}) {
  const listeners = new Map();
  const entries = new Map();
  const cache = {
    addAll: async (requests) => {
      for (const request of requests) {
        const path = new URL(request.url).pathname;
        entries.set(path, path === "/offline.html" ? "offline" : "app-shell");
      }
    },
    match: async (url) => entries.get(url),
  };
  const stores = new Map([[cacheName, cache]]);
  const state = { claimed: false };
  const workerSelf = {
    location: { origin },
    addEventListener: (name, handler) => listeners.set(name, handler),
    clients: { claim: async () => { state.claimed = true; } },
  };

  vm.runInNewContext(source, {
    URL,
    Set,
    importScripts: (url) => {
      assert.equal(url, "/pwa-assets.js");
      workerSelf.__THINKSPACE_PRECACHE = { version: "test", assets };
    },
    Request: class extends Request {
      constructor(url, options) {
        super(new URL(url, origin), options);
      }
    },
    fetch: fetchImpl,
    caches: {
      open: async (name) => {
        assert.equal(name, cacheName);
        return cache;
      },
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
    },
    self: workerSelf,
  });

  async function lifecycle(name) {
    let task;
    listeners.get(name)({ waitUntil: (promise) => { task = promise; } });
    await task;
  }

  function navigate(overrides = {}) {
    let response;
    listeners.get("fetch")({
      request: {
        url: `${origin}/documents/private-document`,
        method: "GET",
        mode: "navigate",
        headers: new Headers(),
        ...overrides,
      },
      respondWith: (promise) => { response = promise; },
    });
    return response;
  }

  return { entries, stores, state, lifecycle, navigate };
}

test("installation precaches the public app shell and static assets, not decrypted notes", async () => {
  const app = worker();
  await app.lifecycle("install");
  assert.deepEqual([...app.entries.keys()], assets);
});

test("activation removes only outdated ThinkSpace offline caches", async () => {
  const app = worker();
  app.stores.set("thinkspace-offline-v0", {});
  app.stores.set("another-app-cache", {});
  await app.lifecycle("activate");
  assert.deepEqual([...app.stores.keys()], [cacheName, "another-app-cache"]);
  assert.equal(app.state.claimed, true);
});

test("online navigations stay on the network without caching private content", async () => {
  const response = new Response("private document");
  const app = worker({ fetchImpl: async () => response });
  assert.equal(await app.navigate(), response);
  assert.equal(app.entries.size, 0);
});

test("HTTP errors are preserved rather than disguised as an offline response", async () => {
  const response = new Response("Unauthorized", { status: 401 });
  const app = worker({ fetchImpl: async () => response });
  await app.lifecycle("install");
  assert.equal(await app.navigate(), response);
});

test("offline unknown pages use the reconnect page", async () => {
  const app = worker({ fetchImpl: async () => { throw new TypeError("offline"); } });
  await app.lifecycle("install");
  assert.equal(await app.navigate(), "offline");
  assert.deepEqual([...app.entries.keys()], assets);
});

test("offline workspace navigation opens the cached local app shell", async () => {
  const app = worker({ fetchImpl: async () => { throw new TypeError("offline"); } });
  await app.lifecycle("install");
  assert.equal(await app.navigate({ url: `${origin}/documents` }), "app-shell");
});

test("precached editor chunks load without a network connection", async () => {
  const app = worker({ fetchImpl: () => assert.fail("cached assets must not use the network") });
  await app.lifecycle("install");
  assert.equal(await app.navigate({ url: `${origin}/_next/static/chunk.js`, mode: "cors" }), "app-shell");
});

test("a missing offline fallback surfaces the original network failure", async () => {
  const failure = new TypeError("offline");
  const app = worker({ fetchImpl: async () => { throw failure; } });
  await assert.rejects(app.navigate(), (error) => error === failure);
});

test("API, RSC, unlisted assets, external requests, and mutations are not intercepted", () => {
  const app = worker({ fetchImpl: () => assert.fail("request must bypass the worker") });
  for (const request of [
    { url: `${origin}/api` },
    { url: `${origin}/api/ai/generate` },
    { url: `${origin}/_next/static/not-precached.js`, mode: "cors" },
    { url: `${origin}/documents?_rsc=123`, mode: "cors" },
    { headers: new Headers({ RSC: "1" }), mode: "cors" },
    { url: "https://auth.example/sign-in" },
    { method: "POST" },
  ]) {
    assert.equal(app.navigate(request), undefined);
  }
});

async function loadTypescript(path) {
  const source = await readFile(new URL(path, root), "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  vm.runInNewContext(outputText, { exports });
  return exports.default;
}

test("manifest defines standalone installation and correctly sized PNG icons", async () => {
  const manifest = (await loadTypescript("app/manifest.ts"))();
  assert.equal(manifest.id, "/");
  assert.equal(manifest.name, "ThinkSpace");
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/documents");
  assert.equal(manifest.scope, "/");
  assert.ok(manifest.icons.some((icon) => icon.sizes === "192x192" && icon.purpose === "any"));
  assert.ok(manifest.icons.some((icon) => icon.sizes === "512x512" && icon.purpose === "any"));
  assert.ok(manifest.icons.some((icon) => icon.purpose === "maskable"));

  for (const icon of [
    ...manifest.icons,
    { src: "/icons/apple-touch-icon.png", sizes: "180x180" },
  ]) {
    const png = await readFile(new URL(`public${icon.src}`, root));
    assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a");
    const [width, height] = icon.sizes.split("x").map(Number);
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
  }
});

test("service worker has root scope and cannot be served from a stale HTTP cache", async () => {
  const config = await loadTypescript("next.config.ts");
  const headers = await config.headers();
  const workerHeaders = headers.find((entry) => entry.source === "/sw.js").headers;
  assert.ok(workerHeaders.some(({ key, value }) =>
    key === "Cache-Control" && value.includes("no-store")));
  assert.ok(workerHeaders.some(({ key, value }) =>
    key === "Service-Worker-Allowed" && value === "/"));
});
