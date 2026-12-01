import { ask, sample } from "./ask.js";
import { app, h, state, v } from "./core.js";

const GAP = 12;
const EDGE = 12;
const PAD = 6;
const MOVE_MS = 240;
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const frame = (work) => (globalThis.requestAnimationFrame ?? ((next) => setTimeout(next, 16)))(work);
const unframe = (id) => (globalThis.cancelAnimationFrame ?? clearTimeout)(id);
const shown = (node) => node.getClientRects().length > 0;
const all = (selector) => [...document.querySelectorAll(selector)].filter(shown);
const named = (selector, ...names) => all(selector).filter((node) => names.includes(node.textContent.trim())).slice(0, 1);

const LINES = [
  ["Clutter", "Copies, and zips you've already unpacked. Each one comes with proof."],
  ["Tidy", "Sorts the rest into folders. You see the plan first."],
  ["Automatic", "Optional. Tidies new files every hour."],
];

export const STEPS = [
  {
    title: "What can go",
    text: "How much space proven clutter takes. Only exact copies and fully unpacked zips count.",
    find: () => all("#sum > h1, #sum > .bar, #sum > p"),
  },
  {
    title: "Three ways to clean up",
    text: "Clutter moves proven copies to the Trash. Tidy sorts the rest into folders. Automatic keeps new files tidy, if you want it.",
    find: () => all("#tabs"),
  },
  {
    title: "Yellow buttons do the work",
    text: "Nothing moves until you press one, and you always see what will happen first.",
    alone: "There's none on this screen right now. When there is, nothing moves until you press it, and you always see what will happen first.",
    find: () => all("#stage .acts .main-act:not(:disabled)").slice(0, 1),
  },
  {
    title: "Put anything back",
    text: "History lists everything Downkeep moved. Undo a whole run, or put back a single file.",
    find: () => named("#list .item, #stage .acts button", "History", "All history"),
  },
  {
    title: "Any folder you like",
    text: "Downkeep starts with Downloads. Change folder points it somewhere else.",
    find: () => all("#sum .where .link"),
  },
];

let layer = null;
let veil = null;
let spot = null;
let card = null;
let box = null;
let said = null;
let steps = [];
let at = -1;
let back = null;
let scrolled = 0;
let loop = 0;
let moving = 0;
let autoShown = false;
let active = false;
let fading = null;

function build() {
  if (layer) return;
  veil = h("div", { class: "guide-veil" });
  spot = h("div", { class: "guide-spot", "aria-hidden": "true" });
  box = h("div", { class: "guide-box" });
  said = h("p", { class: "vh", role: "status" });
  card = h("div", { class: "guide-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "guide-title" }, box, said);
  layer = h("div", { class: "guide" }, veil, spot, card);
  layer.hidden = true;
  document.body.append(layer);
}

export const isOpen = () => active;

function pressable(style, text, onclick) {
  return h("button", { class: style, type: "button", onclick }, text);
}

/** The first open of Downkeep shows the welcome card once, never over a screen that is busy or ending. */
export function welcomeOnce() {
  if (autoShown || sample || state.system?.guide !== false || state.acting || app.classList.contains("plain") || !state.report) return false;
  autoShown = true;
  openGuide();
  return true;
}

export function openGuide() {
  if (state.acting || app.classList.contains("plain") || isOpen()) return;
  build();
  fading?.cancel();
  fading = null;
  active = true;
  back = document.activeElement;
  scrolled = globalThis.scrollY ?? 0;
  app.inert = true;
  layer.hidden = false;
  document.addEventListener("keydown", keys, true);
  welcome();
  appear(veil, [{ opacity: 0 }, { opacity: 1 }]);
  loop = frame(track);
}

function welcome() {
  at = -1;
  card.className = "guide-card welcome";
  card.setAttribute("aria-describedby", "guide-body");
  spot.classList.remove("on");
  veil.classList.add("on");
  const start = pressable("guide-go", "Show me around", tour);
  box.replaceChildren(
    h("img", { class: "guide-logo", src: "/icon.svg", alt: "", width: 44, height: 44 }),
    h("h2", { id: "guide-title", tabindex: "-1" }, "Welcome to Downkeep"),
    h("div", { id: "guide-body" },
      h("ul", { class: "guide-lines" }, ...LINES.map(([term, text]) => h("li", {}, h("b", {}, term), h("span", {}, text)))),
      h("p", { class: "guide-promise" }, h("i", { class: "guide-swatch", "aria-hidden": "true" }),
        h("span", {}, "Nothing moves until you press a yellow button. Everything can be undone."))),
    h("div", { class: "guide-acts" }, start, pressable("guide-skip", "Skip", finish)));
  said.textContent = "";
  place(true);
  appear(box, reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, transform: "scale(0.96)" }, { opacity: 1, transform: "none" }]);
  start.focus({ preventScroll: true });
}

function tour() {
  steps = STEPS.filter((step) => step.alone || step.find().length);
  at = -1;
  veil.classList.remove("on");
  move(1);
}

