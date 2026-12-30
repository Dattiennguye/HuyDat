(function () {
  var CATEGORY_LABELS = {
    bonsai: "Bonsai",
    "tieu-canh": "Tiểu cảnh",
    "ca-canh": "Cá cảnh",
  };

  var loading = document.getElementById("detail-loading");
  var missing = document.getElementById("detail-missing");
  var detail = document.getElementById("detail");
  var crumb = document.getElementById("crumb-title");
  var mainImg = document.getElementById("main-img");
  var thumbs = document.getElementById("thumbs");
  var elTag = document.getElementById("d-tag");
  var elTitle = document.getElementById("d-title");
  var elDate = document.getElementById("d-date");
  var elDesc = document.getElementById("d-desc");

  // Lấy id từ đường dẫn /cong-trinh/<id>
  var match = window.location.pathname.match(/^\/cong-trinh\/([^\/?#]+)/);
  var id = match ? decodeURIComponent(match[1]) : "";

  function showMissing() {
    loading.hidden = true;
    detail.hidden = true;
    missing.hidden = false;
    crumb.textContent = "Không tìm thấy";
    document.title = "Không tìm thấy công trình | HUYDAT Garden";
  }

  function formatDate(raw) {
    var s = String(raw || "").slice(0, 10);
    var parts = s.split("-");
    if (parts.length !== 3) return "";
    return parts[2] + "/" + parts[1] + "/" + parts[0];
  }

  function setImage(index, images, alt) {
    mainImg.classList.add("swap");
    mainImg.src = images[index];
    mainImg.alt = alt;
    mainImg.setAttribute("data-index", String(index));
    thumbs.querySelectorAll("button").forEach(function (b, i) {
      var active = i === index;
      b.classList.toggle("active", active);
      b.setAttribute("aria-current", active ? "true" : "false");
    });
    setTimeout(function () { mainImg.classList.remove("swap"); }, 250);
  }

  function renderProject(p) {
    var images = Array.isArray(p.images) && p.images.length ? p.images : [p.image];
    var alt = p.title || "Công trình HUYDAT Garden";

    crumb.textContent = p.title || "Công trình";
    document.title = (p.title || "Công trình") + " | HUYDAT Garden";
    var meta = document.querySelector('meta[name="description"]');
    if (meta && p.description) meta.setAttribute("content", String(p.description).slice(0, 155));

    elTag.textContent = CATEGORY_LABELS[p.category] || "";
    elTitle.textContent = p.title || "";
    elDate.textContent = formatDate(p.date) ? "Hoàn thành: " + formatDate(p.date) : "";
    elDesc.textContent = p.description || "Chưa có mô tả cho công trình này.";

    mainImg.src = images[0];
    mainImg.alt = alt;

    thumbs.innerHTML = "";
    if (images.length > 1) {
      images.forEach(function (src, i) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "thumb" + (i === 0 ? " active" : "");
        btn.setAttribute("aria-label", "Xem ảnh " + (i + 1));
        btn.setAttribute("aria-current", i === 0 ? "true" : "false");
        var img = document.createElement("img");
        img.src = src;
        img.alt = "";
        img.loading = "lazy";
        img.decoding = "async";
        btn.appendChild(img);
        btn.addEventListener("click", function () { setImage(i, images, alt); });
        thumbs.appendChild(btn);
      });

      // Điều khiển bằng bàn phím (mũi tên trái/phải)
      document.addEventListener("keydown", function (e) {
        var current = Number(mainImg.getAttribute("data-index") || 0);
        if (e.key === "ArrowRight") setImage((current + 1) % images.length, images, alt);
        if (e.key === "ArrowLeft") setImage((current - 1 + images.length) % images.length, images, alt);
      });
    }

    loading.hidden = true;
    missing.hidden = true;
    detail.hidden = false;
  }

  if (!id) {
    showMissing();
    return;
  }

  fetch("/api/projects/" + encodeURIComponent(id))
    .then(function (r) {
      if (r.status === 404) throw new Error("not-found");
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    })
    .then(renderProject)
    .catch(function (err) {
      if (err.message === "not-found") {
        showMissing();
      } else {
        loading.hidden = true;
        missing.hidden = false;
        missing.textContent = "Không tải được công trình. Vui lòng thử lại sau.";
      }
    });
})();
