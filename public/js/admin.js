(function () {
  const $ = function (s) { return document.querySelector(s); };
  const KEY = "huydat-admin-pw";
  const CAT = { bonsai: "Bonsai", "tieu-canh": "Tiểu cảnh", "ca-canh": "Cá cảnh" };
  let pw = sessionStorage.getItem(KEY) || "";

  const loginBox = $("#login-box");
  const appBox = $("#app-box");
  const logoutBtn = $("#logout");

  async function api(url, opts) {
    opts = opts || {};
    const headers = Object.assign({ "x-admin-password": pw }, opts.headers || {});
    const r = await fetch(url, Object.assign({}, opts, { headers: headers }));
    let data = {};
    try { data = await r.json(); } catch (e) { /* không phải JSON */ }
    if (!r.ok) throw new Error(data.error || "Lỗi " + r.status);
    return data;
  }

  function showApp() {
    loginBox.hidden = true;
    appBox.hidden = false;
    logoutBtn.hidden = false;
    loadList();
    loadLeads();
  }

  function showLogin() {
    appBox.hidden = true;
    loginBox.hidden = false;
    logoutBtn.hidden = true;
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
    showLogin();
  });

  /* ----- Ảnh: tự thu nhỏ trước khi tải lên ----- */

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
      return file; // trình duyệt không hỗ trợ: giữ nguyên ảnh gốc
    }
  }

  const photosInput = $("#photos");
  const previews = $("#previews");

  photosInput.addEventListener("change", function () {
    previews.innerHTML = "";
    Array.from(photosInput.files).slice(0, 10).forEach(function (f) {
      const img = document.createElement("img");
      img.src = URL.createObjectURL(f);
      img.alt = "";
      previews.appendChild(img);
    });
  });

  /* ----- Đăng bài ----- */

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
      await api("/api/admin/projects", { method: "POST", body: fd });

      setMsg("Đã đăng xong. Công trình đã hiện trên web.", false);
      $("#post-form").reset();
      previews.innerHTML = "";
      loadList();
    } catch (ex) {
      setMsg(ex.message, true);
    } finally {
      submitBtn.disabled = false;
    }
  });

  /* ----- Danh sách & xóa ----- */

  async function loadList() {
    const list = $("#list");
    try {
      const items = await api("/api/admin/projects");
      list.innerHTML = "";
      if (items.length === 0) {
        list.textContent = "Chưa có công trình nào.";
        return;
      }
      items.forEach(function (p) {
        const row = document.createElement("div");
        row.className = "item";

        const img = document.createElement("img");
        img.src = p.image;
        img.alt = "";

        const info = document.createElement("div");
        info.className = "info";
        const t = document.createElement("strong");
        t.textContent = p.title;
        const m = document.createElement("small");
        m.textContent = (CAT[p.category] || p.category) + " · " + p.date + " · " + p.images.length + " ảnh";
        info.append(t, m);

        const del = document.createElement("button");
        del.className = "link danger";
        del.textContent = "Xóa";
        del.addEventListener("click", async function () {
          if (!confirm("Xóa công trình \"" + p.title + "\"? Ảnh cũng sẽ bị xóa.")) return;
          try {
            await api("/api/admin/projects/" + encodeURIComponent(p.id), { method: "DELETE" });
            loadList();
          } catch (ex) {
            alert(ex.message);
          }
        });

        row.append(img, info, del);
        list.appendChild(row);
      });
    } catch (ex) {
      list.textContent = ex.message;
    }
  }

  /* ----- Khách đăng ký tư vấn ----- */

  const LEAD_SERVICE = {
    "tieu-canh-san-vuon": "Tiểu cảnh sân vườn",
    "ho-ca-koi": "Hồ cá koi",
    "doi-nui-non-bo": "Đồi núi non bộ",
    "bonsai": "Bonsai",
    "khac": "Hạng mục khác",
  };
  const LEAD_STATUS = { "moi": "Mới", "da-lien-he": "Đã liên hệ", "da-xong": "Đã xong" };

  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" });
  }

  async function loadLeads() {
    const box = $("#leads");
    box.textContent = "Đang tải...";
    try {
      const leads = await api("/api/admin/leads");
      box.innerHTML = "";
      if (leads.length === 0) {
        box.textContent = "Chưa có khách đăng ký nào.";
        return;
      }
      leads.forEach(function (l) {
        const row = document.createElement("div");
        row.className = "lead";

        const head = document.createElement("div");
        head.className = "lead-head";
        const name = document.createElement("strong");
        name.textContent = l.name;
        const time = document.createElement("small");
        time.textContent = fmtDate(l.created_at);
        head.append(name, time);

        const phone = document.createElement("a");
        phone.className = "lead-phone";
        phone.href = "tel:" + l.phone;
        phone.textContent = l.phone;

        const addr = document.createElement("p");
        addr.className = "lead-line";
        addr.textContent = "Địa chỉ: " + l.address;

        const svc = document.createElement("p");
        svc.className = "lead-line";
        svc.textContent = "Hạng mục: " + (l.services || []).map(function (s) { return LEAD_SERVICE[s] || s; }).join(", ");

        const extra = [];
        if (l.area) extra.push("Diện tích: " + l.area);
        if (l.contact_time) extra.push("Gọi: " + l.contact_time);
        const meta = document.createElement("p");
        meta.className = "lead-line";
        meta.textContent = extra.join(" · ");

        const note = document.createElement("p");
        note.className = "lead-line lead-note";
        note.textContent = l.note ? "Ghi chú: " + l.note : "";

        const actions = document.createElement("div");
        actions.className = "lead-actions";
        const select = document.createElement("select");
        Object.keys(LEAD_STATUS).forEach(function (k) {
          const o = document.createElement("option");
          o.value = k;
          o.textContent = LEAD_STATUS[k];
          if (k === l.status) o.selected = true;
          select.appendChild(o);
        });
        select.addEventListener("change", async function () {
          try {
            await api("/api/admin/leads/" + encodeURIComponent(l.id), {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ status: select.value }),
            });
          } catch (ex) {
            alert(ex.message);
            loadLeads();
          }
        });
        actions.appendChild(select);

        row.append(head, phone, addr, svc);
        if (meta.textContent) row.appendChild(meta);
        if (note.textContent) row.appendChild(note);
        row.appendChild(actions);
        box.appendChild(row);
      });
    } catch (ex) {
      box.textContent = ex.message;
    }
  }

  $("#leads-refresh").addEventListener("click", loadLeads);

  // Tự vào nếu đã đăng nhập trong phiên này
  if (pw) {
    api("/api/admin/check").then(showApp).catch(function () { sessionStorage.removeItem(KEY); pw = ""; });
  }
})();
