(function () {
  "use strict";

  var btn = document.getElementById("switcher-menu-btn");
  var list = document.getElementById("switcher-menu-list");
  if (!btn || !list) return;

  function closeMenu(restoreFocus) {
    if (list.hidden) return;
    list.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (restoreFocus) btn.focus();
  }

  btn.addEventListener("click", function () {
    var opening = list.hidden;
    list.hidden = !opening;
    btn.setAttribute("aria-expanded", opening ? "true" : "false");
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && !list.hidden) {
      event.preventDefault();
      closeMenu(true);
    }
  });

  document.addEventListener("pointerdown", function (event) {
    if (list.hidden) return;
    if (!btn.contains(event.target) && !list.contains(event.target)) {
      closeMenu(false);
    }
  });

  list.addEventListener("click", function (event) {
    if (event.target.closest("a")) closeMenu(false);
  });
})();
