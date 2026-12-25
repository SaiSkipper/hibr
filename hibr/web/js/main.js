// The page: screens, buttons, settings, and the loop that joins camera, pen, ink and picture.

import { Demo } from "./demo.js";
import { Feed } from "./feed.js";
import { COLORS, drawGuide, spots } from "./guide.js";
import { Ink, PENS, SIZES } from "./ink.js";
import { Pen } from "./pen.js";
import { Recorder, save } from "./recorder.js";
import { Stage } from "./stage.js";
import { TEXT } from "./text.js";
import { Vision } from "./vision.js";
import { write } from "./word.js";

const $ = (id) => document.getElementById(id);
const now = () => performance.now() / 1000;

// ---------- settings that last ----------
const defaults = { language: "ar", pen: "neon", size: "medium", color: "saffron", wiping: true, mirror: true, output: true, camera: "" };
const settings = { ...defaults };
try {
  Object.assign(settings, JSON.parse(localStorage.getItem("hibr") ?? "{}"));
} catch {
  // unreadable or refused: the defaults do
}
if (!TEXT[settings.language]) settings.language = defaults.language;
if (!PENS.includes(settings.pen)) settings.pen = defaults.pen;
if (!Object.hasOwn(SIZES, settings.size)) settings.size = defaults.size;
if (!Object.hasOwn(COLORS, settings.color)) settings.color = defaults.color;
const keep = () => {
  try {
    localStorage.setItem("hibr", JSON.stringify(settings));
  } catch {
    // Private windows may refuse; the settings then last until the window closes.
  }
};
let words = TEXT[settings.language];

// ---------- the parts ----------
let stage;
try {
  stage = new Stage($("stage"));
} catch (e) {
  console.error(e);
}
const ink = new Ink();
const pen = new Pen();
const feed = stage && new Feed(stage.gl);
const recorder = stage && new Recorder($("stage"));
const vision = new Vision();
const modelsReady = vision.load().then(() => null, (e) => (console.error(e), e));

let source = null; // where the picture comes from: {kind: "camera" | "demo", stop()}
let problem = null;
let dots = [];
const style = () => ({ pen: settings.pen, color: COLORS[settings.color], size: SIZES[settings.size] });

// ---------- the first page: a sheet to try the pen on ----------
const paper = new Ink();
let stopWriting = () => {};
function layPaper(still = false) {
  if (source) return;
  stopWriting();
  const k = Math.min(window.devicePixelRatio || 1, 2);
  paper.fit(Math.max(2, Math.round(innerWidth * k)), Math.max(2, Math.round(innerHeight * k)));
  paper.reset();
  const box = $("word").getBoundingClientRect();
  const size = Math.min(box.height * 1.02, box.width / 2.35) / innerHeight;
  stopWriting = write(paper, (box.left + box.width / 2) / innerHeight, (box.top + box.height * 0.5) / innerHeight, size, "#17123f", { still: still || matchMedia("(prefers-reduced-motion: reduce)").matches });
}

// ---------- words ----------
function speak() {
  words = TEXT[settings.language];
  document.documentElement.lang = settings.language;
  document.documentElement.dir = settings.language === "ar" ? "rtl" : "ltr";
  document.title = words.name;
  for (const el of document.querySelectorAll("[data-t]")) el.textContent = words[el.dataset.t];
  for (const el of document.querySelectorAll("[data-language]")) el.textContent = words.language;
  for (const el of document.querySelectorAll("[data-color]")) el.setAttribute("aria-label", words.colors[el.dataset.color]);
  if (problem) $("problem").textContent = words.errors[problem];
  updateButtons();
  sayOutput();
}

function fail(code) {
  problem = words.errors[code] ? code : "other";
  $("problem").textContent = words.errors[problem];
  $("problem").hidden = false;
  requestAnimationFrame(() => layPaper(true)); // the message moved the page's parts
}

let noteTimer;
function note(text, seconds = 7, then) {
  $("note").textContent = text;
  $("note").hidden = false;
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => (then ? then() : ($("note").hidden = true)), seconds * 1000);
}
const guide = () => note(words.how, 7, () => note(settings.wiping ? words.howWipe : words.how, 7, sending() ? () => note(words.pick, 7) : undefined));

