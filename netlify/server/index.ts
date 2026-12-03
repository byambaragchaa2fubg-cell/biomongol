import fs from "node:fs";
import path from "node:path";

const MEDIA_DIR = path.resolve("uploads");
fs.mkdirSync(path.join(MEDIA_DIR, "meta"), { recursive: true });

const media = {
  async get(key: string, opts?: { type?: "json" | "arrayBuffer" }) {
    const p = path.join(MEDIA_DIR, key);
    if (!fs.existsSync(p)) return null;
    const buf = fs.readFileSync(p);
    if (opts?.type === "json") return JSON.parse(buf.toString("utf8"));
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  },
  async getMetadata(key: string) {
    const mp = path.join(MEDIA_DIR, key + ".meta.json");
    if (!fs.existsSync(mp)) return null;
    return { metadata: JSON.parse(fs.readFileSync(mp, "utf8")) };
  },
  async getWithMetadata(key: string) {
    const p = path.join(MEDIA_DIR, key);
    if (!fs.existsSync(p)) return null;
    return { data: fs.createReadStream(p) as unknown as ReadableStream };
  },
  async set(key: string, data: ArrayBuffer, opts?: { metadata?: unknown }) {
    const p = path.join(MEDIA_DIR, key);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.from(data));
    if (opts?.metadata) fs.writeFileSync(p + ".meta.json", JSON.stringify(opts.metadata));
  },
  async setJSON(key: string, data: unknown) {
    const p = path.join(MEDIA_DIR, key);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data));
  },
};

const MEDIA_DIR = path.resolve("uploads");
fs.mkdirSync(path.join(MEDIA_DIR, "meta"), { recursive: true });

