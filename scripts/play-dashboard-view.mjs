import { createHash } from "node:crypto";

// Included directly in the offline report. All date arithmetic stays in UTC.
export function week(totals, end) {
  const days = [];
  let total = 0;
  let previous = 0;
  for (let offset = -13; offset <= 0; offset++) {
    const day = new Date(Date.parse(end) + offset * 86400000).toISOString().slice(0, 10);
    const plays = totals[day] ?? 0;
    if (offset < -6) previous += plays;
    else {
      days.push({ day, plays });
      total += plays;
    }
  }
  return { days, total, previous };
}

function dashboard() {
  const get = id => document.getElementById(id);
  const { at, allTime, totals, songs, covers } = JSON.parse(get("snapshot").textContent);
  const today = at.slice(0, 10);
  const dates = Object.keys(totals).sort();
  const first = dates[0] ?? today;
  const last = dates.at(-1) > today ? dates.at(-1) : today;
  const count = value => value.toLocaleString("en-US");
  const date = (day, format) => new Date(day).toLocaleString("en-US", { timeZone: "UTC", ...format });
  const short = day => date(day, { month: "short", day: "numeric" });
  const element = (tag, text) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const picker = get("picker");
  const search = get("search");
  const release = get("release");
  const sort = get("sort");
  const plot = get("plot");
  get("stamp").textContent = "Snapshot · " + date(at, { dateStyle: "medium", timeStyle: "short" }) + " UTC";
  get("all").textContent = count(allTime);
  get("today").textContent = count(totals[today] ?? 0);
  get("songs").textContent = count(songs.length);
  if (!allTime) {
    get("empty").hidden = false;
    return;
  }
  get("content").hidden = false;
  get("latest").textContent = "Latest play on " + date(dates.at(-1), { dateStyle: "medium" });
  get("latest").addEventListener("click", () => draw(dates.at(-1)));
  for (const title of [...new Set(songs.map(song => song.release))].sort()) {
    release.append(new Option(title, title));
  }

  function list() {
    const term = search.value.trim().toLowerCase();
    const filtered = songs.filter(song => (!release.value || song.release === release.value) &&
      (song.title + " " + song.release).toLowerCase().includes(term));
    const daily = song => song.days[picker.value] ?? 0;
    filtered.sort((a, b) => {
      const difference = sort.value === "daily" ? daily(b) - daily(a) : sort.value === "total" ? b.total - a.total : 0;
      return difference || a.title.localeCompare(b.title) || a.release.localeCompare(b.release);
    });
    get("selected").textContent = short(picker.value);
    get("status").textContent = filtered.length ? filtered.length + (filtered.length === 1 ? " song" : " songs") :
      "No matching songs. Try another title or release.";
    get("table").hidden = !filtered.length;
    const rows = filtered.map(song => {
      const row = element("tr");
      const name = element("th");
      name.scope = "row";
      const detail = element("div");
      if (song.cover) {
        const cover = element("img");
        cover.src = covers[song.cover];
        cover.alt = "";
        detail.append(cover);
      }
      const label = element("span", song.title);
      label.append(element("small", song.release));
      detail.append(label);
      name.append(detail);
      row.append(name, element("td", count(daily(song))), element("td", count(song.total)));
      return row;
    });
    get("rows").replaceChildren(...rows);
  }

  function select(day) {
    picker.value = day;
    for (const bar of plot.children) bar.setAttribute("aria-pressed", String(bar.value === day));
    list();
  }

  function draw(end) {
    const { days, total, previous } = week(totals, end);
    const peak = Math.max(1, ...days.map(item => item.plays));
    get("range").textContent = short(days[0].day) + " – " + short(end);
    get("comparison").textContent = count(total) + (total === 1 ? " play" : " plays") +
      " in seven days, " + count(previous) + " in the previous seven.";
    const bars = days.map(({ day, plays }) => {
      const bar = element("button");
      bar.type = "button";
      bar.value = day;
      bar.disabled = day < first;
      bar.setAttribute("aria-label", date(day, { dateStyle: "long" }) + ", " + count(plays) + (plays === 1 ? " play" : " plays"));
      const column = element("i");
      column.style.height = (100 * plays / peak) + "%";
      bar.append(element("strong", count(plays)), column, element("span", short(day)));
      bar.addEventListener("click", () => select(day));
      return bar;
    });
    plot.replaceChildren(...bars);
    select(end);
  }

  picker.min = first;
  picker.max = last;
  picker.addEventListener("change", () => {
    if (picker.value && picker.validity.valid) draw(picker.value);
    else picker.value = plot.querySelector('[aria-pressed="true"]').value;
  });
  get("reset").addEventListener("click", () => draw(today));
  search.addEventListener("input", list);
  release.addEventListener("change", list);
  sort.addEventListener("change", list);
  draw(today);
}