function updateButtons() {
  $("record").classList.toggle("on", !!recorder?.active);
  if (!recorder?.active) $("record").lastElementChild.textContent = words.record;
  $("record").setAttribute("aria-label", recorder?.active ? words.stop : words.record);
  for (const input of document.querySelectorAll("input[type=radio]")) input.checked = settings[input.name] === input.value;
}

// ---------- drawing ----------
function choose(key, value) {
  settings[key] = value;
  keep();
  updateButtons();
}

function pick(name) {
  if (name === "undo") ink.undo();
  else if (name === "clear") ink.clear();
  else choose("color", name);
}

function apply(events) {
  for (const e of events) {
    if (e.type === "down") ink.down(e.id, e, style());
    else if (e.type === "move") ink.move(e.id, e);
    else if (e.type === "up") e.drop ? ink.drop(e.id) : ink.up(e.id, e.trim);
    else if (e.type === "wipe") ink.wipe(e.id, e);
    else if (e.type === "wiped") ink.wiped(e.id);
    else if (e.type === "pick") pick(e.name);
  }
}

/** `hands` as they stand in the picture that people see. */
function seeHands(hands, t) {
  apply(pen.update(hands, t, stage.aspect));
}

function take(image, w, h) {
  if (!stage.take(image, w, h) && dots.length) return;
  apply(pen.reset());
  ink.fit($("stage").width, $("stage").height);
  Object.assign($("guide"), { width: $("stage").width, height: $("stage").height });
  dots = pen.spots = spots(stage.aspect);
}

// The mouse, a finger on a touch screen or a tablet pen draws too, on both pages.
function sheetUnder(e) {
  if (!source) return { ink: paper, x: e.clientX / innerHeight, y: e.clientY / innerHeight };
  const box = $("stage").getBoundingClientRect();
  // The picture keeps its shape inside its box: find where it really is.
  const h = Math.min(box.height, box.width / stage.aspect);
  return { ink, x: (e.clientX - box.left - (box.width - h * stage.aspect) / 2) / h, y: (e.clientY - box.top - (box.height - h) / 2) / h };
}
for (const area of [$("page"), $("guide")]) {
  area.addEventListener("pointerdown", (e) => {
    if (e.button || e.target.closest("button, input, select, a")) return;
    const at = sheetUnder(e);
    const dot = source && dots.find((d) => Math.hypot(d.x - at.x, d.y - at.y) < d.r * 1.25);
    if (dot) return pick(dot.name);
    if (!source) stopWriting();
    area.setPointerCapture(e.pointerId);
    e.preventDefault();
    at.ink.down(`mouse${e.pointerId}`, { x: at.x, y: at.y }, source ? style() : { pen: "reed", color: "#17123f", size: 0.014 });
  });
  area.addEventListener("pointermove", (e) => {
    for (const p of e.getCoalescedEvents?.() ?? [e]) {
      const at = sheetUnder(p);
      at.ink.move(`mouse${e.pointerId}`, { x: at.x, y: at.y });
    }
  });
  const up = (e) => {
    ink.up(`mouse${e.pointerId}`);
    paper.up(`mouse${e.pointerId}`);
  };
  area.addEventListener("pointerup", up);
  area.addEventListener("pointercancel", up);
}

// ---------- sources ----------
function enter(next) {
  source?.stop();
  stopWriting();
  source = next;
  problem = null;
  dots = [];
  $("problem").hidden = true;
  stage.reset();
  pen.reset();
  ink.reset();
  stayAwake();
  startClock();
  document.body.dataset.screen = "live";
  document.body.dataset.source = next.kind;
  updateButtons();
  guide();
  wake();
}

