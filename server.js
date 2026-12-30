const express = require("express");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "projects.json");

// Supabase (lưu công trình + ảnh bền vững trên Render)
const SUPA_URL = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const SUPA_KEY = process.env.SUPABASE_SERVICE_KEY || "";
const BUCKET = "cong-trinh";
const useSupabase = Boolean(SUPA_URL && SUPA_KEY);

const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const CATEGORIES = ["bonsai", "tieu-canh", "ca-canh"];
const MIME_EXT = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024, files: 10 },
  fileFilter: (req, file, cb) => cb(null, Boolean(MIME_EXT[file.mimetype])),
});

app.disable("x-powered-by");
// Render đặt server sau một proxy: để lấy đúng IP khách khi giới hạn số lần gửi
app.set("trust proxy", 1);
app.use(express.json({ limit: "100kb" }));

// Header bảo mật cơ bản cho mọi phản hồi
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=()",
  });
  next();
});
app.use(express.static(path.join(__dirname, "public"), { maxAge: "1d" }));

/* ---------- Helpers ---------- */

function sbHeaders(extra = {}) {
  return { apikey: SUPA_KEY, Authorization: `Bearer ${SUPA_KEY}`, ...extra };
}

async function sbFetch(url, opts = {}) {
  const r = await fetch(url, opts);
  if (!r.ok) {
    const text = await r.text().catch(() => "");
    throw new Error(`Supabase ${r.status}: ${text}`);
  }
  return r;
}

function toPublic(row) {
  const images = Array.isArray(row.images) ? row.images : row.image ? [row.image] : [];
  return {
    id: row.id,
    title: row.title || "",
    category: row.category || "",
    description: row.description || "",
    images,
    image: images[0] || "/img/placeholder-1.svg",
    date: String(row.created_at || row.date || "").slice(0, 10),
    published: row.published !== false,
  };
}

function readLocalProjects() {
  try {
    const list = JSON.parse(fs.readFileSync(DATA_FILE, "utf8"));
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.error("Không đọc được projects.json:", err.message);
    return [];
  }
}

// Khóa tạm đăng nhập quản trị: 5 lần sai trong 15 phút thì chặn IP đó 15 phút
const loginFails = new Map();
const LOGIN_MAX = 5;
const LOGIN_WINDOW = 15 * 60 * 1000;

function loginBlocked(ip) {
  const rec = loginFails.get(ip);
  if (!rec) return 0;
  if (Date.now() - rec.first > LOGIN_WINDOW) { loginFails.delete(ip); return 0; }
  return rec.count >= LOGIN_MAX ? Math.ceil((rec.first + LOGIN_WINDOW - Date.now()) / 60000) : 0;
}

function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ error: "Chưa đặt ADMIN_PASSWORD trên Render" });
  }
  const wait = loginBlocked(req.ip);
  if (wait > 0) {
    return res.status(429).json({ error: `Nhập sai quá nhiều lần. Thử lại sau khoảng ${wait} phút.` });
  }
  const given = req.get("x-admin-password") || "";
  const a = Buffer.from(given);
  const b = Buffer.from(ADMIN_PASSWORD);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) {
    const rec = loginFails.get(req.ip);
    if (!rec || Date.now() - rec.first > LOGIN_WINDOW) {
      loginFails.set(req.ip, { count: 1, first: Date.now() });
    } else {
      rec.count += 1;
    }
    return res.status(401).json({ error: "Sai mật khẩu" });
  }
  loginFails.delete(req.ip);
  next();
}

/* ---------- Public API ---------- */

app.get("/api/projects", async (req, res) => {
  try {
    let list;
    if (useSupabase) {
      const r = await sbFetch(
        `${SUPA_URL}/rest/v1/projects?select=*&published=eq.true&order=created_at.desc`,
        { headers: sbHeaders() }
      );
      list = (await r.json()).map(toPublic);
    } else {
      list = readLocalProjects()
        .filter((p) => p && p.published !== false)
        .map(toPublic)
        .sort((a, b) => b.date.localeCompare(a.date));
    }
    res.json(list);
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Không tải được công trình" });
  }
});

