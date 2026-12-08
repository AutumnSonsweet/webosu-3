// The navbar's Fullscreen button: fullscreen, and again to leave it (Esc
// leaves it too). On every page with the navbar. Some phone browsers have
// fullscreen only with the webkit prefix.
//
// The browser's own fullscreen (F11) is not the page's: fullscreenElement
// stays null and no script can leave it. The button says "Exit fullscreen"
// there too, and a press tells how to leave it (asking for the page's
// fullscreen over it, as before, made the second press only undo that).
(function () {
  "use strict";
  function current() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }
  var mq = null;
  try { mq = window.matchMedia("(display-mode: fullscreen)"); } catch (e) { mq = null; }
  // F11: display-mode fullscreen without a fullscreen element (Chrome, Edge,
  // Firefox); where that is unknown, a window as big as the screen
  function browserFullscreen() {
    if (current()) return false;
    if (mq && mq.media !== "not all") return mq.matches;
    return window.innerWidth >= screen.width && window.innerHeight >= screen.height;
  }
  // repainted only on a change (resizes come many at a time)
  function paintFullscreen() {
    var state = current() ? "page" : browserFullscreen() ? "browser" : "off";
    var buttons = document.querySelectorAll(".fullscreen-button");
    for (var i = 0; i < buttons.length; ++i) {
      var b = buttons[i];
      if (b.dataset.state === state) continue;
      b.dataset.state = state;
      b.textContent = state === "off" ? "Fullscreen" : "Exit fullscreen";
      b.setAttribute("aria-pressed", state === "off" ? "false" : "true");
      if (state === "browser") b.setAttribute("title", "Press F11 to leave fullscreen");
      else b.removeAttribute("title");
    }
  }
  function say(text) {
    if (window.webosuMenu && window.webosuMenu.notify) window.webosuMenu.notify(text, { ms: 4000 });
    else if (typeof window.showErrorToast === "function") window.showErrorToast(text, 4000);
  }
  document.addEventListener("click", function (e) {
    var b = e.target instanceof Element ? e.target.closest(".fullscreen-button") : null;
    if (!b) return;
    var el = document.documentElement;
    var p = null;
    try {
      if (current()) p = document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen && document.webkitExitFullscreen();
      else if (browserFullscreen()) say("This is the browser's fullscreen: press F11 to leave it.");
      else p = el.requestFullscreen ? el.requestFullscreen() : el.webkitRequestFullscreen && el.webkitRequestFullscreen();
    } catch (err) { console.warn("fullscreen:", err); }
    if (p && typeof p.catch === "function") p.catch(function (err) { console.warn("fullscreen:", err); });
  });
  document.addEventListener("fullscreenchange", paintFullscreen);
  document.addEventListener("webkitfullscreenchange", paintFullscreen);
  // F11 fires no fullscreenchange, only a resize
  window.addEventListener("resize", paintFullscreen);
  if (mq) {
    if (mq.addEventListener) mq.addEventListener("change", paintFullscreen);
    else if (mq.addListener) mq.addListener(paintFullscreen);
  }
  paintFullscreen();
})();