const css = `
:root {
  color-scheme: light dark;
  --paper:#e8f1ee; --ink:#092f36; --soft:#365c60; --line:#a8c1bf; --field:#f7fbf8;
  --pool:#0b3942; --wave:#92d5cc; --gold:#ffd497; --serif:Georgia,serif;
  font: 100%/1.45 "Segoe UI",Arial,sans-serif;
  font-variant-numeric: tabular-nums;
}
@media (prefers-color-scheme:dark) {
  :root { --paper:#0a2025; --ink:#edf7f3; --soft:#adccc9; --line:#406065; --field:#123036; --pool:#133c44 }
}
* { box-sizing:border-box }
[hidden] { display:none !important }
body { max-width:71rem; margin:auto; padding:0 clamp(1rem,4vw,3rem); color:var(--ink); background:var(--paper) }
header, .line, .tools, .date { display:flex; align-items:center; gap:.75rem; flex-wrap:wrap }
header, .line { justify-content:space-between }
header { padding-block:1.15rem; border-bottom:1px solid var(--line); color:var(--soft); font-size:.93rem }
header b { font:bold 1.75rem var(--serif); letter-spacing:-.07em; color:var(--ink) }
header svg { vertical-align:-.14em; margin-right:.3rem }
h1,h2,p { margin:0 }
h1 { font:normal clamp(2.2rem,5vw,3.5rem)/1.15 var(--serif); letter-spacing:-.045em }
h2 { font:normal 2rem/1.2 var(--serif); letter-spacing:-.03em }
.intro { margin-block:clamp(1.6rem,4vw,2.75rem) 1.25rem; align-items:baseline }
time, small, footer, #status { color:var(--soft); font-size:.91rem }
.summary { display:flex; gap:1.25rem; flex-wrap:wrap; align-items:baseline }
.summary span { display:grid; color:var(--soft); font-size:.94rem; gap:.18rem }
.summary strong { color:var(--ink); font:normal 2.35rem var(--serif); letter-spacing:-.03em }
.summary span:first-child { margin-right:auto }
.summary span:first-child strong { font-size:3.2rem }
.summary { padding-bottom:1.3rem }
.trend, #empty { background:var(--pool); color:#f5fbf6; border-radius:1rem; padding:clamp(1rem,3vw,2rem) }
.trend h2 { font-size:1.55rem }
.trend p, #empty p { margin-top:.4rem; font-size:.96rem; color:#c0dfdb }
button,input,select { font:inherit; color:inherit; cursor:pointer; min-height:2.75rem }
input, select, .date button { border:1px solid var(--line); background:var(--field); border-radius:.45rem; padding:.5rem .7rem; min-width:0 }
input[type=search] { cursor:text }
.date { color-scheme:dark; font-size:.95rem }
.date input, .date button { background:transparent; border-color:#80a8a8 }
.date button:hover,.date button:focus-visible { color:var(--gold); border-color:var(--gold) }
:focus-visible { outline:3px solid currentColor; outline-offset:3px }
#plot { display:grid; grid-template-columns:repeat(7,minmax(0,1fr)); gap:clamp(.1rem,1vw,.7rem); margin-top:1.45rem }
#plot button {
  display:grid; grid-template-rows:auto 7.5rem auto; align-items:end; justify-items:center;
  padding:.35rem 0; gap:.5rem; background:transparent; border:0; border-radius:.35rem; font-size:.93rem
}
#plot button:disabled { color:#a9c4c2; cursor:default }
#plot button:enabled:hover, #plot button:focus-visible { background:#ffffff14 }
#plot i { width:58%; max-width:3.5rem; min-height:2px; border-radius:.26rem .26rem 0 0; background:var(--wave) }
#plot button[aria-pressed=true] { color:var(--gold); text-decoration:underline; text-underline-offset:.18em }
#plot button[aria-pressed=true] i { background:var(--gold) }
#plot strong { font-weight:600; overflow-wrap:anywhere; max-width:100% }
#latest { background:none; padding:0; border:0; text-decoration:underline; text-underline-offset:.2rem; color:var(--soft) }
.library { margin-top:2rem; align-items:baseline }
.tools { margin:1.1rem 0; align-items:flex-end }
.tools label { flex:1; min-width:min(100%,12rem); display:grid; gap:.28rem; color:var(--soft); font-size:.92rem }
.tools label:first-child { flex:1.6 }
.tools select, .tools input { color:var(--ink); font-size:1rem; width:100% }
table { width:100%; border-collapse:collapse; text-align:right }
td, th { border-bottom:1px solid var(--line); padding:.7rem .4rem }
th:first-child { text-align:left; padding-left:0 }
thead th { color:var(--soft); font-size:.92rem; font-weight:500 }
tbody th { font-weight:600 }
tbody th div { display:flex; align-items:center; gap:.85rem; overflow-wrap:anywhere }
img { width:2.75rem; height:2.75rem; border-radius:.25rem }
small { display:block; font-weight:400 }
td:last-child { font-weight:650 }
tbody tr:hover { background:var(--field) }
footer { margin:2rem 0; line-height:1.7 }
code { font-size:.95rem; color:var(--ink) }
@media (max-width:37rem) {
  .summary { gap:.85rem }
  .summary strong, .summary span:first-child strong { font-size:1.9rem }
  #plot button { font-size:.78rem; grid-template-rows:auto 5.75rem auto }
  #plot span { max-width:2.2rem }
  .date { gap:.45rem }
  .date input,.date button { padding:.5rem }
  td,th { padding:.65rem .2rem }
  th div { font-size:.93rem }
  tbody th div { gap:.55rem }
  img { width:2.2rem; height:2.2rem }
}
`;