// Chi tiết một công trình
app.get("/api/projects/:id", async (req, res) => {
  try {
    const id = String(req.params.id || "");
    let row;
    if (useSupabase) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(404).json({ error: "Không tìm thấy" });
      const r = await sbFetch(
        `${SUPA_URL}/rest/v1/projects?select=*&published=eq.true&id=eq.${id}`,
        { headers: sbHeaders() }
      );
      [row] = await r.json();
    } else {
      row = readLocalProjects().find((p) => p && p.id === id && p.published !== false);
    }
    if (!row) return res.status(404).json({ error: "Không tìm thấy" });
    res.json(toPublic(row));
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Không tải được công trình" });
  }
});

app.get("/healthz", (req, res) => res.send("ok"));

/* ---------- Admin API ---------- */

app.get("/api/admin/check", requireAdmin, (req, res) => {
  res.json({ ok: true, storage: useSupabase ? "supabase" : "local" });
});

app.get("/api/admin/projects", requireAdmin, async (req, res) => {
  try {
    if (!useSupabase) return res.json(readLocalProjects().map(toPublic));
    const r = await sbFetch(`${SUPA_URL}/rest/v1/projects?select=*&order=created_at.desc`, {
      headers: sbHeaders(),
    });
    res.json((await r.json()).map(toPublic));
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Không tải được danh sách" });
  }
});

app.post("/api/admin/projects", requireAdmin, upload.array("photos", 10), async (req, res) => {
  try {
    if (!useSupabase) {
      return res.status(503).json({ error: "Chưa cấu hình Supabase trên Render" });
    }
    const title = String(req.body.title || "").trim().slice(0, 200);
    const category = String(req.body.category || "");
    const description = String(req.body.description || "").trim().slice(0, 4000);
    const files = req.files || [];

    if (!title) return res.status(400).json({ error: "Thiếu tiêu đề" });
    if (!CATEGORIES.includes(category)) return res.status(400).json({ error: "Loại công trình không hợp lệ" });
    if (files.length === 0) return res.status(400).json({ error: "Cần ít nhất một ảnh (JPG, PNG hoặc WEBP)" });

    const images = [];
    for (const file of files) {
      const ext = MIME_EXT[file.mimetype];
      const key = `projects/${Date.now()}-${crypto.randomBytes(4).toString("hex")}.${ext}`;
      await sbFetch(`${SUPA_URL}/storage/v1/object/${BUCKET}/${key}`, {
        method: "POST",
        headers: sbHeaders({ "Content-Type": file.mimetype, "x-upsert": "false" }),
        body: file.buffer,
      });
      images.push(`${SUPA_URL}/storage/v1/object/public/${BUCKET}/${key}`);
    }

    const r = await sbFetch(`${SUPA_URL}/rest/v1/projects`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify([{ title, category, description, images, published: true }]),
    });
    const [row] = await r.json();
    res.status(201).json(toPublic(row));
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Đăng không thành công, thử lại sau" });
  }
});

app.delete("/api/admin/projects/:id", requireAdmin, async (req, res) => {
  try {
    if (!useSupabase) return res.status(503).json({ error: "Chưa cấu hình Supabase" });
    const id = req.params.id;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "ID không hợp lệ" });

    const r = await sbFetch(`${SUPA_URL}/rest/v1/projects?select=images&id=eq.${id}`, {
      headers: sbHeaders(),
    });
    const [row] = await r.json();
    if (!row) return res.status(404).json({ error: "Không tìm thấy" });

    await sbFetch(`${SUPA_URL}/rest/v1/projects?id=eq.${id}`, {
      method: "DELETE",
      headers: sbHeaders(),
    });

    const prefix = `/storage/v1/object/public/${BUCKET}/`;
    const keys = (row.images || [])
      .map((u) => u.split(prefix)[1])
      .filter(Boolean);
    if (keys.length) {
      await sbFetch(`${SUPA_URL}/storage/v1/object/${BUCKET}`, {
        method: "DELETE",
        headers: sbHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ prefixes: keys }),
      }).catch((e) => console.error("Xóa ảnh lỗi:", e.message));
    }
    res.json({ ok: true });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Xóa không thành công" });
  }
});

