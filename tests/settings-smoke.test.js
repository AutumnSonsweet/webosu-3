// Smoke test: boot the real settings binder against stub DOM.
// Catches ID typos between settings.html and scripts/settings.js, broken
// bindings, and restore-to-default crashes.
// NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const H = require("./helpers");

const IDS = [
  "settings-panel",
  "dim-range", "dim-range-indicator", "dim-range-value",
  "blur-range", "blur-range-indicator", "blur-range-value",
  "cursorsize-range", "cursorsize-range-indicator", "cursorsize-range-value",
  "showhwmouse-check", "snakein-check", "snakeout-check", "cursortrail-check", "cursorpulse-check", "autofullscreen-check",
  "renderscale-select", "showfps-check", "showkeys-check", "keystyle-select", "ppcounter-check", "showur-check", "hudstats-chips", "lowlatency-check", "language-select",
  "disable-wheel-check", "disable-button-check",
  "lbutton1select", "rbutton1select",
  "mastervolume-range", "mastervolume-range-indicator", "mastervolume-range-value",
  "effectvolume-range", "effectvolume-range-indicator", "effectvolume-range-value",
  "musicvolume-range", "musicvolume-range-indicator", "musicvolume-range-value",
  "audiooffset-range", "audiooffset-range-indicator", "audiooffset-range-value",
  "beatmap-hitsound-check",
  "apibrowsing-select", "apidownload-select", "backgroundvideo-check",
  "skin-select", "beatmapcolours-check", "hidenumbers-check", "hidegreat-check", "hidefollowpoints-check",
  "restoredefault-btn",
];

// window must BE the global object here: settings.js mixes bare
// `gamesettings` with `window.gamesettings` exactly like a browser.
global.window = global;
global.localStorage = {
  _s: {},
  getItem(k) { return Object.prototype.hasOwnProperty.call(this._s, k) ? this._s[k] : null; },
  setItem(k, v) { this._s[k] = String(v); },
};
global.addEventListener = function () {};
global.game = {};
{
  const dom = H.createDom();
  for (const id of IDS) {
    const tag = id.endsWith("-select") ? "select" : (/range$/.test(id) ? "input" : (/check$/.test(id) ? "input" : "div"));
    const el = H.makeElement(tag);
    if (/range$/.test(id)) { el.min = "0"; el.max = "100"; el.value = "0"; }
    dom.byId.set(id, el);
  }
  // non-range inputs used as buttons need a value field (stub has it)
  global.document = dom.document;
}
eval(fs.readFileSync(global.ROOT + "/scripts/config.js", "utf8"));
eval(fs.readFileSync(global.ROOT + "/scripts/settings.js", "utf8"));

test("settings: binder boots against the redesigned page ids", () => {
  setOptionPanel(); // must not throw
  H.eq(typeof gamesettings, "object", "gamesettings created");
  H.eq(gamesettings.apiBrowsing, "sayobot", "provider default");
  H.eq(gamesettings.apiDownload, "mino", "download default");
  H.eq(gamesettings.backgroundVideo, false, "video default off");
  H.eq(gamesettings.cursortrail, true, "trail default on");
  H.eq(gamesettings.showhwmouse, true, "hardware cursor default on");
  H.eq(gamesettings.cursorpulse, true, "pulse default on");
  H.eq(gamesettings.doubletime, false, "DT default off");
  H.eq(gamesettings.halftime, false, "HT default off");
});

test("settings: corrupt stored mod combinations are normalized", () => {
  const clean = sanitizeSettings({
    easy: true,
    hardrock: true,
    doubletime: true,
    halftime: true,
    daycore: true,
    autoplay: true,
    relax: true,
    autopilot: true,
    hidden: "false",
  });
  H.eq(clean.easy, false, "EZ removed from invalid EZ+HR");
  H.eq(clean.hardrock, true, "HR retained");
  H.eq(clean.doubletime, true, "first valid rate mod retained");
  H.eq(clean.nightcore, false, "NC cleared");
  H.eq(clean.halftime, false, "HT cleared");
  H.eq(clean.daycore, false, "DC cleared");
  H.eq(clean.autoplay, true, "AT retained from an invalid input-mode state");
  H.eq(clean.relax, false, "RL cleared");
  H.eq(clean.autopilot, false, "AP cleared");
  H.eq(clean.hidden, false, "non-boolean mod flags are not truthy");
});

