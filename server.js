const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const { execFile, execFileSync } = require("child_process");

const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const CONFIG_PATH = path.join(
  os.homedir(),
  "Library/Application Support/com.mitchellh.ghostty/config.ghostty"
);
const HOST = "127.0.0.1";
const START_PORT = Number(process.env.PORT || 58631);

const ICONS = [
  { id: "official", name: "Official", asset: "official.png" },
  { id: "blueprint", name: "Blueprint", asset: "blueprint.png" },
  { id: "chalkboard", name: "Chalkboard", asset: "chalkboard.png" },
  { id: "microchip", name: "Microchip", asset: "microchip.png" },
  { id: "glass", name: "Glass", asset: "glass.png" },
  { id: "holographic", name: "Holographic", asset: "holographic.png" },
  { id: "paper", name: "Paper", asset: "paper.png" },
  { id: "retro", name: "Retro", asset: "retro.png" },
  { id: "xray", name: "Xray", asset: "xray.png" }
];

const ICON_IDS = new Set(ICONS.map((icon) => icon.id));

function findGhosttyAppPath() {
  const candidates = [
    process.env.GHOSTTY_APP_PATH,
    "/Applications/Ghostty.app",
    path.join(os.homedir(), "Applications/Ghostty.app")
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "Contents/MacOS/ghostty"))) {
      return candidate;
    }
  }

  try {
    const result = execFileSync(
      "mdfind",
      ["kMDItemCFBundleIdentifier == 'com.mitchellh.ghostty'"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    )
      .split("\n")
      .map((line) => line.trim())
      .find((line) => fs.existsSync(path.join(line, "Contents/MacOS/ghostty")));

    if (result) return result;
  } catch {
    // Spotlight 不可用时继续返回空，由调用方给出清晰错误。
  }

  return null;
}

function getGhosttyBinPath() {
  const appPath = findGhosttyAppPath();
  return appPath ? path.join(appPath, "Contents/MacOS/ghostty") : null;
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body)
  });
  res.end(body);
}

function sendText(res, statusCode, text) {
  res.writeHead(statusCode, { "content-type": "text/plain; charset=utf-8" });
  res.end(text);
}

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function readConfig() {
  if (!fs.existsSync(CONFIG_PATH)) return "";
  return fs.readFileSync(CONFIG_PATH, "utf8");
}

function getCurrentIcon(configText) {
  const match = configText.match(/^\s*macos-icon\s*=\s*([^\s#]+)/m);
  const icon = match ? match[1].trim() : "official";
  return ICON_IDS.has(icon) ? icon : "official";
}

function updateIconInConfig(configText, icon) {
  const iconLine = `macos-icon = ${icon}`;
  if (/^\s*macos-icon\s*=.*$/m.test(configText)) {
    return configText.replace(/^\s*macos-icon\s*=.*$/m, iconLine);
  }

  const trimmedRight = configText.replace(/\s*$/u, "");
  const prefix = trimmedRight.length > 0 ? `${trimmedRight}\n\n` : "";
  return `${prefix}# Ghostty macOS Dock 和应用切换器图标\n${iconLine}\n`;
}

function validateConfig(configText) {
  const ghosttyBinPath = getGhosttyBinPath();
  if (!ghosttyBinPath) {
    throw new Error("找不到 Ghostty。可设置 GHOSTTY_APP_PATH=/path/to/Ghostty.app 后再启动。");
  }

  const tmpPath = path.join(os.tmpdir(), `ghostty-config-${process.pid}-${Date.now()}.ghostty`);
  fs.writeFileSync(tmpPath, configText, "utf8");
  try {
    execFileSync(ghosttyBinPath, ["+validate-config", `--config-file=${tmpPath}`], {
      encoding: "utf8",
      stdio: "pipe"
    });
  } finally {
    fs.rmSync(tmpPath, { force: true });
  }
}

function writeConfig(icon) {
  if (!ICON_IDS.has(icon)) {
    throw new Error(`不支持的图标：${icon}`);
  }

  fs.mkdirSync(path.dirname(CONFIG_PATH), { recursive: true });
  const before = readConfig();
  const after = updateIconInConfig(before, icon);
  validateConfig(after);

  if (fs.existsSync(CONFIG_PATH)) {
    const backupPath = `${CONFIG_PATH}.bak-${new Date().toISOString().replace(/[:.]/g, "-")}`;
    fs.copyFileSync(CONFIG_PATH, backupPath);
  }
  fs.writeFileSync(CONFIG_PATH, after, "utf8");
  return getCurrentIcon(after);
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".html") return "text/html; charset=utf-8";
  if (ext === ".css") return "text/css; charset=utf-8";
  if (ext === ".js") return "application/javascript; charset=utf-8";
  if (ext === ".png") return "image/png";
  if (ext === ".svg") return "image/svg+xml; charset=utf-8";
  return "application/octet-stream";
}

function serveStatic(req, res) {
  const url = new URL(req.url, `http://${HOST}`);
  const pathname = decodeURIComponent(url.pathname);
  const safePath = pathname === "/" ? "/index.html" : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));

  if (!filePath.startsWith(PUBLIC_DIR)) {
    sendText(res, 403, "Forbidden");
    return;
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    sendText(res, 404, "Not found");
    return;
  }

  res.writeHead(200, { "content-type": contentTypeFor(filePath) });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${HOST}`);

    if (req.method === "GET" && url.pathname === "/api/state") {
      const configText = readConfig();
      sendJson(res, 200, {
        icons: ICONS,
        currentIcon: getCurrentIcon(configText),
        configPath: CONFIG_PATH,
        ghosttyAppPath: findGhosttyAppPath(),
        ghosttyInstalled: Boolean(getGhosttyBinPath())
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/icon") {
      const body = await readRequestBody(req);
      const payload = body ? JSON.parse(body) : {};
      const currentIcon = writeConfig(String(payload.icon || ""));
      sendJson(res, 200, {
        ok: true,
        currentIcon,
        message: "已写入配置，重启 Ghostty 后图标会刷新。"
      });
      return;
    }

    if (req.method === "POST" && url.pathname === "/api/open-config") {
      execFile("open", ["-R", CONFIG_PATH]);
      sendJson(res, 200, { ok: true });
      return;
    }

    serveStatic(req, res);
  } catch (error) {
    sendJson(res, 500, {
      ok: false,
      message: error instanceof Error ? error.message : String(error)
    });
  }
});

function listen(port) {
  server.once("error", (error) => {
    if (error.code === "EADDRINUSE" && port < START_PORT + 20) {
      listen(port + 1);
      return;
    }
    throw error;
  });

  server.listen(port, HOST, () => {
    const url = `http://${HOST}:${port}`;
    console.log(`Ghostty 图标切换工具已启动：${url}`);
    if (process.env.NO_OPEN !== "1") {
      execFile("open", [url]);
    }
  });
}

listen(START_PORT);
