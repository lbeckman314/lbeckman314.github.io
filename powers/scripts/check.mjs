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
  await p.locator("#open-versions").tap();
  const small = await p.evaluate(() => [...document.querySelectorAll("button, #versions label")].filter((e) => e.offsetParent !== null || e.closest("#travel")).filter((e) => e.getBoundingClientRect().height < 44).length);
  ok("touch targets are at least 44px", small === 0, `${small} too small`);
  ok("no errors", !p.errors.length, p.errors.join(" | ").slice(0, 300));
  await p.close();
}
await Promise.all([desktop(), places(), phone()].map((x) => x.catch((e) => ok("script", false, e.message.slice(0, 400)))));
breakFile = "gaia.bin";
const p = await open("#at200");
ok("a missing file is reported and the rest still works", (await p.locator("#loading").textContent()).includes("Milky Way") && (await t(p)) > 19);
await browser.close(); server.close();
console.log(bad ? `${bad} FAILED` : "all passed");
process.exitCode = bad ? 1 : 0;