function move(by) {
  let next = at + by;
  while (next >= 0 && next < steps.length && !steps[next].alone && !steps[next].find().length) next += by;
  if (next >= steps.length) return finish();
  if (next < 0) return;
  at = next;
  step();
}

function step() {
  const one = steps[at];
  const found = one.find();
  const text = found.length || !one.alone ? one.text : one.alone;
  const last = at === steps.length - 1;
  const forward = pressable("guide-go", last ? "Done" : "Next", () => (last ? finish() : move(1)));
  card.className = "guide-card step";
  card.setAttribute("aria-describedby", "guide-body");
  box.replaceChildren(
    h("p", { class: "guide-count" }, `${at + 1} of ${steps.length}`),
    h("h2", { id: "guide-title", tabindex: "-1" }, one.title),
    h("p", { id: "guide-body" }, text),
    h("div", { class: "guide-acts" },
      pressable("guide-skip", "Skip", finish),
      h("span", {}, at > 0 ? pressable("guide-back", "Back", () => move(-1)) : null, forward)));
  said.textContent = `Step ${at + 1} of ${steps.length}. ${one.title}. ${text}`;
  if (found.length) bring(found);
  moving = performance.now();
  layer.classList.add("moving");
  place(false);
  appear(box, [{ opacity: 0.4 }, { opacity: 1 }], 160);
  forward.focus({ preventScroll: true });
}

/** Scrolls the target into view when part of it is off screen, in whichever box scrolls. */
function bring(found) {
  const rect = union(found);
  if (rect.top >= EDGE && rect.bottom <= innerHeight - EDGE && rect.left >= 0 && rect.right <= innerWidth) return;
  found[0].scrollIntoView({ block: "center", inline: "nearest", behavior: reduced() ? "auto" : "smooth" });
}

function union(nodes) {
  const rects = nodes.map((node) => node.getBoundingClientRect());
  const top = Math.min(...rects.map((rect) => rect.top));
  const left = Math.min(...rects.map((rect) => rect.left));
  const bottom = Math.max(...rects.map((rect) => rect.bottom));
  const right = Math.max(...rects.map((rect) => rect.right));
  return { top, left, bottom, right, width: right - left, height: bottom - top };
}

/** Where the spotlight goes: around the target, cut to the window. Null when there is nothing to point at. */
export function spotFor(nodes, width, height) {
  if (!nodes.length) return null;
  const rect = union(nodes);
  const top = Math.max(rect.top - PAD, 2);
  const left = Math.max(rect.left - PAD, 2);
  const bottom = Math.min(rect.bottom + PAD, height - 2);
  const right = Math.min(rect.right + PAD, width - 2);
  if (bottom - top < 4 || right - left < 4) return null;
  return { top, left, bottom, right, width: right - left, height: bottom - top };
}

/** Puts the callout next to the spotlight, below it when it fits, and always fully inside the window. */
export function calloutAt(target, size, width, height) {
  const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
  let x = (width - size.width) / 2;
  let y = (height - size.height) / 2;
  if (target) {
    x = target.left + target.width / 2 - size.width / 2;
    if (target.bottom + GAP + size.height <= height - EDGE) y = target.bottom + GAP;
    else if (target.top - GAP - size.height >= EDGE) y = target.top - GAP - size.height;
    else if (target.right + GAP + size.width <= width - EDGE) [x, y] = [target.right + GAP, target.top];
    else if (target.left - GAP - size.width >= EDGE) [x, y] = [target.left - GAP - size.width, target.top];
    else y = height - EDGE - size.height;
  }
  return { x: clamp(x, EDGE, Math.max(EDGE, width - EDGE - size.width)), y: clamp(y, EDGE, Math.max(EDGE, height - EDGE - size.height)) };
}

let last = "";

function place(force) {
  const width = document.documentElement.clientWidth;
  const height = innerHeight;
  const target = at >= 0 ? spotFor(steps[at].find(), width, height) : null;
  const size = { width: card.offsetWidth, height: card.offsetHeight };
  const where = calloutAt(target, size, width, height);
  const key = JSON.stringify([target, where]);
  if (!force && key === last) return;
  last = key;
  card.style.transform = `translate(${Math.round(where.x)}px, ${Math.round(where.y)}px)`;
  spot.classList.toggle("on", Boolean(target));
  if (target) {
    spot.style.transform = `translate(${target.left}px, ${target.top}px)`;
    spot.style.width = `${target.width}px`;
    spot.style.height = `${target.height}px`;
  }
  if (at >= 0) veil.classList.toggle("on", !target);
}

/** Every frame while open, so the spotlight follows scrolling, resizing and a stacked phone layout. */
function track() {
  if (!isOpen()) return;
  if (moving && performance.now() - moving > MOVE_MS) {
    moving = 0;
    layer.classList.remove("moving");
  }
  place(false);
  loop = frame(track);
}

function appear(node, frames, duration = 180) {
  node.animate?.(frames, { duration, easing: "cubic-bezier(0.23, 1, 0.32, 1)", fill: "backwards" });
}