test("settings: cursor visual toggles persist", () => {
  setOptionPanel();
  const trail = document.getElementById("cursortrail-check");
  trail.checked = false;
  trail.onclick();
  H.eq(gamesettings.cursortrail, false, "trail toggle saved");
  const pulse = document.getElementById("cursorpulse-check");
  pulse.checked = false;
  pulse.onclick();
  H.eq(gamesettings.cursorpulse, false, "pulse toggle saved");
  H.eq(JSON.parse(window.localStorage.getItem("osugamesettings")).cursorpulse, false, "persisted");
});

test("settings: render resolution and FPS HUD options", () => {
  setOptionPanel();
  const sel = document.getElementById("renderscale-select");
  // (the stub select keeps options across rebuilds: compare the set)
  H.eq([...new Set(sel.options.map((o) => o.value))].join(","), "1,auto,0.75,0.5", "render scale choices");
  H.eq(gamesettings.renderScale, "1", "native by default");
  sel.value = "0.75";
  sel.onchange();
  H.eq(gamesettings.renderScale, "0.75", "choice saved");
  H.eq(window.game.renderScale, "0.75", "pushed to the game");
  H.eq(JSON.parse(window.localStorage.getItem("osugamesettings")).renderScale, "0.75", "persisted");
  const fps = document.getElementById("showfps-check");
  H.eq(gamesettings.showfps, false, "HUD off by default");
  fps.checked = true;
  fps.onclick();
  H.eq(window.game.showFps, true, "HUD toggle reaches the game");
  // stale/hand-edited values fall back to the default
  H.eq("renderScale" in sanitizeSettings({ renderScale: "4" }), false, "bad scale dropped");
  H.eq(sanitizeSettings({ renderScale: "0.5" }).renderScale, "0.5", "valid scale kept");
  H.eq(sanitizeSettings({ showfps: "yes" }).showfps, false, "HUD flag coerced");
  const ll = document.getElementById("lowlatency-check");
  H.eq(gamesettings.lowlatency, false, "low-latency rendering off by default");
  ll.checked = true;
  ll.onclick();
  H.eq(window.game.lowLatency, true, "low-latency toggle reaches the game");
  H.eq(sanitizeSettings({ lowlatency: 1 }).lowlatency, false, "low-latency flag coerced");
  ll.checked = false;
  ll.onclick();
  H.eq(window.game.lowLatency, false, "low-latency toggle off again");
  sel.value = "1";
  sel.onchange();
  fps.checked = false;
  fps.onclick();
});

test("settings: interface language select switches live and survives restore", () => {
  setOptionPanel();
  const sel = document.getElementById("language-select");
  H.eq([...new Set(sel.options.map((o) => o.value))].join(","), "auto,en,zh", "language choices");
  H.eq(gamesettings.language, "auto", "follows the browser by default");
  const calls = [];
  window.i18n = { setLanguage: (v) => calls.push(v) };
  try {
    sel.value = "zh";
    sel.dispatchEvent("change");
    H.eq(gamesettings.language, "zh", "choice saved");
    H.eq(JSON.parse(window.localStorage.getItem("osugamesettings")).language, "zh", "persisted");
    H.eq(calls[calls.length - 1], "zh", "page re-translated live");
    document.getElementById("restoredefault-btn").onclick();
    H.eq(gamesettings.language, "zh", "restore defaults keeps the language");
    H.eq("language" in sanitizeSettings({ language: "fr" }), false, "unknown language dropped");
    sel.value = "auto";
    sel.dispatchEvent("change");
  } finally {
    delete window.i18n;
  }
});

