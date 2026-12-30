// Drives a build the way a person would and reports what broke.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
const { chromium } = createRequire("/")("playwright");
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg" };
let breakFile = null;
const server = createServer((q, r) => {
  const f = join("dist", new URL(q.url, "http://x").pathname.replace(/\/$/, "/index.html"));
  if (!existsSync(f) || (breakFile && f.includes(breakFile))) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const base = `http://localhost:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
let bad = 0;
const ok = (name, pass, detail = "") => { if (!pass) bad++; console.log(pass ? "ok  " : "FAIL", name, detail); };
async function open(hash, opts = {}) {
  const page = await browser.newPage({ viewport: { width: 700, height: 500 }, ...opts });
  page.errors = [];
  page.on("pageerror", (e) => page.errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()));
  await page.goto(base + hash);
  await page.waitForFunction(() => document.body.dataset.ready === "yes", null, { timeout: 45000 });
  return page;
}
const t = (p) => p.evaluate(() => window.powers.t);
const until = (p, f, arg) => p.waitForFunction(f, arg, { timeout: 12000 }).then(() => true, () => false);

async function desktop() {
  const p = await open("#at80");
  await p.mouse.move(300, 200);
  await p.mouse.wheel(0, 400);
  ok("scrolling down zooms out", await until(p, () => window.powers.t > 8.2));
  await p.locator("#view").press("ArrowDown");
  await p.locator("#in").click();
  ok("Closer goes to the stop below", await until(p, () => Math.abs(window.powers.t - 7.95) < 0.05 || Math.abs(window.powers.t - 7.35) < 0.05), String(await t(p)));
  const r = await p.locator("#ruler .track").boundingBox();
  await p.mouse.click(r.x + r.width - 5, r.y + 5);
  ok("the ruler jumps to the far end", await until(p, () => window.powers.t > 26));
  ok("the caption follows", await until(p, () => document.querySelector("#where").textContent === "The edge of what we can see"));
  await p.locator("#open-versions").click();
  for (const id of ["look-chart", "guide-square", "galaxy-stars", "travel-steps", "earth-today"]) await p.locator(`label:has(#${id})`).click();
  ok("versions reach the address", await until(p, () => ["chart", "square", "stars", "steps", "today"].every((w) => location.hash.includes(w))), await p.evaluate(() => location.hash));
  await p.evaluate(() => window.powers.jump(21.25));
  ok("Stars only is captioned as measured", await until(p, () => document.querySelector("#evidence").dataset.kind === "measured" && document.querySelector("#where").textContent === "The Milky Way"));
  ok("only one power-of-ten guide shows", (await p.locator("#frame").isVisible()) && !(await p.locator("#ruler").isVisible()));
  await p.keyboard.press("Escape");
  ok("Escape closes the panel", await p.locator("#versions").isHidden());
  await p.evaluate(() => window.powers.jump(21));
  await p.waitForTimeout(700);
  ok("Steps settles on a stop", await until(p, () => Math.abs(window.powers.t - 21.25) < 0.03), String(await t(p)));
  ok("no errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.close();
}
async function places() {
  const p = await open("#at30");
  await p.locator("#open-versions").click();
  for (const [id, name] of [["canyon", "Phantom Ranch"], ["pad39a", "Launch Complex 39A"], ["timberline", "Timberline Lodge"]]) {
    await p.locator(`label:has(#place-${id})`).click();
    ok(`start from ${name}`, await until(p, (n) => document.querySelector("#where").textContent === n && document.querySelector("#loading").hidden, name));
  }
  ok("no errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.close();
}
async function phone() {
  const p = await open("#at120", { viewport: { width: 360, height: 700 }, hasTouch: true, isMobile: true });
  const cdp = await p.context().newCDPSession(p);
  const pinch = async (from, to) => {
    const pts = (g) => [{ x: 180, y: 200 - g, id: 0 }, { x: 180, y: 200 + g, id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pts(from) });
    for (let i = 1; i <= 8; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: pts(from + ((to - from) * i) / 8) });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await pinch(130, 40);
  ok("pinching in zooms out", await until(p, () => window.powers.t > 12.6), String(await t(p)));
  const a = await t(p);
  await p.locator("#play").tap();
  ok("Fly out moves by itself", await until(p, (x) => window.powers.t > x + 0.8, a));
  ok("the button says Pause", (await p.locator("#play").textContent()) === "Pause");
  await p.locator("#play").tap();
  ok("nothing is wider than the screen", await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  for (const dial of ["rulers", "map", "cards"]) {
    await p.goto("about:blank"); await p.goto(`${base}#${dial}-at80-then250`);
    await p.waitForFunction(() => document.body.dataset.ready === "yes", null, { timeout: 45000 });
    await p.waitForTimeout(900);
    const bad = await p.evaluate(() => { const b = (q) => document.querySelector(q).getBoundingClientRect(), hit = (a, c) => a.width && c.width && a.left < c.right - 1 && a.right > c.left + 1 && a.top < c.bottom - 1 && a.bottom > c.top + 1;
      const ids = ["header nav", "#caption", "#travel", "#time-ruler", "#map", "#dots"], out = []; for (let i = 0; i < ids.length; i++) for (let j = i + 1; j < ids.length; j++) if (hit(b(ids[i]), b(ids[j]))) out.push(ids[i] + ids[j]); const ticks = [...document.querySelectorAll("#time-ruler span")].map((e) => e.getBoundingClientRect()).filter((q) => q.width).sort((q, r) => q.left - r.left); if (ticks.some((q, i) => i && q.left < ticks[i - 1].right + 3)) out.push("ruler labels touch"); if (document.documentElement.scrollWidth > innerWidth || b("header nav").left < b("h1").right) out.push("too wide"); return out; });
    ok(`phone layout ${dial} has no overlaps`, !bad.length, bad.join());
  }
  await p.locator("#open-versions").tap();
  const small = await p.evaluate(() => [...document.querySelectorAll("button, #versions label")].filter((e) => e.offsetParent !== null || e.closest("#travel")).filter((e) => e.getBoundingClientRect().height < 44).length);
  ok("touch targets are at least 44px", small === 0, `${small} too small`);
  ok("no errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.close();
}
async function timeline() {
  const p = await open("#at80");
  const text = (q) => p.locator(q).textContent(), year = () => p.evaluate(() => window.powers.x);
  await p.locator("#toggle-time").click();
  ok("Time shows the timeline", await p.locator("#time-ruler").isVisible());
  await p.waitForTimeout(500);
  const n = await p.evaluate(() => [1957.7, 1958, 2000, 2027].map((y) => window.powers.satellites(y)));
  ok("satellites by year match the catalogue", n[0] === 0 && n[1] === 2 && n[2] > 2800 && n[2] < 3200 && n[3] > 20000, n.join(" "));
  await p.locator("#in").click();
  ok("Earlier goes to 2019", await until(p, () => document.querySelector("#where").textContent.startsWith("2019")));
  const r = await p.locator("#time-ruler .track").boundingBox();
  await p.mouse.click(r.x + r.width * 0.87, r.y + 10);
  ok("dragging the time ruler changes the year", await until(p, () => /^19[89]\d$/.test(document.querySelector("#where").textContent)), await text("#where"));
  ok("and leaves the scale alone", Math.abs((await t(p)) - 7.95) < 0.05);
  await p.mouse.click(r.x + r.width * 0.45, r.y + 10);
  ok("an empty combination says so", await until(p, () => document.querySelector("#evidence").textContent.length > 5 && Number(window.powers.x) > 0.5));
  await p.evaluate(() => window.powers.jump(18));
  await p.locator("#to-light").click();
  ok("Go to that light finds it", await until(p, () => window.powers.t > 22 && document.querySelector("#to-light").hidden));
  await p.evaluate(() => window.powers.time(1));
  await p.locator("#play").click();
  const a = await year();
  ok("Play runs forward from the Big Bang", await until(p, (x) => window.powers.x < x - 0.05, a));
  await p.locator("#play").click();
  for (const [id, el] of [["dial-map", "#map"], ["dial-cards", "#dots"]]) {
    await p.locator("#open-versions").click(); await p.locator(`label:has(#${id})`).click(); await p.keyboard.press("Escape");
    ok(`${id} replaces the ruler`, (await p.locator(el).isVisible()) && !(await p.locator("#time-ruler").isVisible()));
    if (el === "#map") { const m = await p.locator("#map").boundingBox(); await p.mouse.click(m.x + m.width * 0.5, m.y + m.height * 0.2); ok("the map sets both", await until(p, () => Math.abs(window.powers.x - 0.5) < 0.02 && window.powers.t > 21 && window.powers.t < 23)); }
  }
  await p.locator("#toggle-time").click();
  ok("Time off returns to now", await until(p, () => !location.hash.includes("then") && document.querySelector("#play").textContent.startsWith("Fly")));
  ok("no errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.close();
}
await Promise.all([desktop(), timeline(), places(), phone()].map((x) => x.catch((e) => ok("script", false, e.message.slice(0, 400)))));
breakFile = "gaia.bin";
const p = await open("#at200");
ok("a missing file is reported and the rest still works", (await p.locator("#loading").textContent()).includes("Milky Way") && (await t(p)) > 19);
await browser.close(); server.close();
console.log(bad ? `${bad} FAILED` : "all passed");
process.exitCode = bad ? 1 : 0;
