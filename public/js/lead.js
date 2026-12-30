(function () {
  var form = document.getElementById("lead-form");
  if (!form) return;

  var submit = document.getElementById("lead-submit");
  var msg = document.getElementById("lead-msg");

  function showMsg(text, ok) {
    msg.textContent = text;
    msg.className = "lead-msg " + (ok ? "ok" : "err");
    msg.hidden = false;
  }

  function markInvalid(el, invalid) {
    el.classList.toggle("invalid", invalid);
    el.setAttribute("aria-invalid", invalid ? "true" : "false");
  }

  // Kiểm tra nhanh phía trình duyệt; máy chủ vẫn kiểm tra lại
  function validate() {
    var name = form.elements.name;
    var phone = form.elements.phone;
    var address = form.elements.address;
    var consent = form.elements.consent;
    var services = form.querySelectorAll('input[name="services"]:checked');

    var phoneOk = /^(0|\+84)[\s.\-()]*\d[\d\s.\-()]{7,12}$/.test(phone.value.trim());
    var checks = [
      [name, name.value.trim().length >= 2],
      [phone, phoneOk],
      [address, address.value.trim().length >= 5],
      [consent, consent.checked],
    ];

    var firstBad = null;
    checks.forEach(function (c) {
      markInvalid(c[0], !c[1]);
      if (!c[1] && !firstBad) firstBad = c[0];
    });

    var servicesOk = services.length > 0;
    var fieldset = form.querySelector("fieldset.checks");
    fieldset.classList.toggle("invalid", !servicesOk);
    if (!servicesOk && !firstBad) firstBad = fieldset.querySelector("input");

    if (firstBad) {
      var labels = {
        name: "Vui lòng nhập họ tên",
        phone: "Số điện thoại chưa đúng (ví dụ 0358168406)",
        address: "Vui lòng nhập địa chỉ công trình",
        consent: "Vui lòng đồng ý để HUYDAT liên hệ tư vấn",
      };
      var message = !servicesOk
        ? "Chọn ít nhất một hạng mục cần làm"
        : labels[firstBad.name] || "Vui lòng kiểm tra lại thông tin";
      showMsg(message, false);
      firstBad.focus();
      return false;
    }
    return true;
  }

  // Bỏ đánh dấu lỗi khi người dùng sửa
  form.addEventListener("input", function (e) {
    if (e.target.matches && e.target.matches("input, textarea, select")) {
      markInvalid(e.target, false);
    }
    if (e.target.name === "services") form.querySelector("fieldset.checks").classList.remove("invalid");
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    msg.hidden = true;
    if (!validate()) return;

    var services = Array.prototype.map.call(
      form.querySelectorAll('input[name="services"]:checked'),
      function (c) { return c.value; }
    );

    var payload = {
      name: form.elements.name.value,
      phone: form.elements.phone.value,
      address: form.elements.address.value,
      services: services,
      area: form.elements.area.value,
      contactTime: form.elements.contactTime.value,
      note: form.elements.note.value,
      consent: form.elements.consent.checked,
      website: form.elements.website.value,
    };

    submit.disabled = true;
    submit.textContent = "Đang gửi...";

    fetch("/api/leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (data) {
          return { ok: r.ok, data: data };
        });
      })
      .then(function (res) {
        if (!res.ok) throw new Error(res.data.error || "Gửi không thành công. Vui lòng thử lại.");
        form.reset();
        showMsg("Cảm ơn bạn! Chúng tôi sẽ gọi lại trong thời gian sớm nhất. Cần gấp? Gọi 0358.168.406.", true);
        msg.scrollIntoView({ behavior: "smooth", block: "center" });
      })
      .catch(function (err) {
        showMsg(err.message, false);
      })
      .finally(function () {
        submit.disabled = false;
        submit.textContent = "Gửi đăng ký";
      });
  });
})();
