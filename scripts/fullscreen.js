// The navbar's Fullscreen button: fullscreen, and again to leave it (Esc
// leaves it too). On every page with the navbar. Some phone browsers have
// fullscreen only with the webkit prefix.
(function () {
  "use strict";
  function current() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  function paintFullscreen() {
    var on = !!current();
    var buttons = document.querySelectorAll(".fullscreen-button");
    for (var i = 0; i < buttons.length; ++i) {
      buttons[i].textContent = on ? "Exit fullscreen" : "Fullscreen";
      buttons[i].setAttribute("aria-pressed", on ? "true" : "false");
    }
  }
  document.addEventListener("click", function (e) {
    var b = e.target instanceof Element ? e.target.closest(".fullscreen-button") : null;
    if (!b) return;
    var el = document.documentElement;
    var p = null;
    try {
      if (current()) p = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen && document.webkitExitFullscreen();
      else p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
    } catch (err) { console.warn("fullscreen:", err); }
    if (p && typeof p.catch === "function") p.catch(function (err) { console.warn("fullscreen:", err); });
  });
  document.addEventListener("fullscreenchange", paintFullscreen);
  document.addEventListener("webkitfullscreenchange", paintFullscreen);
  paintFullscreen();
})();
