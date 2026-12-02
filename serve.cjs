const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { spawn } = require("node:child_process");

const root = __dirname;
const customPort = process.env.SYLVA_PORT || process.env.PORT;
const port = Number(customPort || 8791);
const openBrowser = process.platform === "win32" && process.argv.includes("--open");
const mime = {
  ".html": "text/html; charset=UTF-8",
  ".css": "text/css; charset=UTF-8",
  ".js": "text/javascript; charset=UTF-8",
  ".mjs": "text/javascript; charset=UTF-8",
  ".map": "application/json",
  ".wasm": "application/wasm",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".task": "application/octet-stream",
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1:" + port).pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  const file = path.resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
  const relative = path.relative(root, file);
  if (relative === ".." || relative.startsWith(".." + path.sep) || path.isAbsolute(relative)) {
    res.writeHead(403).end();
    return;
  }
  fs.stat(file, (err, info) => {
    if (err || !info.isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, {
      "Content-Type": mime[path.extname(file)] || "application/octet-stream",
      "Content-Length": info.size,
      "Cache-Control": "no-store",
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Embedder-Policy": "require-corp",
    });
    const stream = fs.createReadStream(file);
    stream.on("error", () => res.destroy());
    stream.pipe(res);
  });
});
let retryPort = openBrowser && !customPort;
server.on("error", error => {
  if (error.code === "EADDRINUSE" && retryPort) {
    retryPort = false;
    server.listen(0, "127.0.0.1");
    return;
  }
  console.error(error.message);
  process.exitCode = 1;
});
server.on("listening", () => {
  const url = "http://127.0.0.1:" + server.address().port + "/";
  console.log("Sylva Hands -> " + url);
  console.log("Keep this window open while using the camera. Press Ctrl+C to stop.");
  if (!openBrowser) return;
  const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide:true, stdio:"ignore" });
  browser.on("error", () => console.log("Open " + url + " in your browser."));
});
server.listen(port, "127.0.0.1");
