const $ = id => document.getElementById(id);
const CATS = { frame: "Composition", light: "Light", angle: "Angle and lens", motion: "Motion", night: "Night", color: "Color", story: "Story" };
const slug = t => t.name.toLowerCase().replace(/[^a-z]+/g, "-");
const ratio = t => CREDITS[t.photo][2] / CREDITS[t.photo][3];
const small = t => `photos/small/${t.photo}.jpg`;
const keys = s => s.replace(/`(.+?)`/g, "<kbd>$1</kbd>");

/* Saved on this phone only */
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem("photo-" + k)) ?? []; } catch { return []; } },
  set(k, v) { try { localStorage.setItem("photo-" + k, JSON.stringify(v)); } catch {} },
};
const tried = new Set(store.get("tried"));

/* Turn the short "draw" notes in data.js into lines. Everything is in percent, x and y. */
function drawing(t) {
  const h = 100 / ratio(t), y = v => v * h / 100;
  const line = d => `<path d="${d}" vector-effect="non-scaling-stroke"/>`;
  const body = t.draw.split(";").filter(Boolean).map(part => {
    const [kind, ...rest] = part.trim().split(" "), n = rest.map(Number);
    if (kind === "T") return [33.33, 66.67].map(p => line(`M${p} 0V${h}`) + line(`M0 ${y(p)}H100`)).join("");
    if (kind === "D") return `<circle cx="${n[0]}" cy="${y(n[1])}" r="1.8" fill="currentColor" stroke="none"/>`;
    if (kind === "R") return `<circle cx="${n[0]}" cy="${y(n[1])}" r="${n[2]}" vector-effect="non-scaling-stroke"/>`;
    if (kind === "A") {
      const [x1, , x2] = n, y1 = y(n[1]), y2 = y(n[3]), a = Math.atan2(y2 - y1, x2 - x1);
      const wing = s => `L${x2 - 4 * Math.cos(a + s)} ${y2 - 4 * Math.sin(a + s)}`;
      return line(`M${x1} ${y1}L${x2} ${y2}${wing(.55)}M${x2} ${y2}${wing(-.55)}`);
    }
    return `<g transform="scale(1 ${h / 100})">${line(rest.join(" "))}</g>`;
  }).join("");
  return [`0 0 100 ${h}`, body];
}
const overlay = t => { const [box, body] = drawing(t); return `<svg viewBox="${box}" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${body}</svg>`; };

/* Technique list */
let cat = "", shown = LIBRARY, current = null;
$("total").textContent = LIBRARY.length;
$("cats").innerHTML = [["", "All"], ...Object.entries(CATS), ["todo", "Not tried yet"]].map(([k, label]) =>
  `<button type="button" data-cat="${k}">${label}</button>`).join("");
$("grid").innerHTML = LIBRARY.map((t, i) => `
  <li class="card"><div class="pic"><img src="${small(t)}" alt="" loading="lazy">${overlay(t)}</div>
  <h2><button type="button" data-open="${i}">${t.name}</button></h2><p>${CATS[t.cat]}</p></li>`).join("");

function filter() {
  const words = $("search").value.toLowerCase().split(/\s+/).filter(Boolean);
  shown = LIBRARY.filter(t => {
    const text = [t.name, t.about, t.use, t.look, t.lens, t.mode, CATS[t.cat], ...t.steps].join(" ").toLowerCase();
    return (!cat || (cat === "todo" ? !tried.has(slug(t)) : t.cat === cat)) && words.every(w => text.includes(w));
  });
  [...$("grid").children].forEach((card, i) => {
    card.hidden = !shown.includes(LIBRARY[i]);
    card.classList.toggle("done", tried.has(slug(LIBRARY[i])));
  });
  document.querySelectorAll("[data-cat]").forEach(b => b.setAttribute("aria-pressed", b.dataset.cat === cat));
  $("count").textContent = shown.length === LIBRARY.length ? "" : `${shown.length} of ${LIBRARY.length} techniques`;
  $("empty").hidden = shown.length > 0;
  $("progress").textContent = tried.size ? `You've tried ${tried.size} so far.` : "";
}
$("tools").addEventListener("submit", e => { e.preventDefault(); $("search").blur(); });
$("search").addEventListener("input", filter);
$("reset").addEventListener("click", () => { cat = ""; $("search").value = ""; filter(); });
$("cats").addEventListener("click", e => {
  const b = e.target.closest("[data-cat]");
  if (!b) return;
  cat = b.dataset.cat;
  filter();
  if ($("tools").getBoundingClientRect().top <= 70) $("count").scrollIntoView({ block: "center" });
});
$("grid").addEventListener("click", e => { const b = e.target.closest("[data-open]"); if (b) open(LIBRARY[b.dataset.open]); });

