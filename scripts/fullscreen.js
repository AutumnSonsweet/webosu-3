// The navbar's Fullscreen button: fullscreen, and again to leave it (Esc
// leaves it too). On every page with the navbar.
(function () {
  "use strict";
  function paintFullscreen() {
    var on = !!document.fullscreenElement;
    var buttons = document.querySelectorAll(".fullscreen-button");
    for (var i = 0; i < buttons.length; ++i) {
      buttons[i].textContent = on ? "Exit fullscreen" : "Fullscreen";
      buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }
  document.addEventListener("click", function (e) {
    var b = e.target instanceof Element ? e.target.closest(".fullscreen-button") : null;
    if (!b) return;
    var p = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    if (p && typeof p.catch === "function") p.catch(function (err) { console.warn("fullscreen:", err); });
  });
  document.addEventListener("fullscreenchange", paintFullscreen);
  paintFullscreen();
})();
