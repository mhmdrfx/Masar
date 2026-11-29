const http = require("http");
const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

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

  const targets = [
    {
      name: "masar-mtr-en.png",
      url: `http://127.0.0.1:${PORT}/?lang=en&theme=dark&tab=mtr&trace=1&nosplash=1`,
      width: 1320,
      height: 1040,
    },
    {
      name: "masar-speed-dial-en.png",
      url: `http://127.0.0.1:${PORT}/?lang=en&theme=dark&tab=speed&speed=download&nosplash=1`,
      width: 1320,
      height: 1080,
    },
    {
      name: "masar-speed-score-en.png",
      url: `http://127.0.0.1:${PORT}/?lang=en&theme=dark&tab=speed&speed=complete&nosplash=1`,
      width: 1320,
      height: 920,
    },
    {
      name: "masar-mtr-ar.png",
      url: `http://127.0.0.1:${PORT}/?lang=ar&theme=dark&tab=mtr&trace=1&nosplash=1`,
      width: 1320,
      height: 1040,
    },
    {
      name: "masar-speed-dial-ar.png",
      url: `http://127.0.0.1:${PORT}/?lang=ar&theme=dark&tab=speed&speed=download&nosplash=1`,
      width: 1320,
      height: 1080,
    },
    {
      name: "masar-speed-score-ar.png",
      url: `http://127.0.0.1:${PORT}/?lang=ar&theme=dark&tab=speed&speed=complete&nosplash=1`,
      width: 1320,
      height: 920,
    },
  ];

  for (const t of targets) {
    const outPath = path.join(OUT_DIR, t.name);
    console.log(`Capturing ${t.name} from ${t.url} ...`);

    const args = [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--force-prefers-reduced-motion",
      `--window-size=${t.width},${t.height}`,
      "--force-device-scale-factor=2",
      "--hide-scrollbars",
      `--screenshot=${outPath}`,
      t.url,
    ];

    try {
      await runChromeCapture(args);
      if (fs.existsSync(outPath)) {
        const sz = fs.statSync(outPath).size;
        console.log(`✓ Generated ${t.name} (${Math.round(sz / 1024)} KB)`);
      } else {
        console.error(`✗ File not created: ${outPath}`);
      }
    } catch (err) {
      console.error(`Error capturing ${t.name}:`, err.message);
    }
  }

  server.close(() => {
    console.log("Server closed. All screenshots captured successfully.");
    process.exit(0);
  });
});
