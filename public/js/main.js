(function () {
  const grid = document.getElementById("project-grid");
  const empty = document.getElementById("project-empty");
  const filters = document.querySelectorAll(".filter");
  const nav = document.getElementById("nav");
  const toggle = document.querySelector(".menu-toggle");
  const year = document.getElementById("year");

  if (year) year.textContent = new Date().getFullYear();

  if (toggle && nav) {
    toggle.addEventListener("click", function () {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  const CATEGORY_LABELS = {
    bonsai: "Bonsai",
    "tieu-canh": "Tiểu cảnh",
    "ca-canh": "Cá cảnh",
  };

  let projects = [];
  let current = "all";

  function render() {
    if (!grid) return;
    grid.innerHTML = "";
    const list = projects.filter(function (p) {
      return current === "all" || p.category === current;
    });
    empty.hidden = list.length > 0;

    list.forEach(function (p) {
      const card = document.createElement("article");
      card.className = "project";

      const img = document.createElement("img");
      img.src = p.image;
      img.alt = p.title || "";
      img.loading = "lazy";

      const body = document.createElement("div");
      body.className = "project-body";

      const tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = CATEGORY_LABELS[p.category] || "";

      const title = document.createElement("h3");
      title.textContent = p.title || "";

      const desc = document.createElement("p");
      desc.textContent = p.description || "";

      body.append(tag, title, desc);
      card.append(img, body);
      grid.appendChild(card);
    });
  }

  filters.forEach(function (btn) {
    btn.addEventListener("click", function () {
      filters.forEach(function (b) { b.classList.remove("active"); });
      btn.classList.add("active");
      current = btn.dataset.filter;
      render();
    });
  });

  fetch("/api/projects")
    .then(function (r) { return r.json(); })
    .then(function (data) {
      projects = Array.isArray(data) ? data : [];
      render();
    })
    .catch(function () {
      if (empty) empty.hidden = false;
    });
})();
