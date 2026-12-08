// @ts-check
// Right-click menus for the page's own things (beatmap cards, History's
// plays), and short notices at the bottom, some with an Undo.
//
// An element with a menu carries menuItems(): the items, each
// {label, action, disabled?, danger?, hint?}, with "-" between groups. A
// right-click on it opens the menu there, as does a long press on a touch
// screen; the context menu key and Shift+F10 open it on the focused one.
// The browser's own menu stays where it is worth more: on selected text,
// in text fields, on links that leave the page, and with Shift held.
// Nothing opens while a game is on (the game blocks the menu).
(function () {
  "use strict";

  /**
   * @typedef {{
   *   label: string, action: () => void,
   *   disabled?: boolean, danger?: boolean, hint?: string,
   * }} MenuItem
   * @typedef {MenuItem | "-"} MenuEntry
   * @typedef {HTMLElement & { menuItems?: () => MenuEntry[] }} MenuHost
   */

  var LONG_PRESS_MS = 500;
  var LONG_PRESS_SLOP = 10;

  /** @type {HTMLDivElement | null} the menu open now */
  var menu = null;
  /** @type {HTMLElement | null} where focus goes back to on Esc */
  var returnFocus = null;
  /** @type {HTMLElement | null} what the menu is for, lit up while it is open */
  var target = null;
  var openedByTouch = 0;

  /**
   * Where a menu w by h goes for a point x, y in a viewport vw by vh: right
   * of and below the point, or left of or above it when there is no room,
   * and never off the screen.
   * @param {number} w @param {number} h @param {number} x @param {number} y
   * @param {number} vw @param {number} vh
   * @returns {{ left: number, top: number }}
   */
  function place(w, h, x, y, vw, vh) {
    var m = 4;
    var left = x + w + m > vw && x - w >= m ? x - w : x;
    var top = y + h + m > vh && y - h >= m ? y - h : y;
    left = Math.max(m, Math.min(left, vw - m - w));
    top = Math.max(m, Math.min(top, vh - m - h));
    return { left: left, top: top };
  }

  /** @param {EventTarget | null} t @returns {MenuHost | null} */
  function hostOf(t) {
    for (var el = t instanceof Element ? t : null; el; el = el.parentElement) {
      if (typeof (/** @type {MenuHost} */ (el)).menuItems === "function") return /** @type {MenuHost} */ (el);
    }
    return null;
  }

  /**
   * Whether the browser's menu is worth more here than the host's.
   * @param {Element} t
   */
  function nativeHere(t) {
    if (document.body.classList.contains("gaming")) return true;
    if (t.closest("input, textarea, select, [contenteditable='true'], [contenteditable='']")) return true;
    // links that stay on the page (History's titles go to Search) are the
    // host's; others keep "Open in new tab" and "Copy link"
    var link = t.closest("a[href]");
    if (link && (link.getAttribute("href") || "").charAt(0) !== "#") return true;
    var sel = window.getSelection ? window.getSelection() : null;
    if (sel && !sel.isCollapsed && String(sel).trim() && sel.containsNode(t, true)) return true;
    return false;
  }

  /** @returns {HTMLButtonElement[]} */
  function itemsOf() {
    return menu ? Array.prototype.slice.call(menu.querySelectorAll(".ctx-item:not(:disabled)")) : [];
  }

  /** @param {number} step +1 or -1; 0 for the first, 2 for the last */
  function move(step) {
    var list = itemsOf();
    if (!list.length) return;
    var at = list.indexOf(/** @type {HTMLButtonElement} */ (document.activeElement));
    var next = step === 0 ? 0 : step === 2 ? list.length - 1
      : at === -1 ? (step > 0 ? 0 : list.length - 1)
      : (at + step + list.length) % list.length;
    list[next].focus({ preventScroll: true });
  }

  /**
   * Opens a menu at x, y (viewport pixels).
   * @param {number} x @param {number} y
   * @param {MenuEntry[]} entries
   * @param {{ focusFirst?: boolean, returnTo?: HTMLElement | null, target?: HTMLElement | null }} [opts]
   */
  function open(x, y, entries, opts) {
    close();
    opts = opts || {};
    var m = document.createElement("div");
    m.className = "ctx-menu";
    m.setAttribute("role", "menu");
    m.tabIndex = -1;
    var gap = false;
    entries.forEach(function (it) {
      if (it === "-") { gap = true; return; }
      if (gap && m.firstChild) {
        var sep = document.createElement("div");
        sep.className = "ctx-sep";
        sep.setAttribute("role", "separator");
        m.appendChild(sep);
      }
      gap = false;
      var b = document.createElement("button");
      b.type = "button";
      b.className = "ctx-item" + (it.danger ? " danger" : "");
      b.setAttribute("role", "menuitem");
      b.tabIndex = -1;
      b.disabled = !!it.disabled;
      var label = document.createElement("span");
      label.className = "ctx-label";
      label.textContent = it.label;
      b.appendChild(label);
      if (it.hint) {
        var hint = document.createElement("span");
        hint.className = "ctx-hint";
        hint.setAttribute("translate", "no");
        hint.textContent = it.hint;
        b.appendChild(hint);
      }
      b.addEventListener("click", function (e) {
        e.stopPropagation(); // not a click outside: an open difficulty list stays
        if (it.disabled) return;
        close();
        try { it.action(); } catch (err) { console.error(err); }
      });
      b.addEventListener("pointermove", function () {
        if (document.activeElement !== b) b.focus({ preventScroll: true });
      });
      m.appendChild(b);
    });
    if (!m.firstChild) return;
    document.body.appendChild(m);
    var at = place(m.offsetWidth, m.offsetHeight, x, y,
      document.documentElement.clientWidth || window.innerWidth, window.innerHeight);
    m.style.left = at.left + "px";
    m.style.top = at.top + "px";
    menu = m;
    returnFocus = opts.returnTo || null;
    target = opts.target || null;
    if (target) target.classList.add("ctx-target");
    m.addEventListener("keydown", onMenuKey);
    m.addEventListener("contextmenu", function (e) { e.preventDefault(); });
    m.addEventListener("pointerleave", function () {
      if (menu === m && m.contains(document.activeElement)) m.focus({ preventScroll: true });
    });
    if (opts.focusFirst) move(0);
    else m.focus({ preventScroll: true });
  }

  /** @param {{ restoreFocus?: boolean }} [opts] */
  function close(opts) {
    if (!menu) return;
    var m = menu;
    menu = null;
    openedByTouch = 0;
    var hadFocus = m.contains(document.activeElement);
    m.remove();
    if (target) target.classList.remove("ctx-target");
    target = null;
    var back = returnFocus;
    returnFocus = null;
    if (opts && opts.restoreFocus && hadFocus && back && back.isConnected) {
      try { back.focus({ preventScroll: true }); } catch (e) { console.debug("focus not restored:", e); }
    }
  }

  /** @param {KeyboardEvent} e */
  function onMenuKey(e) {
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "Home") move(0);
    else if (e.key === "End") move(2);
    else if (e.key === "Escape") close({ restoreFocus: true });
    else if (e.key === "Tab") close({ restoreFocus: true });
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  /**
   * The host's menu at x, y.
   * @param {MenuHost} host @param {number} x @param {number} y
   * @param {boolean} byKey opened from the keyboard: the first item gets focus
   */
  function openFor(host, x, y, byKey) {
    var entries;
    try { entries = host.menuItems ? host.menuItems() : null; } catch (err) { console.error(err); return false; }
    if (!entries || !entries.length) return false;
    // Esc gives focus back to what had it (a heart on the card), else the host
    var had = document.activeElement;
    var back = had instanceof HTMLElement && had !== document.body && host.contains(had) ? had : host;
    open(x, y, entries, { focusFirst: byKey, returnTo: back, target: host });
    return !!menu;
  }

  // ---- a click that closes the menu, or ends a long press, goes nowhere ----
  /** @type {{ id: number } | null} */
  var swallow = null;
  /** @param {number} id */
  function swallowClickOf(id) { swallow = { id: id }; }

  // ---- touch: a long press ----
  /** @type {{ id: number, x: number, y: number, host: MenuHost, timer: number } | null} */
  var press = null;
  function cancelPress() {
    if (!press) return;
    clearTimeout(press.timer);
    press = null;
  }

  document.addEventListener("pointerdown", function (e) {
    swallow = null; // a new press: the last one's click is not coming
    if (menu && !(e.target instanceof Node && menu.contains(e.target))) {
      close();
      if (e.button === 0) swallowClickOf(e.pointerId);
      return;
    }
    if (e.pointerType !== "touch" || !e.isPrimary) return;
    var t = /** @type {Element} */ (e.target);
    var host = hostOf(t);
    // a finger on a button, a tick box or the like does that
    if (!host || nativeHere(t) || t.closest("button, [role='button'], [role='checkbox'], .pick")) return;
    cancelPress();
    var p = {
      id: e.pointerId, x: e.clientX, y: e.clientY, host: host,
      timer: window.setTimeout(function () {
        if (press !== p) return;
        press = null;
        if (!p.host.isConnected || document.body.classList.contains("gaming")) return;
        if (openFor(p.host, p.x, p.y, false)) {
          openedByTouch = performance.now();
          swallowClickOf(p.id);
        }
      }, LONG_PRESS_MS),
    };
    press = p;
  }, true);
  document.addEventListener("pointermove", function (e) {
    if (press && e.pointerId === press.id &&
        Math.abs(e.clientX - press.x) + Math.abs(e.clientY - press.y) > LONG_PRESS_SLOP) cancelPress();
  }, true);
  /** @param {PointerEvent} e */
  function onPointerEnd(e) {
    if (press && e.pointerId === press.id) cancelPress();
    var s = swallow;
    if (s && e.pointerId === s.id) setTimeout(function () { if (swallow === s) swallow = null; }, 400);
  }
  document.addEventListener("pointerup", onPointerEnd, true);
  document.addEventListener("pointercancel", onPointerEnd, true);
  document.addEventListener("click", function (e) {
    if (!swallow) return;
    swallow = null;
    e.preventDefault();
    e.stopPropagation();
  }, true);

  // ---- right-click, the menu key ----
  document.addEventListener("contextmenu", function (e) {
    // a long press that opened the menu already (Android sends this too)
    if (menu && openedByTouch && performance.now() - openedByTouch < 1500) { e.preventDefault(); return; }
    if (e.shiftKey || e.defaultPrevented) return;
    var t = /** @type {Element} */ (e.target);
    var host = hostOf(t);
    if (!host || nativeHere(t)) return;
    var touch = press;
    cancelPress();
    var r = host.getBoundingClientRect();
    var x = e.clientX, y = e.clientY;
    // the menu key or Shift+F10 (Chrome: button -1, at the focused element;
    // others may give no point, or one off the host): the menu goes on it
    var byKey = e.button === -1 || (x === 0 && y === 0);
    if ((x === 0 && y === 0) || x < r.left || x > r.right || y < r.top || y > r.bottom) {
      byKey = true;
      x = r.left + Math.min(24, r.width / 2);
      y = Math.max(0, r.top) + Math.min(32, r.height / 2);
    }
    if (!openFor(host, x, y, byKey)) return;
    e.preventDefault();
    if (touch) {
      openedByTouch = performance.now();
      swallowClickOf(touch.id);
    }
  });

  // anything that moves the page under the menu closes it
  window.addEventListener("scroll", function (e) {
    cancelPress();
    if (menu && !(e.target instanceof Node && menu.contains(e.target))) close();
  }, true);
  window.addEventListener("resize", function () { close(); });
  window.addEventListener("blur", function () { cancelPress(); close(); });
  window.addEventListener("hashchange", function () { close(); });
  document.addEventListener("keydown", function (e) {
    if (menu && e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close({ restoreFocus: true }); }
  }, true);

  // ---- notices ----
  /** @type {{ el: HTMLDivElement, timer: number, done?: () => void } | null} */
  var notice = null;
  // the notice goes; what waited for it (a delete) happens now
  function settle() {
    var n = notice;
    if (!n) return;
    notice = null;
    clearTimeout(n.timer);
    n.el.remove();
    if (n.done) { try { n.done(); } catch (err) { console.error(err); } }
  }
  /**
   * A line at the bottom for a few seconds. With opts.undo it has an Undo
   * button; opts.done runs when the notice goes without it (its time ends,
   * the next notice comes, or the page goes).
   * @param {string} text
   * @param {{ undo?: () => void, done?: () => void, ms?: number }} [opts]
   */
  function notify(text, opts) {
    settle();
    opts = opts || {};
    var el = document.createElement("div");
    el.className = "undo-toast page-notice";
    el.setAttribute("role", "status");
    var span = document.createElement("span");
    span.className = "undo-text";
    span.textContent = text;
    el.appendChild(span);
    /** @type {{ el: HTMLDivElement, timer: number, done?: () => void }} */
    var n = { el: el, timer: 0, done: opts.done };
    var undo = opts.undo;
    if (undo) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = "Undo";
      b.addEventListener("click", function () {
        if (notice !== n) return;
        notice = null;
        clearTimeout(n.timer);
        el.remove();
        try { if (undo) undo(); } catch (err) { console.error(err); }
      });
      el.appendChild(b);
    }
    document.body.appendChild(el);
    n.timer = window.setTimeout(settle, opts.ms || (undo ? 6000 : 2500));
    notice = n;
  }
  window.addEventListener("pagehide", settle);

  window.webosuMenu = {
    open: open, close: close, isOpen: function () { return !!menu; },
    notify: notify, settle: settle, _place: place,
  };
})();
