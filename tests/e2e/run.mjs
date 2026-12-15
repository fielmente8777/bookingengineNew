/**
 * End-to-end test of the static booking engine, in demo mode, in a real browser.
 *
 *   npm run test:e2e              build (demo data) + test
 *   npm run test:e2e -- --no-build   test the existing out/ folder
 *
 * No extra packages: a tiny static server for out/, and headless Chrome (or Edge)
 * driven over the DevTools protocol with Node's built-in WebSocket.
 * Screenshots go to tests/e2e/screenshots/ (desktop 1440 / mobile 390, light / dark).
 * It tests a static export (STATIC_EXPORT=1) of the same pages Vercel serves.
 * Any uncaught page error or console error fails the run.
 */
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const OUT = join(ROOT, "out");
const SHOTS = join(ROOT, "tests/e2e/screenshots");
const PORT = 4317;
const DEBUG_PORT = 9333;
const BASE = `http://127.0.0.1:${PORT}`;
const ENGINE = "id=demo&hid=demo-haveli";

// ------------------------------------------------------------------ build + serve

if (!process.argv.includes("--no-build")) {
  console.log("Building with demo data…");
  const r = spawnSync(process.execPath, [join(ROOT, "node_modules/next/dist/bin/next"), "build"], {
    cwd: ROOT,
    stdio: "inherit",
    env: { ...process.env, NEXT_PUBLIC_ENGINE_DATA: "demo", STATIC_EXPORT: "1" },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
if (!existsSync(join(OUT, "index.html"))) {
  console.error("out/ is missing. Run without --no-build.");
  process.exit(1);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".txt": "text/plain", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff2": "font/woff2", ".json": "application/json" };

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url ?? "/", BASE).pathname);
  let file = join(OUT, path);
  if (!file.startsWith(OUT)) {
    res.writeHead(403).end();
    return;
  }
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, "index.html");
  if (!existsSync(file)) {
    res.writeHead(404, { "content-type": TYPES[".html"] }).end(readFileSync(join(OUT, "404.html")));
    return;
  }
  res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" }).end(readFileSync(file));
});
await new Promise((ok) => server.listen(PORT, "127.0.0.1", ok));

// ------------------------------------------------------------------ browser

const BROWSERS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].filter(Boolean);
const browserPath = BROWSERS.find((p) => existsSync(p));
if (!browserPath) {
  console.error("No Chrome or Edge found. Set CHROME_PATH.");
  process.exit(1);
}
const profile = mkdtempSync(join(tmpdir(), "ez-e2e-"));
const browser = spawn(browserPath, [`--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, "--headless=new", "--no-first-run", "--no-default-browser-check", "--disable-gpu", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });

async function json(path, method = "GET") {
  for (let i = 0; i < 50; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${DEBUG_PORT}${path}`, { method });
      if (r.ok) return r.json();
    } catch {
      /* browser still starting */
    }
    await sleep(200);
  }
  throw new Error(`DevTools did not answer ${path}`);
}

