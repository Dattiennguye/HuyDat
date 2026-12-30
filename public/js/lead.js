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

  // Kiểm tra nhanh phía trình duyệt; máy chủ vẫn kiểm tra lại.
  // Lỗi được báo theo đúng thứ tự trên form: họ tên → điện thoại → địa chỉ → hạng mục → đồng ý.
  function validate() {
    var name = form.elements.name;
    var phone = form.elements.phone;
    var address = form.elements.address;
    var consent = form.elements.consent;
    var fieldset = form.querySelector("fieldset.checks");
    var servicesChecked = form.querySelectorAll('input[name="services"]:checked').length > 0;

    var phoneOk = /^(0|\+84)[\s.\-()]*\d[\d\s.\-()]{7,12}$/.test(phone.value.trim());

    var steps = [
      { el: name, ok: name.value.trim().length >= 2, msg: "Vui lòng nhập họ tên" },
      { el: phone, ok: phoneOk, msg: "Số điện thoại chưa đúng (ví dụ 0358168406)" },
      { el: address, ok: address.value.trim().length >= 5, msg: "Vui lòng nhập địa chỉ công trình" },
      { el: fieldset, ok: servicesChecked, msg: "Chọn ít nhất một hạng mục cần làm", services: true },
      { el: consent, ok: consent.checked, msg: "Vui lòng đồng ý để HUYDAT liên hệ tư vấn" },
    ];

    // Đánh dấu tất cả ô lỗi, nhưng chỉ báo và focus vào lỗi đầu tiên
    var first = null;
    steps.forEach(function (st) {
      if (st.services) {
        fieldset.classList.toggle("invalid", !st.ok);
      } else {
        markInvalid(st.el, !st.ok);
      }
      if (!st.ok && !first) first = st;
    });

    if (!first) return true;
    showMsg(first.msg, false);
    var target = first.services ? fieldset.querySelector("input") : first.el;
    target.focus();
    return false;
  }

  // Bỏ đánh dấu lỗi khi người dùng sửa
  form.addEventListener("input", function (e) {
    if (e.target.matches && e.target.matches("input, textarea, select")) {
      markInvalid(e.target, false);
    }
    if (e.target.name === "services") {
      form.querySelector("fieldset.checks").classList.remove("invalid");
    }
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