test("settings: provider selects built from registry, change persists", () => {
  setOptionPanel();
  const browse = document.getElementById("apibrowsing-select");
  const dl = document.getElementById("apidownload-select");
  const browseVals = browse.options.map((o) => o.value);
  const dlVals = dl.options.map((o) => o.value);
  H.assert(browseVals.includes("sayobot") && browseVals.includes("mino"), "browse options: " + browseVals);
  H.assert(!browseVals.includes("nerinyan"), "nerinyan not browsable");
  H.assert(dlVals.includes("nerinyan"), "nerinyan downloadable: " + dlVals);
  dl.value = "nerinyan";
  dl.onchange();
  H.eq(gamesettings.apiDownload, "nerinyan", "selection saved");
  H.eq(JSON.parse(window.localStorage.getItem("osugamesettings")).apiDownload, "nerinyan", "persisted");
  dl.value = "mino";
  dl.onchange();
  H.eq("apiDownload" in JSON.parse(window.localStorage.getItem("osugamesettings")), false, "back to the default: no longer saved");
});

test("settings: range chips show values, restore works", () => {
  setOptionPanel();
  const chip = document.getElementById("audiooffset-range-value");
  H.eq(chip.innerText, "0ms", "offset chip, got " + chip.innerText);
  gamesettings.dim = 99; // dirty a value
  document.getElementById("restoredefault-btn").onclick();
  H.eq(gamesettings.dim, 80, "restored to default");
});

test("settings: saved choices are live before DOMContentLoaded", () => {
  // List-page inline scripts fetch during HTML parsing, before the
  // DOMContentLoaded binder runs. A selected Mino must already route.
  // (Re-evaluating the scripts simulates a fresh page load.)
  const fs = require("fs");
  delete global.window.gamesettings;
  global.localStorage._s.osugamesettings = JSON.stringify({ apiBrowsing: "mino", apiDownload: "nerinyan" });
  eval(fs.readFileSync(global.ROOT + "/scripts/config.js", "utf8"));
  eval(fs.readFileSync(global.ROOT + "/scripts/settings.js", "utf8"));
  H.eq(window.gamesettings.apiBrowsing, "mino", "browsing immediate");
  H.eq(currentProviders().browseId, "mino", "router sees mino pre-DOM");
  H.eq(currentProviders().downloadId, "nerinyan", "download immediate");
  H.assert(buildListUrl("latest", 0, { limit: 20 }).url.indexOf("catboy.best") !== -1, "mino url pre-DOM");
});

test("settings: blocked storage (private mode/shields) degrades gracefully", () => {
  // Fresh boot with unreadable storage: must not throw, must default.
  const fs = require("fs");
  delete global.window.gamesettings;
  const realStorage = global.localStorage;
  global.localStorage = {
    getItem() { throw new Error("denied"); },
    setItem() { throw new Error("denied"); },
  };
  try {
    eval(fs.readFileSync(global.ROOT + "/scripts/settings.js", "utf8"));
    setOptionPanel(); // must not throw; falls back to defaults
    H.eq(gamesettings.apiDownload, "mino", "defaults when unreadable");
    const dl = document.getElementById("apidownload-select");
    dl.value = "nerinyan";
    dl.onchange(); // must not throw; applies for this session
    H.eq(gamesettings.apiDownload, "nerinyan", "session applies without storage");
  } finally {
    global.localStorage = realStorage;
  }
});