/* One technique a day, picked from the ones not tried yet. Only ones with drawn lines, and no night or tripod shots. */
const now = new Date(), day = Math.floor((now - now.getTimezoneOffset() * 6e4) / 864e5);
const easy = LIBRARY.filter(t => t.draw && t.cat !== "night" && !t.mode.startsWith("Pro"));
const pool = easy.filter(t => !tried.has(slug(t)));
const daily = (pool.length ? pool : easy)[day % (pool.length || easy.length)];
$("today").querySelector(".pic").innerHTML = `<img src="photos/${daily.photo}.jpg" alt="">${overlay(daily)}`;
$("today").querySelector("strong").textContent = daily.name;
$("today-text").lastElementChild.textContent = daily.about;
$("today").addEventListener("click", () => open(daily));

/* Technique page */
function open(t) {
  current = t;
  const v = $("viewer"), [by, url] = CREDITS[t.photo], [box, body] = drawing(t);
  $("v-photo").style.setProperty("--r", ratio(t));
  $("v-img").src = small(t);   // shows at once, then the sharp one replaces it
  const big = new Image();
  big.onload = () => { if (current === t) $("v-img").src = big.src; };
  big.src = `photos/${t.photo}.jpg`;
  $("v-img").alt = t.look;
  $("v-draw").setAttribute("viewBox", box);
  $("v-draw").innerHTML = body;
  $("v-lines").hidden = !t.draw;
  $("v-name").textContent = t.name;
  $("v-about").textContent = t.about;
  $("v-gear").innerHTML = `<span>Mode <b>${t.mode}</b></span><span>Zoom <b>${t.lens}</b></span>`;
  $("v-steps").innerHTML = t.steps.map(s => `<li>${keys(s)}</li>`).join("");
  $("v-look").textContent = t.look;
  $("v-use").textContent = t.use;
  $("v-source").innerHTML = `Photo by <a target="_blank" rel="noopener"></a> on Unsplash`;
  $("v-source").firstElementChild.href = url;
  $("v-source").firstElementChild.textContent = by;
  showTried();
  if (!v.open) v.showModal();
  v.scrollTop = $("v-info").scrollTop = 0;
}
function showTried() {
  const on = tried.has(slug(current));
  $("v-tried").setAttribute("aria-pressed", on);
  $("v-tried").textContent = on ? "Tried it" : "Mark as tried";
}
function step(n) {
  const list = shown.includes(current) ? shown : LIBRARY;
  open(list[(list.indexOf(current) + n + list.length) % list.length]);
}
$("v-tried").addEventListener("click", () => {
  const k = slug(current);
  tried.has(k) ? tried.delete(k) : tried.add(k);
  store.set("tried", [...tried]);
  showTried();
});
$("v-lines").addEventListener("click", e => {
  const off = $("viewer").classList.toggle("off");
  e.currentTarget.setAttribute("aria-pressed", !off);
});
$("v-prev").addEventListener("click", () => step(-1));
$("v-next").addEventListener("click", () => step(1));
$("v-close").addEventListener("click", () => $("viewer").close());
$("viewer").addEventListener("click", e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$("viewer").addEventListener("keydown", e => { if (e.key === "ArrowLeft") step(-1); if (e.key === "ArrowRight") step(1); });
$("viewer").addEventListener("close", () => { current = null; filter(); });

/* My S25 FE */
const done = new Set(store.get("setup"));
$("settings").innerHTML = SETTINGS.map(([name, how], i) =>
  `<li><label><input type="checkbox" id="set-${i}" ${done.has(name) ? "checked" : ""}><b>${name}</b><span>${how}</span></label></li>`).join("");
$("settings").addEventListener("change", e => {
  const name = SETTINGS[e.target.id.slice(4)][0];
  e.target.checked ? done.add(name) : done.delete(name);
  store.set("setup", [...done]);
});
$("lenses").innerHTML = LENSES.map(([x, name, mp, use]) => `<div><strong>${x}</strong><b>${name}${mp && ", " + mp}</b><p>${use}</p></div>`).join("");
$("cheat").innerHTML = CHEAT.map(([what, mode, lens, tip]) => `<li><b>${what}</b><b>${mode}, ${lens}</b><span>${tip}</span></li>`).join("");

/* Tabs */
function route() {
  const id = ["shoot", "color", "phone"].find(v => "#" + v === location.hash) ?? "shoot";
  if ($("viewer").open) $("viewer").close();
  document.querySelectorAll(".view").forEach(v => v.hidden = v.id !== id);
  document.querySelectorAll("#tabs a").forEach(a => a.hash === "#" + id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  scrollTo(0, 0);
  dispatchEvent(new CustomEvent("view", { detail: id }));
}
addEventListener("hashchange", route);
filter();
route();
