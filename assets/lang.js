(function () {
  var menu = document.querySelector(".lang-menu"); if (!menu) return;
  var btn = menu.querySelector(".lang-btn"), list = menu.querySelector(".lang-list");
  function open(v) { btn.setAttribute("aria-expanded", v ? "true" : "false"); list.hidden = !v; if (v) { var c = list.querySelector('[aria-current="true"]') || list.querySelector("a"); c && c.focus(); } }
  btn.addEventListener("click", function (e) { e.stopPropagation(); open(list.hidden); });
  document.addEventListener("click", function (e) { if (!menu.contains(e.target)) open(false); });
  menu.addEventListener("keydown", function (e) {
    if (e.key === "Escape") { open(false); btn.focus(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      var a = [].slice.call(list.querySelectorAll("a")), i = a.indexOf(document.activeElement);
      if (i > -1) { e.preventDefault(); a[(i + (e.key === "ArrowDown" ? 1 : a.length - 1)) % a.length].focus(); }
    }
  });
  list.addEventListener("click", function (e) {
    var a = e.target.closest("a"); if (!a) return;
    try { localStorage.setItem("lang", a.getAttribute("hreflang")); } catch (err) {}
    if (location.hash && a.href.indexOf("#") < 0) { e.preventDefault(); location.href = a.href + location.hash; }
  });
})();