test("settings: mod and difficulty adjust values reach the game; restore keeps them", () => {
  setOptionPanel();
  H.eq(window.game.speedOverride, null, "speed off by default");
  Object.assign(gamesettings, { adjustSpeed: 1.5, adjustAR: 9, lockAR: true, hidden: true });
  gamesettings.loadToGame();
  H.eq(window.game.speedOverride, 1.5, "speed reaches the game");
  H.eq(JSON.stringify(window.game.adjust), JSON.stringify({ cs: null, ar: 9, od: null, hp: null, arLock: true, odLock: false }), "adjust values reach the game");
  gamesettings.adjustSpeed = 1;
  gamesettings.loadToGame();
  H.eq(window.game.speedOverride, 1, "1x is an override");
  H.eq(sanitizeSettings({ adjustSpeed: "9" }).adjustSpeed, 2, "speed capped");
  H.eq(sanitizeSettings({ adjustSpeed: "0.2" }).adjustSpeed, -1, "below the range: off");
  H.eq(sanitizeSettings({ adjustAR: "40" }).adjustAR, 11, "AR capped");
  H.eq(sanitizeSettings({ lockOD: "yes" }).lockOD, false, "lock flag coerced");
  H.eq("speed" in sanitizeSettings({ speed: 1.3 }), false, "the old speed key is dropped");
  saveToLocal();
  const saved = JSON.parse(window.localStorage.getItem("osugamesettings"));
  H.eq("restoreCallbacks" in saved || "loadToGame" in saved, false, "only settings are saved");
  gamesettings.dim = 10;
  document.getElementById("restoredefault-btn").onclick();
  H.eq(gamesettings.dim, defaultsettings.dim, "settings restored");
  H.eq([gamesettings.hidden, gamesettings.adjustAR, gamesettings.lockAR].join(), "true,9,true", "the Mods screen's choices are its own to reset");
  Object.assign(gamesettings, { adjustSpeed: -1, adjustAR: -1, lockAR: false, hidden: false });
  gamesettings.loadToGame();
  saveToLocal();
});

test("settings: saved settings from before native resolution became the default", () => {
  const old = sanitizeSettings(migrateSettings({ renderScale: "auto", dim: 50 }));
  H.eq(old.renderScale, "1", "the old default moves to native");
  H.eq(old.settingsVersion, SETTINGS_VERSION, "and is marked as migrated");
  const chosen = sanitizeSettings(migrateSettings({ renderScale: "auto", settingsVersion: 2 }));
  H.eq(chosen.renderScale, "auto", "an Auto chosen since is kept");
  H.eq(sanitizeSettings(migrateSettings({ renderScale: "0.5" })).renderScale, "0.5", "other choices are kept");
});

test("settings: dim, cursor size and hardware cursor saved at their old defaults get the new ones", () => {
  // what the site saved before (every key, the defaults of 5 December
  // included): dim 60, cursor 1.0, hardware cursor off, resolution auto
  const v1 = sanitizeSettings(migrateSettings({ dim: 60, cursorsize: 1, showhwmouse: false, renderScale: "auto", blur: 0, mastervolume: 60, K2name: "C" }));
  H.eq([v1.dim, v1.cursorsize, v1.showhwmouse, v1.renderScale].join(), "80,0.6,true,1", "the old defaults move to the new ones");
  H.eq([v1.mastervolume, v1.K2name].join(), "60,C", "other values are kept");
  const v2 = sanitizeSettings(migrateSettings({ dim: 60, cursorsize: 1, showhwmouse: false, settingsVersion: 2 }));
  H.eq([v2.dim, v2.cursorsize, v2.showhwmouse].join(), "80,0.6,true", "from version 2 too");
  const own = sanitizeSettings(migrateSettings({ dim: 45, cursorsize: 1.4, settingsVersion: 2 }));
  H.eq([own.dim, own.cursorsize].join(), "45,1.4", "values chosen by hand are kept");
  const v3 = sanitizeSettings(migrateSettings({ dim: 60, cursorsize: 1, showhwmouse: false, settingsVersion: 3 }));
  H.eq([v3.dim, v3.cursorsize, v3.showhwmouse].join(), "60,1,false", "chosen after the change: kept");
});

test("settings: a statistics list saved with every key before version 3 gets the new default", () => {
  const old = sanitizeSettings(migrateSettings({ hudStats: "pp,sspp,stars,bpm,ar,cs,od,hp", settingsVersion: 2 }));
  H.eq("hudStats" in old, false, "the old default: the current one applies");
  const own = sanitizeSettings(migrateSettings({ hudStats: "pp,ar", settingsVersion: 2 }));
  H.eq(own.hudStats, "pp,ar", "a list chosen by hand is kept");
  const v3 = sanitizeSettings(migrateSettings({ hudStats: "pp,sspp,stars,bpm,ar,cs,od,hp", settingsVersion: 3 }));
  H.eq(v3.hudStats, "pp,sspp,stars,bpm,ar,cs,od,hp", "saved from version 3: chosen by hand, kept");
});

