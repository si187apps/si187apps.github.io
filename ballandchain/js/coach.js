import { TEAM } from './core.js';
import { AI_URL, aiCaptain, topByPredicted, isDifferential, actualFor, runningScore, simonWeek, phase, samePlayer } from './coach-core.js';
const $ = id => document.getElementById(id);
const BASE = '/ballandchain/';
const tz = { timeZone: 'Europe/London' };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]));
const when = iso => { const d = new Date(iso); return `${d.toLocaleDateString('en-GB', { ...tz, weekday:'short', day:'numeric', month:'short' })} ${d.toLocaleTimeString('en-GB', { ...tz, hour:'2-digit', minute:'2-digit' })}`; };
const pct = n => `${Number(n).toFixed(1)}%`;
const pts = n => Number(n).toFixed(1);
const disc = code => `<span class="disc" style="--tc:${(TEAM[code] || ['', '#78839A'])[1]}" aria-hidden="true">${esc(code)}</span>`;

// Store links: the same tracked pair the main page uses. Per-section links follow the visitor's phone.
const IOS = 'https://apps.apple.com/app/apple-store/id6770571590?pt=113544812&ct=bcsite&mt=8';
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if (isApple) document.querySelectorAll('.app-link').forEach(a => { a.href = IOS; a.dataset.app = 'fpl_ios'; });

let CFG, AI, GW, LOADING = true;
const YT = 'https://www.youtube.com/@BallandChain187';

// ---- Simon's side ----
function pending(what, verb, extra = '') {
  const next = CFG.firstGw > GW ? CFG.firstGw : GW;
  return `<article class="pc pc-simon pc-pending">
    <header class="pc-head"><span class="label">SIMON</span><span class="oc-status k-none">PENDING</span></header>
    <div class="pd-body">
      <img class="pd-av" src="${BASE}img/simon_avatar.png" alt="" width="56" height="56">
      <div class="pd-txt"><p class="pd-h">Simon's ${what} ${verb} with the GW${next} preview video.</p>
      <p class="pd-s">${extra || 'It lands here before the deadline, side by side with the Coach, and gets graded on real FPL points.'}</p></div>
    </div>
    <a class="more" data-ev="video_click" href="${YT}" target="_blank" rel="noopener">Watch @BallandChain187<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></a>
  </article>`;
}
const fromAi = pick => AI && [...AI.captains, ...AI.differentials].find(p => samePlayer(p, pick));

// ---- the Coach's side ----
function status(p) {
  const ph = phase(AI);
  if (p && typeof p.actual === 'number') return `<span class="oc-status k-gold">SCORED ${p.actual}</span>`;
  if (ph === 'locked' || ph === 'graded') return `<span class="oc-status k-none">LOCKED</span>`;
  return `<span class="oc-status k-live">PICKED</span>`;
}
function playerCard(p, who, label) {
  const scored = typeof p.actual === 'number';
  const big = scored
    ? `<div class="pc-n pc-n-gold"><span class="c-k">SCORED</span><b>${p.actual}</b><span class="c-s">predicted ${pts(p.predicted)}</span></div>`
    : `<div class="pc-n"><span class="c-k">PREDICTED</span><b>${pts(p.predicted)}</b><span class="c-s">FPL points</span></div>`;
  return `<article class="pc pc-${who}">
    <header class="pc-head"><span class="label">${label}</span>${who === 'ai' ? status(p) : ''}</header>
    <div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${[p.pos, p.price != null ? '£' + Number(p.price).toFixed(1) + 'm' : '', (TEAM[p.team] || [p.team])[0]].filter(Boolean).map(esc).join(' · ')}</span></div></div>
    <div class="pc-nums">${big}${p.ownership != null ? `<div class="pc-n pc-n-sm"><span class="c-k">OWNED BY</span><b>${pct(p.ownership)}</b><span class="c-s">of managers</span></div>` : ''}</div>
    ${p.fixtures && p.fixtures.length ? `<p class="pc-fx"><span class="c-k">FIXTURE</span>${p.fixtures.map(esc).join(' · ')}</p>` : ''}
    ${p.reason ? `<p class="pc-why">${esc(p.reason)}</p>` : ''}
  </article>`;
}
function rowsHTML(list, { rank = false } = {}) {
  return `<ol class="pl-rows">${list.map((p, i) => `<li class="pl-row${typeof p.actual === 'number' ? ' has-act' : ''}">
    ${rank ? `<span class="pl-rk">${i + 1}</span>` : ''}
    ${disc(p.team)}
    <span class="pl-id"><b class="pl-nm">${esc(p.name)}</b><span class="pl-meta">${esc(p.pos)} · £${Number(p.price).toFixed(1)}m · ${(p.fixtures || []).map(esc).join(' · ')}</span></span>
    <span class="pl-own"><span class="pk-k">OWNED</span><b>${pct(p.ownership)}</b></span>
    <span class="pl-pred"><span class="pk-k">${typeof p.actual === 'number' ? 'SCORED' : 'PREDICTED'}</span><b>${typeof p.actual === 'number' ? p.actual : pts(p.predicted)}</b></span>
  </li>`).join('')}</ol>`;
}
function stateCard(msg, retry) {
  return `<div class="pc pc-state" role="status"><img src="${BASE}img/fpl.png" alt="" width="40" height="40"><div><p class="pd-h">${msg}</p>
    ${retry ? `<button type="button" class="btn btn-ghost st-retry" data-retry>TRY AGAIN</button>` : `<p class="pd-s">Picks come straight from FPL Coach AI.</p>`}</div></div>`;
}

