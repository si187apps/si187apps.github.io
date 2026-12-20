import { TEAM } from './core.js?v=11';
import { AI_URL, isDifferential, actualFor, runningScore, phase, samePlayer, simonWeek,
  IOS_URL, PLAY_URL, deviceStore, isCoachFile, probeGws, pickWeeks, captainSlots, lastWeek } from './coach-core.js?v=11';
const $ = id => document.getElementById(id);
const BASE = '/ballandchain/';
const YT_VIDEOS = 'https://www.youtube.com/@BallandChain187/videos';
const tz = { timeZone: 'Europe/London' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const when = iso => { const d = new Date(iso); return `${d.toLocaleDateString('en-GB', { ...tz, weekday:'short', day:'numeric', month:'short' })} ${d.toLocaleTimeString('en-GB', { ...tz, hour:'2-digit', minute:'2-digit' })}`; };
const pct = n => `${Number(n).toFixed(1)}%`;
const pts = n => Number(n).toFixed(1);
const has = v => typeof v === 'number' && Number.isFinite(v);
const disc = code => `<span class="disc" style="--tc:${(TEAM[code] || ['', '#78839A'])[1]}" aria-hidden="true">${esc(code || '')}</span>`;

// ---- store links follow the visitor's device: iPhone/iPad = App Store, Android = Play, desktop = both ----
const STORE = deviceStore(navigator.userAgent, navigator.platform, navigator.maxTouchPoints || 0);
document.documentElement.dataset.store = STORE;
document.querySelectorAll('[data-store]').forEach(a => { if (STORE !== 'desktop' && a.dataset.store !== STORE) a.remove(); });
const cta = $('cap-cta');
if (STORE === 'ios') { cta.href = IOS_URL; cta.dataset.app = 'fpl_ios'; }
else if (STORE === 'android') { cta.href = PLAY_URL; cta.dataset.app = 'fpl_android'; }
else cta.removeAttribute('data-ev');           // desktop: jumps to the app block, which shows both stores
if (STORE !== 'desktop') { cta.target = '_blank'; cta.rel = 'noopener'; }

let CFG = null, NEXT = null, PREV = null, FILES = [], LOADING = true;

// ---- cards ----
const meta = p => [p.pos, p.price != null ? '£' + Number(p.price).toFixed(1) + 'm' : '', (TEAM[p.team] || [p.team])[0]].filter(Boolean).map(esc).join(' · ');
function chip(ai) {
  const ph = phase(ai);
  return ph === 'graded' ? '<span class="oc-status k-gold">GRADED</span>' : ph === 'locked' ? '<span class="oc-status k-none">LOCKED</span>' : '<span class="oc-status k-live">PICKED</span>';
}
function bigNum(p) {
  return has(p.actual)
    ? `<div class="pc-n pc-n-gold"><span class="c-k">SCORED</span><b>${p.actual}</b><span class="c-s">predicted ${pts(p.predicted)}</span></div>`
    : `<div class="pc-n"><span class="c-k">PREDICTED</span><b>${pts(p.predicted)}</b><span class="c-s">FPL points</span></div>`;
}
const fixture = p => p.fixtures && p.fixtures.length ? `<p class="pc-fx"><span class="c-k">FIXTURE</span>${p.fixtures.map(esc).join(' · ')}</p>` : '';
const why = p => p.reason ? `<p class="pc-why">${esc(p.reason)}</p>` : '';
function captainCard(p, who, label, head = '') {
  return `<article class="pc pc-${who} pc-cap">
    <header class="pc-head"><span class="label">${label}</span>${head}</header>
    <div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${meta(p)}</span></div></div>
    ${has(p.predicted) || has(p.actual) ? `<div class="pc-nums">${bigNum(p)}${p.ownership != null ? `<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>${pct(p.ownership)}</b><span class="c-s">of managers</span></div>` : ''}</div>` : ''}
    ${fixture(p)}${why(p)}
    ${who === 'simon' && !has(p.predicted) && !has(p.actual) ? `<p class="pc-why">The Coach has no figure for this player this week. Graded on actual FPL points after the deadline.</p>` : ''}
  </article>`;
}
function difCard(p, i) {
  return `<article class="pc pc-ai pc-dif">
    <header class="pc-head"><span class="label">${i + 1} OF 3</span></header>
    <div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${meta(p)}</span></div></div>
    <div class="pc-nums">${bigNum(p)}<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>${pct(p.ownership)}</b><span class="c-s">of managers</span></div></div>
    ${fixture(p)}${why(p)}
  </article>`;
}
function stateCard(msg, retry) {
  return `<div class="pc pc-state" role="status"><img src="${BASE}img/fpl.png" alt="" width="40" height="40"><div><p class="pd-h">${msg}</p>
    ${retry ? `<button type="button" class="btn btn-ghost st-retry" data-retry>TRY AGAIN</button>` : `<p class="pd-s">Picks come straight from FPL Coach AI.</p>`}</div></div>`;
}
// Simon not in yet: one quiet line, never an empty card.
const simonLine = (what, gw) => `<img src="${BASE}img/simon_avatar.webp" alt="" width="28" height="28"><span>Simon's ${what} with the GW${gw} preview video. <a data-ev="video_click" href="${YT_VIDEOS}" target="_blank" rel="noopener">Watch on @BallandChain187</a></span>`;
const fromAi = (pick, ai) => ai && [...ai.captains, ...(ai.differentials || [])].find(p => samePlayer(p, pick));

// ---- sections ----
function renderScore() {
  const byGw = Object.fromEntries(FILES.map(f => [f.gw, f]));
  const t = runningScore(CFG.weeks, byGw, CFG.firstGw);
  // The head to head only shows once at least 1 gameweek is graded: no 0 / 0 / 0 board.
  $('vs-strip').hidden = t.graded < 1;
  if (t.graded < 1) return;
  const cell = (k, n, sub, cls = '') => `<div class="cell ${cls}"><span class="c-k">${k}</span><b class="c-n">${n}</b><span class="c-s">${sub}</span></div>`;
  $('vs-tally').innerHTML = cell('SIMON WINS', t.w, 'higher captain score', 'c-right')
    + cell('DRAWN', t.d, 'level points', 'c-real')
    + cell('COACH WINS', t.l, 'higher captain score', 'c-coach')
    + cell('GRADED', t.graded, `gameweeks since GW${t.startGw}`);
  $('vs-tally').setAttribute('aria-label', `Simon ${t.w}, drawn ${t.d}, the Coach ${t.l}`);
}

function renderNext() {
  const ai = NEXT, gw = ai.gw, ph = phase(ai);
  // Narrow phones read GW17 so the kicker stays on 1 line, like the GW16 kicker.
  $('kicker').innerHTML = `<span class="kk-l">GAMEWEEK </span><span class="kk-s">GW</span>${gw} · ${ph === 'graded' ? 'GRADED' : ph === 'locked' ? 'PICKS LOCKED' : 'DEADLINE ' + when(ai.deadline_utc).toUpperCase() + ' UK'}`;
  $('lede-gw').textContent = `Gameweek ${gw}`;
  $('cap-gw').textContent = `GW${gw}`;
  const slots = captainSlots(CFG, ai);
  if (slots.pair) {
    const p = { ...(fromAi(slots.simon, ai) || {}), ...slots.simon };
    const act = actualFor(slots.simon, ai); if (act != null) p.actual = act;
    $('cap').innerHTML = captainCard(p, 'simon', 'SIMON') + captainCard(slots.coach, 'ai', 'FPL COACH AI', chip(ai));
    $('cap').classList.add('is-pair');
    $('cap-simon').hidden = true;
  } else {
    $('cap').innerHTML = slots.coach ? captainCard(slots.coach, 'ai', 'FPL COACH AI', chip(ai)) : stateCard("The Coach's picks load shortly.", true);
    $('cap').classList.remove('is-pair');
    $('cap-simon').hidden = false;
    $('cap-simon').innerHTML = simonLine('captain lands', gw);
  }
  const difs = (ai.differentials || []).filter(isDifferential).slice(0, 3);
  $('dif').innerHTML = difs.length ? difs.map(difCard).join('') : stateCard('The Coach has no differentials under 10% this week.', false);
  const sw = simonWeek(CFG, gw);
  $('dif-simon').innerHTML = sw && sw.differentials && sw.differentials.length
    ? `<article class="pc pc-simon pc-list"><header class="pc-head"><span class="label">SIMON'S 3</span></header><ol class="pl-rows">${sw.differentials.map(x => { const p = fromAi(x, ai) || {}; return `<li class="pl-row">${disc(x.team)}<span class="pl-id"><b class="pl-nm">${esc(x.name)}</b><span class="pl-meta">${esc((TEAM[x.team] || [x.team])[0])}${p.pos ? ' · ' + esc(p.pos) : ''}</span></span></li>`; }).join('')}</ol></article>`
    : `<p class="pd-line">${simonLine('3 differentials land', gw)}</p>`;
  $('co-fine').textContent = `Premier League players only. The Coach's GW${gw} picks were updated ${when(ai.generated_at)} UK, before the ${when(ai.deadline_utc)} UK deadline. Predicted points and ownership come from FPL Coach AI and the official Fantasy Premier League data.`;
}

function renderLast() {
  const lw = lastWeek(PREV);
  $('lw-sec').hidden = !lw;
  if (!lw) return;
  $('lw-gw').textContent = `GW${lw.gw}`;
  const fig = p => has(p.actual) ? { k: 'SCORED', n: p.actual, s: `predicted ${pts(p.predicted)}` } : { k: 'PREDICTED', n: has(p.predicted) ? pts(p.predicted) : '?', s: 'FPL points' };
  const tile = (who, p, cls) => { const f = fig(p); return `<div class="lw-tile ${cls}"><span class="c-k">${who}</span>
    <span class="lw-pl">${disc(p.team)}<b class="pl-nm">${esc(p.name)}</b></span>
    <span class="lw-n"><span class="c-k">${f.k}</span><b>${f.n}</b><span class="c-s">${f.s}</span></span></div>`; };
  const c = lw.coach, cr = lw.crowd;
  let say;
  if (lw.graded && lw.verdict) {
    const m = Math.abs(lw.margin), word = m === 1 ? 'point' : 'points';
    say = lw.same ? `The Coach went with the most-owned captain, ${esc(c.name)}, who scored ${c.actual}.`
      : lw.verdict === 'ahead' ? `The Coach's captain beat the most-owned captain by ${m} ${word}.`
      : lw.verdict === 'behind' ? `The most-owned captain beat the Coach's captain by ${m} ${word}.`
      : `The Coach's captain and the most-owned captain finished level.`;
  } else {
    say = (lw.same ? `The Coach went with the most-owned captain, ${esc(c.name)}. ` : '') + 'Results land after the final game.';
  }
  const tone = lw.graded && lw.verdict ? ` lw-${lw.same ? 'level' : lw.verdict}` : '';
  const difRows = lw.difs.map(p => { const f = fig(p); return `<li class="pl-row${has(p.actual) ? ' has-act' : ''}">${disc(p.team)}
    <span class="pl-id"><b class="pl-nm">${esc(p.name)}</b><span class="pl-meta">${esc(p.pos)} · owned by ${pct(p.ownership)}</span></span>
    <span class="pl-pred"><span class="pk-k">${f.k}</span><b>${f.n}</b></span></li>`; }).join('');
  $('lw').innerHTML = `<article class="pc pc-lw${tone}">
    <header class="pc-head"><span class="label">CAPTAIN</span>${lw.graded ? '<span class="oc-status k-gold">GRADED</span>' : '<span class="oc-status k-none">RESULTS PENDING</span>'}</header>
    <div class="lw-vs">${tile("THE COACH'S CAPTAIN", c, 'lw-coach')}${cr ? tile('MOST-OWNED CAPTAIN', cr, 'lw-crowd') : ''}</div>
    <p class="lw-say">${say}</p>
    ${difRows ? `<div class="lw-difs"><header class="pc-head"><span class="label">DIFFERENTIALS</span>${lw.difTotal != null ? `<span class="oc-status k-gold">${lw.difTotal} POINTS IN TOTAL</span>` : ''}</header><ol class="pl-rows">${difRows}</ol></div>` : ''}
  </article>`;
}

function render() {
  if (!NEXT) {
    $('cap').innerHTML = LOADING ? stateCard("Loading the Coach's picks.", false) : stateCard("The Coach's picks load shortly.", true);
    $('dif').innerHTML = ''; $('cap-simon').hidden = true; $('dif-simon').innerHTML = ''; $('lw-sec').hidden = true;
    return;
  }
  renderNext(); renderLast(); renderScore();
}

// A missing gameweek comes back as the app's HTML page with a 200, so parse defensively.
const getFile = gw => fetch(AI_URL(gw), { cache: 'no-cache' }).then(r => (r.ok ? r.json() : null)).then(d => (isCoachFile(d) && d.gw === gw ? d : null)).catch(() => null);

async function load() {
  LOADING = true;
  FILES = (await Promise.all(probeGws(CFG.currentGw || 17).map(getFile))).filter(Boolean);
  ({ next: NEXT, prev: PREV } = pickWeeks(FILES));
  if (NEXT && !PREV && NEXT.gw > 1) { PREV = await getFile(NEXT.gw - 1); if (PREV) FILES.push(PREV); }
  LOADING = false;
  render();
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-retry]')) { LOADING = true; render(); load(); return; }
  const ev = e.target.closest('[data-ev]'); if (ev && window.gtag) window.gtag('event', ev.dataset.ev, { page: 'coach', gw: NEXT ? NEXT.gw : undefined, app: ev.dataset.app || undefined });
});

fetch(BASE + 'data/coach.json').then(r => r.json()).then(c => { CFG = c; })
  .catch(() => { CFG = { currentGw: 17, firstGw: 17, weeks: [] }; })
  .then(() => { render(); load(); });