class Cdp {
  #ws;
  #id = 0;
  #pending = new Map();
  #listeners = [];
  constructor(ws) {
    this.#ws = ws;
    ws.addEventListener("message", (e) => {
      const msg = JSON.parse(String(e.data));
      if (msg.id && this.#pending.has(msg.id)) {
        const { ok, fail } = this.#pending.get(msg.id);
        this.#pending.delete(msg.id);
        if (msg.error) fail(new Error(`${msg.error.message} ${msg.error.data ?? ""}`));
        else ok(msg.result);
      } else if (msg.method) {
        for (const l of this.#listeners) l(msg);
      }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((ok, fail) => {
      ws.addEventListener("open", ok, { once: true });
      ws.addEventListener("error", fail, { once: true });
    });
    return new Cdp(ws);
  }
  send(method, params = {}) {
    const id = ++this.#id;
    this.#ws.send(JSON.stringify({ id, method, params }));
    return new Promise((ok, fail) => this.#pending.set(id, { ok, fail }));
  }
  on(fn) {
    this.#listeners.push(fn);
  }
  close() {
    this.#ws.close();
  }
}

/** One browser tab with helpers that read like what a guest does. */
class Page {
  errors = [];
  constructor(cdp) {
    this.cdp = cdp;
    cdp.on((m) => {
      if (m.method === "Runtime.exceptionThrown") this.errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
      if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") this.errors.push(m.params.args.map((a) => a.value ?? a.description).join(" "));
    });
  }
  static async open() {
    const target = await json(`/json/new?about:blank`, "PUT");
    const page = new Page(await Cdp.connect(target.webSocketDebuggerUrl));
    await page.cdp.send("Page.enable");
    await page.cdp.send("Runtime.enable");
    return page;
  }
  async size(width, dark) {
    const mobile = width < 600;
    await this.cdp.send("Emulation.setDeviceMetricsOverride", { width, height: mobile ? 844 : 900, deviceScaleFactor: 1, mobile });
    await this.cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: dark ? "dark" : "light" }] });
  }
  async eval(expression) {
    const r = await this.cdp.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  }
  async goto(path) {
    await this.cdp.send("Page.navigate", { url: `${BASE}${path}` });
    await this.waitFor(`document.readyState === "complete"`, "page load");
  }
  async waitFor(expression, what, timeout = 10_000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (await this.eval(`!!(${expression})`)) return;
      } catch {
        /* page navigating */
      }
      await sleep(100);
    }
    // an open window (dialog, chat) says more than the page behind it
    const said = await this.eval(`[...document.querySelectorAll("[role=dialog]")].map((d) => d.innerText).join("\\n---\\n") || document.body.innerText`).catch(() => this.text());
    throw new Error(`Timed out waiting for ${what}. Page says:\n${String(said).slice(-900)}`);
  }
  text() {
    return this.eval(`document.body ? document.body.innerText : ""`);
  }
  async waitText(re, timeout) {
    await this.waitFor(`${re}.test(document.body.innerText)`, `text ${re}`, timeout);
  }
  async path() {
    return this.eval(`location.pathname`);
  }
  /** Click the visible button, link, tab or label whose text (or aria-label) matches. */
  async click(re) {
    const ok = await this.retry(() => this.eval(`(() => {
      const re = ${re};
      const els = [...document.querySelectorAll("button, a, [role=tab], label")].filter((el) => el.getClientRects().length && !el.disabled);
      const el = els.find((el) => re.test(el.innerText.trim())) ?? els.find((el) => re.test(el.getAttribute("aria-label") ?? ""));
      if (!el) return false;
      el.click();
      return true;
    })()`));
    if (!ok) throw new Error(`Nothing to click matching ${re}. Page says:\n${(await this.text()).slice(0, 600)}`);
    await sleep(150);
  }
  /** Type into the field whose <label> matches, the way React expects. */
  async fill(labelRe, value) {
    const ok = await this.retry(() => this.eval(`(() => {
      const label = [...document.querySelectorAll("label")].find((l) => ${labelRe}.test(l.innerText.trim()) && l.htmlFor);
      const el = (label && document.getElementById(label.htmlFor)) || [...document.querySelectorAll("input, textarea, select")].find((x) => ${labelRe}.test(x.getAttribute("aria-label") ?? ""));
      if (!el) return false;
      const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
      Object.getOwnPropertyDescriptor(proto, "value").set.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
      return true;
    })()`));
    if (!ok) throw new Error(`No field labelled ${labelRe}`);
  }
  async check(re) {
    const ok = await this.retry(() => this.eval(`(() => {
      const label = [...document.querySelectorAll("label")].find((l) => ${re}.test(l.innerText) && l.querySelector("input[type=checkbox]"));
      const box = label?.querySelector("input[type=checkbox]");
      if (!box) return false;
      if (!box.checked) box.click();
      return true;
    })()`));
    if (!ok) throw new Error(`No checkbox ${re}`);
  }
  /** The app hydrates after load; keep trying an action for a few seconds. */
  async retry(fn, timeout = 8000) {
    const end = Date.now() + timeout;
    for (;;) {
      let ok = false;
      try {
        ok = await fn();
      } catch {
        /* navigating */
      }
      if (ok || Date.now() > end) return ok;
      await sleep(100);
    }
  }
  async shot(name) {
    // scroll through once so sections that rise into view appear, then let animations finish
    await this.eval(`(async () => { for (let y = 0; y < document.body.scrollHeight; y += innerHeight / 2) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); })()`);
    await sleep(1100);
    const { cssContentSize: c } = await this.cdp.send("Page.getLayoutMetrics");
    const width = await this.eval(`window.innerWidth`);
    const r = await this.cdp.send("Page.captureScreenshot", {
      format: "png",
      captureBeyondViewport: true,
      clip: { x: 0, y: 0, width, height: Math.min(Math.ceil(c.height), 6000), scale: 1 },
    });
    writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(r.data, "base64"));
  }
  /** Just what is on screen, with the open window scrolled into the middle (for pop-ups). */
  async shotView(name) {
    await this.eval(`document.querySelector("[role=dialog]")?.scrollIntoView({ block: "center" })`);
    await sleep(500);
    const r = await this.cdp.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(r.data, "base64"));
  }
  assertNoErrors(step) {
    // Next prints a harmless warning for 404 prefetches of static .txt payloads; real errors fail.
    const real = this.errors.filter((e) => !/Failed to load resource|__next\..*\.txt/.test(e));
    this.errors = [];
    if (real.length) throw new Error(`Errors in the page during "${step}":\n${real.join("\n")}`);
  }
}

