(function () {
  // Năm trong chân trang
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  // Menu di động
  var nav = document.getElementById("nav");
  var toggle = document.querySelector(".menu-toggle");
  if (nav && toggle) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Đóng menu" : "Mở menu");
    });
    nav.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.setAttribute("aria-label", "Mở menu");
      });
    });
  }

  // Hiệu ứng hiện dần khi cuộn (tôn trọng cài đặt giảm chuyển động)
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window) || reduce) {
    items.forEach(function (el) { el.classList.add("in"); });
    return;
  }
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add("in");
        io.unobserve(e.target);
      }
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
  items.forEach(function (el) { io.observe(el); });
})();

/* ===== Bầu trời: mùa theo lịch Việt Nam, mặt trời & mặt trăng theo giờ thực ===== */
(function () {
  var scene = document.querySelector(".scene");
  if (!scene) return;

  var TZ = "Asia/Ho_Chi_Minh";
  var SEASONS = ["xuan", "ha", "thu", "dong"];
  var PEAK = { xuan: 230, ha: 150, thu: 210, dong: 290 }; // độ cao đỉnh cung (y) theo mùa
  var X0 = 300, X1 = 1300, HORIZON = 610;

  function vnNow() {
    var parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: TZ, hour: "numeric", minute: "numeric", month: "numeric", hour12: false,
    }).formatToParts(new Date());
    var get = function (t) { return Number(parts.find(function (p) { return p.type === t; }).value); };
    return { month: get("month"), hour: get("hour") % 24, minute: get("minute") };
  }

  function seasonOf(month) {
    if (month <= 3) return "xuan";
    if (month <= 6) return "ha";
    if (month <= 9) return "thu";
    return "dong";
  }

  // Cho phép xem thử mùa: ?mua=xuan | ha | thu | dong
  var forced = new URLSearchParams(location.search).get("mua");
  var season = SEASONS.indexOf(forced) >= 0 ? forced : seasonOf(vnNow().month);
  scene.setAttribute("data-season", season);

  var sun = document.getElementById("sun");
  var moon = document.getElementById("moon");
  var veil = scene.querySelector(".night-veil");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function place(el, f, peak, alpha) {
    var x = X0 + (X1 - X0) * f;
    var y = HORIZON - (HORIZON - peak) * Math.sin(Math.PI * f);
    el.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ")");
    el.setAttribute("opacity", alpha.toFixed(2));
  }

  function update() {
    var t = vnNow();
    var h = t.hour + t.minute / 60;
    var peak = PEAK[season];
    var day = h >= 6 && h < 18;
    if (day) {
      var fd = (h - 6) / 12;
      var a = Math.min(1, Math.sin(Math.PI * fd) * 2.5);
      place(sun, fd, peak, a);
      moon.setAttribute("opacity", "0");
      if (veil) veil.setAttribute("opacity", (0.42 * (1 - a)).toFixed(2));
    } else {
      var fn = ((h + 6) % 24) / 12; // 18h -> 0, 6h -> 1
      var b = Math.min(1, Math.sin(Math.PI * fn) * 2.5);
      place(moon, fn, peak + 30, b);
      sun.setAttribute("opacity", "0");
      if (veil) veil.setAttribute("opacity", (0.2 + 0.4 * b).toFixed(2));
    }
    if (veil) veil.setAttribute("opacity", veil.getAttribute("opacity"));
  }

  if (sun && moon) {
    update();
    if (!reduce) setInterval(update, 30000);
  }
})();

/* ===== Mùa và ban ngày/ban đêm cho toàn trang (màu chủ đạo) ===== */
(function () {
  var TZ = "Asia/Ho_Chi_Minh";
  var parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ, hour: "numeric", month: "numeric", hour12: false,
  }).formatToParts(new Date());
  var get = function (t) { return Number(parts.find(function (p) { return p.type === t; }).value); };
  var month = get("month");
  var hour = get("hour") % 24;
  var forced = new URLSearchParams(location.search).get("mua");
  var seasons = ["xuan", "ha", "thu", "dong"];
  var season = seasons.indexOf(forced) >= 0 ? forced
    : month <= 3 ? "xuan" : month <= 6 ? "ha" : month <= 9 ? "thu" : "dong";
  var night = hour >= 18 || hour < 6;
  document.documentElement.setAttribute("data-season", season);
  document.documentElement.setAttribute("data-time", night ? "night" : "day");
})();
