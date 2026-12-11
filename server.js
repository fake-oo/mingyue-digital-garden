"use strict";

const http = require("node:http");
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");

const APP_ROOT = __dirname;
const WORKSPACE_ROOT = path.resolve(APP_ROOT, "..");
const DATA_DIR = path.resolve(process.env.MINGYUE_DATA_DIR || path.join(APP_ROOT, "data"));
const CONTENT_FILE = path.join(DATA_DIR, "content.json");
const SOCIAL_FILE = path.join(DATA_DIR, "social.json");
const PORT = Number(process.env.PORT) || 4173;
const HOST = process.env.HOST || "127.0.0.1";
const ADMIN_TOKEN = process.env.MINGYUE_ADMIN_TOKEN || "mingyue-local-admin";
const MAX_BODY_BYTES = 3 * 1024 * 1024;

const MIME_TYPES = {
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
  ".md": "text/markdown; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2"
};

const rateLimits = new Map();
let writeQueue = Promise.resolve();

function sendJson(response, status, payload) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  response.end(body);
}

function sendText(response, status, body, contentType = "text/plain; charset=utf-8") {
  response.writeHead(status, {
    "Content-Type": contentType,
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store"
  });
  response.end(body);
}

function redirect(response, location) {
  response.writeHead(302, {
    Location: location,
    "Cache-Control": "no-store"
  });
  response.end();
}

async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fsp.readFile(filePath, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" && fallback !== undefined) {
      return fallback;
    }
    throw error;
  }
}

function queueJsonWrite(filePath, value) {
  const payload = `${JSON.stringify(value, null, 2)}\n`;
  writeQueue = writeQueue.then(async () => {
    await fsp.mkdir(path.dirname(filePath), { recursive: true });
    const temporaryPath = `${filePath}.${process.pid}.tmp`;
    await fsp.writeFile(temporaryPath, payload, "utf8");
    await fsp.rename(temporaryPath, filePath);
  });
  return writeQueue;
}

async function readBody(request) {
  const chunks = [];
  let size = 0;

  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) {
      const error = new Error("请求内容过大");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  if (!chunks.length) {
    return {};
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("请求 JSON 无效");
    error.statusCode = 400;
    throw error;
  }
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));
  if (leftBuffer.length !== rightBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(leftBuffer, rightBuffer);
}

function requestToken(request) {
  const authorization = request.headers.authorization || "";
  if (authorization.startsWith("Bearer ")) {
    return authorization.slice(7);
  }
  return request.headers["x-admin-token"] || "";
}

function requireAdmin(request, response) {
  if (safeEqual(requestToken(request), ADMIN_TOKEN)) {
    return true;
  }
  sendJson(response, 401, { error: "管理令牌无效或已过期" });
  return false;
}

function clientIdentifier(request, clientId) {
  if (clientId && String(clientId).length <= 100) {
    return `client:${clientId}`;
  }
  const forwarded = request.headers["x-forwarded-for"];
  const address = String(forwarded || request.socket.remoteAddress || "unknown").split(",")[0].trim();
  return `ip:${crypto.createHash("sha256").update(address).digest("hex").slice(0, 24)}`;
}

function checkRateLimit(request, bucket, limit, windowMs) {
  const key = `${bucket}:${clientIdentifier(request)}`;
  const now = Date.now();
  const current = rateLimits.get(key);

  if (!current || current.resetAt <= now) {
    rateLimits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }

  if (current.count >= limit) {
    return false;
  }

  current.count += 1;
  return true;
}

function cleanText(value, maxLength) {
  return String(value || "").trim().slice(0, maxLength);
}

function targetKey(type, id) {
  return `${type}:${id}`;
}

function findTarget(content, type, id) {
  if (type === "project") {
    return content.projects.find((project) => project.id === id);
  }
  if (type === "note") {
    return content.notes.find((note) => note.id === id);
  }
  return null;
}

function publicSocial(social) {
  return {
    likes: social.likes || {},
    comments: (social.comments || []).filter((comment) => comment.status === "approved"),
    updatedAt: social.updatedAt || null
  };
}

