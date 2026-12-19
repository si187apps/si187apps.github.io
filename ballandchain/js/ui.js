import { isLocked, encodeSlip, decodeSlip, scoreSummary, callsAsPicks } from "./core.js";

const STORE = "bc-slip-gw16";
const $ = (id) => document.getElementById(id);

function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === false || v == null) continue;
    if (k === "class") el.className = v;
    else if (k === "text") el.textContent = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
}

function track(name, extra) {
  if (typeof window.gtag === "function") window.gtag("event", name, { gw: 16, ...extra });
}

const ukTime = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false });
const fmt = (iso) => ukTime.format(new Date(iso)).replace(",", "");

function resultWord(f) {
  return f.result === "H" ? `${f.home} win` : f.result === "A" ? `${f.away} win` : "Draw";
}

function loadOwn() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORE) || "[]");
    return Array.isArray(raw) ? raw : [];
  } catch (e) {
    return [];
  }
}

async function main() {
  let data;
  try {
    const res = await fetch("/ballandchain/data/gw16.json", { cache: "no-cache" });
    data = await res.json();
  } catch (e) {
    $("fixture-list").replaceChildren(h("p", { class: "muted", text: "We could not load our calls. Please refresh the page." }));
    return;
  }
  const fixtures = data.fixtures;
  const byId = new Map(fixtures.map((f) => [f.id, f]));
  const now = () => Date.now();

  // Slip state: id -> pick
  let shared = null;
  if (location.hash.startsWith("#s=")) shared = decodeSlip(location.hash.slice(3), fixtures);
  let ownPicks = new Map(loadOwn().filter((p) => p && byId.has(p.id)).map((p) => [p.id, p]));
  let built = false;

  const viewing = () => (shared ? new Map(shared.map((p) => [p.id, p])) : ownPicks);

  function saveOwn() {
    try { localStorage.setItem(STORE, JSON.stringify([...ownPicks.values()])); } catch (e) { /* storage unavailable */ }
  }

  function setPick(id, pick) {
    if (pick) ownPicks.set(id, pick); else ownPicks.delete(id);
    saveOwn();
    if (!built && pick) { built = true; track("slip_built"); }
    renderSlipBar();
  }

  // Header deadline
  const dl = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(data.deadline));
  $("deadline").textContent = `${dl} UK time on Saturday 19 December`;

  // Hero video link
  $("hero-video").href = `https://youtu.be/${data.video.id}`;

  // Treble
  const tb = $("treble-body");
  const trebleFx = data.treble.map((id) => byId.get(id)).filter(Boolean);
  if (trebleFx.length) {
    tb.replaceChildren(...trebleFx.map((f, i) => h("div", { class: "t-card" },
      h("div", { class: "t-num", text: `BANKER ${i + 1}` }),
      h("div", { class: "t-pick", text: f.call ? `${f.home} win` : resultWord(f) }),
      h("div", { class: "t-sub", text: `${f.home} v ${f.away}, ${fmt(f.kickoff)}` }))));
    $("treble").hidden = false;
  }

  // Fixture cards
  function renderFixtures() {
    $("fixture-list").replaceChildren(...fixtures.map((f) => {
      const locked = isLocked(f, now());
      const links = [h("a", { href: `https://youtu.be/${data.video.id}`, target: "_blank", rel: "noopener", "data-ev": "video_click", "data-fx": f.id, text: "Watch why" })];
      if (f.short && (!f.shortFrom || now() >= Date.parse(f.shortFrom))) {
        links.push(h("a", { href: `https://youtube.com/shorts/${f.short}`, target: "_blank", rel: "noopener", "data-ev": "video_click", "data-fx": f.id, text: "Watch the Short" }));
      }
      return h("article", { class: "fixture" + (locked ? " is-locked" : ""), id: `fx-${f.id}` },
        h("div", { class: "fx-top" },
          h("span", { class: "kick", text: fmt(f.kickoff) }),
          f.final ? h("span", { class: "pill pill-green", text: `Final ${f.final.h}-${f.final.a}` })
            : locked ? h("span", { class: "pill pill-red", text: "Kicked off" }) : null),
        h("h3", { class: "teams" }, f.home, h("span", { text: "v" }), f.away),
        h("div", { class: "call" },
          h("span", { class: "call-label", text: "Our call" }),
          f.call ? h("span", { class: "call-score", text: `${f.call.h}-${f.call.a}` }) : h("span", { class: "call-score", text: resultWord(f) }),
          f.alt ? h("span", { class: "call-alt", text: `or ${f.alt.h}-${f.alt.a}` }) : null),
        f.tips.length ? h("ul", { class: "tips" }, f.tips.map((t) => h("li", { text: t }))) : null,
        h("div", { class: "fx-links" }, links));
    }));
  }

  // Slip rows
  function renderSlip() {
    const picks = viewing();
    const readonly = !!shared;
    $("slip-list").replaceChildren(...fixtures.map((f) => {
      const locked = isLocked(f, now());
      const disabled = locked || readonly;
      const pick = picks.get(f.id);
      const label = `${f.home} v ${f.away}`;
      const row = h("div", { class: "slip-row" + (locked ? " is-locked" : ""), "data-fx": f.id });
      row.append(h("div", { class: "slip-name" }, h("span", { text: label }), locked ? h("span", { class: "pill pill-red", text: "Kicked off" }) : null));
      const ctl = h("div", { class: "slip-ctl" });
      if (f.call) {
        const backed = !!pick && pick.h === f.call.h && pick.a === f.call.a;
        ctl.append(h("button", { type: "button", class: "toggle", "aria-pressed": String(backed), disabled: disabled, "aria-label": `Back our call for ${label}, ${f.call.h}-${f.call.a}`,
          onclick: () => { setPick(f.id, backed ? null : { id: f.id, h: f.call.h, a: f.call.a }); renderSlip(); }, text: backed ? `Backed ${f.call.h}-${f.call.a}` : `Back our call ${f.call.h}-${f.call.a}` }));
        const mk = (side) => h("input", { class: "score-in", type: "number", inputmode: "numeric", min: "0", max: "20", disabled: disabled,
          "aria-label": `${side === "h" ? f.home : f.away} goals, ${label}`, value: pick && pick.result == null ? String(pick[side]) : "" });
        const ih = mk("h"), ia = mk("a");
        const upd = () => {
          const hv = ih.value, av = ia.value;
          if (hv === "" && av === "") { setPick(f.id, null); renderSlipToggles(); return; }
          if (hv === "" || av === "") return;
          const hn = Math.max(0, Math.min(20, Math.floor(+hv))), an = Math.max(0, Math.min(20, Math.floor(+av)));
          if (Number.isNaN(hn) || Number.isNaN(an)) return;
          setPick(f.id, { id: f.id, h: hn, a: an });
          renderSlipToggles();
        };
        ih.addEventListener("change", upd); ia.addEventListener("change", upd);
        ctl.append(h("span", { class: "score-pair" }, ih, "-", ia));
      } else {
        const callWord = resultWord(f);
        const group = h("div", { class: "res-group", role: "group", "aria-label": `Result pick for ${label}` });
        const opts = [["H", `${f.home} win`], ["D", "Draw"], ["A", `${f.away} win`]];
        for (const [r, word] of opts) {
          const on = !!pick && pick.result === r;
          group.append(h("button", { type: "button", class: "toggle", "aria-pressed": String(on), disabled: disabled,
            onclick: () => { setPick(f.id, on ? null : { id: f.id, result: r }); renderSlip(); },
            text: r === f.result && !on ? `${word} (our call)` : word }));
        }
        ctl.append(group);
      }
      row.append(ctl);
      return row;
    }));
    renderSlipBar();
  }
  // Re-sync the toggle buttons after typing scores (cheap: re-render only if no input is focused)
  function renderSlipToggles() {
    for (const f of fixtures) {
      if (!f.call) continue;
      const row = document.querySelector(`.slip-row[data-fx="${f.id}"]`);
      const btn = row && row.querySelector(".toggle");
      if (!btn) continue;
      const p = ownPicks.get(f.id);
      const backed = !!p && p.h === f.call.h && p.a === f.call.a;
      btn.setAttribute("aria-pressed", String(backed));
      btn.textContent = backed ? `Backed ${f.call.h}-${f.call.a}` : `Back our call ${f.call.h}-${f.call.a}`;
    }
  }

  function renderSlipBar() {
    const n = viewing().size;
    const txt = shared ? `Shared slip: ${n} of ${fixtures.length} picks` : `Your slip: ${n} of ${fixtures.length} picks`;
    $("slip-bar-text").textContent = txt;
    $("slip-bar").hidden = n === 0 && !shared;
  }

  function renderShared() {
    const box = $("shared-banner");
    if (!shared) { box.hidden = true; box.replaceChildren(); return; }
    box.replaceChildren(h("div", { class: "banner", role: "status" },
      h("span", {}, h("strong", { text: "Shared slip. " }), "You are looking at someone else's picks."),
      h("button", { type: "button", class: "btn btn-gold btn-sm", text: "Make my own", onclick: () => {
        shared = null;
        history.replaceState(null, "", location.pathname + location.search);
        renderAll();
        $("slip").scrollIntoView();
      } })));
    box.hidden = false;
  }

  async function share() {
    const picks = [...viewing().values()];
    const msg = $("share-msg");
    if (!picks.length) { msg.textContent = "Add at least 1 pick first."; return; }
    const url = `${location.origin}${location.pathname}#s=${encodeSlip(picks)}`;
    const text = "Here is my GW16 slip from Ball and Chain.";
    try {
      if (navigator.share) {
        await navigator.share({ title: "My GW16 slip", text, url });
        msg.textContent = "Shared.";
      } else {
        await navigator.clipboard.writeText(url);
        msg.textContent = "Link copied";
      }
      track("slip_shared");
    } catch (e) {
      if (e && e.name === "AbortError") return;
      msg.textContent = url;
    }
  }
  $("share-btn").addEventListener("click", share);
  $("share-btn-bar").addEventListener("click", share);

  // Squad: only when an image exists
  if (data.squad && data.squad.img) {
    $("squad-img").src = data.squad.img;
    $("squad").hidden = false;
  }

  // Scorecard
  function renderScore() {
    const s = scoreSummary(fixtures, callsAsPicks(fixtures));
    const body = $("score-body");
    if (!s.played) {
      body.replaceChildren(h("p", { class: "score-big", text: "GW16 scores go up on Monday." }), h("p", { class: "muted", text: "Our record starts here." }));
    } else {
      body.replaceChildren(
        h("p", { class: "score-big", text: `${s.played} of ${s.total} played` }),
        h("div", { class: "score-stats" },
          h("span", { class: "pill pill-green", text: `${s.correctResults} right results` }),
          h("span", { class: "pill pill-gold", text: `${s.exactScores} exact scores` }),
          h("span", { class: "pill", text: `${s.points} points` })));
    }
  }

  function renderAll() {
    renderShared(); renderFixtures(); renderSlip(); renderScore();
  }
  renderAll();

  // Refresh lock state every 30s
  setInterval(() => { if (!document.activeElement || document.activeElement.tagName !== "INPUT") { renderFixtures(); renderSlip(); } }, 30000);

  // Analytics via delegation
  document.addEventListener("click", (e) => {
    const a = e.target.closest("[data-ev]");
    if (!a) return;
    track(a.dataset.ev, a.dataset.app ? { app: a.dataset.app } : a.dataset.fx ? { fixture: a.dataset.fx } : undefined);
  });

  window.addEventListener("hashchange", () => {
    shared = location.hash.startsWith("#s=") ? decodeSlip(location.hash.slice(3), fixtures) : null;
    renderAll();
  });
}

$("cookie-prefs").addEventListener("click", (e) => { e.preventDefault(); if (window.si187CookiePrefs) window.si187CookiePrefs(); });
main();