/* ---------- Đăng ký tư vấn (khách hàng) ---------- */

const SERVICE_KEYS = ["tieu-canh-san-vuon", "ho-ca-koi", "doi-nui-non-bo", "bonsai", "khac"];
// Giá trị cố định (không dấu, không khoảng trắng) để API ổn định và dễ lọc
const AREA_OPTIONS = ["", "under-20", "20-50", "50-100", "over-100", "unknown"];
const TIME_OPTIONS = ["", "morning", "afternoon", "evening", "anytime"];
const LEAD_STATUSES = ["moi", "da-lien-he", "da-xong"];

// Giới hạn: tối đa 5 lần gửi trong 15 phút cho mỗi địa chỉ IP
const leadHits = new Map();
function leadRateLimited(ip) {
  const now = Date.now();
  const windowMs = 15 * 60 * 1000;
  const list = (leadHits.get(ip) || []).filter((t) => now - t < windowMs);
  if (list.length >= 5) {
    leadHits.set(ip, list);
    return true;
  }
  list.push(now);
  leadHits.set(ip, list);
  return false;
}

function siteUrl(req) {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

function cleanText(value, max) {
  return String(value || "")
    .replace(/[\u0000-\u001f<>]/g, " ")
    .trim()
    .slice(0, max);
}

function normalizePhone(raw) {
  let p = String(raw || "").replace(/[\s.\-()]/g, "");
  if (p.startsWith("+84")) p = "0" + p.slice(3);
  return /^0\d{9,10}$/.test(p) ? p : null;
}

app.post("/api/leads", async (req, res) => {
  try {
    const body = req.body || {};

    // Bẫy spam: trường ẩn "website" phải để trống
    if (body.website) return res.status(201).json({ ok: true });

    if (leadRateLimited(req.ip)) {
      return res.status(429).json({ error: "Bạn đã gửi nhiều lần. Vui lòng thử lại sau ít phút hoặc gọi 0358.168.406." });
    }

    const name = cleanText(body.name, 100);
    const phone = normalizePhone(body.phone);
    const address = cleanText(body.address, 300);
    const area = cleanText(body.area, 30);
    const contactTime = cleanText(body.contactTime, 30);
    const note = cleanText(body.note, 1000);
    const services = (Array.isArray(body.services) ? body.services : [])
      .filter((s) => SERVICE_KEYS.includes(s))
      .slice(0, SERVICE_KEYS.length);

    if (name.length < 2) return res.status(400).json({ error: "Vui lòng nhập họ tên" });
    if (!phone) return res.status(400).json({ error: "Số điện thoại chưa đúng (ví dụ 0358168406)" });
    if (address.length < 5) return res.status(400).json({ error: "Vui lòng nhập địa chỉ công trình" });
    if (services.length === 0) return res.status(400).json({ error: "Chọn ít nhất một hạng mục cần làm" });
    if (!AREA_OPTIONS.includes(area)) return res.status(400).json({ error: "Diện tích không hợp lệ" });
    if (!TIME_OPTIONS.includes(contactTime)) return res.status(400).json({ error: "Thời gian liên hệ không hợp lệ" });
    if (body.consent !== true) return res.status(400).json({ error: "Vui lòng đồng ý để HUYDAT liên hệ tư vấn" });

    if (!useSupabase) {
      return res.status(503).json({ error: "Hệ thống chưa sẵn sàng lưu thông tin. Vui lòng gọi 0358.168.406." });
    }

    await sbFetch(`${SUPA_URL}/rest/v1/leads`, {
      method: "POST",
      headers: sbHeaders({ "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify([{ name, phone, address, services, area, contact_time: contactTime, note, status: "moi" }]),
    });
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Gửi không thành công. Vui lòng gọi 0358.168.406." });
  }
});

app.get("/api/admin/leads", requireAdmin, async (req, res) => {
  try {
    if (!useSupabase) return res.json([]);
    const r = await sbFetch(`${SUPA_URL}/rest/v1/leads?select=*&order=created_at.desc&limit=500`, {
      headers: sbHeaders(),
    });
    res.json(await r.json());
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Không tải được danh sách khách" });
  }
});

app.patch("/api/admin/leads/:id", requireAdmin, async (req, res) => {
  try {
    if (!useSupabase) return res.status(503).json({ error: "Chưa cấu hình Supabase" });
    const id = req.params.id;
    const status = String((req.body || {}).status || "");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "ID không hợp lệ" });
    if (!LEAD_STATUSES.includes(status)) return res.status(400).json({ error: "Trạng thái không hợp lệ" });
    await sbFetch(`${SUPA_URL}/rest/v1/leads?id=eq.${id}`, {
      method: "PATCH",
      headers: sbHeaders({ "Content-Type": "application/json", Prefer: "return=minimal" }),
      body: JSON.stringify({ status }),
    });
    res.json({ ok: true });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Cập nhật không thành công" });
  }
});

app.patch("/api/admin/projects/:id", requireAdmin, async (req, res) => {
  try {
    if (!useSupabase) return res.status(503).json({ error: "Chưa cấu hình Supabase" });
    const id = req.params.id;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "ID không hợp lệ" });
    const b = req.body || {};
    const patch = {};
    if (typeof b.title === "string") {
      const t = b.title.trim().slice(0, 200);
      if (!t) return res.status(400).json({ error: "Tiêu đề không được để trống" });
      patch.title = t;
    }
    if (typeof b.category === "string") {
      if (!CATEGORIES.includes(b.category)) return res.status(400).json({ error: "Loại công trình không hợp lệ" });
      patch.category = b.category;
    }
    if (typeof b.description === "string") patch.description = b.description.trim().slice(0, 4000);
    if (typeof b.published === "boolean") patch.published = b.published;
    if (Object.keys(patch).length === 0) return res.status(400).json({ error: "Không có gì để cập nhật" });

    const r = await sbFetch(`${SUPA_URL}/rest/v1/projects?id=eq.${id}`, {
      method: "PATCH",
      headers: sbHeaders({ "Content-Type": "application/json", Prefer: "return=representation" }),
      body: JSON.stringify(patch),
    });
    const [row] = await r.json();
    if (!row) return res.status(404).json({ error: "Không tìm thấy công trình" });
    res.json(toPublic(row));
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Cập nhật không thành công" });
  }
});