const media = {
  async get(key: string, opts?: { type?: "json" | "arrayBuffer" }) {
    const p = path.join(MEDIA_DIR, key);
    if (!fs.existsSync(p)) return null;
    const buf = fs.readFileSync(p);
    if (opts?.type === "json") return JSON.parse(buf.toString("utf8"));
    return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  },
  async getMetadata(key: string) {
    const mp = path.join(MEDIA_DIR, key + ".meta.json");
    if (!fs.existsSync(mp)) return null;
    return { metadata: JSON.parse(fs.readFileSync(mp, "utf8")) };
  },
  async getWithMetadata(key: string) {
    const p = path.join(MEDIA_DIR, key);
    if (!fs.existsSync(p)) return null;
    return { data: fs.createReadStream(p) as unknown as ReadableStream };
  },
  async set(key: string, data: ArrayBuffer, opts?: { metadata?: unknown }) {
    const p = path.join(MEDIA_DIR, key);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.from(data));
    if (opts?.metadata) fs.writeFileSync(p + ".meta.json", JSON.stringify(opts.metadata));
  },
  async setJSON(key: string, data: unknown) {
    const p = path.join(MEDIA_DIR, key);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify(data));
  },
};
import { and, eq, inArray, lt, or } from "drizzle-orm";
import { randomBytes, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { db } from "../../db/index.ts";
import { appUsers, sessions, records } from "../../db/schema.ts";
import { seedUsers, seedRecords } from "./seed.ts";

/*
 * BioMongol API
 *
 * Visibility rules enforced here (not in the browser):
 *  1. Content posted by a teacher (lessons, videos, 3D labs, exams, work logs and uploaded files)
 *     is visible to every signed-in student.
 *  2. Everything a student does (their profile progress, points, active minutes, exam results)
 *     is visible only to that student and to teachers.
 */

type Role = "teacher" | "student";
type SessionUser = { id: string; role: Role; username: string; profile: Record<string, unknown>; updatedAt: number };

const TEACHER_CONTENT = ["lessons", "videos", "labs3d", "exams", "worklogs"] as const;
const ALL_COLLECTIONS = ["users", ...TEACHER_CONTENT, "results", "trash"] as const;
const SESSION_COOKIE = "bm_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_JSON_BYTES = 2 * 1024 * 1024;
const MAX_MEDIA_BYTES = 500 * 1024 * 1024;
const MAX_PART_BYTES = 6 * 1024 * 1024;
const MAX_MEDIA_PARTS = 200;
const ID_RE = /^[A-Za-z0-9_\-]{1,200}$/;

// Fields a student is allowed to change on their own profile (activity tracking only).
const STUDENT_SELF_FIELDS = ["lastActive", "totalActiveMinutes", "completedItems", "bonusPoints"];
// Profile fields stored for every user (credentials are kept separately as hashes).
const PROFILE_FIELDS = [
  "fullName", "grade", "section", "bonusPoints", "completedItems",
  "lastActive", "totalActiveMinutes", "mentorNote",
];

const media = getStore({ name: "biomongol-media", consistency: "strong" });

/* ----------------------------- helpers ----------------------------- */

function json(data: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

function error(message: string, status: number) {
  return json({ error: message }, status);
}

function hashPassword(plain: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(plain, salt, 32).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function verifyPassword(plain: string, stored: string) {
  const [scheme, salt, hash] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(plain, salt, expected.length);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function readCookie(req: Request, name: string) {
  const header = req.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return decodeURIComponent(v.join("="));
  }
  return null;
}

function sessionCookie(token: string, maxAgeSec: number) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAgeSec}`;
}

async function readJson(req: Request): Promise<any> {
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MAX_JSON_BYTES) throw new HttpError("Өгөгдөл хэт том байна.", 413);
  const text = await req.text();
  if (text.length > MAX_JSON_BYTES) throw new HttpError("Өгөгдөл хэт том байна.", 413);
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new HttpError("JSON буруу байна.", 400);
  }
}

class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

function str(v: unknown, max = 200) {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function pickProfile(src: Record<string, unknown>) {
  const out: Record<string, unknown> = {};
  for (const k of PROFILE_FIELDS) if (src[k] !== undefined) out[k] = src[k];
  return out;
}

// Concurrent sessions (several devices, teacher edits) must never lose a student's progress.
function mergeProgress(current: Record<string, unknown>, incoming: Record<string, unknown>) {
  const merged = { ...current, ...incoming };
  for (const f of ["totalActiveMinutes", "bonusPoints", "lastActive"]) {
    const a = Number(current[f] || 0);
    const b = Number(incoming[f] || 0);
    if (current[f] !== undefined || incoming[f] !== undefined) merged[f] = Math.max(a, b);
  }
  const ci = Array.isArray(current.completedItems) ? current.completedItems : [];
  const ii = Array.isArray(incoming.completedItems) ? incoming.completedItems : [];
  if (ci.length || ii.length) merged.completedItems = Array.from(new Set([...ci, ...ii].map(String)));
  return merged;
}

function toClientUser(u: { id: string; role: string; username: string; profile: Record<string, unknown>; updatedAt: number }) {
  return { ...u.profile, id: u.id, role: u.role, username: u.username, updatedAt: u.updatedAt };
}

/* ----------------------------- seeding ----------------------------- */

let seeded: Promise<void> | null = null;
function ensureSeeded() {
  if (!seeded) {
    seeded = (async () => {
      const existing = await db.select({ id: appUsers.id }).from(appUsers).limit(1);
      if (existing.length) return;
      const now = Date.now();
      await db
        .insert(appUsers)
        .values(
          seedUsers().map((u) => ({
            id: u.id,
            username: u.username.toLowerCase(),
            role: u.role,
            passwordHash: hashPassword(u.password),
            secretHash: hashPassword(u.secret),
            profile: pickProfile(u),
            updatedAt: now,
          })),
        )
        .onConflictDoNothing();
      await db
        .insert(records)
        .values(
          seedRecords().map((r) => ({
            collection: r.collection,
            id: r.data.id as string,
            ownerId: r.collection === "results" ? (r.data.studentId as string) : null,
            data: r.data,
            updatedAt: now,
          })),
        )
        .onConflictDoNothing();
    })().catch((err) => {
      seeded = null;
      throw err;
    });
  }
  return seeded;
}

/* ----------------------------- auth ----------------------------- */

async function currentUser(req: Request): Promise<SessionUser | null> {
  const token = readCookie(req, SESSION_COOKIE);
  if (!token) return null;
  const rows = await db
    .select({
      id: appUsers.id, role: appUsers.role, username: appUsers.username,
      profile: appUsers.profile, updatedAt: appUsers.updatedAt, expiresAt: sessions.expiresAt,
    })
    .from(sessions)
    .innerJoin(appUsers, eq(sessions.userId, appUsers.id))
    .where(eq(sessions.tokenHash, sha256(token)))
    .limit(1);
  const row = rows[0];
  if (!row || row.expiresAt < Date.now()) return null;
  return { id: row.id, role: row.role as Role, username: row.username, profile: row.profile, updatedAt: row.updatedAt };
}

async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  await db.insert(sessions).values({ tokenHash: sha256(token), userId, expiresAt: Date.now() + SESSION_TTL_MS });
  return sessionCookie(token, SESSION_TTL_MS / 1000);
}

async function handleLogin(req: Request) {
  const body = await readJson(req);
  const username = str(body.username).toLowerCase();
  const password = str(body.password, 500);
  const [u] = await db.select().from(appUsers).where(eq(appUsers.username, username)).limit(1);
  if (!u || !verifyPassword(password, u.passwordHash)) return error("Нэвтрэх нэр эсвэл нууц үг буруу байна!", 401);
  await db.delete(sessions).where(and(eq(sessions.userId, u.id), lt(sessions.expiresAt, Date.now())));
  const cookie = await startSession(u.id);
  return json({ user: toClientUser(u) }, 200, { "set-cookie": cookie });
}

async function handleRegister(req: Request) {
  const body = await readJson(req);
  if (body.role === "teacher") {
    return error("Багшийн эрхийг зөвхөн одоо байгаа багш 'Админ багш нэмэх' хэсгээс олгоно.", 403);
  }
  const fullName = str(body.fullName);
  const username = str(body.username).toLowerCase();
  const password = str(body.password, 500);
  const secret = str(body.secret, 500);
  if (!fullName || !username || !password) return error("Мэдээллээ бүрэн бөглөнө үү!", 400);
  const [exists] = await db.select({ id: appUsers.id }).from(appUsers).where(eq(appUsers.username, username)).limit(1);
  if (exists) return error("Энэ нэвтрэх нэр бүртгэлтэй байна!", 409);

  const now = Date.now();
  const id = "user_" + now + "_" + randomBytes(3).toString("hex");
  const profile = {
    fullName,
    grade: str(body.grade, 10) || "12",
    section: str(body.section, 10) || "А",
    bonusPoints: 0,
    completedItems: [],
    lastActive: now,
    totalActiveMinutes: 1,
    mentorNote: "BioMongol системд тавтай морил! Хичээлүүдээ үзэж шалгалтаа өгөөрэй.",
  };
  const [u] = await db
    .insert(appUsers)
    .values({ id, username, role: "student", passwordHash: hashPassword(password), secretHash: hashPassword(secret || password), profile, updatedAt: now })
    .returning();
  const cookie = await startSession(u.id);
  return json({ user: toClientUser(u) }, 201, { "set-cookie": cookie });
}

async function handleRecover(req: Request) {
  const body = await readJson(req);
  const username = str(body.username).toLowerCase();
  const secret = str(body.secret, 500);
  const newPassword = str(body.newPassword, 500);
  if (!newPassword) return error("Шинэ нууц үгээ оруулна уу!", 400);
  const [u] = await db.select().from(appUsers).where(eq(appUsers.username, username)).limit(1);
  if (!u) return error("Хэрэглэгч олдсонгүй!", 404);
  if (!verifyPassword(secret, u.secretHash)) return error("Сэргээх түлхүүр үг буруу байна!", 403);
  await db.update(appUsers).set({ passwordHash: hashPassword(newPassword), updatedAt: Date.now() }).where(eq(appUsers.id, u.id));
  // Sign out every other session that used the old password.
  await db.delete(sessions).where(eq(sessions.userId, u.id));
  return json({ ok: true });
}

async function handleLogout(req: Request) {
  const token = readCookie(req, SESSION_COOKIE);
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, sha256(token)));
  return json({ ok: true }, 200, { "set-cookie": sessionCookie("", 0) });
}

/* ----------------------------- data sync ----------------------------- */

async function handleSync(me: SessionUser) {
  const isTeacher = me.role === "teacher";
  const out: Record<string, unknown[]> = {};

  // Users
  if (isTeacher) {
    const all = await db.select().from(appUsers);
    out.users = all.map(toClientUser);
  } else {
    const visible = await db
      .select()
      .from(appUsers)
      .where(or(eq(appUsers.id, me.id), eq(appUsers.role, "teacher")));
    out.users = visible.map((u) =>
      u.id === me.id ? toClientUser(u) : { id: u.id, role: u.role, fullName: u.profile.fullName ?? "", updatedAt: u.updatedAt },
    );
  }

  // Records: teacher content for everyone; results only own for students; trash only teachers.
  const where = isTeacher
    ? undefined
    : or(
        inArray(records.collection, [...TEACHER_CONTENT]),
        and(eq(records.collection, "results"), eq(records.ownerId, me.id)),
      );
  const rows = await db.select().from(records).where(where);
  for (const c of ALL_COLLECTIONS) if (c !== "users") out[c] = [];
  for (const r of rows) (out[r.collection] ||= []).push({ ...r.data, id: r.id, updatedAt: r.updatedAt });

  // Students only get an aggregate count of classmates, never their names or activity.
  const studentCount = (await db.select({ id: appUsers.id }).from(appUsers).where(eq(appUsers.role, "student"))).length;

  return json({ role: me.role, collections: out, publicStats: { studentCount }, serverTime: Date.now() });
}

async function upsertUser(me: SessionUser, id: string, body: Record<string, unknown>) {
  const [existing] = await db.select().from(appUsers).where(eq(appUsers.id, id)).limit(1);
  const now = Date.now();

  if (me.role !== "teacher") {
    // A student may only update their own activity fields.
    if (!existing || existing.id !== me.id) throw new HttpError("Зөвхөн өөрийн мэдээллийг шинэчлэх боломжтой.", 403);
    const incoming: Record<string, unknown> = {};
    for (const f of STUDENT_SELF_FIELDS) if (body[f] !== undefined) incoming[f] = body[f];
    const profile = mergeProgress(existing.profile, incoming);
    const [u] = await db.update(appUsers).set({ profile, updatedAt: now }).where(eq(appUsers.id, id)).returning();
    return toClientUser(u);
  }

  // Teacher
  if (existing) {
    const profile = mergeProgress(existing.profile, pickProfile(body));
    const patch: Partial<typeof appUsers.$inferInsert> = { profile, updatedAt: now };
    const pw = str(body.password, 500);
    if (pw) patch.passwordHash = hashPassword(pw);
    const [u] = await db.update(appUsers).set(patch).where(eq(appUsers.id, id)).returning();
    return toClientUser(u);
  }

  const username = str(body.username).toLowerCase();
  if (!username) throw new HttpError("Нэвтрэх нэр шаардлагатай.", 400);
  const [taken] = await db.select({ id: appUsers.id }).from(appUsers).where(eq(appUsers.username, username)).limit(1);
  if (taken) throw new HttpError(`"${username}" нэвтрэх нэр бүртгэлтэй байна!`, 409);
  const role: Role = body.role === "teacher" ? "teacher" : "student";
  const password = str(body.password, 500) || "1234";
  const secret = str(body.secret, 500) || password;
  const [u] = await db
    .insert(appUsers)
    .values({ id, username, role, passwordHash: hashPassword(password), secretHash: hashPassword(secret), profile: pickProfile(body), updatedAt: now })
    .returning();
  return toClientUser(u);
}

async function upsertRecord(me: SessionUser, collection: string, id: string, body: Record<string, unknown>) {
  const now = Date.now();
  const [existing] = await db
    .select()
    .from(records)
    .where(and(eq(records.collection, collection), eq(records.id, id)))
    .limit(1);

  let ownerId: string | null = null;
  const data: Record<string, unknown> = { ...body, id };
  delete data.deviceId;

  if (collection === "results") {
    if (me.role === "teacher") {
      ownerId = str(data.studentId) || existing?.ownerId || null;
    } else {
      if (existing && existing.ownerId !== me.id) throw new HttpError("Энэ үр дүнг өөрчлөх эрхгүй.", 403);
      // Results are always attributed to the signed-in student.
      ownerId = me.id;
      data.studentId = me.id;
      data.studentName = me.profile.fullName ?? data.studentName;
    }
  } else if (me.role !== "teacher") {
    throw new HttpError("Энэ мэдээллийг зөвхөн багш оруулж, засах боломжтой.", 403);
  }

  data.updatedAt = now;
  const [row] = await db
    .insert(records)
    .values({ collection, id, ownerId, data, updatedAt: now })
    .onConflictDoUpdate({ target: [records.collection, records.id], set: { data, ownerId, updatedAt: now } })
    .returning();
  return { ...row.data, id: row.id, updatedAt: row.updatedAt };
}

async function handleRecordWrite(req: Request, me: SessionUser, collection: string, id: string) {
  if (!(ALL_COLLECTIONS as readonly string[]).includes(collection)) return error("Тодорхойгүй цуглуулга.", 400);
  if (!ID_RE.test(id)) return error("ID буруу байна.", 400);

  if (req.method === "PUT") {
    const body = await readJson(req);
    if (!body || typeof body !== "object" || Array.isArray(body)) return error("Өгөгдөл буруу байна.", 400);
    const record = collection === "users" ? await upsertUser(me, id, body) : await upsertRecord(me, collection, id, body);
    return json({ record });
  }

  if (req.method === "DELETE") {
    if (me.role !== "teacher") return error("Устгах эрх зөвхөн багшид байна.", 403);
    if (collection === "users") {
      if (id === me.id) return error("Өөрийгөө устгах боломжгүй.", 400);
      await db.delete(appUsers).where(eq(appUsers.id, id));
    } else {
      await db.delete(records).where(and(eq(records.collection, collection), eq(records.id, id)));
    }
    return json({ ok: true });
  }

  return error("Method not allowed", 405);
}

/* ----------------------------- media files ----------------------------- */

/*
 * Teacher files (lesson documents, videos, 3D files, HTML games) are stored in Netlify Blobs.
 * Large files are uploaded in parts so no single request is too big; downloads stream the parts back
 * and support HTTP Range requests so videos can start playing immediately and be seeked.
 */

type MediaMeta = { fileName: string; mimeType: string; sizeBytes: number; partSizes: number[]; uploadedBy: string };

const MEDIA_ID_RE = /^blob_[A-Za-z0-9_]{1,100}$/;
const MAX_RANGE_BYTES = 8 * 1024 * 1024;
// Inline types that could run script on this site are served inside a sandbox (own origin, no cookies).
const SANDBOX_TYPES = /^(text\/html|application\/xhtml\+xml|image\/svg\+xml|text\/xml|application\/xml|text\/javascript|application\/javascript)/i;

const partKey = (id: string, n: number) => `${id}/part/${n}`;
const metaKey = (id: string) => `meta/${id}`;

function cleanMime(v: unknown) {
  const m = str(v, 200).toLowerCase();
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(m) ? m : "application/octet-stream";
}

function cleanFileName(v: unknown) {
  return str(v, 255).replace(/[\u0000-\u001f\\/]/g, "_") || "file";
}

async function getMediaMeta(id: string): Promise<MediaMeta | null> {
  const chunked = (await media.get(metaKey(id), { type: "json" })) as MediaMeta | null;
  if (chunked && Array.isArray(chunked.partSizes)) return chunked;
  // Files uploaded before chunked uploads existed are stored as a single blob.
  const legacy = await media.getMetadata(id);
  if (!legacy) return null;
  const m = legacy.metadata as { fileName?: string; mimeType?: string; sizeBytes?: number; uploadedBy?: string };
  return {
    fileName: m.fileName || "file",
    mimeType: m.mimeType || "application/octet-stream",
    sizeBytes: Number(m.sizeBytes || 0),
    partSizes: [],
    uploadedBy: m.uploadedBy || "",
  };
}

function parseRange(header: string | null, size: number): { start: number; end: number } | "invalid" | null {
  if (!header || !size) return null;
  const m = header.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (m[1] === "" && m[2] === "")) return "invalid";
  let start: number;
  let end: number;
  if (m[1] === "") {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (start >= size || start > end) return "invalid";
  // Answer with at most MAX_RANGE_BYTES; browsers request the next range as playback continues.
  end = Math.min(end, start + MAX_RANGE_BYTES - 1);
  return { start, end };
}

function partsStream(id: string, partSizes: number[], start: number, end: number) {
  const offsets: number[] = [];
  let acc = 0;
  for (const s of partSizes) {
    offsets.push(acc);
    acc += s;
  }
  let idx = offsets.findIndex((o, i) => start < o + partSizes[i]);
  let pos = start;
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (idx < 0 || idx >= partSizes.length || pos > end) {
        controller.close();
        return;
      }
      const buf = await media.get(partKey(id, idx), { type: "arrayBuffer" });
      if (!buf) {
        controller.error(new Error(`Missing media part ${idx} of ${id}`));
        return;
      }
      const from = pos - offsets[idx];
      const to = Math.min(partSizes[idx], end + 1 - offsets[idx]);
      controller.enqueue(new Uint8Array(buf, from, to - from));
      pos = offsets[idx] + to;
      idx++;
    },
  });
}

function contentDisposition(type: "inline" | "attachment", fileName: string) {
  const ascii = fileName.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

async function serveMedia(req: Request, id: string) {
  const meta = await getMediaMeta(id);
  if (!meta) return error("Файл олдсонгүй. Багш файлаа дахин оруулах шаардлагатай.", 404);
  const download = new URL(req.url).searchParams.get("download") === "1";
  const headers: Record<string, string> = {
    "content-type": meta.mimeType,
    "cache-control": "private, max-age=3600",
    "x-file-name": encodeURIComponent(meta.fileName),
    "x-content-type-options": "nosniff",
    "content-disposition": contentDisposition(download ? "attachment" : "inline", meta.fileName),
  };
  if (!download && SANDBOX_TYPES.test(meta.mimeType)) {
    headers["content-security-policy"] = "sandbox allow-scripts allow-pointer-lock allow-popups allow-forms";
  }
  const head = req.method === "HEAD";

  // Legacy single-blob file: stream it whole (no Range support).
  if (!meta.partSizes.length) {
    if (meta.sizeBytes) headers["content-length"] = String(meta.sizeBytes);
    if (head) return new Response(null, { headers });
    const entry = await media.getWithMetadata(id, { type: "stream" });
    if (!entry) return error("Файл олдсонгүй.", 404);
    return new Response(entry.data as ReadableStream, { headers });
  }

  const size = meta.sizeBytes;
  headers["accept-ranges"] = "bytes";
  const range = parseRange(req.headers.get("range"), size);
  if (range === "invalid") {
    return new Response(null, { status: 416, headers: { ...headers, "content-range": `bytes */${size}` } });
  }
  if (range) {
    headers["content-range"] = `bytes ${range.start}-${range.end}/${size}`;
    headers["content-length"] = String(range.end - range.start + 1);
    return new Response(head ? null : partsStream(id, meta.partSizes, range.start, range.end), { status: 206, headers });
  }
  headers["content-length"] = String(size);
  if (head || size === 0) return new Response(head ? null : new Uint8Array(0), { headers });
  return new Response(partsStream(id, meta.partSizes, 0, size - 1), { headers });
}

async function handleMedia(req: Request, me: SessionUser, parts: string[]) {
  const id = parts[1];
  if (!MEDIA_ID_RE.test(id || "")) return error("Файлын ID буруу байна.", 400);
  const action = parts[2];

  // Read access: teacher uploads are shared content, so any signed-in user may open or download them.
  if ((req.method === "GET" || req.method === "HEAD") && !action) return await serveMedia(req, id);
  if (req.method === "GET" && action === "info" && parts.length === 3) {
    const meta = await getMediaMeta(id);
    if (!meta) return error("Файл олдсонгүй.", 404);
    return json({ blobId: id, fileName: meta.fileName, mimeType: meta.mimeType, sizeBytes: meta.sizeBytes });
  }

  // Write access: teachers only.
  if (me.role !== "teacher") return error("Файл зөвхөн багш оруулна.", 403);

  // Upload one part: PUT /api/media/:id/parts/:n
  if (req.method === "PUT" && action === "parts" && parts.length === 4) {
    const n = Number(parts[3]);
    if (!Number.isInteger(n) || n < 0 || n >= MAX_MEDIA_PARTS) return error("Файлын хэсгийн дугаар буруу байна.", 400);
    const len = Number(req.headers.get("content-length") || 0);
    if (len > MAX_PART_BYTES) return error("Файлын хэсэг хэт том байна.", 413);
    const buf = await req.arrayBuffer();
    if (buf.byteLength > MAX_PART_BYTES) return error("Файлын хэсэг хэт том байна.", 413);
    await media.set(partKey(id, n), buf, { metadata: { size: buf.byteLength, uploadedBy: me.id } });
    return json({ ok: true, part: n, size: buf.byteLength });
  }

  // Finish an upload: POST /api/media/:id/complete { fileName, mimeType, parts }
  if (req.method === "POST" && action === "complete" && parts.length === 3) {
    const body = await readJson(req);
    const count = Number(body.parts);
    if (!Number.isInteger(count) || count < 1 || count > MAX_MEDIA_PARTS) return error("Файлын хэсгийн тоо буруу байна.", 400);
    const partSizes: number[] = [];
    for (let i = 0; i < count; i++) {
      const pm = await media.getMetadata(partKey(id, i));
      if (!pm) return error(`Файлын ${i + 1}-р хэсэг дутуу байна. Дахин оруулна уу.`, 400);
      partSizes.push(Number((pm.metadata as { size?: number }).size || 0));
    }
    const sizeBytes = partSizes.reduce((a, b) => a + b, 0);
    if (sizeBytes > MAX_MEDIA_BYTES) return error("Файл хэт том байна (500MB хүртэл).", 413);
    const meta: MediaMeta = {
      fileName: cleanFileName(body.fileName),
      mimeType: cleanMime(body.mimeType),
      sizeBytes,
      partSizes,
      uploadedBy: me.id,
    };
    await media.setJSON(metaKey(id), meta);
    return json({ ok: true, blobId: id, fileName: meta.fileName, mimeType: meta.mimeType, sizeBytes });
  }

  // Single-request upload for small files (kept for older clients).
  if (req.method === "PUT" && !action) {
    const len = Number(req.headers.get("content-length") || 0);
    if (len > MAX_PART_BYTES) return error("Файл хэт том байна.", 413);
    const buf = await req.arrayBuffer();
    if (buf.byteLength > MAX_PART_BYTES) return error("Файл хэт том байна.", 413);
    await media.set(partKey(id, 0), buf, { metadata: { size: buf.byteLength, uploadedBy: me.id } });
    const meta: MediaMeta = {
      fileName: cleanFileName(decodeURIComponent(req.headers.get("x-file-name") || "file")),
      mimeType: cleanMime(req.headers.get("content-type")),
      sizeBytes: buf.byteLength,
      partSizes: [buf.byteLength],
      uploadedBy: me.id,
    };
    await media.setJSON(metaKey(id), meta);
    return json({ ok: true, blobId: id, fileName: meta.fileName, mimeType: meta.mimeType, sizeBytes: meta.sizeBytes });
  }

  return error("Method not allowed", 405);
}

/* ----------------------------- router ----------------------------- */

export default async (req: Request) => {
    await ensureSeeded();

    // Public auth endpoints
    if (req.method === "POST" && parts[0] === "login") return await handleLogin(req);
    if (req.method === "POST" && parts[0] === "register") return await handleRegister(req);
    if (req.method === "POST" && parts[0] === "recover") return await handleRecover(req);
    if (req.method === "POST" && parts[0] === "logout") return await handleLogout(req);

    const me = await currentUser(req);
    if (!me) return error("Нэвтрэх шаардлагатай.", 401);

    if (req.method === "GET" && parts[0] === "me") return json({ user: toClientUser(me) });
    if (req.method === "GET" && parts[0] === "sync") return await handleSync(me);
    if (parts[0] === "records" && parts.length === 3) return await handleRecordWrite(req, me, parts[1], parts[2]);
    if (parts[0] === "media" && parts.length >= 2 && parts.length <= 4) return await handleMedia(req, me, parts);

    return error("Not found", 404);
  } catch (err) {
    if (err instanceof HttpError) return error(err.message, err.status);
    console.error("API error:", err);
    return error("Серверийн алдаа гарлаа.", 500);
  }
};

export const config: Config = {
  path: "/api/*",
};

