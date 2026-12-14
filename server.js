require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const session = require("express-session");
const SQLiteStore = require("connect-sqlite3")(session);
const Database = require("better-sqlite3");
const argon2 = require("argon2");
const rateLimit = require("express-rate-limit");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === "production";
const secret = process.env.SESSION_SECRET || "";

if (isProd && secret.length < 32) {
  throw new Error("SESSION_SECRET must be at least 32 characters in production.");
}
if (isProd && process.env.COOKIE_SECURE !== "true") {
  throw new Error("Set COOKIE_SECURE=true in production when using HTTPS.");
}

const dataDir = path.join(__dirname, "data");
fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, "legacy.sqlite"));
db.pragma("journal_mode = WAL");
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user'
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    message TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "20kb" }));
app.use(express.urlencoded({ extended: false, limit: "20kb" }));

app.use(session({
  name: "legacy.sid",
  secret: secret || "development-only-secret-change-before-deploy-123456",
  resave: false,
  saveUninitialized: false,
  store: new SQLiteStore({ db: "sessions.sqlite", dir: dataDir }),
  cookie: {
    httpOnly: true,
    secure: process.env.COOKIE_SECURE === "true",
    sameSite: "strict",
    maxAge: 8 * 60 * 60 * 1000
  }
}));

const limiter = rateLimit({ windowMs: 60 * 1000, limit: 100, standardHeaders: true, legacyHeaders: false });
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false });
const adminOnly = (req, res, next) =>
  req.session.user?.role === "admin" ? next() : res.status(403).json({ error: "للمسؤول فقط" });

const clean = (value, max) => typeof value === "string" ? value.trim().slice(0, max) : "";

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.get("/api/me", limiter, (req, res) => res.json({ user: req.session.user || null }));

app.post("/api/register", authLimiter, async (req, res) => {
  const email = clean(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  if (!email.includes("@") || password.length < 12) {
    return res.status(400).json({ error: "البريد غير صحيح أو كلمة المرور أقل من 12 حرفاً" });
  }
  try {
    const hash = await argon2.hash(password);
    const result = db.prepare("INSERT INTO users (email, password_hash) VALUES (?, ?)").run(email, hash);
    req.session.user = { id: Number(result.lastInsertRowid), email, role: "user" };
    res.status(201).json({ user: req.session.user });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      return res.status(409).json({ error: "البريد مسجل مسبقاً" });
    }
    res.status(500).json({ error: "تعذر إنشاء الحساب حالياً" });
  }
});

app.post("/api/login", authLimiter, async (req, res) => {
  const email = clean(req.body.email, 160).toLowerCase();
  const password = typeof req.body.password === "string" ? req.body.password : "";
  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  const valid = user && await argon2.verify(user.password_hash, password).catch(() => false);
  if (!valid) return res.status(401).json({ error: "بيانات الدخول غير صحيحة" });
  req.session.user = { id: user.id, email: user.email, role: user.role };
  res.json({ user: req.session.user });
});

app.post("/api/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("legacy.sid");
    res.json({ ok: true });
  });
});

app.post("/api/contact", limiter, (req, res) => {
  const name = clean(req.body.name, 80);
  const email = clean(req.body.email, 160);
  const message = clean(req.body.message, 2000);
  if (name.length < 2 || !email.includes("@") || message.length < 5) {
    return res.status(400).json({ error: "تأكد من كتابة الاسم والبريد والرسالة" });
  }
  db.prepare("INSERT INTO messages (name, email, message) VALUES (?, ?, ?)").run(name, email, message);
  res.json({ ok: true });
});

app.get("/api/admin/messages", limiter, adminOnly, (_req, res) => {
  const messages = db.prepare("SELECT id, name, email, message, created_at FROM messages ORDER BY id DESC").all();
  res.json({ messages });
});

app.delete("/api/admin/messages/:id", limiter, adminOnly, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id < 1) return res.status(400).json({ error: "رقم غير صالح" });
  db.prepare("DELETE FROM messages WHERE id = ?").run(id);
  res.json({ ok: true });
});

async function seedAdmin() {
  const email = clean(process.env.ADMIN_EMAIL, 160).toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || password.length < 12) {
    console.warn("Admin not seeded: set ADMIN_EMAIL and ADMIN_PASSWORD (12+ chars) in .env.");
    return;
  }
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (!existing) {
    const hash = await argon2.hash(password);
    db.prepare("INSERT INTO users (email, password_hash, role) VALUES (?, ?, 'admin')").run(email, hash);
    console.log("Initial admin account created.");
  } else {
    db.prepare("UPDATE users SET role = 'admin' WHERE email = ?").run(email);
  }
}

app.use(express.static(path.join(__dirname, "public")));
app.get("*", (_req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

seedAdmin()
  .then(() => app.listen(PORT, () => console.log(`LIBYA — THE LEGACY running on http://localhost:${PORT}`)))
  .catch(error => {
    console.error("Startup failed:", error);
    process.exit(1);
  });
