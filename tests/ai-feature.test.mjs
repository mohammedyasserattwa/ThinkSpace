import assert from "node:assert/strict";
import test from "node:test";
import { loadTypescript } from "./load-typescript.mjs";

test("AI is disabled unless its flag is explicitly true", () => {
  const previous = process.env.NEXT_PUBLIC_AI_ENABLED;
  try {
    for (const flag of [undefined, "false", "0", "TRUE", ""]) {
      if (flag === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED;
      else process.env.NEXT_PUBLIC_AI_ENABLED = flag;
      assert.equal(loadTypescript("lib/features.ts").AI_ENABLED, false);
    }
    process.env.NEXT_PUBLIC_AI_ENABLED = "true";
    assert.equal(loadTypescript("lib/features.ts").AI_ENABLED, true);
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED;
    else process.env.NEXT_PUBLIC_AI_ENABLED = previous;
  }
});

test("disabled AI endpoint rejects direct calls before reading input or contacting a provider", async () => {
  const previous = process.env.NEXT_PUBLIC_AI_ENABLED;
  process.env.NEXT_PUBLIC_AI_ENABLED = "false";
  try {
    const { POST } = loadTypescript("app/api/ai/generate/route.ts");
    const response = await POST({ json: () => assert.fail("disabled endpoint must not read input") });
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "AI features are disabled." });
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_AI_ENABLED;
    else process.env.NEXT_PUBLIC_AI_ENABLED = previous;
  }
});
