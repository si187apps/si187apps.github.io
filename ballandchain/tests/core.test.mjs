import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isLocked, encodeSlip, decodeSlip, scoreFixture, scoreSummary } from "../js/core.js";

const data = JSON.parse(readFileSync(new URL("../data/gw16.json", import.meta.url), "utf8"));
const fixtures = data.fixtures;

test("isLocked true at kickoff, false 1ms before", () => {
  const f = fixtures[0];
  const k = Date.parse(f.kickoff);
  assert.equal(isLocked(f, k), true);
  assert.equal(isLocked(f, k - 1), false);
});

test("slip round trip with score and result picks", () => {
  const p = [{ id: "mci-hul", h: 2, a: 0 }, { id: "bou-cov", result: "H" }, { id: "lee-ful", h: 0, a: 0 }];
  assert.deepEqual(decodeSlip(encodeSlip(p), fixtures), p);
});

test("decodeSlip rejects garbage, empty and drops unknown ids", () => {
  assert.equal(decodeSlip("garbage", fixtures), null);
  assert.equal(decodeSlip("", fixtures), null);
  assert.equal(decodeSlip("%%%", fixtures), null);
  const s = encodeSlip([{ id: "nope", h: 1, a: 1 }, { id: "mci-hul", h: 1, a: 0 }]);
  assert.deepEqual(decodeSlip(s, fixtures), [{ id: "mci-hul", h: 1, a: 0 }]);
  assert.equal(decodeSlip(encodeSlip([{ id: "nope", h: 1, a: 1 }]), fixtures), null);
});

test("scoreFixture", () => {
  const f = { id: "x", final: { h: 2, a: 0 } };
  assert.equal(scoreFixture(f, { id: "x", h: 2, a: 0 }), 3);
  assert.equal(scoreFixture(f, { id: "x", h: 1, a: 0 }), 1);
  assert.equal(scoreFixture(f, { id: "x", h: 1, a: 1 }), 0);
  assert.equal(scoreFixture(f, { id: "x", result: "H" }), 1);
  assert.equal(scoreFixture(f, { id: "x", result: "A" }), 0);
  assert.equal(scoreFixture({ id: "x", final: null }, { id: "x", h: 2, a: 0 }), null);
});

test("scoreSummary counts only played games", () => {
  const fx = fixtures.map((f, i) => i < 3 ? { ...f, final: { h: 1, a: 0 } } : f);
  const picks = [{ id: fx[0].id, h: 1, a: 0 }, { id: fx[1].id, h: 2, a: 0 }, { id: fx[2].id, h: 0, a: 2 }];
  const s = scoreSummary(fx, picks);
  assert.equal(s.played, 3);
  assert.equal(s.total, 10);
  assert.equal(s.exactScores, 1);
  assert.equal(s.correctResults, 2);
  assert.equal(s.points, 4);
});

test("gw16.json is well formed", () => {
  assert.equal(fixtures.length, 10);
  const ids = new Set(fixtures.map((f) => f.id));
  assert.equal(ids.size, 10);
  for (const t of data.treble) assert.ok(ids.has(t));
  assert.equal(data.gw, 16);
});
