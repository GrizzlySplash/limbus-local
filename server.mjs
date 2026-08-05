import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const root = fileURLToPath(new URL(".", import.meta.url));
const requestedPort = Number.parseInt(process.argv.find((arg) => /^\d+$/.test(arg)) ?? "4173", 10);
const shouldOpen = process.argv.includes("--open");
const host = "127.0.0.1";
let updateRunning = false;

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
};

function safePath(urlPath) {
  const decoded = decodeURIComponent(urlPath.split("?")[0]);
  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  const target = resolve(root, relative);
  const rootPrefix = root.endsWith(sep) ? root : `${root}${sep}`;
  return target.startsWith(rootPrefix) || target === resolve(root, "index.html") ? target : null;
}

function sendJson(response, status, payload) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  response.end(JSON.stringify(payload));
}

function runDataUpdate() {
  return new Promise((resolveUpdate, rejectUpdate) => {
    const child = spawn(process.execPath, [join(root, "tools", "update-data.mjs")], {
      cwd: root,
      windowsHide: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let output = "";
    const append = (chunk) => {
      output = `${output}${chunk}`.slice(-20000);
    };
    child.stdout.on("data", append);
    child.stderr.on("data", append);
    child.once("error", rejectUpdate);
    child.once("close", (code) => {
      if (code === 0) resolveUpdate(output.trim());
      else rejectUpdate(new Error(output.trim() || `업데이트 도구가 코드 ${code}로 종료되었습니다.`));
    });
  });
}

const server = createServer(async (request, response) => {
  try {
    const requestPath = new URL(request.url ?? "/", `http://${host}`).pathname;
    if (requestPath === "/api/update-data") {
      if (request.method !== "POST") {
        sendJson(response, 405, { ok: false, error: "POST 요청만 사용할 수 있습니다." });
        return;
      }
      if (updateRunning) {
        sendJson(response, 409, { ok: false, error: "이미 도감 데이터를 갱신하고 있습니다." });
        return;
      }
      updateRunning = true;
      try {
        const output = await runDataUpdate();
        sendJson(response, 200, { ok: true, output });
      } catch (error) {
        console.error("Data update failed", error);
        sendJson(response, 500, { ok: false, error: error.message || "도감 데이터를 갱신하지 못했습니다." });
      } finally {
        updateRunning = false;
      }
      return;
    }

    const target = safePath(request.url ?? "/");
    if (!target) {
      response.writeHead(403, { "Content-Type": "text/plain; charset=utf-8" });
      response.end("Forbidden");
      return;
    }

    const info = await stat(target);
    if (!info.isFile()) throw new Error("Not a file");
    const body = await readFile(target);
    response.writeHead(200, {
      "Content-Type": mimeTypes[extname(target).toLowerCase()] ?? "application/octet-stream",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    response.end(body);
  } catch {
    response.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

function listen(port) {
  return new Promise((resolveListen, reject) => {
    const onError = (error) => {
      server.off("listening", onListening);
      reject(error);
    };
    const onListening = () => {
      server.off("error", onError);
      resolveListen(port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    server.listen(port, host);
  });
}

let activePort = requestedPort;
for (let offset = 0; offset < 10; offset += 1) {
  try {
    activePort = await listen(requestedPort + offset);
    break;
  } catch (error) {
    if (error.code !== "EADDRINUSE" || offset === 9) throw error;
  }
}

const url = `http://${host}:${activePort}`;
console.log(`Limbus Local is running at ${url}`);
console.log("Press Ctrl+C to stop.");

if (shouldOpen && process.platform === "win32") {
  const opener = spawn("cmd.exe", ["/c", "start", "", url], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  });
  opener.unref();
}

process.on("SIGINT", () => {
  server.close(() => process.exit(0));
});
