const express = require("express");
const path = require("path");
const fs = require("fs");

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "data", "projects.json");

app.disable("x-powered-by");
app.use(express.json({ limit: "100kb" }));
app.use(express.static(path.join(__dirname, "public"), { maxAge: "1d" }));

function readProjects() {
  try {
    const raw = fs.readFileSync(DATA_FILE, "utf8");
    const list = JSON.parse(raw);
    return Array.isArray(list) ? list : [];
  } catch (err) {
    console.error("Không đọc được projects.json:", err.message);
    return [];
  }
}

// Danh sách công trình đã làm (đọc từ data/projects.json)
app.get("/api/projects", (req, res) => {
  const projects = readProjects()
    .filter((p) => p && p.published !== false)
    .sort((a, b) => String(b.date || "").localeCompare(String(a.date || "")));
  res.json(projects);
});

// Health check cho Render
app.get("/healthz", (req, res) => res.send("ok"));

// Trang chủ và các trang tĩnh khác
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "index.html"));
});

app.listen(PORT, () => {
  console.log(`HUYDAT Garden đang chạy tại cổng ${PORT}`);
});