function sleep(ms) {
  return new Promise((ok) => setTimeout(ok, ms));
}

/** Today in India, plus n days, as YYYY-MM-DD. */
function istDay(n) {
  const d = new Date(Date.now() + 5.5 * 3_600_000 + n * 86_400_000);
  return d.toISOString().slice(0, 10);
}

// ------------------------------------------------------------------ tests

const results = [];
async function step(name, fn) {
  const t = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t });
    console.log(`  ✔ ${name}`);
  } catch (err) {
    results.push({ name, ok: false, ms: Date.now() - t, err });
    console.log(`  ✘ ${name}\n    ${String(err.message).split("\n").join("\n    ")}`);
  }
}

rmSync(SHOTS, { recursive: true, force: true });
mkdirSync(SHOTS, { recursive: true });

const checkIn = istDay(20);
const checkOut = istDay(22);
const stay = `${ENGINE}&checkin=${checkIn}&checkout=${checkOut}&adults=2`;
const PHONE = "9876543210";
let bookingRef = "";

let page;
try {
  page = await Page.open();
  console.log(`\nBooking engine e2e · ${browserPath.split(/[\\/]/).pop()} · stay ${checkIn} → ${checkOut}\n`);

  await step("Screens render at desktop and mobile", async () => {
    const screens = [
      ["01-property", `/?${stay}`, /Select/],
      ["01-property-minimal", `/?id=demo&hid=demo-minimal&checkin=${checkIn}&checkout=${checkOut}&adults=2`, /Select/],
      ["11-login", `/login/?${ENGINE}`, /Send code/],
      ["11-register", `/register/?${ENGINE}`, /Register & get code/],
      ["13-policies", `/policies/?${ENGINE}&tab=privacy`, /Razorpay/],
      ["19-enquiry", `/enquiry/?${ENGINE}`, /A stay for the whole group/],
      ["32-not-found", `/?id=demo&hid=no-such-hotel`, /./],
      ["00-home", `/`, /Stays on Eazotel/],
    ];
    for (const [width, label] of [[1440, "desktop"], [390, "mobile"]]) {
      await page.size(width, false);
      for (const [name, path, ready] of screens) {
        await page.goto(path);
        await page.waitText(ready);
        await page.shot(`${name}-${label}`);
        page.assertNoErrors(`${name} ${label}`);
      }
    }
    await page.size(1440, false);
  });

  await step("Home page: search Eazotel hotels and open one", async () => {
    await page.goto(`/`);
    await page.waitText(/Demo Haveli/);
    await page.fill(/^Search a city or property/, "mahal");
    await page.waitFor(`!/Demo Haveli/.test(document.body.innerText) && /Demo Mahal/.test(document.body.innerText)`, "search results");
    await page.click(/^Demo Mahal/);
    await page.waitFor(`location.search.includes("hid=demo-mahal")`, "hotel page from search");
    await page.waitText(/Select/);
    page.assertNoErrors("home search");
  });

  await step("Photos open full screen over a blurred page, with thumbnails", async () => {
    await page.goto(`/?${stay}`);
    await page.waitText(/Select/);
    await page.click(/^View all \d+ photos/);
    await page.waitFor(`document.querySelector('[role=dialog][aria-modal=true]')`, "photo viewer");
    const ok = await page.eval(`(() => { const d = document.querySelector('[role=dialog][aria-modal=true]'); const r = d.getBoundingClientRect(); return r.width >= innerWidth - 1 && r.height >= innerHeight - 1 && getComputedStyle(d).backdropFilter.includes("blur") && d.querySelectorAll('[role=tab]').length > 1; })()`);
    if (!ok) throw new Error("The photo viewer is not full screen with a blurred background and thumbnails.");
    await page.shot("12-photo-viewer-desktop");
    await page.eval(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))`);
    await page.waitFor(`!document.querySelector('[role=dialog][aria-modal=true]')`, "viewer closed");
    page.assertNoErrors("photo viewer");
  });

  await step("The banner takes about three quarters of the screen, every photo shows, the name is below it", async () => {
    for (const width of [1440, 390]) {
      await page.size(width, false);
      await page.goto(`/?${stay}`);
      await page.waitText(/Select/);
      await sleep(1500);
      const r = await page.eval(`(() => {
        const band = document.getElementById("gallery");
        const shown = [...band.querySelectorAll(".ez-tile")].filter((t) => t.getClientRects().length && t.getBoundingClientRect().height > 0);
        const h1 = document.querySelector("h1").getBoundingClientRect();
        return { ratio: band.getBoundingClientRect().height / innerHeight, faded: shown.filter((t) => getComputedStyle(t).opacity !== "1").length, tiles: shown.length, nameTop: h1.top, vh: innerHeight };
      })()`);
      if (width === 1440 && (r.ratio < 0.6 || r.ratio > 0.86)) throw new Error(`Banner is ${Math.round(r.ratio * 100)}% of the screen (want about 70–85%).`);
      if (!r.tiles || r.faded) throw new Error(`${r.faded} of ${r.tiles} banner photos are not fully shown.`);
      if (r.nameTop > r.vh) throw new Error(`The hotel name starts below the first screen (${Math.round(r.nameTop)} > ${r.vh}).`);
    }
    await page.size(1440, false);
  });

  await step("Pick 2 rooms on the card: guests spread over 2 rooms, total follows", async () => {
    await page.goto(`/?${stay}`);
    await page.waitText(/Select/);
    await page.click(/^Select$/);
    await page.waitText(/Total/);
    const one = await page.eval(`document.querySelector('aside[aria-label="Booking summary"]').innerText`);
    await page.click(/^More: Rooms of/);
    await page.waitFor(`/2 rooms/.test(document.querySelector('aside[aria-label="Booking summary"]').innerText)`, "2 rooms in the summary");
    await page.waitFor(`/Total/.test(document.querySelector('aside[aria-label="Booking summary"]').innerText)`, "total for 2 rooms");
    const two = await page.eval(`document.querySelector('aside[aria-label="Booking summary"]').innerText`);
    if (one === two) throw new Error("The total did not change for 2 rooms.");
    const fits = await page.eval(`(() => {
      const more = [...document.querySelectorAll("button")].find((b) => /^More: Rooms of/.test(b.getAttribute("aria-label") || ""));
      const box = more.closest("[role=group]").parentElement.getBoundingClientRect();
      const b = more.getBoundingClientRect();
      const label = more.closest("[role=group]").parentElement.querySelector("span");
      return b.right <= box.right + 0.5 && label.getClientRects().length === 1;
    })()`);
    if (!fits) throw new Error("The room-count box is too narrow: the + button is cut off or '2 rooms' wraps.");
    await page.shot("01-two-rooms-desktop");
    await page.click(/^Fewer: Rooms of/);
    await page.waitFor(`!/2 rooms/.test(document.querySelector('aside[aria-label="Booking summary"]').innerText)`, "back to 1 room");
    page.assertNoErrors("room count");
  });

  await step("A hotel with little content hides those sections", async () => {
    await page.goto(`/?id=demo&hid=demo-minimal&checkin=${checkIn}&checkout=${checkOut}&adults=2`);
    await page.waitText(/Select/);
    const text = await page.text();
    for (const absent of [/What guests say/, /Privacy policy/, /Coupon/]) {
      if (absent.test(text)) throw new Error(`Expected no ${absent} on a hotel without that content.`);
    }
    if (await page.eval(`!!document.getElementById("gallery")`)) throw new Error("A photo band shows for a hotel without photos.");
  });

  await step("Dates and guests open as a dropdown, not a full page", async () => {
    await page.goto(`/?${stay}`);
    await page.waitText(/Select/);
    await page.click(/^Check-in: /);
    await page.waitText(/Choose your dates/);
    const full = await page.eval(`(() => { const d = document.querySelector('[role=dialog]'); const r = d.getBoundingClientRect(); return r.width >= window.innerWidth - 2 && r.height >= window.innerHeight - 2; })()`);
    if (full) throw new Error("The date picker covers the whole screen.");
    const fits = await page.eval(`(() => { const d = document.querySelector('[role=dialog]').getBoundingClientRect(); const card = document.querySelector('aside').getBoundingClientRect(); return d.left >= card.left - 1 && d.right <= card.right + 1; })()`);
    if (!fits) throw new Error("The date dropdown spills out of the booking card.");
    await page.shotView("09-dates-dropdown-desktop");
    await page.eval(`document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))`);
    await page.click(/^Guests: /);
    await page.waitText(/Apply guests/);
    await page.shotView("10-guests-dropdown-desktop");
    page.assertNoErrors("dropdowns");
  });

  await step("Language switch translates the page and stays chosen", async () => {
    try {
      await page.goto(`/?${stay}`);
      await page.waitText(/Select/);
      await page.eval(`document.querySelector("[data-language-menu]").click()`);
      await page.click(/^हिन्दी$/);
      await page.waitText(/अपना ठहराव चुनें/);
      await page.shot("01-property-hindi-desktop");
      await page.goto(`/login/?${ENGINE}`);
      await page.waitText(/कोड भेजें/);
      await page.eval(`document.querySelector("[data-language-menu]").click()`);
      await page.click(/^English$/);
      await page.waitText(/Send code/);
      page.assertNoErrors("language");
    } finally {
      await page.eval(`localStorage.setItem("ez-lang", "en")`);
    }
  });

  await step("Book: select, add-ons, details & payment (25% now), confirmed", async () => {
    await page.goto(`/?${stay}`);
    await page.waitText(/Select/);
    await page.click(/^Select$/);
    await page.waitText(/Total/);
    await page.shot("01-room-selected-desktop");
    await page.click(/^Continue$/);
    await page.waitFor(`location.pathname.startsWith("/book/addons")`, "add-ons page");
    await page.waitText(/Enhance your stay/);
    await page.click(/^Add Breakfast/i);
    await page.shot("03-addons-desktop");
    await page.click(/^Continue to details/);

    await page.waitFor(`location.pathname.startsWith("/book/checkout")`, "checkout page");
    await page.waitText(/Your details & payment/);
    await page.click(/^Pay ₹/);
    await page.waitText(/Enter the first name/); // nothing is booked without the guest's details
    await page.fill(/^First name/, "Aditi");
    await page.fill(/^Last name/, "Sharma");
    await page.fill(/^Mobile number$/, PHONE);
    await page.fill(/^Email/, "aditi@example.com");
    await page.check(/property rules/);

    // our own dropdown: search a long list, pick with the keyboard
    await page.eval(`(() => { const l = [...document.querySelectorAll("label")].find((l) => /Country of residence/.test(l.innerText)); document.getElementById(l.htmlFor).click(); })()`);
    await page.waitFor(`!!document.querySelector("[role=listbox]")`, "country list open");
    await page.eval(`(() => { const i = document.querySelector("[role=listbox]").parentElement.querySelector("input"); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(i, "sing"); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
    await page.waitFor(`document.querySelectorAll("[role=option]").length === 1`, "search narrows the list");
    await page.shotView("04-checkout-dropdown-desktop");
    await page.eval(`document.querySelector("[role=listbox]").parentElement.querySelector("input").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }))`);
    await page.waitFor(`!document.querySelector("[role=listbox]") && [...document.querySelectorAll("button[aria-haspopup=listbox]")].some((b) => b.innerText.trim() === "Singapore")`, "Singapore chosen");
    // the phone code: flags, the visitor's country first in view, searchable by code
    await page.click(/^Country code$/);
    await page.waitFor(`!!document.querySelector("[role=listbox]")`, "phone code list open");
    await page.shotView("04-checkout-phone-code-desktop");
    await page.eval(`document.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))`);
    await page.shot("04-checkout-desktop");

    // dates and guests change right here: same page, same room, new price
    await page.click(/^Check-out: /);
    await page.waitText(/Choose your dates/);
    await page.shotView("04-checkout-edit-dates-desktop");
    // a one-night stay late in the month, starting Monday to Thursday (Friday and Saturday need 2 nights in the demo)
    await page.eval(`(() => { const b = [...document.querySelectorAll('[role=dialog] [role=grid] button')].filter((b) => !b.disabled && !/booked/.test(b.ariaLabel)); const i = b.findLastIndex((x, n) => n < b.length - 1 && x.closest('td').cellIndex <= 3); window.__stayPick = i; b[i].click(); })()`);
    await sleep(150);
    await page.eval(`(() => { const b = [...document.querySelectorAll('[role=dialog] [role=grid] button')].filter((b) => !b.disabled && !/booked/.test(b.ariaLabel)); b[window.__stayPick + 1].click(); })()`);
    await sleep(150);
    await page.click(/^Apply dates/);
    await page.waitFor(`!document.querySelector("[role=dialog]")`, "dates window closed");
    if (!(await page.eval(`location.pathname.startsWith("/book/checkout")`))) throw new Error("Editing dates left the checkout page.");
    await page.waitFor(`(() => { const t = document.querySelector("aside").innerText; return t.includes("1 night") && t.includes("Deluxe room") && t.includes("Total"); })()`, "same room re-priced for the new dates");
    await page.click(/^Edit$/);
    await page.waitText(/Apply guests/);
    await page.shotView("04-checkout-edit-guests-desktop");
    await page.click(/^Apply guests$/);
    await page.waitText(/Your details & payment/);
    page.assertNoErrors("checkout edit");
    await page.size(390, false);
    await page.shot("08-checkout-mobile");
    await page.size(1440, false);
    await page.click(/^Pay ₹/);

    await page.waitFor(`location.pathname.startsWith("/book/confirmation")`, "confirmation", 20_000);
    await page.waitText(/You're booked, Aditi/);
    const text = await page.text();
    bookingRef = text.match(/EZ-\d{6}-\d{4}/)?.[0] ?? "";
    if (!bookingRef) throw new Error("No booking reference on the confirmation page.");
    await page.shot("05-confirmed-desktop");
    page.assertNoErrors("booking");
  });

  await step("No add-ons: Continue goes straight to details (3 steps)", async () => {
    await page.goto(`/?id=demo&hid=demo-minimal&checkin=${checkIn}&checkout=${checkOut}&adults=2`);
    await page.waitText(/Select/);
    await page.click(/^Select$/);
    await page.waitText(/Total/);
    await page.click(/^Continue$/);
    await page.waitFor(`location.pathname.startsWith("/book/checkout")`, "checkout without add-ons");
    await page.waitText(/Your details & payment/);
    if (/Add-ons/.test(await page.text())) throw new Error("The steps still show Add-ons.");
  });

  await step("The cart is empty after booking (no double booking on Back)", async () => {
    await page.goto(`/book/checkout/?${ENGINE}`);
    await page.waitText(/Choose a room to start your booking/);
    page.assertNoErrors("empty cart");
  });

  await step("Wrong login code is refused; right one opens My bookings", async () => {
    await page.goto(`/login/?${ENGINE}&next=/bookings`);
    await page.fill(/^Mobile number/, PHONE);
    await page.click(/^Send code/);
    await page.waitText(/Enter the 6-digit code/);
    await page.fill(/^One-time passcode/, "000000");
    await page.click(/^Verify & view bookings/);
    await page.waitText(/isn't right/);
    await page.fill(/^One-time passcode/, "123456");
    await page.click(/^Verify & view bookings/);
    await page.waitFor(`location.pathname.startsWith("/bookings")`, "my bookings");
    await page.waitText(new RegExp(bookingRef));
    await page.shot("14-my-bookings-desktop");
    page.assertNoErrors("login");
  });

  await step("Cancel from My bookings with a code; it moves to Cancelled", async () => {
    await page.click(/^Cancel booking/);
    await page.waitText(/Cancel this booking\?/);
    await page.waitText(/Refund/);
    await page.shot("14-cancel-panel-desktop");
    await page.click(/^Confirm cancellation/);
    await page.waitText(/One last step to cancel/);
    await page.fill(/^One-time passcode/, "123456");
    await page.click(/^Confirm cancellation/);
    await page.waitText(/Your booking is cancelled/);
    await page.click(/^Close$/);
    await page.click(/^Cancelled \(/);
    await page.waitText(new RegExp(bookingRef));
    page.assertNoErrors("cancel");
  });

  await step("Home page: one login shows bookings from every hotel", async () => {
    await page.eval(`localStorage.removeItem("ez-guest:v1")`);
    await page.goto(`/`);
    await page.waitText(/Your bookings, at every hotel/);
    await page.eval(`document.getElementById("bookings").scrollIntoView()`);
    await page.fill(/^Mobile number/, PHONE);
    await page.click(/^Send code/);
    await page.waitText(/Enter the 6-digit code/);
    await page.fill(/^One-time passcode/, "123456");
    await page.click(/^Verify & view bookings/);
    await page.waitText(new RegExp(bookingRef));
    await page.shot("00-home-bookings-desktop");
    page.assertNoErrors("home login");
  });

  await step("A failed payment is not a booking and offers a retry", async () => {
    await page.goto(`/?${stay}`);
    await page.waitText(/Select/);
    await page.click(/^Select$/);
    await page.waitText(/Total/);
    await page.click(/^Continue$/);
    await page.waitFor(`location.pathname.startsWith("/book/addons")`, "add-ons page");
    await page.click(/^Skip add-ons/);
    await page.waitFor(`location.pathname.startsWith("/book/checkout")`, "checkout page");
    await page.fill(/^First name/, "Fail");
    await page.fill(/^Last name/, "Test");
    await page.fill(/^Mobile number$/, PHONE);
    await page.fill(/^Email/, "fail@example.com");
    await page.check(/property rules/);
    await page.click(/^Pay ₹/);
    await page.waitText(/didn.t go through/i, 20_000);
    if (/You're booked/.test(await page.text())) throw new Error("A failed payment showed as booked.");
    await page.waitText(/Retry payment/);
    await page.shot("15-payment-failed-desktop");
    page.assertNoErrors("failed payment");
  });

  await step("Group enquiry validates and sends", async () => {
    await page.goto(`/enquiry/?${ENGINE}`);
    await page.click(/^Send enquiry/);
    await page.waitText(/Please agree so the hotel can reply/);
    await page.fill(/^Full name/, "Aditi Sharma");
    await page.fill(/^Work email/, "aditi@example.com");
    await page.fill(/^Phone number/, PHONE);
    await page.fill(/^Stay dates/, "10–12 Dec 2026");
    await page.fill(/^Rooms \/ guests/, "8 rooms · 16 adults");
    await page.check(/agree to be contacted/);
    await page.click(/^Send enquiry/);
    await page.waitText(/Enquiry sent/);
    page.assertNoErrors("enquiry");
  });

  await step("Hotel's service down shows the error screen", async () => {
    await page.goto(`/?id=demo&hid=demo-error&checkin=${checkIn}&checkout=${checkOut}`);
    await page.waitText(/couldn't load the rooms|try again/i, 15_000);
  });

  await step("Bookings switched off shows the paused message", async () => {
    await page.goto(`/?id=demo&hid=demo-paused&checkin=${checkIn}&checkout=${checkOut}`);
    await page.waitText(/paused/i);
    await page.shot("bookings-paused-desktop");
    page.assertNoErrors("paused");
  });
  // ---------------------------------------------------------------- booking chat (scripted demo agent)
  const CHAT = `[role=dialog][aria-label="Booking assistant"]`;
  /** Click a button inside the chat window whose text matches (the page behind has its own buttons). */
  const chatClick = async (re) => {
    const ok = await page.retry(() => page.eval(`(() => { const b = [...document.querySelectorAll('${CHAT} button')].find((x) => !x.disabled && ${re}.test(x.innerText.trim())); if (!b) return false; b.click(); return true; })()`));
    if (!ok) throw new Error(`Nothing in the chat to click matching ${re}`);
    await sleep(150);
  };

  await step("Booking chat: hotel's look, rooms, details, summary, confirm", async () => {
    await page.size(1440, false);
    await page.goto(`/?${ENGINE}`);
    await page.click(/^Chat with us to book$/);
    await page.waitFor(`!!document.querySelector('${CHAT}')`, "chat window");
    // the hotel's chatbot look: its name, welcome text and colour (#7a1f2b) on the header
    await page.waitText(/Haveli Concierge/);
    await page.waitText(/Namaste! I'm the Haveli's booking assistant/);
    const header = await page.eval(`getComputedStyle(document.querySelector('${CHAT} header')).backgroundColor`);
    if (header !== "rgb(122, 31, 43)") throw new Error(`Header colour is ${header}, not the hotel's chatbot colour.`);
    await page.shotView("20-chat-open-desktop");

    // the stay already on the page is the first suggestion
    if (!(await page.eval(`[...document.querySelectorAll('${CHAT} button')].some((b) => /^Rooms for \\d/.test(b.innerText.trim()))`))) {
      throw new Error("The page's stay isn't offered as a suggestion.");
    }
    await page.fill(/^Message$/, "Rooms for this weekend");
    await page.click(/^Send$/);
    await page.waitText(/Here are our rooms for 2 nights,/);
    await page.shotView("21-chat-rooms-desktop");
    await chatClick(/^Choose$/);
    await page.waitText(/Please send the guest's full name/);
    await page.fill(/^Message$/, "Aditi Sharma, +91 98765 43210, aditi@example.com");
    await page.click(/^Send$/); // the round send button (icon only, named by aria-label)
    await page.waitText(/Please check it and confirm/);
    await page.waitFor(`document.querySelector('${CHAT}').innerText.includes("aditi@example.com")`, "summary with the guest's email");
    await page.shotView("22-chat-summary-desktop");
    await chatClick(/^Confirm booking$/);
    await page.waitText(/You're booked! Your reference is DEMO-AI-/);
    await page.shotView("23-chat-booked-desktop");
    // paid online: the booking card offers the invoice; the bot has no photo or logo, so the bell shows
    await page.waitFor(`[...document.querySelectorAll('${CHAT} button')].some((b) => b.innerText.trim() === "Download invoice")`, "invoice button on the paid chat booking");
    await page.waitFor(`document.querySelector('${CHAT}').innerText.includes("Paid online")`, "paid online in the chat");
    page.assertNoErrors("chat");
  });

  await step("Booking chat: full screen on phones; dates from the engine's calendar", async () => {
    await page.size(390, false);
    await page.goto(`/?${ENGINE}`);
    await page.click(/^Chat with us to book$/);
    await page.waitFor(`!!document.querySelector('${CHAT}')`, "chat window");
    const size = await page.eval(`(() => { const r = document.querySelector('${CHAT}').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height), innerWidth, innerHeight].join(" "); })()`);
    const [w, h, vw, vh] = size.split(" ").map(Number);
    if (Math.abs(w - vw) > 4 || Math.abs(h - vh) > 4) throw new Error(`The chat doesn't fill the phone screen (chat ${w}×${h}, screen ${vw}×${vh}).`);
    if (await page.eval(`!!document.querySelector('button[aria-label="Chat with us to book"]')`)) throw new Error("The chat button shows over the open chat on a phone.");
    await page.click(/^Choose dates$/);
    await page.waitText(/Choose your dates/);
    await page.eval(`(() => { const b = [...document.querySelectorAll('[role=dialog] [role=grid] button')].filter((b) => !b.disabled && !/booked/.test(b.ariaLabel)); const i = b.findLastIndex((x, n) => n < b.length - 1 && x.closest('td').cellIndex <= 3); window.__chatPick = i; b[i].click(); })()`);
    await sleep(150);
    await page.eval(`(() => { const b = [...document.querySelectorAll('[role=dialog] [role=grid] button')].filter((b) => !b.disabled && !/booked/.test(b.ariaLabel)); b[window.__chatPick + 1].click(); })()`);
    await sleep(150);
    await page.click(/^Apply dates/);
    await page.waitText(/Here are our rooms for 1 night,/);
    await page.shotView("24-chat-rooms-mobile");
    page.assertNoErrors("chat mobile");
  });

  await step("Booking chat: no chat button where the chat is off; engine colours without a hotel chatbot", async () => {
    await page.size(1440, false);
    await page.goto(`/?id=demo&hid=demo-paused&checkin=${checkIn}&checkout=${checkOut}`);
    await page.waitText(/paused/i);
    await sleep(1200);
    if (await page.eval(`!!document.querySelector('button[aria-label="Chat with us to book"]')`)) throw new Error("A chat button shows where the chat is off.");
    await page.goto(`/?id=demo&hid=demo-minimal`);
    await page.click(/^Chat with us to book$/);
    await page.waitText(/I can check availability, show you rooms and prices/);
    await page.shotView("25-chat-engine-colours-desktop");
    page.assertNoErrors("chat minimal");
  });
} finally {
  page?.cdp.close();
  browser.kill();
  server.close();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 500).unref();
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed · screenshots in tests/e2e/screenshots/\n`);
process.exit(failed.length ? 1 : 0);
