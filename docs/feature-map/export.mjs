// Exports the feature map to a high-resolution PNG poster and a multi-page PDF.
// Uses the locally installed Google Chrome through the DevTools protocol (Node 22+, no packages).
//
//   node docs/feature-map/export.mjs
//
// Output: docs/feature-map/exports/jyotish-kalash-feature-map.{png,pdf}

import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const page = pathToFileURL(join(here, "index.html")).href;
const out = join(here, "exports");
const chromePath =
  process.env.CHROME_PATH ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const SCALE = 2; // PNG device pixel ratio
const POSTER_WIDTH = 2400; // CSS px

const profile = mkdtempSync(join(tmpdir(), "jk-map-"));
const chrome = spawn(
  chromePath,
  [
    "--headless=new",
    "--remote-debugging-port=0",
    `--user-data-dir=${profile}`,
    "--allow-file-access-from-files",
    "--hide-scrollbars",
    "--no-first-run",
    "about:blank",
  ],
  { stdio: ["ignore", "ignore", "pipe"] },
);

const wsUrl = await new Promise((resolve, reject) => {
  let buf = "";
  chrome.stderr.on("data", (d) => {
    buf += d;
    const m = buf.match(/DevTools listening on (ws:\/\/\S+)/);
    if (m) resolve(m[1]);
  });
  chrome.on("exit", () => reject(new Error("Chrome exited early")));
});

const browser = new WebSocket(wsUrl);
await new Promise((r) => browser.addEventListener("open", r, { once: true }));
let seq = 0;
const pending = new Map();
const listeners = [];
browser.addEventListener("message", (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(msg.error.message)) : resolve(msg.result);
  } else if (msg.method) listeners.forEach((l) => l(msg));
});
const send = (method, params = {}, sessionId) =>
  new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    browser.send(JSON.stringify({ id, method, params, sessionId }));
  });

async function openPage(url, width, height) {
  const { targetId } = await send("Target.createTarget", {
    url: "about:blank",
  });
  const { sessionId } = await send("Target.attachToTarget", {
    targetId,
    flatten: true,
  });
  const s = (m, p) => send(m, p, sessionId);
  await s("Page.enable");
  await s("Runtime.enable");
  await s("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: SCALE,
    mobile: false,
  });
  const loaded = new Promise((r) =>
    listeners.push(
      (m) =>
        m.sessionId === sessionId && m.method === "Page.loadEventFired" && r(),
    ),
  );
  await s("Page.navigate", { url });
  await loaded;
  // wait for render + fonts
  await s("Runtime.evaluate", {
    expression:
      "new Promise(r => { const t = () => document.documentElement.dataset.ready ? document.fonts.ready.then(() => setTimeout(r, 400)) : setTimeout(t, 50); t(); })",
    awaitPromise: true,
  });
  return s;
}

try {
  // PNG poster
  const s1 = await openPage(`${page}?mode=poster`, POSTER_WIDTH, 1200);
  const { result } = await s1("Runtime.evaluate", {
    expression: "Math.ceil(document.documentElement.scrollHeight)",
    returnByValue: true,
  });
  const h = result.value;
  await s1("Emulation.setDeviceMetricsOverride", {
    width: POSTER_WIDTH,
    height: h,
    deviceScaleFactor: SCALE,
    mobile: false,
  });
  await new Promise((r) => setTimeout(r, 500));
  const png = await s1("Page.captureScreenshot", {
    format: "png",
    captureBeyondViewport: true,
    clip: { x: 0, y: 0, width: POSTER_WIDTH, height: h, scale: 1 },
  });
  writeFileSync(
    join(out, "jyotish-kalash-feature-map.png"),
    Buffer.from(png.data, "base64"),
  );
  console.log(`PNG  ${POSTER_WIDTH * SCALE} x ${h * SCALE}px`);

  // PDF (A4 landscape, page size from the CSS @page rule)
  const s2 = await openPage(page, 1280, 900);
  await s2("Emulation.setEmulatedMedia", { media: "print" });
  const pdf = await s2("Page.printToPDF", {
    printBackground: true,
    preferCSSPageSize: true,
    displayHeaderFooter: true,
    headerTemplate: "<span></span>",
    footerTemplate:
      '<div style="width:100%;font-size:8px;color:#5e5b78;font-family:sans-serif;padding:0 12mm;display:flex;justify-content:space-between"><span>Jyotish Kalash · Complete Feature Map</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
  });
  writeFileSync(
    join(out, "jyotish-kalash-feature-map.pdf"),
    Buffer.from(pdf.data, "base64"),
  );
  console.log("PDF  written");
} finally {
  browser.close();
  chrome.kill();
  setTimeout(() => rmSync(profile, { recursive: true, force: true }), 300);
}