function hash(value) {
  return "'sha256-" + createHash("sha256").update(value).digest("base64") + "'";
}

export function renderDashboard(snapshot) {
  const code = `"use strict";\n${week}\n(${dashboard})();`.replaceAll("\r\n", "\n");
  const data = JSON.stringify(snapshot).replaceAll("<", "\\u003c");
  return `<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src ${hash(code)}; style-src ${hash(css)}; img-src data:; base-uri 'none'; form-action 'none'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>Play counts · PepMusic private preview</title>
<style>${css}</style>
</head>
<body>
<header><b>PepMusic</b>
<span><svg aria-hidden="true" width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7"><rect x="3" y="8" width="14" height="10" rx="2"/><path d="M6 8V6a4 4 0 1 1 8 0v2M10 12v2"/></svg>Private preview</span></header>
<main>
<div class="line intro"><h1>Play counts</h1><time id="stamp">Snapshot</time></div>
<noscript>Enable JavaScript to read this offline report.</noscript>
<div class="summary">
  <span>All-time plays<strong id="all"></strong></span>
  <span>Today (UTC)<strong id="today"></strong></span>
  <span>Songs played<strong id="songs"></strong></span>
</div>
<section hidden id="empty"><h2>No plays yet</h2><p>Play a song for at least five seconds in the local preview, then refresh this report.</p></section>
<div hidden id="content">
  <section class="trend" aria-label="Daily plays">
    <div class="line">
      <div aria-live="polite"><h2 id="range"></h2><p id="comparison"></p></div>
      <div class="date">
        <label for="picker">Day</label>
        <input type="date" id="picker" required>
        <button type="button" id="reset">Today</button>
      </div>
    </div>
    <div id="plot" role="group" aria-label="Daily plays by UTC date"></div>
    <p>Choose a day to see its plays by song.</p>
  </section>
  <button type="button" id="latest"></button>
  <div class="line library"><h2 id="tracks">Plays by song</h2><span id="status" role="status"></span></div>
  <div class="tools">
    <label>Search songs<input type="search" id="search" placeholder="Song or release" autocomplete="off" spellcheck="false"></label>
    <label>Release<select id="release"><option value="">All releases</option></select></label>
    <label>Sort by<select id="sort"><option value="total">Most plays overall</option><option value="daily">Most on selected day</option><option value="title">Song title A–Z</option></select></label>
  </div>
  <table id="table" aria-labelledby="tracks">
    <thead><tr><th scope="col">Song</th><th scope="col" id="selected"></th><th scope="col">All time</th></tr></thead>
    <tbody id="rows"></tbody>
  </table>
</div>
</main>
<footer>Counts include local preview plays after five seconds of playback. Days start at midnight UTC.<br>
Run <code>npm run plays:dashboard</code> and reload this file to refresh the snapshot.</footer>
<script type="application/json" id="snapshot">${data}</script>
<script>${code}</script>
</body>
</html>\n`;
}