function renderScore() {
  const aiByGw = AI ? { [AI.gw]: AI } : {};
  const t = runningScore(CFG.weeks, aiByGw, CFG.firstGw);
  const cell = (k, n, sub, cls = '') => `<div class="cell ${cls}"><span class="c-k">${k}</span><b class="c-n">${n}</b><span class="c-s">${sub}</span></div>`;
  $('vs-tally').innerHTML = cell('SIMON WINS', t.w, 'higher captain score', 'c-right')
    + cell('DRAWN', t.d, 'level points', 'c-real')
    + cell('COACH WINS', t.l, 'higher captain score', 'c-coach')
    + (t.graded ? cell('GRADED', t.graded, `gameweeks since GW${t.startGw}`) : cell('STARTS', `GW${t.startGw}`, 'first graded gameweek'));
  $('vs-tally').setAttribute('aria-label', `Simon ${t.w}, drawn ${t.d}, the Coach ${t.l}`);
}

function render() {
  const sw = simonWeek(CFG, GW);
  renderScore();
  if (!AI) {
    const s = LOADING ? stateCard("Loading the Coach's picks.", false) : stateCard("The Coach's picks load shortly.", true);
    $('cap-ai').innerHTML = s; $('dif-ai').innerHTML = s; $('top5').innerHTML = s;
  } else {
    const ph = phase(AI);
    $('kicker').textContent = `GAMEWEEK ${GW} · ${ph === 'graded' ? 'GRADED' : ph === 'locked' ? 'PICKS LOCKED' : 'DEADLINE ' + when(AI.deadline_utc).toUpperCase()}`;
    const cap = aiCaptain(AI);
    $('cap-ai').innerHTML = cap ? playerCard(cap, 'ai', 'FPL COACH AI') : stateCard("The Coach's picks load shortly.", true);
    const difs = (AI.differentials || []).filter(isDifferential).slice(0, 3);
    $('dif-ai').innerHTML = difs.length ? `<article class="pc pc-ai pc-list"><header class="pc-head"><span class="label">FPL COACH AI</span>${status(null)}</header>${rowsHTML(difs)}</article>` : stateCard("The Coach's picks load shortly.", true);
    $('top5').innerHTML = `<article class="pc pc-ai pc-list"><header class="pc-head"><span class="label">FPL COACH AI · TOP 5</span></header>${rowsHTML(topByPredicted(AI.captains, 5), { rank: true })}</article>`;
    $('co-fine').textContent = `Premier League players only. The Coach's GW${GW} picks were updated ${when(AI.generated_at)} UK, before the ${when(AI.deadline_utc)} deadline. Predicted points and ownership come from FPL Coach AI and the official Fantasy Premier League data.`;
  }
  // Simon's column: only ever what he said.
  if (sw && sw.captain) {
    const p = { ...(fromAi(sw.captain) || {}), ...sw.captain };
    const act = actualFor(sw.captain, AI); if (act != null) p.actual = act;
    $('cap-simon').innerHTML = p.predicted != null ? playerCard(p, 'simon', 'SIMON') : `<article class="pc pc-simon"><header class="pc-head"><span class="label">SIMON</span></header><div class="pc-pl">${disc(p.team)}<div class="pc-id"><h3 class="pc-name">${esc(p.name)}</h3><span class="pc-meta">${esc((TEAM[p.team] || [p.team])[0])}</span></div></div>${act != null ? `<div class="pc-nums"><div class="pc-n pc-n-gold"><span class="c-k">SCORED</span><b>${act}</b></div></div>` : ''}</article>`;
  } else $('cap-simon').innerHTML = pending('captain', 'drops');
  const simonList = (arr, title) => `<article class="pc pc-simon pc-list"><header class="pc-head"><span class="label">${title}</span></header><ol class="pl-rows">${arr.map(x => { const p = fromAi(x) || {}; return `<li class="pl-row">${disc(x.team)}<span class="pl-id"><b class="pl-nm">${esc(x.name)}</b><span class="pl-meta">${esc((TEAM[x.team] || [x.team])[0])}${p.pos ? ' · ' + esc(p.pos) : ''}</span></span></li>`; }).join('')}</ol></article>`;
  $('dif-simon').innerHTML = sw && sw.differentials && sw.differentials.length ? simonList(sw.differentials, 'SIMON') : pending('3 differentials', 'drop');
  $('top-simon').innerHTML = sw && sw.toScore && sw.toScore.length ? simonList(sw.toScore, "SIMON'S PLAYERS TO SCORE WELL") : `<p class="pd-note"><img src="${BASE}img/simon_avatar.png" alt="" width="28" height="28"><span>Simon's names join this list when he gives them in the GW${CFG.firstGw > GW ? CFG.firstGw : GW} preview video.</span></p>`;
}

async function load() {
  LOADING = true;
  try {
    const r = await fetch(AI_URL(GW), { cache: 'no-cache' });
    if (!r.ok) throw new Error(r.status);
    const d = await r.json();
    AI = d && Array.isArray(d.captains) ? d : null;
  } catch { AI = null; }
  LOADING = false;
  render();
}

document.addEventListener('click', e => {
  if (e.target.closest('[data-retry]')) { LOADING = true; render(); load(); return; }
  const ev = e.target.closest('[data-ev]'); if (ev && window.gtag) window.gtag('event', ev.dataset.ev, { page: 'coach', gw: GW, app: ev.dataset.app || undefined });
});

fetch(BASE + 'data/coach.json').then(r => r.json()).then(c => { CFG = c; GW = c.currentGw; $('kicker').textContent = `GAMEWEEK ${GW}`; render(); load(); })
  .catch(() => { CFG = { currentGw: 16, firstGw: 17, weeks: [] }; GW = 16; render(); load(); });
