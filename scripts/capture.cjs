const http = require("http");
const fs = require("fs");
const path = require("path");
const os = require("os");
const { execFile } = require("child_process");
const { encodeGif } = require("./gif.cjs");

const DIST_DIR = path.resolve(__dirname, "..", "frontend", "dist");
const OUT_DIR = path.resolve(__dirname, "..", "docs", "screenshots");
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";

if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

const server = http.createServer((req, res) => {
  const rawUrlPath = (req.url || "/").split("?")[0];
  let safeRel = "/";
  try {
    safeRel = decodeURIComponent(rawUrlPath);
  } catch (_) {
    res.writeHead(400);
    res.end("Bad Request");
    return;
  }
  const candidate = path.resolve(DIST_DIR, "." + (safeRel === "/" ? "/index.html" : safeRel));
  const insideDist =
    candidate === DIST_DIR || candidate.startsWith(DIST_DIR + path.sep);
  let filePath =
    insideDist && fs.existsSync(candidate) && fs.statSync(candidate).isFile()
      ? candidate
      : path.join(DIST_DIR, "index.html");

  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || "application/octet-stream";

  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404);
      res.end("Not Found");
      return;
    }
    res.writeHead(200, { "Content-Type": mime });
    res.end(data);
  });
});

const PORT = 43210;
const SECONDS = 60;

function runChromeCapture(args) {
  return new Promise((resolve, reject) => {
    execFile(CHROME_PATH, args, { timeout: 20000 }, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve({ stdout, stderr });
    });
  });
}

server.listen(PORT, "127.0.0.1", async () => {
  console.log(`Preview server listening on http://127.0.0.1:${PORT}`);

  const shot = (name, query) => ({
    name,
    url: `http://127.0.0.1:${PORT}/?nosplash=1&${query}`,
    width: 1180,
    height: 790,
  });

  const targets = [
    ...["en", "ar"].flatMap((lang) => [
      shot(`masar-speed-live-${lang}.png`, `lang=${lang}&theme=charcoal&tab=speed&speed=download`),
      shot(`masar-speed-score-${lang}.png`, `lang=${lang}&theme=charcoal&tab=speed&speed=complete`),
    ]),
  ];

  const capture = (t, outPath, scale, profile) =>
    runChromeCapture([
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--force-prefers-reduced-motion",
      "--virtual-time-budget=1500",
      `--user-data-dir=${profile}`,
      `--window-size=${t.width},${t.height}`,
      `--force-device-scale-factor=${scale}`,
      "--hide-scrollbars",
      "--disable-lcd-text",
      `--screenshot=${outPath}`,
      t.url,
    ]);

  const work = fs.mkdtempSync(path.join(os.tmpdir(), "masar-capture-"));
  const done = (name) => console.log(`✓ ${name} (${Math.round(fs.statSync(path.join(OUT_DIR, name)).size / 1024)} KB)`);

  try {
    for (const t of targets) {
      await capture(t, path.join(OUT_DIR, t.name), 2, path.join(work, "profile-0"));
      done(t.name);
    }

    // One frame for each second of a one-minute trace, played four times faster.
    for (const lang of ["en", "ar"]) {
      const name = `masar-trace-${lang}.gif`;
      const ticks = Array.from({ length: SECONDS }, (_, i) => i + 1);
      const frame = (tick) => path.join(work, `${lang}-${tick}.png`);
      const queue = [...ticks];
      await Promise.all(
        Array.from({ length: 6 }, async (_, worker) => {
          for (let tick = queue.shift(); tick; tick = queue.shift()) {
            const query = `lang=${lang}&theme=charcoal&tab=mtr&trace=1&tick=${tick}`;
            await capture(shot("", query), frame(tick), 1.5, path.join(work, `profile-${worker}`));
          }
        })
      );
      // The full result comes first: it is what people see when they turn animation off.
      const order = [SECONDS, ...ticks.slice(0, -1)];
      const gif = encodeGif(
        order.map((tick) => fs.readFileSync(frame(tick))),
        order.map((tick) => (tick === SECONDS ? 3000 : 250))
      );
      fs.writeFileSync(path.join(OUT_DIR, name), gif);
      done(name);
    }
  } catch (err) {
    console.error("Capture failed:", err.message);
    process.exitCode = 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }

  server.close(() => {
    process.exit();
  });
});
