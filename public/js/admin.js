(function () {
  "use strict";

  const $ = function (s) { return document.querySelector(s); };
  const $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };
  const KEY = "huydat-admin-pw";
  const CAT = { bonsai: "Bonsai", "tieu-canh": "Tiểu cảnh", "ca-canh": "Cá cảnh" };
  const SERVICE = {
    "tieu-canh-san-vuon": "Tiểu cảnh sân vườn",
    "ho-ca-koi": "Hồ cá koi",
    "doi-nui-non-bo": "Đồi núi non bộ",
    "bonsai": "Bonsai",
    "khac": "Hạng mục khác",
  };
  const STATUS = { "moi": "Mới", "da-lien-he": "Đã liên hệ", "da-xong": "Đã xong" };
  const AREA = {
    "under-20": "Dưới 20m²", "20-50": "20–50m²", "50-100": "50–100m²",
    "over-100": "Trên 100m²", "unknown": "Chưa rõ",
    "Dưới 20m²": "Dưới 20m²", "20–50m²": "20–50m²", "50–100m²": "50–100m²",
    "Trên 100m²": "Trên 100m²", "Chưa rõ": "Chưa rõ",
  };
  const TIME = {
    "morning": "Buổi sáng", "afternoon": "Buổi chiều", "evening": "Buổi tối", "anytime": "Giờ nào cũng được",
    "Buổi sáng": "Buổi sáng", "Buổi chiều": "Buổi chiều", "Buổi tối": "Buổi tối", "Giờ nào cũng được": "Giờ nào cũng được",
  };
  const TABS = ["tong-quan", "khach", "cong-trinh", "cai-dat"];

  let pw = sessionStorage.getItem(KEY) || "";
  let leads = [];
  let projects = [];
  let leadFilter = "all";
  let leadQuery = "";
  let projectFilter = "all";

  const loginBox = $("#login-box");
  const appBox = $("#app-box");
  const logoutBtn = $("#logout");

  /* ---------- Gọi API ---------- */

  async function api(url, opts) {
    opts = opts || {};
    const headers = Object.assign({ "x-admin-password": pw }, opts.headers || {});
    const r = await fetch(url, Object.assign({}, opts, { headers: headers }));
    let data = {};
    try { data = await r.json(); } catch (e) { /* không phải JSON */ }
    if (!r.ok) throw new Error(data.error || "Lỗi " + r.status);
    return data;
  }

  function jsonBody(obj) {
    return { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(obj) };
  }

  /* ---------- Tiện ích ---------- */

  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function digits(phone) { return String(phone || "").replace(/\D/g, ""); }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function toast(text, isErr) {
    const t = el("div", "toast" + (isErr ? " is-err" : ""), text);
    document.body.appendChild(t);
    requestAnimationFrame(function () { t.classList.add("show"); });
    setTimeout(function () {
      t.classList.remove("show");
      setTimeout(function () { t.remove(); }, 300);
    }, 2600);
  }

  /* ---------- Đăng nhập ---------- */

  function showApp() {
    loginBox.hidden = true;
    appBox.hidden = false;
    logoutBtn.hidden = false;
    routeFromHash();
    loadAll();
  }

  function showLogin() {
    appBox.hidden = true;
    loginBox.hidden = false;
  }

  $("#login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const err = $("#login-err");
    err.hidden = true;
    pw = $("#login-pw").value;
    try {
      await api("/api/admin/check");
      sessionStorage.setItem(KEY, pw);
      showApp();
    } catch (ex) {
      pw = "";
      err.textContent = ex.message;
      err.hidden = false;
    }
  });

  logoutBtn.addEventListener("click", function () {
    sessionStorage.removeItem(KEY);
    pw = "";
    leads = [];
    projects = [];
    showLogin();
  });

  /* ---------- Điều hướng giữa các mục ---------- */

  function routeFromHash() {
    const name = (location.hash || "").replace("#", "");
    const tab = TABS.indexOf(name) >= 0 ? name : "tong-quan";
    $$(".panel").forEach(function (p) { p.hidden = p.dataset.panel !== tab; });
    $$(".menu a").forEach(function (a) {
      if (a.dataset.tab === tab) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    window.scrollTo({ top: 0 });
  }

  window.addEventListener("hashchange", function () {
    if (!appBox.hidden) routeFromHash();
  });

  $$("[data-refresh]").forEach(function (b) {
    b.addEventListener("click", function () { loadAll(); toast("Đã tải lại"); });
  });

  /* ---------- Tải dữ liệu ---------- */

  async function loadAll() {
    try {
      const results = await Promise.all([
        api("/api/admin/leads"),
        api("/api/admin/projects"),
      ]);
      leads = results[0];
      projects = results[1];
    } catch (ex) {
      toast(ex.message, true);
      return;
    }
    renderOverview();
    renderLeads();
    renderProjects();
  }

  /* ---------- Tổng quan ---------- */

  function renderOverview() {
    const newCount = leads.filter(function (l) { return l.status === "moi"; }).length;
    const pubCount = projects.filter(function (p) { return p.published; }).length;
    $("#st-new").textContent = newCount;
    $("#st-leads").textContent = leads.length;
    $("#st-pub").textContent = pubCount;
    $("#st-all").textContent = projects.length;

    const badge = $("#badge-leads");
    badge.textContent = newCount;
    badge.hidden = newCount === 0;

    const box = $("#recent-leads");
    box.innerHTML = "";
    if (leads.length === 0) {
      box.appendChild(el("p", "empty", "Chưa có khách đăng ký nào."));
      return;
    }
    leads.slice(0, 5).forEach(function (l) { box.appendChild(leadRow(l, true)); });
  }

  /* ---------- Khách tư vấn ---------- */

  function leadRow(l, compact) {
    const row = el("article", "lead" + (compact ? " is-compact" : ""));

    const head = el("div", "lead-head");
    const left = el("div", "lead-id");
    left.appendChild(el("strong", null, l.name));
    left.appendChild(el("small", null, fmtDate(l.created_at)));
    const status = el("span", "pill pill-" + (l.status || "moi"), STATUS[l.status] || "Mới");
    head.append(left, status);
    row.appendChild(head);

    const info = el("div", "lead-info");
    info.appendChild(el("p", null, "📍 " + l.address));
    info.appendChild(el("p", null, "🌿 " + ((l.services || []).map(function (s) { return SERVICE[s] || s; }).join(", ") || "—")));
    const extra = [];
    if (l.area) extra.push("Diện tích: " + (AREA[l.area] || l.area));
    if (l.contact_time) extra.push("Gọi: " + (TIME[l.contact_time] || l.contact_time));
    if (extra.length) info.appendChild(el("p", "muted", extra.join(" · ")));
    if (l.note) info.appendChild(el("p", "note", "“" + l.note + "”"));
    row.appendChild(info);

    if (compact) return row;

    const actions = el("div", "lead-actions");
    const call = el("a", "btn btn-sm", "Gọi " + l.phone);
    call.href = "tel:" + digits(l.phone);
    const zalo = el("a", "btn btn-ghost btn-sm", "Zalo");
    zalo.href = "https://zalo.me/" + digits(l.phone);
    zalo.target = "_blank";
    zalo.rel = "noopener";
    const copy = el("button", "btn btn-ghost btn-sm", "Sao chép SĐT");
    copy.type = "button";
    copy.addEventListener("click", function () {
      if (navigator.clipboard) navigator.clipboard.writeText(l.phone).then(function () { toast("Đã sao chép số điện thoại"); }, function () { toast("Không sao chép được", true); });
      else toast("Trình duyệt không hỗ trợ sao chép", true);
    });

    const select = el("select", "status-select");
    select.setAttribute("aria-label", "Trạng thái");
    Object.keys(STATUS).forEach(function (k) {
      const o = el("option", null, STATUS[k]);
      o.value = k;
      if (k === l.status) o.selected = true;
      select.appendChild(o);
    });
    select.addEventListener("change", async function () {
      try {
        await api("/api/admin/leads/" + encodeURIComponent(l.id), jsonBody({ status: select.value }));
        l.status = select.value;
        renderOverview();
        renderLeads();
        toast("Đã cập nhật trạng thái");
      } catch (ex) {
        toast(ex.message, true);
        renderLeads();
      }
    });

    const del = el("button", "link-plain danger", "Xóa");
    del.type = "button";
    del.addEventListener("click", async function () {
      if (!confirm("Xóa khách \"" + l.name + "\"? Việc này không hoàn tác được.")) return;
      try {
        await api("/api/admin/leads/" + encodeURIComponent(l.id), { method: "DELETE" });
        leads = leads.filter(function (x) { return x.id !== l.id; });
        renderOverview();
        renderLeads();
        toast("Đã xóa");
      } catch (ex) {
        toast(ex.message, true);
      }
    });

    actions.append(call, zalo, copy, select, del);
    row.appendChild(actions);
    return row;
  }

  function filteredLeads() {
    const q = leadQuery.trim().toLowerCase();
    const qDigits = digits(leadQuery);
    return leads.filter(function (l) {
      if (leadFilter !== "all" && (l.status || "moi") !== leadFilter) return false;
      if (!q) return true;
      const hay = (l.name + " " + l.address + " " + l.note).toLowerCase();
      if (hay.indexOf(q) >= 0) return true;
      return qDigits.length >= 3 && digits(l.phone).indexOf(qDigits) >= 0;
    });
  }

  function renderLeads() {
    $$("#lead-filters .chip").forEach(function (c) {
      const key = c.dataset.filter;
      const n = key === "all" ? leads.length : leads.filter(function (l) { return (l.status || "moi") === key; }).length;
      c.querySelector("span").textContent = n;
      c.classList.toggle("is-on", key === leadFilter);
    });

    const box = $("#leads");
    box.innerHTML = "";
    const items = filteredLeads();
    if (items.length === 0) {
      box.appendChild(el("p", "empty", leads.length === 0 ? "Chưa có khách đăng ký nào." : "Không có khách nào khớp bộ lọc."));
      return;
    }
    items.forEach(function (l) { box.appendChild(leadRow(l, false)); });
  }

  $$("#lead-filters .chip").forEach(function (c) {
    c.addEventListener("click", function () {
      leadFilter = c.dataset.filter;
      renderLeads();
    });
  });

  let searchTimer = null;
  $("#lead-search").addEventListener("input", function (e) {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(function () {
      leadQuery = e.target.value;
      renderLeads();
    }, 150);
  });

  function csvCell(v) {
    const s = String(v == null ? "" : v).replace(/"/g, '""');
    return /[",\n;]/.test(s) ? '"' + s + '"' : s;
  }

  $("#leads-export").addEventListener("click", function () {
    const rows = [["Thời gian", "Họ tên", "Số điện thoại", "Địa chỉ", "Hạng mục", "Diện tích", "Giờ gọi", "Ghi chú", "Trạng thái"]];
    filteredLeads().forEach(function (l) {
      rows.push([
        fmtDate(l.created_at),
        l.name,
        l.phone,
        l.address,
        (l.services || []).map(function (s) { return SERVICE[s] || s; }).join("; "),
        AREA[l.area] || l.area || "",
        TIME[l.contact_time] || l.contact_time || "",
        l.note,
        STATUS[l.status] || "Mới",
      ]);
    });
    const csv = "\uFEFF" + rows.map(function (r) { return r.map(csvCell).join(","); }).join("\r\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = el("a");
    a.href = url;
    a.download = "khach-tu-van-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  });

  /* ---------- Ảnh: tự thu nhỏ trước khi tải lên ---------- */

  async function shrink(file) {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 1600 / bmp.width);
      const w = Math.round(bmp.width * scale);
      const h = Math.round(bmp.height * scale);
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
      const blob = await new Promise(function (res) { canvas.toBlob(res, "image/jpeg", 0.85); });
      return new File([blob], "anh.jpg", { type: "image/jpeg" });
    } catch (e) {
      return file;
    }
  }

  const photosInput = $("#photos");
  const previews = $("#previews");

  photosInput.addEventListener("change", function () {
    previews.innerHTML = "";
    Array.from(photosInput.files).slice(0, 10).forEach(function (f) {
      const img = el("img");
      img.src = URL.createObjectURL(f);
      img.alt = "";
      previews.appendChild(img);
    });
  });

  /* ---------- Đăng công trình ---------- */

  const msg = $("#post-msg");
  const submitBtn = $("#submit-btn");

  function setMsg(text, isErr) {
    msg.textContent = text;
    msg.className = "msg" + (isErr ? " err" : " ok");
    msg.hidden = false;
  }

  $("#post-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    const files = Array.from(photosInput.files).slice(0, 10);
    if (files.length === 0) return setMsg("Hãy chọn ít nhất một ảnh", true);

    submitBtn.disabled = true;
    setMsg("Đang xử lý ảnh...", false);

    try {
      const fd = new FormData();
      fd.append("title", $("#title").value.trim());
      fd.append("category", $("#category").value);
      fd.append("description", $("#description").value.trim());
      for (let i = 0; i < files.length; i++) {
        setMsg("Đang xử lý ảnh " + (i + 1) + "/" + files.length + "...", false);
        fd.append("photos", await shrink(files[i]));
      }
      setMsg("Đang đăng lên web...", false);
      const created = await api("/api/admin/projects", { method: "POST", body: fd });
      projects.unshift(created);

      setMsg("Đã đăng xong. Công trình đã hiện trên web.", false);
      $("#post-form").reset();
      previews.innerHTML = "";
      renderOverview();
      renderProjects();
    } catch (ex) {
      setMsg(ex.message, true);
    } finally {
      submitBtn.disabled = false;
    }
  });

  /* ---------- Danh sách công trình ---------- */

  function projectCard(p) {
    const row = el("article", "item" + (p.published ? "" : " is-hidden"));
    const img = el("img");
    img.src = p.image;
    img.alt = "";
    img.loading = "lazy";

    const info = el("div", "info");
    info.appendChild(el("strong", null, p.title));
    info.appendChild(el("small", null, (CAT[p.category] || p.category) + " · " + p.date + " · " + p.images.length + " ảnh"));
    const state = el("span", "pill " + (p.published ? "pill-ok" : "pill-off"), p.published ? "Đang hiện" : "Đang ẩn");
    info.appendChild(state);

    const actions = el("div", "item-actions");
    const edit = el("button", "btn btn-ghost btn-sm", "Sửa");
    edit.type = "button";
    edit.addEventListener("click", function () { openEdit(p); });

    const toggle = el("button", "link-plain", p.published ? "Ẩn" : "Hiện");
    toggle.type = "button";
    toggle.addEventListener("click", async function () {
      try {
        const updated = await api("/api/admin/projects/" + encodeURIComponent(p.id), jsonBody({ published: !p.published }));
        replaceProject(updated);
        toast(updated.published ? "Đã hiện công trình" : "Đã ẩn công trình");
      } catch (ex) {
        toast(ex.message, true);
      }
    });

    const del = el("button", "link-plain danger", "Xóa");
    del.type = "button";
    del.addEventListener("click", async function () {
      if (!confirm("Xóa công trình \"" + p.title + "\"? Ảnh cũng sẽ bị xóa.")) return;
      try {
        await api("/api/admin/projects/" + encodeURIComponent(p.id), { method: "DELETE" });
        projects = projects.filter(function (x) { return x.id !== p.id; });
        renderOverview();
        renderProjects();
        toast("Đã xóa công trình");
      } catch (ex) {
        toast(ex.message, true);
      }
    });

    actions.append(edit, toggle, del);
    row.append(img, info, actions);
    return row;
  }

  function replaceProject(updated) {
    projects = projects.map(function (x) { return x.id === updated.id ? updated : x; });
    renderOverview();
    renderProjects();
  }

  function renderProjects() {
    $$("#project-filters .chip").forEach(function (c) {
      c.classList.toggle("is-on", c.dataset.pfilter === projectFilter);
    });
    const list = $("#list");
    list.innerHTML = "";
    const items = projects.filter(function (p) { return projectFilter === "all" || p.category === projectFilter; });
    if (items.length === 0) {
      list.appendChild(el("p", "empty", projects.length === 0 ? "Chưa có công trình nào." : "Chưa có công trình thuộc loại này."));
      return;
    }
    items.forEach(function (p) { list.appendChild(projectCard(p)); });
  }

  $$("#project-filters .chip").forEach(function (c) {
    c.addEventListener("click", function () {
      projectFilter = c.dataset.pfilter;
      renderProjects();
    });
  });

  /* ---------- Hộp thoại sửa công trình ---------- */

  const dlg = $("#edit-dlg");
  let editing = null;

  function openEdit(p) {
    editing = p;
    $("#edit-title").value = p.title;
    $("#edit-category").value = p.category;
    $("#edit-description").value = p.description || "";
    $("#edit-published").checked = !!p.published;
    $("#edit-msg").hidden = true;
    if (typeof dlg.showModal === "function") dlg.showModal();
    else dlg.setAttribute("open", "");
    $("#edit-title").focus();
  }

  function closeEdit() {
    if (typeof dlg.close === "function") dlg.close();
    else dlg.removeAttribute("open");
    editing = null;
  }

  $("#edit-close").addEventListener("click", closeEdit);
  $("#edit-cancel").addEventListener("click", closeEdit);
  dlg.addEventListener("click", function (e) { if (e.target === dlg) closeEdit(); });

  $("#edit-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    if (!editing) return;
    const saveBtn = $("#edit-save");
    const errBox = $("#edit-msg");
    saveBtn.disabled = true;
    try {
      const updated = await api("/api/admin/projects/" + encodeURIComponent(editing.id), jsonBody({
        title: $("#edit-title").value.trim(),
        category: $("#edit-category").value,
        description: $("#edit-description").value.trim(),
        published: $("#edit-published").checked,
      }));
      replaceProject(updated);
      closeEdit();
      toast("Đã lưu thay đổi");
    } catch (ex) {
      errBox.textContent = ex.message;
      errBox.hidden = false;
    } finally {
      saveBtn.disabled = false;
    }
  });

  /* ---------- Khởi động ---------- */

  if (!location.hash) history.replaceState(null, "", "#tong-quan");

  if (pw) {
    api("/api/admin/check").then(showApp).catch(function () {
      sessionStorage.removeItem(KEY);
      pw = "";
    });
  }
})();