app.delete("/api/admin/leads/:id", requireAdmin, async (req, res) => {
  try {
    if (!useSupabase) return res.status(503).json({ error: "Chưa cấu hình Supabase" });
    const id = req.params.id;
    if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: "ID không hợp lệ" });
    await sbFetch(`${SUPA_URL}/rest/v1/leads?id=eq.${id}`, {
      method: "DELETE",
      headers: sbHeaders(),
    });
    res.json({ ok: true });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: "Xóa không thành công" });
  }
});

// Lỗi upload (ví dụ file quá lớn)
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    return res.status(400).json({ error: "Ảnh quá lớn hoặc quá nhiều file" });
  }
  next(err);
});

/* ---------- Pages ---------- */

app.get("/admin", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "admin.html"));
});

app.get("/cong-trinh/:id", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "cong-trinh.html"));
});

app.get("/robots.txt", (req, res) => {
  const site = siteUrl(req);
  res.type("text/plain").send(`User-agent: *\nDisallow: /admin\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
});

app.get("/sitemap.xml", async (req, res) => {
  try {
    const site = siteUrl(req);
    let rows;
    if (useSupabase) {
      const r = await sbFetch(`${SUPA_URL}/rest/v1/projects?select=id,created_at&published=eq.true&order=created_at.desc`, {
        headers: sbHeaders(),
      });
      rows = await r.json();
    } else {
      rows = readLocalProjects().filter((p) => p.published !== false);
    }
    const urls = [`${site}/`].concat(
      rows.map((p) => `${site}/cong-trinh/${p.id}`)
    );
    const body = urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n");
    res.type("application/xml").send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
    );
  } catch (err) {
    console.error(err.message);
    res.status(500).type("text/plain").send("Không tạo được sitemap");
  }
});

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`HUYDAT Garden đang chạy tại cổng ${PORT} (lưu trữ: ${useSupabase ? "Supabase" : "local"})`);
});
