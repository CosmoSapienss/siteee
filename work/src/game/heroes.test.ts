import test from "node:test";
import assert from "node:assert/strict";
import { hasGoldenTier, parseHeroTier } from "./tier.ts";

test("parseHeroTier accepts numeric values and plus labels", () => {
  assert.equal(parseHeroTier(8), 8);
  assert.equal(parseHeroTier("7+"), 7);
  assert.equal(parseHeroTier(" 9 "), 9);
  assert.equal(parseHeroTier("Tier 7"), undefined);
  assert.equal(parseHeroTier(null), undefined);
});

test("golden draft treatment starts at tier 7", () => {
  assert.equal(hasGoldenTier(6.9), false);
  assert.equal(hasGoldenTier(7), true);
  assert.equal(hasGoldenTier(8), true);
  assert.equal(hasGoldenTier(undefined), false);
});