async function openCamera() {
  if (!stage) return fail("no-webgl");
  const button = $("open");
  if (button.disabled) return;
  button.disabled = true;
  button.textContent = words.loading;
  let stream;
  try {
    if (await modelsReady) return fail("models");
    if (source?.kind === "camera") {
      // Changing cameras: let go of the old one first. Both use the same video element and model.
      if (recorder.active) await toggleRecord();
      source.stop();
      await vision.idle();
    }
    if (!navigator.mediaDevices) throw new DOMException("", "NotFoundError");
    const want = { width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    if (settings.camera) want.deviceId = { ideal: settings.camera };
    stream = await navigator.mediaDevices.getUserMedia({ video: want, audio: false });
    if (isOwn(stream.getVideoTracks()[0])) {
      // That is the camera this app sends to. Take a real one.
      stream.getTracks().forEach((t) => t.stop());
      const real = (await cameras())[0];
      if (!real) throw new DOMException("", "NotFoundError");
      stream = await navigator.mediaDevices.getUserMedia({ video: { ...want, deviceId: { exact: real.deviceId } }, audio: false });
    }
    const video = $("video");
    video.srcObject = stream;
    // A camera with a closed cover, or one that another program holds, may open and never send anything.
    const tooLong = new Promise((_, no) => setTimeout(() => no(new DOMException("", "silent")), 9000));
    await Promise.race([video.play(), tooLong]);
  } catch (e) {
    console.error(e);
    stream?.getTracks().forEach((t) => t.stop());
    if (source?.kind === "camera") goHome();
    return fail(e.name);
  } finally {
    button.disabled = false;
    button.textContent = words.open;
  }
  let alive = true;
  const video = $("video");
  const track = stream.getVideoTracks()[0];
  const stop = () => {
    alive = false;
    stream.getTracks().forEach((t) => t.stop());
    if (video.srcObject === stream) video.srcObject = null; // it may already show the next camera
  };
  track.onended = () => {
    if (!alive) return;
    goHome();
    fail("other");
  };
  enter({ kind: "camera", stop });
  setTimeout(() => {
    if (!alive || stage.live) return;
    goHome();
    fail("silent");
  }, 9000);
  listCameras(track.getSettings().deviceId);

  vision.onPicture = (image) => alive && take(image, video.videoWidth, video.videoHeight);
  let last = -1;
  while (alive) {
    await nextPicture(video);
    if (!alive || video.currentTime === last || video.videoWidth < 16) continue;
    last = video.currentTime;
    try {
      const t = now();
      const hands = await vision.look(video);
      if (!alive) break;
      seeHands(hands.map((h) => h.map((p) => ({ x: settings.mirror ? 1 - p.x : p.x, y: p.y }))), t);
      stats.vision = stats.vision * 0.95 + (now() - t) * 50;
    } catch (e) {
      console.error(e);
      goHome();
      fail("models");
    }
  }
}

/** Keeps the screen on: nobody touches the mouse. */
let awake = null;
async function stayAwake() {
  if (awake && !awake.released) return;
  awake = await navigator.wakeLock?.request("screen").catch(() => null);
  if (!source) awake?.release();
}
document.addEventListener("visibilitychange", () => source && !document.hidden && stayAwake());

/** Waits for the next camera picture. A hidden window is not told about them, so there the clock asks. */
let asking = null;
function nextPicture(video) {
  return new Promise((ok) => {
    const id = video.requestVideoFrameCallback?.(ok) ?? requestAnimationFrame(ok);
    asking = { since: performance.now(), ok: () => (video.cancelVideoFrameCallback?.(id), ok()) };
  });
}

let clock = null;
function startClock() {
  if (clock) return;
  clock = new Worker(new URL("./clock.js", import.meta.url));
  clock.onmessage = () => {
    const t = performance.now();
    if (asking && t - asking.since > (document.hidden ? 0 : 100)) {
      asking.ok();
      asking = null;
    }
    if (document.hidden || t - before > 100) draw(t);
  };
}

function openDemo() {
  if (!stage) return fail("no-webgl");
  const all = spots(16 / 9);
  enter({ kind: "demo", stop: () => {}, demo: new Demo((name) => all.find((s) => s.name === name)) });
}

function goHome() {
  source?.stop();
  source = null;
  awake?.release();
  clock?.terminate();
  clock = null;
  feed?.stop();
  if (recorder?.active) toggleRecord();
  toggleSettings(false);
  clearTimeout(noteTimer);
  document.body.dataset.screen = "home";
  document.body.classList.remove("idle");
  stage.reset();
  ink.reset();
  layPaper();
}

// ---------- the loop ----------
const stats = { vision: 0, frame: 16 };
let before = performance.now();
let demoClock = 0;
let paperShown = -1;
function frame(t) {
  requestAnimationFrame(frame);
  draw(t);
}

function draw(t) {
  const dt = Math.max(0, (t - before) / 1000);
  before = t;
  stats.frame = stats.frame * 0.95 + dt * 50;
  if (!source) {
    if (paperShown === paper.version) return;
    paperShown = paper.version;
    const canvas = $("paper");
    if (canvas.width !== paper.w || canvas.height !== paper.h) Object.assign(canvas, { width: paper.w, height: paper.h });
    const c = canvas.getContext("2d");
    c.clearRect(0, 0, paper.w, paper.h);
    c.drawImage(paper.plain, 0, 0);
    return;
  }
  if (source.demo) {
    demoClock += dt;
    if (demoClock > 1 / 31) {
      const { image, hands } = source.demo.next(Math.min(demoClock, 0.1));
      demoClock = 0;
      take(image, image.width, image.height);
      seeHands(hands, source.demo.t);
    }
  }
  if (!stage.live) return;
  const mirrored = source.kind === "camera" && settings.mirror;
  stage.render(ink, mirrored, dt);
  // The others get the picture as it is here, or they would read the writing backwards.
  if (sending()) feed.push(t / 1000, false);
  if (wantPhoto) {
    // Right after drawing, while the picture is still there to copy.
    wantPhoto = false;
    $("stage").toBlob((blob) => {
      if (!blob) return;
      save(blob, "png");
      note(words.saved, 3);
    });
    stage.flash = 1;
  }
  if (!document.hidden) drawGuide($("guide"), { dots, marks: pen.marks, color: settings.color, size: SIZES[settings.size] });
  if (recorder.active) {
    const s = Math.floor((performance.now() - recorder.active.since) / 1000);
    const label = `${words.stop} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
    const el = $("record").lastElementChild;
    if (el.textContent !== label) el.textContent = label;
  }
}
let wantPhoto = false;

async function toggleRecord() {
  if (!source && !recorder.active) return;
  if (recorder.active) {
    const done = recorder.stop();
    updateButtons();
    await done;
    note(words.saved, 4);
  } else recorder.start();
  updateButtons();
}

// ---------- being a camera for other programs ----------
const sending = () => !!source && settings.output && !!feed?.possible;
const isOwn = (device) => /^OBS Virtual Camera/i.test(device?.label ?? "");
const cameras = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput" && !isOwn(d));

function sayOutput() {
  const state = feed?.state ?? "unsupported";
  $("output-part").hidden = state === "unsupported";
  $("output-text").textContent = state === "missing" ? words.outputMissing : state === "busy" ? words.outputBusy : words.outputText;
  $("output").disabled = state === "missing";
  $("output").checked = settings.output && state !== "missing";
}

// ---------- settings ----------
async function listCameras(current) {
  const all = await cameras();
  $("camera").replaceChildren(...all.map((d, i) => new Option(d.label || `${words.camera} ${i + 1}`, d.deviceId, false, d.deviceId === current)));
}

function toggleSettings(open = $("settings").hidden) {
  $("settings").hidden = !open;
  $("settings-open").setAttribute("aria-expanded", open);
  if (open) {
    $("settings-close").focus();
    feed?.check();
  }
}

function choices(key, values, sample) {
  $(key).append(...values.map((value) => {
    const label = document.createElement("label");
    const input = Object.assign(document.createElement("input"), { type: "radio", name: key, value });
    const text = document.createElement("span");
    text.dataset.t = value;
    input.addEventListener("change", () => choose(key, value));
    label.append(input, sample(value), text);
    return label;
  }));
}

/** A small wave drawn with this pen, for its button. */
function sampleOf(look) {
  const small = new Ink();
  small.fit(240, 96);
  const at = (k) => ({ x: 0.3 + k * 1.9, y: 0.5 - Math.sin(k * 2 * Math.PI) * 0.22 });
  small.down(0, at(0), look);
  for (let k = 1; k <= 30; k++) small.move(0, at(k / 30));
  small.up(0);
  const canvas = Object.assign(document.createElement("canvas"), { width: 240, height: 96 });
  const c = canvas.getContext("2d");
  if (look.pen === "neon") {
    c.filter = "blur(9px)";
    c.drawImage(small.neon, 0, 0);
    c.drawImage(small.neon, 0, 0);
    c.filter = "none";
  }
  c.drawImage(look.pen === "neon" ? small.neon : small.plain, 0, 0);
  return canvas;
}

function tick(id, after) {
  $(id).checked = settings[id];
  $(id).addEventListener("change", (e) => {
    settings[id] = e.target.checked;
    keep();
    after?.();
  });
}

choices("pen", PENS, (p) => sampleOf({ pen: p, color: p === "neon" ? "#ff4f9a" : "#17123f", size: 0.1 }));
choices("size", Object.keys(SIZES), (s) => sampleOf({ pen: "marker", color: "#17123f", size: SIZES[s] * 7 }));
tick("wiping", () => (pen.wiping = settings.wiping));
tick("mirror", () => apply(pen.reset()));
tick("output", () => settings.output || feed.stop());
pen.wiping = settings.wiping;
$("camera").addEventListener("change", (e) => {
  settings.camera = e.target.value;
  keep();
  toggleSettings(false);
  openCamera();
});

// ---------- buttons and keys ----------
const actions = { undo: () => ink.undo(), clear: () => ink.clear(), record: toggleRecord, photo: () => (wantPhoto = true) };
for (const [id, act] of Object.entries(actions)) $(id).addEventListener("click", act);
$("open").addEventListener("click", openCamera);
$("demo").addEventListener("click", openDemo);
// After a click the focus stays on the button; the space bar would press it again, and the bar
// would never fade. Keyboard users keep their focus (their clicks have no detail).
$("bar").addEventListener("click", (e) => e.detail && document.activeElement?.blur());
$("settings-open").addEventListener("click", () => toggleSettings());
$("settings-close").addEventListener("click", () => toggleSettings(false));
$("home").addEventListener("click", goHome);
if (!Recorder.possible) $("record").hidden = true;
for (const el of document.querySelectorAll("[data-language]"))
  el.addEventListener("click", () => {
    settings.language = settings.language === "ar" ? "en" : "ar";
    keep();
    speak();
    layPaper(true);
  });
addEventListener("keydown", (e) => {
  if (!source || e.repeat || e.altKey) return;
  if (e.code === "Escape") return toggleSettings(false);
  if (e.ctrlKey || e.metaKey) {
    if (e.code === "KeyZ") ink.undo();
    else return;
  } else if (e.target.closest?.("input, select")) return;
  else if (e.code === "KeyZ") ink.undo();
  else if (e.code === "KeyX") ink.clear();
  else if (e.code === "KeyR") toggleRecord();
  else if (e.code === "KeyP") wantPhoto = true;
  else if (/^Digit[1-7]$/.test(e.code)) pick(Object.keys(COLORS)[e.code.at(-1) - 1]);
  else return;
  e.preventDefault();
});

// The buttons fade while nobody touches the mouse, so that the picture is all there is to see.
let idleTimer;
function wake() {
  document.body.classList.remove("idle");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    if (source && $("settings").hidden && !$("bar").contains(document.activeElement)) document.body.classList.add("idle");
  }, 3500);
}
for (const e of ["pointermove", "pointerdown", "keydown"]) addEventListener(e, wake);
let resizing;
addEventListener("resize", () => {
  clearTimeout(resizing);
  resizing = setTimeout(() => layPaper(true), 120);
});

// ---------- go ----------
speak();
document.fonts.ready.then(() => layPaper());
if (stage) {
  // The graphics card was reset (a driver update, waking from sleep): start afresh.
  $("stage").addEventListener("webglcontextlost", (e) => e.preventDefault());
  $("stage").addEventListener("webglcontextrestored", () => location.reload());
  feed.addEventListener("state", sayOutput);
  feed.check();
  addEventListener("focus", () => feed.check()); // the virtual camera may have been installed meanwhile
} else fail("no-webgl");
requestAnimationFrame(frame);
addEventListener("beforeunload", (e) => recorder?.active && e.preventDefault()); // don't lose a clip
if (new URLSearchParams(location.search).has("demo")) openDemo();

// Tell the app that started this window when it closes. A plain web server ignores these.
const ping = () => fetch("ping", { method: "POST" }).catch(() => {});
ping();
setInterval(ping, 3000);
addEventListener("pagehide", () => navigator.sendBeacon("bye"));

globalThis.hibr = { stage, ink, pen, paper, feed, stats, settings, recorder, take, seeHands, get source() { return source; } };
