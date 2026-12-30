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
app.use(express.json({ limit: "100kb" }));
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

function requireAdmin(req, res, next) {
  if (!ADMIN_PASSWORD) {
    return res.status(503).json({ error: "Chưa đặt ADMIN_PASSWORD trên Render" });
  }
  const given = req.get("x-admin-password") || "";
  const a = Buffer.from(given);
  const b = Buffer.from(ADMIN_PASSWORD);
  const ok = a.length === b.length && crypto.timingSafeEqual(a, b);
  if (!ok) return res.status(401).json({ error: "Sai mật khẩu" });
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

app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`HUYDAT Garden đang chạy tại cổng ${PORT} (lưu trữ: ${useSupabase ? "Supabase" : "local"})`);
});