test("settings: only values that differ from the defaults are saved", () => {
  setOptionPanel();
  document.getElementById("restoredefault-btn").onclick();
  gamesettings.dim = 30;
  saveToLocal();
  const saved = JSON.parse(window.localStorage.getItem("osugamesettings"));
  H.eq(Object.keys(saved).sort().join(), "dim,settingsVersion", "the changed value and the version");
  // a default that changes later reaches everyone who left it alone
  const before = defaultsettings.blur;
  defaultsettings.blur = 7;
  try {
    loadFromLocal();
    H.eq(gamesettings.blur, 7, "unsaved: the current default");
    H.eq(gamesettings.dim, 30, "saved: kept");
  } finally {
    defaultsettings.blur = before;
    gamesettings.dim = defaultsettings.dim;
    gamesettings.blur = before;
    saveToLocal();
  }
});

test("settings: the statistics list is checked, toggled and reaches the game", () => {
  setOptionPanel();
  H.eq(gamesettings.hudStats, "sspp,stars,bpm,ar,cs,od,hp", "McOsu's numbers by default; live pp is the pp counter's");
  H.eq(window.game.hudStats.join(), "sspp,stars,bpm,ar,cs,od,hp", "reaches the game as a list");
  H.eq(sanitizeSettings({ hudStats: "hp,nope,pp" }).hudStats, "pp,hp", "unknown ids dropped, known ones in order");
  H.eq(sanitizeSettings({ hudStats: 5 }).hudStats, "", "garbage: nothing shown");
  const box = document.getElementById("hudstats-chips");
  const chip = (name) => box.children.find((b) => b.textContent === name);
  H.eq(box.children.length, HUD_STAT_IDS.length, "a toggle per statistic");
  H.eq(chip("AR").getAttribute("aria-pressed"), "true", "on ones pressed");
  H.eq(chip("UR").getAttribute("aria-pressed"), "false", "off ones not");
  H.eq(chip("PP").getAttribute("aria-pressed"), "false", "live pp off by default");
  chip("AR").onclick();
  chip("UR").onclick();
  H.eq(gamesettings.hudStats, "sspp,stars,bpm,cs,od,hp,ur", "toggled, kept in order");
  H.eq(window.game.hudStats.indexOf("ar"), -1, "the game follows");
  document.getElementById("restoredefault-btn").onclick();
  H.eq(gamesettings.hudStats, "sspp,stars,bpm,ar,cs,od,hp", "restored");
  H.eq(chip("AR").getAttribute("aria-pressed"), "true", "toggles follow the restore");
});

test("settings: the skin choice is checked and reaches the game", () => {
  setOptionPanel();
  H.eq(gamesettings.skin, "owc", "OWC Skin Remake by default");
  H.eq("skin" in sanitizeSettings({ skin: "nope" }), false, "unknown skin dropped");
  const sel = document.getElementById("skin-select");
  sel.value = "owc";
  sel.onchange();
  H.eq(window.game.skin, "owc", "reaches the game");
  sel.value = "default";
  sel.onchange();
  H.eq(gamesettings.beatmapColours, false, "the skin's colours by default");
  H.eq(window.game.beatmapColours, false, "in the game too");
  const box = document.getElementById("beatmapcolours-check");
  box.checked = true;
  box.onclick();
  H.eq(window.game.beatmapColours, true, "Beatmap colours reaches the game");
  box.checked = false;
  box.onclick();
});

