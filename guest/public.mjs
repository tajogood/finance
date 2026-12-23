import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomBytes, createHash } from "node:crypto";
const state = process.env.STATE_DIRECTORY;
const db = state ? new DatabaseSync(path.join(state, "finance.sqlite")) : null;
db?.exec(`PRAGMA journal_mode=WAL;PRAGMA busy_timeout=3000;PRAGMA max_page_count=262144;
CREATE TABLE IF NOT EXISTS snapshots(owner TEXT,kind TEXT,rev INTEGER,at INTEGER,data TEXT,PRIMARY KEY(owner,kind,rev));`);
const limits = {
  models: 4000000,
  work: 4000000,
  favorites: 300000,
  ipo: 250000,
};
async function storage(req, res, operator) {
  const send = (s, d = {}) => {
    res.writeHead(s, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json",
    });
    res.end(JSON.stringify(d));
  };
  if (!db) return send(503);
  if (
    req.headers["x-larix"] !== "1" ||
    (req.headers["sec-fetch-site"] &&
      req.headers["sec-fetch-site"] !== "same-origin") ||
    (req.headers.origin && req.headers.origin !== "http://" + req.headers.host)
  )
    return send(403);
  if (operator && req.headers.host !== "127.0.0.1:18763") return send(403);
  let token = (req.headers.cookie || "").match(
    /(?:^|; *)larix_session=([a-f0-9]{64})(?:;|$)/,
  )?.[1];
  if (!operator && !token) {
    if (req.method !== "GET") return send(401);
    token = randomBytes(32).toString("hex");
    res.setHeader(
      "Set-Cookie",
      "larix_session=" +
        token +
        "; Path=/; SameSite=Strict; HttpOnly; Max-Age=31536000",
    );
  }
  const owner = operator
    ? "operator"
    : createHash("sha256").update(token).digest("hex");
  const latest = db.prepare(
    "SELECT rev,at,data FROM snapshots WHERE owner=? AND kind=? ORDER BY rev DESC LIMIT 1",
  );
  if (req.method === "GET") {
    const entries = {};
    for (const k of Object.keys(limits)) {
      const row = latest.get(owner, k);
      if (row) entries[k] = row;
    }
    const history = db
      .prepare(
        "SELECT rev,at,data FROM snapshots WHERE owner=? AND kind='ipo' ORDER BY rev DESC LIMIT 12",
      )
      .all(owner);
    return send(200, { operator, entries, history });
  }
  if (req.method !== "POST") return send(405);
  let parts = [],
    size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4600000) return send(413);
    parts.push(chunk);
  }
  const { kind, base, data } = JSON.parse(Buffer.concat(parts).toString());
  if (
    !Object.hasOwn(limits, kind) ||
    typeof data !== "string" ||
    !Number.isSafeInteger(base)
  )
    return send(400);
  if (Buffer.byteLength(data) > limits[kind]) return send(413);
  const parsed = JSON.parse(data);
  if (
    kind === "ipo"
      ? !Array.isArray(parsed?.items) || !parsed.items[parsed.id]?.s
      : !Array.isArray(parsed)
  )
    return send(400);
  if ((latest.get(owner, kind)?.rev || 0) !== base) return send(409);
  const rev = base + 1,
    at = Date.now();
  db.exec("BEGIN IMMEDIATE");
  try {
    db.prepare("INSERT INTO snapshots VALUES (?,?,?,?,?)").run(
      owner,
      kind,
      rev,
      at,
      data,
    );
    db.prepare("DELETE FROM snapshots WHERE owner=? AND kind=? AND rev<=?").run(
      owner,
      kind,
      rev - (kind === "ipo" ? 12 : 1),
    );
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
  send(200, { rev, at });
}

const mime = {
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".css": "text/css",
  ".html": "text/html",
  ".svg": "image/svg+xml",
  ".json": "application/json",
  ".txt": "text/plain",
};
const files = new Map();
for (const name of fs.readdirSync("web", { recursive: true })) {
  const file = "web/" + name,
    stat = fs.lstatSync(file);
  if (stat.isFile() && mime[path.extname(file)])
    files.set("/" + name, { file, size: stat.size });
}
files.set("/", files.get("/index.html"));
const create = (operator = false) =>
  http.createServer((req, res) => {
    if (req.url === "/api/storage")
      return storage(req, res, operator).catch(() => {
        if (!res.headersSent) res.writeHead(500);
        res.end();
      });
    const stop = (n) => {
      res.writeHead(n);
      res.end();
    };
    if (!["GET", "HEAD"].includes(req.method)) return stop(405);
    const target = files.get(req.url.split("?")[0]);
    if (!target) return stop(404);
    const { file, size } = target;
    res.writeHead(200, {
      "Content-Type": mime[path.extname(file)] + "; charset=utf-8",
      "Content-Length": size,
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy":
        (operator?"connect-src self http://127.0.0.1:18762; ":"")+"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; script-src 'self' 'wasm-unsafe-eval'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'",
      "Cache-Control": file.startsWith("web/assets/")
        ? "public,max-age=86400"
        : "no-cache",
    });
    if (req.method === "HEAD") return res.end();
    const stream = fs.createReadStream(file);
    res.on("close", () => stream.destroy());
    stream.on("error", () => res.destroy()).pipe(res);
  });
const server = create();
server.maxConnections = 256;
server.listen(80, "0.0.0.0");

if (db) create(true).listen(18763, "127.0.0.1");
