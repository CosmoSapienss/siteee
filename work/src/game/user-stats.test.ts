import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { aggregateUserStats, resolvePowerStats, validUserRating } from "./user-stats.ts";

describe("SuperHeroDB uStats fallback", () => {
  it("accepts only ratings from 1 through 100", () => {
    assert.equal(validUserRating(1), 1);
    assert.equal(validUserRating(100), 100);
    assert.equal(validUserRating(0), null);
    assert.equal(validUserRating(101), null);
    assert.equal(validUserRating("899"), null);
  });

  it("treats abbreviated K/M/B values as magnitudes and rejects them", () => {
    assert.equal(validUserRating("8K"), null);
    assert.equal(validUserRating("1.2^K"), null);
    assert.equal(validUserRating("2M"), null);
  });

  it("filters each uStats column independently before taking its median", () => {
    const stats = aggregateUserStats([
      { INT: 190, STR: "8^K", SPE: 5, DUR: 30, POW: 40, COM: 100 },
      { INT: 190, STR: 80, SPE: 899, DUR: 28, POW: 35, COM: 100 },
      { INT: 90, STR: 60, SPE: 15, DUR: 40, POW: 30, COM: 90 },
    ]);
    assert.deepEqual(stats, {
      int: 90,
      str: 70,
      spd: 10,
      dur: 30,
      pow: 35,
      com: 100,
    });
  });

  it("uses official stats first and fills only missing/zero values", () => {
    const resolved = resolvePowerStats(
      { int: 80, str: 0, spd: 0, dur: 50, pow: 0, com: 101 },
      [
        { INT: 99, STR: 70, SPE: 60, DUR: 90, POW: 45, COM: 85 },
        { INT: 95, STR: 90, SPE: 80, DUR: 80, POW: 55, COM: 95 },
      ],
    );
    assert.deepEqual(resolved, {
      int: 80,
      str: 80,
      spd: 70,
      dur: 50,
      pow: 50,
      com: 90,
    });
  });

  it("rejects the supplied Batman Ninja profile when K-suffixed values exceed 100", () => {
    const rows = [
      { INT: 190, STR: "8^K", SPE: "5^K", DUR: 30, POW: 40, COM: 100 },
      { INT: 190, STR: "80^K", SPE: 899, DUR: 28, POW: 35, COM: 100 },
    ];
    assert.deepEqual(aggregateUserStats(rows), { dur: 29, pow: 37.5, com: 100 });
    assert.equal(
      resolvePowerStats({ int: 0, str: 0, spd: 0, dur: 0, pow: 0, com: 0 }, rows),
      null,
    );
  });

  it("rejects a character when a stat has no valid official or user value", () => {
    const resolved = resolvePowerStats(
      { int: 0, str: 0, spd: 0, dur: 0, pow: 0, com: 0 },
      [{ INT: 50, STR: 50, SPE: 50, DUR: 50, POW: 50, COM: 899 }],
    );
    assert.equal(resolved, null);
  });
});
