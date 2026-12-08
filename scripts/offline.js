// Registers sw.js, which keeps the site's files for the next visit (see
// there). Only on a deployed copy, whose scripts end in ?v=<build>: a local
// copy of the repository keeps loading its files as they are.
(function () {
  "use strict";
  if (!("serviceWorker" in navigator)) return;
  var tagged = document.querySelector('script[src*="?v="]');
  var m = tagged && /[?&]v=([0-9a-f]{7,40})/.exec(tagged.getAttribute("src") || "");
  if (!m) return;
  var build = m[1];

  // The first visit loaded everything before the worker ran: once the game
  // has its scripts, skin and hitsounds, tell the worker what came, and it
  // keeps copies (from the HTTP cache, no second download).
  function warm(worker) {
    var tries = 0;
    (function check() {
      var ready = window.scriptReady && window.skinReady && window.soundReady;
      if (!ready && ++tries < 60) { window.setTimeout(check, 1000); return; }
      var urls = [];
      performance.getEntriesByType("resource").forEach(function (e) {
        if (e.name.indexOf(location.origin + "/") === 0) urls.push(e.name);
      });
      worker.postMessage({ type: "warm", build: build, page: location.href, urls: urls });
    })();
  }

  window.addEventListener("load", function () {
    var first = !navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").then(function () {
      return navigator.serviceWorker.ready;
    }).then(function (reg) {
      if (first && reg.active) warm(reg.active);
    }).catch(function (e) { console.warn("service worker:", e); });
  });
})();
