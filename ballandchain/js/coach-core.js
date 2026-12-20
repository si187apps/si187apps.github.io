// Pure logic for View from the Coach. No DOM access, so it can be tested with `node --test`.
// Rule: for each gameweek where both captains exist and both have actual FPL points,
// the captain with more actual points wins it for that side. Level points = a draw.

export const AI_URL = gw => `https://coach.si187apps.com/captain-picks/data/gw${gw}.json`;

const norm = s => String(s || '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
export const samePlayer = (a, b) => !!a && !!b && norm(a.name) === norm(b.name) && (!a.team || !b.team || a.team === b.team);

// The Coach's captain is its top ranked captain pick.
export const aiCaptain = ai => (ai && Array.isArray(ai.captains) && ai.captains.length ? ai.captains[0] : null);

// Top N picks by predicted points (ties keep the Coach's own order).
export const topByPredicted = (list, n = 5) =>
  (list || []).map((p, i) => ({ p, i })).sort((a, b) => (b.p.predicted - a.p.predicted) || (a.i - b.i)).slice(0, n).map(x => x.p);

// Differentials are owned by under 10% of managers.
export const isDifferential = p => !!p && typeof p.ownership === 'number' && p.ownership < 10;

const num = v => (typeof v === 'number' && Number.isFinite(v) ? v : null);

// Actual FPL points for a named player: Simon's entry wins if it carries them, otherwise look in the Coach's file.
export function actualFor(pick, ai) {
  if (!pick) return null;
  if (num(pick.actual) != null) return pick.actual;
  if (!ai) return null;
  const all = [...(ai.captains || []), ...(ai.differentials || [])];
  const hit = all.find(p => samePlayer(p, pick) && num(p.actual) != null);
  return hit ? hit.actual : null;
}

// One gameweek, from Simon's side: 'W', 'D', 'L', or null when it cannot be graded yet.
export function gradeCaptains(simonPts, coachPts) {
  if (num(simonPts) == null || num(coachPts) == null) return null;
  return simonPts > coachPts ? 'W' : simonPts < coachPts ? 'L' : 'D';
}

export function gradeWeek(simonWeek, ai) {
  if (!simonWeek || !simonWeek.captain || !ai) return null;
  const coach = aiCaptain(ai);
  if (!coach) return null;
  const s = actualFor(simonWeek.captain, ai), c = num(coach.actual);
  const r = gradeCaptains(s, c);
  return r ? { gw: simonWeek.gw, result: r, simon: { ...simonWeek.captain, actual: s }, coach: { name: coach.name, team: coach.team, actual: c } } : null;
}

// Running "Simon v the Coach" score. aiByGw maps gameweek number to the Coach's file.
export function runningScore(simonWeeks, aiByGw, firstGw) {
  const t = { w: 0, d: 0, l: 0, graded: 0, weeks: [], startGw: firstGw };
  for (const sw of [...(simonWeeks || [])].sort((a, b) => a.gw - b.gw)) {
    const g = gradeWeek(sw, aiByGw && aiByGw[sw.gw]);
    if (!g) continue;
    t.graded++; t[g.result.toLowerCase()]++; t.weeks.push(g);
  }
  if (t.weeks.length) t.startGw = Math.min(firstGw ?? Infinity, t.weeks[0].gw);
  return t;
}

export const simonWeek = (cfg, gw) => ((cfg && cfg.weeks) || []).find(w => w.gw === gw) || null;

// Where the gameweek stands, for the kicker and the Coach's card.
export function phase(ai, now = new Date()) {
  if (!ai) return 'none';
  if (ai.results_added || [...(ai.captains || [])].some(p => num(p.actual) != null)) return 'graded';
  return new Date(ai.deadline_utc) <= now ? 'locked' : 'open';
}