test("settings: a History play's mods become the Mods-screen settings (Play again, same mods)", () => {
  const m = modSettingsFromText("HD+HR+1.25x", {});
  H.eq(m.hidden, true, "HD");
  H.eq(m.hardrock, true, "HR");
  H.eq(m.doubletime, false, "not DT");
  H.eq(m.adjustSpeed, 1.25, "the speed");
  H.eq(m.adjustAR, -1, "no DA: the adjust is off");
  H.eq(m.lockAR, false, "and so are the locks");
  for (const k of MOD_SETTING_KEYS) H.assert(k in m, "every mod setting given: " + k);
  // nothing: no mods at all
  const none = modSettingsFromText("", { hidden: true });
  H.assert(MOD_SETTING_KEYS.every((k) => none[k] === false || none[k] === -1), "no mods: all off");
  // the rate mods as they are; a speed out of range is held to it
  const nc = modSettingsFromText("EZ+NC+RL+3x", {});
  H.eq(nc.nightcore, true, "NC");
  H.eq(nc.doubletime, false, "NC alone");
  H.eq(nc.easy && nc.relax, true, "EZ, RL");
  H.eq(nc.adjustSpeed, 2, "speed held to 2x");
  H.eq(modSettingsFromText("DC+AP+AT", {}).daycore, true, "DC");
  // DA keeps the adjust chosen now (History keeps no values)
  const da = modSettingsFromText("DT+DA", { adjustAR: 9.5, adjustCS: -1, adjustOD: 8, adjustHP: -1, lockAR: true, lockOD: false });
  H.eq(da.adjustAR, 9.5, "AR kept");
  H.eq(da.adjustOD, 8, "OD kept");
  H.eq(da.lockAR, true, "lock kept");
  H.eq(da.doubletime, true, "DT");
});

test("settings: Play again with the same mods leaves the Mods screen's choice alone", () => {
  setOptionPanel();
  gamesettings.hidden = true;
  gamesettings.doubletime = false;
  loadRecordedModsToGame("DT"); // launchOSU with opts.mods (scripts/launchgame.js)
  H.eq(window.game.doubletime, true, "the game plays DT");
  H.eq(window.game.hidden, false, "without the HD chosen now");
  H.eq(gamesettings.hidden, true, "the Mods screen still has HD");
  H.eq(gamesettings.doubletime, false, "and not DT");
  gamesettings.hidden = false;
  gamesettings.loadToGame();
});

test("settings: the Mods screen's choice written as a play's mods (History's menu)", () => {
  for (const t of ["", "HD", "HD+DT", "EZ+HT+1.25x", "HR+NC+RL", "DC+AP", "AT"]) {
    H.eq(modsTextOf(modSettingsFromText(t, {})), t, "round trip: " + JSON.stringify(t));
  }
  H.eq(modsTextOf(defaultsettings), "", "the defaults: no mods");
  H.eq(modsTextOf(Object.assign({}, defaultsettings, { adjustAR: 9 })), "DA", "an adjust value");
  H.eq(modsTextOf(Object.assign({}, defaultsettings, { adjustCS: 0 })), "DA", "CS 0 is a value");
  H.eq(modsTextOf(Object.assign({}, defaultsettings, { lockOD: true })), "DA", "a lock");
  H.eq(modsTextOf(Object.assign({}, defaultsettings, { adjustSpeed: 1.5, hidden: true })), "HD+1.50x", "the speed after the rate mods");
});

test("settings: the volumes the wheel set during play are kept and shown on their sliders", () => {
  setOptionPanel();
  setVolumes({ mastervolume: 45, musicvolume: 80, effectvolume: 100 });
  H.eq([gamesettings.mastervolume, gamesettings.musicvolume, gamesettings.effectvolume].map(String).join(), "45,80,100", "in the settings");
  H.eq(String(document.getElementById("musicvolume-range").value), "80", "the slider moved");
  H.eq(document.getElementById("musicvolume-range-value").innerText, "80%", "and its number");
  const saved = JSON.parse(window.localStorage.getItem("osugamesettings"));
  H.eq([saved.mastervolume, saved.musicvolume, "effectvolume" in saved].map(String).join(), "45,80,false", "saved, the default left out");
  document.getElementById("restoredefault-btn").onclick();
});
