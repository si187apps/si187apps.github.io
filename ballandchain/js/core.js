// Pure logic for the Ball and Chain predictions page. No DOM access.

export function isLocked(fixture, nowMs) {
  return nowMs >= Date.parse(fixture.kickoff);
}

function b64urlEncode(str) {
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function b64urlDecode(str) {
  const s = str.replace(/-/g, "+").replace(/_/g, "/");
  return atob(s + "=".repeat((4 - (s.length % 4)) % 4));
}

export function encodeSlip(picks) {
  const parts = picks.map((p) => (p.result ? `${p.id}:${p.result}` : `${p.id}:${p.h}-${p.a}`));
  return b64urlEncode(parts.join(","));
}

export function decodeSlip(str, fixtures) {
  if (typeof str !== "string" || !str) return null;
  let raw;
  try {
    raw = b64urlDecode(str);
  } catch (e) {
    return null;
  }
  const known = new Set(fixtures.map((f) => f.id));
  const picks = [];
  for (const part of raw.split(",")) {
    const m = /^([a-z0-9-]+):(?:([HDA])|(\d{1,2})-(\d{1,2}))$/.exec(part);
    if (!m || !known.has(m[1])) continue;
    picks.push(m[2] ? { id: m[1], result: m[2] } : { id: m[1], h: +m[3], a: +m[4] });
  }
  return picks.length ? picks : null;
}

export function resultOf(score) {
  return score.h > score.a ? "H" : score.h < score.a ? "A" : "D";
}

export function scoreFixture(fixture, pick) {
  if (!fixture.final) return null;
  const actual = resultOf(fixture.final);
  if (pick.result) return pick.result === actual ? 1 : 0;
  if (pick.h === fixture.final.h && pick.a === fixture.final.a) return 3;
  return resultOf(pick) === actual ? 1 : 0;
}

export function callsAsPicks(fixtures) {
  return fixtures.map((f) => (f.call ? { id: f.id, h: f.call.h, a: f.call.a } : { id: f.id, result: f.result }));
}

export function scoreSummary(fixtures, picks) {
  const byId = new Map(picks.map((p) => [p.id, p]));
  let played = 0, correctResults = 0, exactScores = 0, points = 0;
  for (const f of fixtures) {
    if (!f.final) continue;
    played++;
    const p = byId.get(f.id);
    if (!p) continue;
    const s = scoreFixture(f, p);
    points += s;
    if (s >= 1) correctResults++;
    if (s === 3) exactScores++;
  }
  return { played, total: fixtures.length, correctResults, exactScores, points };
}
