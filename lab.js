/* Color lab: edits the photo on the phone's own graphics chip. Nothing is uploaded. */
{
const SHADER = `
precision highp float;
varying vec2 uv; uniform sampler2D img; uniform vec2 px; uniform float split;
uniform float light, brightness, exposure, contrast, highlights, shadows, saturation, tint, temperature, sharpness, definition;
uniform vec3 mixer[8];
float lum(vec3 c) { return dot(c, vec3(.2126, .7152, .0722)); }
vec3 blur(float r) {
  vec3 s = vec3(0.);
  for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, d = sqrt((float(i) + .5) / 12.) * r; s += texture2D(img, uv + vec2(cos(a), sin(a)) * d * px).rgb; }
  return s / 12.;
}
vec3 toHsl(vec3 c) {
  float hi = max(c.r, max(c.g, c.b)), lo = min(c.r, min(c.g, c.b)), d = hi - lo, l = (hi + lo) * .5, h = 0., s = 0.;
  if (d > .0001) {
    s = d / (1. - abs(2. * l - 1.) + .0001);
    h = hi == c.r ? mod((c.g - c.b) / d, 6.) : hi == c.g ? (c.b - c.r) / d + 2. : (c.r - c.g) / d + 4.;
  }
  return vec3(h * 60., clamp(s, 0., 1.), l);
}
vec3 toRgb(vec3 c) {
  vec3 k = clamp(abs(mod(c.x / 60. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.);
  return c.z + c.y * (k - .5) * (1. - abs(2. * c.z - 1.));
}
float center(int i) { return i == 0 ? 0. : i == 1 ? 30. : i == 2 ? 55. : i == 3 ? 115. : i == 4 ? 180. : i == 5 ? 220. : i == 6 ? 270. : 315.; }
float near(float h, int i) {
  float d = abs(mod(h - center(i) + 180., 360.) - 180.);
  float w = i < 3 ? 28. : i == 3 ? 60. : 45.;
  return 1. - smoothstep(w * .35, w, d);
}
void main() {
  vec3 c = texture2D(img, uv).rgb;
  if (uv.x < split) { gl_FragColor = vec4(c, 1.); return; }
  if (sharpness != 0.) c += (c - blur(1.6)) * (sharpness > 0. ? sharpness * 1.8 : sharpness * .9);
  if (definition != 0.) { float l = lum(c), d = l - lum(blur(28.)); c += d * definition * .9 * smoothstep(0., .25, l) * (1. - smoothstep(.8, 1., l)); }
  c = clamp(c, 0., 1.);
  c = pow(pow(c, vec3(2.2)) * exp2(exposure * 1.5), vec3(1. / 2.2));
  c *= vec3(1. + .22 * temperature + .09 * tint, 1. + .03 * temperature - .11 * tint, 1. - .26 * temperature + .09 * tint);
  c = clamp(c, 0., 1.);
  c = pow(c, vec3(exp2(-brightness * .8)));
  float l = lum(c);
  float target = l + light * (light > 0. ? .32 * (1. - l) * (1. - l) * smoothstep(0., .2, l) - .1 * l * l * l : .28 * l);
  target += highlights * .28 * smoothstep(.45, .95, l) * (highlights > 0. ? 1. - l * .6 : 1.);
  target += shadows * .3 * (1. - smoothstep(.05, .6, l)) * (shadows > 0. ? .25 + l * 1.6 : l * 1.8);
  c *= clamp(target, 0., 1.) / max(l, .004);
  c = contrast > 0. ? mix(c, smoothstep(0., 1., clamp(c, 0., 1.)), contrast * 1.1) : mix(c, vec3(.48), -contrast * .45);
  c = mix(vec3(lum(c)), c, saturation > 0. ? 1. + saturation * .9 : 1. + saturation);
  c = clamp(c, 0., 1.);
  vec3 h = toHsl(c), add = vec3(0.); float total = 0.;
  for (int i = 0; i < 8; i++) { float w = near(h.x, i); add += mixer[i] * w; total += w; }
  if (total > 0.) {
    add /= max(total, 1.);
    float colored = smoothstep(.04, .2, h.y);
    h.x = mod(h.x + add.x * 40. * colored + 360., 360.);
    h.y = clamp(h.y * (1. + add.y), 0., 1.);
    h.z = clamp(h.z * (1. + add.z * .5 * colored), 0., 1.);
    c = toRgb(h);
  }
  gl_FragColor = vec4(clamp(c, 0., 1.), 1.);
}`;
const VERT = `attribute vec2 p; varying vec2 uv; void main() { uv = vec2(p.x + 1., 1. - p.y) * .5; gl_Position = vec4(p, 0., 1.); }`;
const COLORS = Object.keys(MIX.colors);

function engine(canvas) {
  const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true });
  if (!gl) return null;
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, SHADER]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog); gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, "p"); gl.linkProgram(prog); gl.useProgram(prog);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  const u = n => gl.getUniformLocation(prog, n);
  return {
    load(bitmap, max) {
      const s = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
      const c = document.createElement("canvas");
      c.width = canvas.width = Math.round(bitmap.width * s);
      c.height = canvas.height = Math.round(bitmap.height * s);
      c.getContext("2d").drawImage(bitmap, 0, 0, c.width, c.height);
      gl.viewport(0, 0, c.width, c.height);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, c);
      // Keep blur sizes the same on small and large pictures.
      const k = Math.max(c.width, c.height) / 1200;
      gl.uniform2f(u("px"), k / c.width, k / c.height);
    },
    draw(set, mix, split = 0) {
      for (const t of TOOLS) gl.uniform1f(u(t.id), (set[t.id] ?? 0) / 100);
      gl.uniform3fv(u("mixer"), COLORS.flatMap(c => (mix[c] ?? [0, 0, 0]).map(v => v / 100)));
      gl.uniform1f(u("split"), split);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
const getPhoto = async (id, dir = "photos/") => createImageBitmap(await (await fetch(`${dir}${id}.jpg`)).blob());

/* State */
let set = {}, mix = {}, tool = "light", color = "orange", sample = "1011", main = null, started = false, loading = 0;
const signed = v => v > 0 ? "+" + v : String(v);
const SAMPLES = ["1011", "823", "292", "57", "839", "391"];

function paint() {
  main?.draw(set, mix);
  document.querySelectorAll("#tool-row button").forEach(b => {
    const id = b.dataset.tool;
    b.setAttribute("aria-pressed", id === tool);
    b.classList.toggle("used", id === "mix" ? COLORS.some(c => mix[c]?.some(Boolean)) : !!set[id]);
  });
}
const slider = (id, label, v) => `<div class="slider"><label for="${id}">${label}</label><output for="${id}">${signed(v)}</output><input type="range" id="${id}" min="-100" max="100" value="${v}"></div>`;

function showTool() {
  const row = $("tool-row"), btn = row.querySelector(`[data-tool=${tool}]`);
  row.scrollLeft = btn.offsetLeft - row.offsetLeft - 16;
  if (tool === "mix") {
    $("sliders").innerHTML = `<div id="swatches" role="group" aria-label="Color to change">${COLORS.map(c =>
      `<button type="button" data-color="${c}" style="--c:${MIX.colors[c]}" aria-label="${c}" aria-pressed="${c === color}"></button>`).join("")}</div>` +
      MIX.parts.map(([name], i) => slider("mix-" + i, name, mix[color]?.[i] ?? 0)).join("");
    $("lesson").innerHTML = `<h3>Color mix</h3><p>${MIX.what}</p><dl>${MIX.parts.map(([n, d]) => `<div><dt>${n}</dt><dd>${d}</dd></div>`).join("")}</dl>`;
  } else {
    const t = TOOLS.find(x => x.id === tool);
    $("sliders").innerHTML = slider("one", t.name, set[tool] ?? 0);
    $("lesson").innerHTML = `<p>${t.what}</p><dl><div><dt>Slide right</dt><dd>${t.up}</dd></div><div><dt>Slide left</dt><dd>${t.down}</dd></div><div><dt>When to use it</dt><dd>${t.when}</dd></div><div><dt>Be careful</dt><dd>${t.careful}</dd></div></dl>`;
  }
  paint();
}

$("tool-row").innerHTML = [...TOOLS.map(t => [t.id, t.name]), ["mix", "Color mix"]].map(([id, n]) => `<button type="button" data-tool="${id}">${n}</button>`).join("");
$("tool-row").addEventListener("click", e => { const b = e.target.closest("button"); if (b) { tool = b.dataset.tool; showTool(); } });
$("sliders").addEventListener("input", e => {
  const v = +e.target.value;
  if (tool === "mix") { const m = [...(mix[color] ?? [0, 0, 0])]; m[e.target.id.slice(4)] = v; mix = { ...mix, [color]: m }; }
  else set = { ...set, [tool]: v };
  e.target.previousElementSibling.textContent = signed(v);
  paint();
});
$("sliders").addEventListener("click", e => { const b = e.target.closest("[data-color]"); if (b) { color = b.dataset.color; showTool(); } });
$("lab-reset").addEventListener("click", () => { set = {}; mix = {}; showTool(); });

/* Hold to see the original */
const original = on => main?.draw(on ? {} : set, on ? {} : mix);
$("compare").addEventListener("pointerdown", e => { e.currentTarget.setPointerCapture(e.pointerId); original(true); });
for (const ev of ["pointerup", "pointercancel", "blur", "keyup"]) $("compare").addEventListener(ev, () => original(false));
$("compare").addEventListener("keydown", e => { if (e.key === " " || e.key === "Enter") original(true); });
$("compare").addEventListener("contextmenu", e => e.preventDefault());

/* Photos */
async function use(get, id) {
  const mine = ++loading;
  try {
    const bmp = await get();
    if (mine !== loading) return;
    sample = id;
    main.load(bmp, 1200);
    $("stage-msg").textContent = "";
  } catch {
    if (mine === loading) $("stage-msg").textContent = id ? "This photo couldn't load. Check your connection, or tap Use my photo." : "That file couldn't be opened. Try a JPG photo.";
    return;
  }
  document.querySelectorAll("#samples button").forEach(b => b.setAttribute("aria-pressed", b.dataset.id === sample));
  paint();
}
$("samples").innerHTML = SAMPLES.map(id => `<button type="button" data-id="${id}" aria-label="Sample photo"><img src="photos/small/${id}.jpg" alt="" loading="lazy"></button>`).join("");
$("samples").addEventListener("click", e => { const b = e.target.closest("button"); if (b) use(() => getPhoto(b.dataset.id), b.dataset.id); });
$("file").addEventListener("change", e => {
  const f = e.target.files[0];
  if (f) use(() => createImageBitmap(f, { imageOrientation: "from-image" }), "");
  e.target.value = "";
});

/* Looks */
const label = id => TOOLS.find(t => t.id === id).name;
$("looks").innerHTML = LOOKS.map((l, i) => `<article class="look">
  <button type="button" class="pair" data-look="${i}" aria-label="Try ${l.name}"><canvas></canvas><span>Before</span><span>After</span></button>
  <h3>${l.name}</h3><p>${l.use} ${l.why}</p>
  <div class="recipe">${Object.entries(l.set).map(([k, v]) => `<span>${label(k)} <b>${signed(v)}</b></span>`).join("")}</div>
  ${l.mix ? `<div class="recipe">${Object.entries(l.mix).map(([c, m]) => `<span>Color mix, ${c}: ${m.map((v, j) => v ? `${MIX.parts[j][0].toLowerCase()} <b>${signed(v)}</b>` : "").filter(Boolean).join(", ")}</span>`).join("")}</div>` : ""}
  <button type="button" data-look="${i}">Try this look</button></article>`).join("");
$("looks").addEventListener("click", e => {
  const b = e.target.closest("[data-look]");
  if (!b) return;
  const l = LOOKS[b.dataset.look];
  set = { ...l.set }; mix = structuredClone(l.mix ?? {});
  tool = Object.keys(set)[0];
  showTool();
  if (sample) use(() => getPhoto(l.photo), l.photo);   // keep the person's own photo if they loaded one
  $("lab").scrollIntoView();
});

async function start() {
  if (started) return;
  started = true;
  try { main = engine($("canvas")); } catch (err) { console.error(err); }
  if (!main) { $("stage-msg").textContent = "This browser can't show live color edits. Open the page in Chrome."; return; }
  showTool();
  use(() => getPhoto(sample), sample);
  // One hidden engine draws every look, so the phone keeps only two graphics contexts.
  const work = document.createElement("canvas"), e = engine(work);
  const cards = document.querySelectorAll(".look canvas");
  for (const [i, l] of LOOKS.entries()) {
    try {
      e.load(await getPhoto(l.photo, "photos/small/"), 640);
      e.draw(l.set, l.mix ?? {}, .5);
      cards[i].width = work.width; cards[i].height = work.height;
      cards[i].getContext("2d").drawImage(work, 0, 0);
    } catch { /* the recipe text is still there */ }
  }
}
showTool();
addEventListener("view", e => { if (e.detail === "color") start(); });
if (!$("color").hidden) start();
}
