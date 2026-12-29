// Screenshots of a running build, several at once.
//   node scripts/shots.mjs <out dir> [--phone] [--sheet name.jpg] <hash> <hash> ...
// A hash is the app's own address, e.g. chart-square-at212.
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname, join } from "node:path";
import sharp from "sharp";
const { chromium } = createRequire("/")("playwright");
const args = process.argv.slice(2), out = args.shift();
const phone = args.includes("--phone"), sheet = args.includes("--sheet") ? args[args.indexOf("--sheet") + 1] : null;
const hashes = args.filter((a) => !a.startsWith("--") && a !== sheet);
mkdirSync(out, { recursive: true });
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".jpg": "image/jpeg", ".woff2": "font/woff2" };
const server = createServer((q, r) => {
  const f = join("dist", decodeURIComponent(new URL(q.url, "http://x").pathname).replace(/\/$/, "/index.html"));
  if (!existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" }).end(readFileSync(f));
}).listen(0);
await new Promise((ok) => server.once("listening", ok));
const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const size = phone ? { width: 390, height: 844 } : { width: 1200, height: 750 };
const files = [], queue = hashes.map((h, i) => [h, i]);
async function worker() {
  const page = await browser.newPage({ viewport: size, deviceScaleFactor: 1, reducedMotion: "reduce", hasTouch: phone, isMobile: phone });
  page.on("console", (m) => m.type() === "error" && console.log("console:", m.text().slice(0, 300)));
  page.on("pageerror", (e) => console.log("pageerror:", e.message));
  for (let job; (job = queue.shift()); ) {
    const [h, i] = job, file = join(out, `${phone ? "phone-" : ""}${h}.png`);
    await page.goto("about:blank");
    await page.goto(`http://localhost:${server.address().port}/#${h}`);
    await page.waitForFunction(() => document.body.dataset.ready === "yes", null, { timeout: 50000 }).catch(() => console.log("not ready:", h));
    await page.waitForTimeout(1300);
    await page.screenshot({ path: file, timeout: 40000 });
    files[i] = file;
  }
  await page.close();
}
await Promise.all([worker(), worker(), worker(), worker()].slice(0, hashes.length));
await browser.close(); server.close();
if (sheet) {
  const cols = phone ? 4 : 2, w = phone ? 390 : 800, h = Math.round((w * size.height) / size.width);
  await sharp({ create: { width: cols * w, height: Math.ceil(files.length / cols) * h, channels: 3, background: "#555" } })
    .composite(await Promise.all(files.map(async (f, i) => ({ input: await sharp(f).resize(w - 6, h - 6).toBuffer(), left: (i % cols) * w, top: Math.floor(i / cols) * h })))).jpeg({ quality: 82 }).toFile(join(out, sheet));
}
