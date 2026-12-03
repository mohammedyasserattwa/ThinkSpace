import assert from "node:assert/strict";
import test from "node:test";
import { loadTypescript } from "./load-typescript.mjs";

const { clampStickyPosition, STICKY_WIDTH, STICKY_HEIGHT } = loadTypescript("lib/sticky-notes.ts");

test("sticky positions stay inside the writing area", () => {
  const bounds = { width: 800, height: 600 };
  assert.deepEqual(clampStickyPosition({ x: 120, y: 80 }, bounds), { x: 120, y: 80 });
  assert.deepEqual(clampStickyPosition({ x: -40, y: -30 }, bounds), { x: 0, y: 0 });
  assert.deepEqual(clampStickyPosition({ x: 1000, y: 900 }, bounds), {
    x: bounds.width - STICKY_WIDTH, y: bounds.height - STICKY_HEIGHT,
  });
});

test("sticky notes remain reachable in narrow or resized writing areas", () => {
  assert.deepEqual(clampStickyPosition({ x: 500, y: 400 }, { width: 200, height: 100 }), {
    x: 0, y: 0,
  });
  assert.deepEqual(clampStickyPosition({ x: 500, y: 400 }, { width: 320, height: 300 }), {
    x: 320 - STICKY_WIDTH, y: 300 - STICKY_HEIGHT,
  });
});
