// Draws the app icon in the charcoal theme colours and writes build/appicon.png and
// build/windows/icon.ico. Run: node scripts/icon.cjs
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const BUILD_DIR = path.resolve(__dirname, "..", "build");
const ICO_SIZES = [16, 32, 48, 64, 128, 256];
const PNG_SIZE = 512;

// --panel and --accent of the charcoal theme, and the wave from ui/Logo.jsx.
const TILE = "#1f1f1d";
const ACCENT = "#dc8f5c";
const WAVE =
  "M18 72C18 42 25 24 35 24C45 24 47 52 50 52C53 52 55 24 65 24C75 24 82 42 82 72C74 72 69 58 65 40C61 52 57 69 50 69C43 69 39 52 35 40C31 58 26 72 18 72Z";

const page = `<!doctype html><body><script>
const out = {};
for (const size of ${JSON.stringify([...ICO_SIZES, PNG_SIZE])}) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d");
  g.scale(size / 100, size / 100);
  // Small sizes use the whole square and a slightly larger wave so it stays readable.
  const small = size <= 48;
  const inset = small ? 0 : 2;
  g.fillStyle = "${TILE}";
  g.beginPath();
  g.roundRect(inset, inset, 100 - inset * 2, 100 - inset * 2, small ? 20 : 23);
  g.fill();
  const k = small ? 1.06 : 0.92;
  g.translate(50, 50);
  g.scale(k, k);
  g.translate(-50, -48);
  g.fillStyle = "${ACCENT}";
  g.fill(new Path2D("${WAVE}"));
  out[size] = c.toDataURL("image/png").split(",")[1];
}
document.body.innerHTML = "<pre>" + JSON.stringify(out) + "</pre>";
</script></body>`;

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "masar-icon-"));
let images;
try {
  const file = path.join(tmp, "icon.html");
  fs.writeFileSync(file, page);
  const dom = execFileSync(
    CHROME_PATH,
    ["--headless=new", "--disable-gpu", `--user-data-dir=${path.join(tmp, "profile")}`, "--dump-dom", `file:///${file.replace(/\\/g, "/")}`],
    { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "ignore"] }
  );
  const match = dom.match(/<pre>(.*?)<\/pre>/s);
  if (!match) throw new Error("Chrome returned no image data");
  images = JSON.parse(match[1]);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
}

const png = (size) => Buffer.from(images[size], "base64");
fs.writeFileSync(path.join(BUILD_DIR, "appicon.png"), png(PNG_SIZE));

const header = Buffer.alloc(6 + 16 * ICO_SIZES.length);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(ICO_SIZES.length, 4);
let offset = header.length;
ICO_SIZES.forEach((size, i) => {
  const at = 6 + 16 * i;
  const data = png(size);
  header.writeUInt8(size % 256, at); // 256 is stored as 0
  header.writeUInt8(size % 256, at + 1);
  header.writeUInt16LE(1, at + 4);
  header.writeUInt16LE(32, at + 6);
  header.writeUInt32LE(data.length, at + 8);
  header.writeUInt32LE(offset, at + 12);
  offset += data.length;
});
fs.writeFileSync(path.join(BUILD_DIR, "windows", "icon.ico"), Buffer.concat([header, ...ICO_SIZES.map(png)]));
console.log("Wrote build/appicon.png and build/windows/icon.ico");