function remember() {
  if (state.system) state.system.guide = true;
  if (!sample) ask("/api/guide/seen").catch(() => {});
}

/** Skip, Done and Esc all count as seen. */
export function finish() {
  remember();
  closeGuide();
}

export function closeGuide(restore = true) {
  if (!isOpen()) return;
  active = false;
  unframe(loop);
  document.removeEventListener("keydown", keys, true);
  app.inert = false;
  at = -1;
  last = "";
  const hide = () => { layer.hidden = true; layer.classList.remove("moving"); fading = null; };
  fading = restore && !reduced() ? layer.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 120, easing: "cubic-bezier(0.23, 1, 0.32, 1)" }) : null;
  if (fading) fading.onfinish = hide;
  else hide();
  if (!restore) return;
  if (scrolled !== (globalThis.scrollY ?? 0)) globalThis.scrollTo?.({ top: scrolled, behavior: "instant" });
  const home = back?.isConnected ? back : document.querySelector("#sum h1");
  home?.focus?.({ preventScroll: true });
}

function keys(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    finish();
    return;
  }
  if (event.key !== "Tab") return;
  const stops = [...card.querySelectorAll("button")];
  if (!stops.length) return;
  const first = stops[0];
  const end = stops.at(-1);
  const here = stops.indexOf(document.activeElement);
  if (here < 0 || (event.shiftKey && here === 0) || (!event.shiftKey && here === stops.length - 1)) {
    event.preventDefault();
    (here < 0 ? first : event.shiftKey ? end : first).focus({ preventScroll: true });
  }
}

let tip = null;
let tipFor = null;
let pinned = false;
const notes = new Map();

/** A hidden description per text, shared by every button that explains the same word. */
function describe(text) {
  if (!notes.has(text)) {
    const id = `hint-${notes.size + 1}`;
    const note = h("span", { id, class: "vh" }, text);
    document.body.append(note);
    notes.set(text, id);
  }
  return notes.get(text);
}

const hintIcon = () => v("svg", { width: 16, height: 16, viewBox: "0 0 16 16", "aria-hidden": "true" },
  v("circle", { cx: 8, cy: 8, r: 6.6, class: "info-ring" }),
  v("path", { d: "M8 7.3v3.9M8 4.9v.1", class: "info-mark" }));

/** A small (i) button that explains one word on hover, focus or tap. Esc or a tap elsewhere closes it. */
export function hint(word, text) {
  const button = h("button", { class: "info", type: "button", "aria-label": `What "${word}" means`, "aria-describedby": describe(text) }, hintIcon());
  button.addEventListener("pointerenter", (event) => { if (event.pointerType === "mouse") showTip(button, text); });
  button.addEventListener("pointerleave", (event) => { if (event.pointerType === "mouse" && !pinned) hideTip(); });
  button.addEventListener("focus", () => showTip(button, text));
  button.addEventListener("blur", () => hideTip());
  button.addEventListener("click", () => {
    if (pinned && tipFor === button) return hideTip();
    showTip(button, text);
    pinned = true;
  });
  return button;
}

function showTip(button, text) {
  if (!tip) {
    tip = h("div", { class: "tip", "aria-hidden": "true" });
    tip.hidden = true;
    document.body.append(tip);
    document.addEventListener("keydown", (event) => { if (event.key === "Escape" && tipFor) { event.stopPropagation(); hideTip(); } });
    document.addEventListener("pointerdown", (event) => { if (tipFor && !tipFor.contains(event.target)) hideTip(); }, true);
    addEventListener("resize", () => placeTip());
    addEventListener("scroll", () => placeTip(), true);
  }
  const again = tipFor === button && !tip.hidden;
  tipFor = button;
  pinned = false;
  tip.textContent = text;
  tip.hidden = false;
  const below = placeTip();
  if (!again) {
    tip.animate?.(reduced() ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0, translate: `0 ${below ? -3 : 3}px` }, { opacity: 1, translate: "0 0" }],
      { duration: 140, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }
}

/** Under the button when it fits, else above it, so it never covers the word it explains. */
function placeTip() {
  if (!tipFor) return true;
  if (!tipFor.isConnected || !shown(tipFor)) return hideTip();
  const rect = tipFor.getBoundingClientRect();
  const width = document.documentElement.clientWidth;
  const size = { width: tip.offsetWidth, height: tip.offsetHeight };
  const x = Math.max(8, Math.min(rect.left + rect.width / 2 - size.width / 2, width - 8 - size.width));
  const below = rect.bottom + 6 + size.height <= innerHeight - 8;
  const y = below ? rect.bottom + 6 : rect.top - 6 - size.height;
  tip.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  tip.dataset.side = below ? "below" : "above";
  return below;
}

export function hideTip() {
  if (!tip || !tipFor) return;
  tip.hidden = true;
  tipFor = null;
  pinned = false;
}

export const hintOpen = () => Boolean(tip && !tip.hidden);