function resolveStaticPath(pathname) {
  const decoded = decodeURIComponent(pathname);

  if (decoded === "/" || decoded === "/index.html" || decoded === "/digital-garden/") {
    return path.join(APP_ROOT, "index.html");
  }

  if (decoded === "/styles.css" || decoded === "/app.js") {
    return path.join(APP_ROOT, decoded.slice(1));
  }

  if (decoded.startsWith("/assets/")) {
    return safeJoin(path.join(APP_ROOT, "assets"), decoded.slice("/assets/".length));
  }

  if (decoded.startsWith("/digital-garden/assets/")) {
    return safeJoin(path.join(APP_ROOT, "assets"), decoded.slice("/digital-garden/assets/".length));
  }

  if (decoded.startsWith("/demos/") || decoded.startsWith("/digital-garden/demos/")) {
    const relative = decoded.startsWith("/demos/")
      ? decoded.slice("/demos/".length)
      : decoded.slice("/digital-garden/demos/".length);
    return safeJoin(path.join(APP_ROOT, "demos"), relative);
  }

  if (decoded === "/data/content.json") {
    return path.join(DATA_DIR, "content.json");
  }

  if (decoded === "/data/social.json") {
    return path.join(DATA_DIR, "social.json");
  }

  const publicRoots = [
    ["/personal-os/", path.join(WORKSPACE_ROOT, "personal-os")],
    ["/reading-system/", path.join(WORKSPACE_ROOT, "reading-system")],
    ["/codex-shop/", path.join(WORKSPACE_ROOT, "codex-shop")]
  ];

  for (const [prefix, root] of publicRoots) {
    if (decoded.startsWith(prefix)) {
      return safeJoin(root, decoded.slice(prefix.length));
    }
  }

  return null;
}

function safeJoin(root, relativePath) {
  const resolvedRoot = path.resolve(root);
  const target = path.resolve(resolvedRoot, relativePath);
  if (target !== resolvedRoot && !target.startsWith(`${resolvedRoot}${path.sep}`)) {
    return null;
  }
  return target;
}

async function serveStatic(request, response, pathname) {
  if (pathname === "/favicon.ico") {
    response.writeHead(204);
    response.end();
    return;
  }

  const filePath = resolveStaticPath(pathname);
  if (!filePath) {
    sendText(response, 404, "Not found");
    return;
  }

  let stat;
  try {
    stat = await fsp.stat(filePath);
  } catch {
    sendText(response, 404, "Not found");
    return;
  }

  if (!stat.isFile()) {
    sendText(response, 404, "Not found");
    return;
  }

  const extension = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[extension] || "application/octet-stream";
  response.writeHead(200, {
    "Content-Type": contentType,
    "Content-Length": stat.size,
    "Cache-Control": extension === ".html" ? "no-cache" : "public, max-age=300",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin"
  });

  if (request.method === "HEAD") {
    response.end();
    return;
  }

  fs.createReadStream(filePath).pipe(response);
}

