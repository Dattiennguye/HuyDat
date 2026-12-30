(function () {
  var grid = document.getElementById("project-grid");
  var empty = document.getElementById("project-empty");
  var filters = document.querySelectorAll(".filter");
  var search = document.getElementById("search");
  if (!grid) return;

  var CATEGORY_LABELS = {
    bonsai: "Bonsai",
    "tieu-canh": "Tiểu cảnh",
    "ca-canh": "Cá cảnh",
  };

  var projects = [];
  var state = { category: "all", query: "" };

  function normalize(text) {
    return String(text || "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
  }

  function skeletons() {
    grid.innerHTML = "";
    for (var i = 0; i < 3; i++) {
      var s = document.createElement("div");
      s.className = "skeleton skel-card";
      s.setAttribute("aria-hidden", "true");
      grid.appendChild(s);
    }
  }

  function buildCard(p) {
    var a = document.createElement("a");
    a.className = "project-card";
    a.href = "/cong-trinh/" + encodeURIComponent(p.id);

    var fig = document.createElement("div");
    fig.className = "project-media";

    var img = document.createElement("img");
    img.src = p.image;
    img.alt = p.title || "";
    img.width = 800;
    img.height = 600;
    img.loading = "lazy";
    img.decoding = "async";
    fig.appendChild(img);

    if (p.images && p.images.length > 1) {
      var count = document.createElement("span");
      count.className = "media-count";
      count.textContent = p.images.length + " ảnh";
      fig.appendChild(count);
    }

    var body = document.createElement("div");
    body.className = "project-body";

    var tag = document.createElement("span");
    tag.className = "tag";
    tag.textContent = CATEGORY_LABELS[p.category] || "";

    var title = document.createElement("h3");
    title.textContent = p.title || "";

    var more = document.createElement("span");
    more.className = "more";
    more.textContent = "Xem chi tiết";

    body.append(tag, title, more);
    a.append(fig, body);
    return a;
  }

  function render() {
    var q = normalize(state.query);
    var list = projects.filter(function (p) {
      var okCat = state.category === "all" || p.category === state.category;
      var okQ = !q || normalize(p.title).indexOf(q) !== -1;
      return okCat && okQ;
    });

    grid.innerHTML = "";
    list.forEach(function (p) {
      grid.appendChild(buildCard(p));
    });

    if (empty) {
      empty.hidden = list.length > 0;
      empty.textContent = projects.length === 0
        ? "Công trình đang được cập nhật. Vui lòng quay lại sau."
        : "Chưa có công trình nào phù hợp. Thử chọn loại khác hoặc xóa từ khóa tìm kiếm.";
    }
  }

  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      filters.forEach(function (b) {
        b.classList.remove("active");
        b.setAttribute("aria-pressed", "false");
      });
      btn.classList.add("active");
      btn.setAttribute("aria-pressed", "true");
      state.category = btn.dataset.filter;
      render();
    });
  });

  if (search) {
    var timer = null;
    search.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () {
        state.query = search.value;
        render();
      }, 150);
    });
  }

  skeletons();

  fetch("/api/projects")
    .then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(function (data) {
      projects = Array.isArray(data) ? data : [];
      render();
    })
    .catch(function () {
      grid.innerHTML = "";
      if (empty) {
        empty.hidden = false;
        empty.textContent = "Không tải được danh sách công trình. Vui lòng thử lại sau.";
      }
    });
})();