async function createContentBackup() {
  const backupDir = path.join(DATA_DIR, "backups");
  await fsp.mkdir(backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const source = await fsp.readFile(CONTENT_FILE);
  await fsp.writeFile(path.join(backupDir, `content-${stamp}.json`), source);
}

async function handleApi(request, response, pathname) {
  if (request.method === "GET" && pathname === "/api/health") {
    sendJson(response, 200, {
      ok: true,
      service: "mingyue-digital-garden",
      apiOnline: true
    });
    return;
  }

  if (request.method === "GET" && pathname === "/api/content") {
    sendJson(response, 200, await readJson(CONTENT_FILE));
    return;
  }

  if (request.method === "GET" && pathname === "/api/social") {
    sendJson(response, 200, publicSocial(await readJson(SOCIAL_FILE, { likes: {}, comments: [] })));
    return;
  }

  if (request.method === "POST" && pathname === "/api/admin/verify") {
    if (!requireAdmin(request, response)) {
      return;
    }
    sendJson(response, 200, { ok: true });
    return;
  }

  if (request.method === "POST" && pathname === "/api/likes") {
    if (!checkRateLimit(request, "like", 30, 10 * 60 * 1000)) {
      sendJson(response, 429, { error: "操作过于频繁，请稍后再试" });
      return;
    }

    const body = await readBody(request);
    const type = cleanText(body.targetType, 20);
    const id = cleanText(body.targetId, 120);
    const content = await readJson(CONTENT_FILE);
    if (!findTarget(content, type, id)) {
      sendJson(response, 404, { error: "目标内容不存在" });
      return;
    }

    const social = await readJson(SOCIAL_FILE, { likes: {}, comments: [], proposals: [] });
    social.likes ||= {};
    social.likeActors ||= {};
    const key = targetKey(type, id);
    const actor = clientIdentifier(request, body.clientId);
    const actors = Array.isArray(social.likeActors[key]) ? social.likeActors[key] : [];
    if (actors.includes(actor)) {
      sendJson(response, 200, { liked: true, count: Number(social.likes[key]) || actors.length });
      return;
    }

    actors.push(actor);
    social.likeActors[key] = actors;
    social.likes[key] = actors.length;
    social.updatedAt = new Date().toISOString();
    await queueJsonWrite(SOCIAL_FILE, social);
    sendJson(response, 200, { liked: true, count: social.likes[key] });
    return;
  }

  if (request.method === "POST" && pathname === "/api/comments") {
    if (!checkRateLimit(request, "comment", 8, 10 * 60 * 1000)) {
      sendJson(response, 429, { error: "提交过于频繁，请稍后再试" });
      return;
    }

    const body = await readBody(request);
    const type = cleanText(body.targetType, 20);
    const id = cleanText(body.targetId, 120);
    const name = cleanText(body.name, 40);
    const text = cleanText(body.body, 2000);
    const rating = body.rating ? Math.min(5, Math.max(1, Number(body.rating))) : null;
    const content = await readJson(CONTENT_FILE);

    if (!findTarget(content, type, id)) {
      sendJson(response, 404, { error: "目标内容不存在" });
      return;
    }
    if (name.length < 1 || text.length < 2) {
      sendJson(response, 400, { error: "请填写称呼和评价内容" });
      return;
    }

    const social = await readJson(SOCIAL_FILE, { likes: {}, comments: [], proposals: [] });
    social.comments ||= [];
    const comment = {
      id: crypto.randomUUID(),
      targetType: type,
      targetId: id,
      name,
      body: text,
      rating,
      status: "approved",
      createdAt: new Date().toISOString()
    };
    social.comments.push(comment);
    social.updatedAt = new Date().toISOString();
    await queueJsonWrite(SOCIAL_FILE, social);
    sendJson(response, 201, comment);
    return;
  }

  if (request.method === "POST" && pathname === "/api/proposals") {
    if (!checkRateLimit(request, "proposal", 5, 15 * 60 * 1000)) {
      sendJson(response, 429, { error: "提交过于频繁，请稍后再试" });
      return;
    }

    const body = await readBody(request);
    const type = cleanText(body.targetType, 20);
    const id = cleanText(body.targetId, 120);
    const name = cleanText(body.name, 40);
    const message = cleanText(body.body, 2000);
    const proposedMarkdown = String(body.proposedMarkdown || "").slice(0, 30000);
    const content = await readJson(CONTENT_FILE);

    if (!findTarget(content, type, id)) {
      sendJson(response, 404, { error: "目标内容不存在" });
      return;
    }
    if (name.length < 1 || message.length < 5) {
      sendJson(response, 400, { error: "请填写称呼和协作说明" });
      return;
    }

    const social = await readJson(SOCIAL_FILE, { likes: {}, comments: [], proposals: [] });
    social.proposals ||= [];
    const proposal = {
      id: crypto.randomUUID(),
      targetType: type,
      targetId: id,
      name,
      body: message,
      proposedMarkdown,
      status: "pending",
      createdAt: new Date().toISOString()
    };
    social.proposals.push(proposal);
    social.updatedAt = new Date().toISOString();
    await queueJsonWrite(SOCIAL_FILE, social);
    sendJson(response, 201, proposal);
    return;
  }

  if (request.method === "GET" && pathname === "/api/admin/social") {
    if (!requireAdmin(request, response)) {
      return;
    }
    sendJson(response, 200, await readJson(SOCIAL_FILE, { likes: {}, comments: [], proposals: [] }));
    return;
  }

  if (request.method === "PUT" && pathname === "/api/admin/content") {
    if (!requireAdmin(request, response)) {
      return;
    }

    const body = await readBody(request);
    if (!body || !Array.isArray(body.topics) || !Array.isArray(body.projects) || !Array.isArray(body.notes)) {
      sendJson(response, 400, { error: "内容结构不完整" });
      return;
    }

    await createContentBackup();
    const nextContent = {
      ...body,
      version: 2,
      updatedAt: new Date().toISOString()
    };
    await queueJsonWrite(CONTENT_FILE, nextContent);
    sendJson(response, 200, nextContent);
    return;
  }

  const proposalMatch = pathname.match(/^\/api\/admin\/proposals\/([^/]+)$/);
  if (request.method === "PATCH" && proposalMatch) {
    if (!requireAdmin(request, response)) {
      return;
    }
    const body = await readBody(request);
    const status = body.status === "accepted" ? "accepted" : "rejected";
    const social = await readJson(SOCIAL_FILE, { likes: {}, comments: [], proposals: [] });
    const proposal = (social.proposals || []).find((item) => item.id === proposalMatch[1]);
    if (!proposal) {
      sendJson(response, 404, { error: "协作建议不存在" });
      return;
    }
    proposal.status = status;
    proposal.reviewedAt = new Date().toISOString();
    social.updatedAt = new Date().toISOString();
    await queueJsonWrite(SOCIAL_FILE, social);
    sendJson(response, 200, proposal);
    return;
  }

  const commentMatch = pathname.match(/^\/api\/admin\/comments\/([^/]+)$/);
  if (request.method === "PATCH" && commentMatch) {
    if (!requireAdmin(request, response)) {
      return;
    }
    const body = await readBody(request);
    const status = body.status === "hidden" ? "hidden" : "approved";
    const social = await readJson(SOCIAL_FILE, { likes: {}, comments: [], proposals: [] });
    const comment = (social.comments || []).find((item) => item.id === commentMatch[1]);
    if (!comment) {
      sendJson(response, 404, { error: "评价不存在" });
      return;
    }
    comment.status = status;
    social.updatedAt = new Date().toISOString();
    await queueJsonWrite(SOCIAL_FILE, social);
    sendJson(response, 200, comment);
    return;
  }

  sendJson(response, 404, { error: "API 不存在" });
}

async function ensureDataFiles() {
  await fsp.mkdir(DATA_DIR, { recursive: true });

  try {
    await fsp.access(CONTENT_FILE);
  } catch {
    throw new Error(`缺少内容文件：${CONTENT_FILE}`);
  }

  try {
    await fsp.access(SOCIAL_FILE);
  } catch {
    await queueJsonWrite(SOCIAL_FILE, {
      version: 1,
      updatedAt: new Date().toISOString(),
      likes: {},
      comments: [],
      proposals: []
    });
  }
}

const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    const pathname = url.pathname;

    if (pathname.startsWith("/api/")) {
      await handleApi(request, response, pathname);
      return;
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      sendText(response, 405, "Method not allowed");
      return;
    }

    if (pathname === "/digital-garden") {
      redirect(response, "/");
      return;
    }

    await serveStatic(request, response, pathname);
  } catch (error) {
    const status = Number(error.statusCode) || 500;
    if (status >= 500) {
      console.error(error);
    }
    if (!response.headersSent) {
      sendJson(response, status, {
        error: status >= 500 ? "服务器暂时无法处理请求" : error.message
      });
    } else {
      response.end();
    }
  }
});

ensureDataFiles()
  .then(() => {
    server.listen(PORT, HOST, () => {
      console.log(`我心如明月数字花园：http://${HOST}:${PORT}`);
      console.log("管理令牌可通过环境变量 MINGYUE_ADMIN_TOKEN 配置。");
    });
  })
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
