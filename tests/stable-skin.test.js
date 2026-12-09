// scripts/stableplay.js and scripts/overlay/stablehud.js: how a bundled
// osu! skin's judgements, spinner, follow points and HUD move, against
// osu!stable's numbers.
"use strict";
const H = require("./helpers");

global.window = global.window || {};
global.document = global.document || { body: { addEventListener() {} }, addEventListener() {}, hidden: false };
const PIXI = H.loadModule("scripts/lib/pixi.mjs");
const S = H.loadModule("scripts/stableplay.js");
const HUD = H.loadModule("scripts/overlay/stablehud.js");
const Skip = H.loadModule("scripts/overlay/skip.js").default;

const near = (a, b, msg, tol = 1e-9) => H.assert(Math.abs(a - b) <= tol, msg + ": " + a + " vs " + b);
const tex = (w, h) => new PIXI.Texture({ source: new PIXI.TextureSource({ width: w, height: h }) });

test("stable-skin: a judgement bounces in, holds, and fades as in osu!stable", () => {
  const at = (t) => S.judgementLook(t, "old");
  near(at(0).alpha, 0, "fades in from nothing");
  near(at(0).scale, 0.6, "from 0.6x");
  near(at(60).alpha, 0.5, "over 120 ms");
  near(at(96).scale, 1.1, "up to 1.1x at 96 ms");
  near(at(110).scale, 1.1, "held");
  near(at(132).scale, 1.0, "down toward 0.9x");
  near(at(156).scale, 0.975, "then 0.95 to 1");
  near(at(168).scale, 1, "settled at 168 ms");
  near(at(499).alpha, 1, "fully shown until 500 ms");
  near(at(800).alpha, 0.5, "out over 600 ms");
  near(at(1100).alpha, 0, "gone at 1100 ms");
  H.eq(S.JUDGEMENT_MS, 1100, "shown for 1100 ms");
});

test("stable-skin: a miss drops in, sinks and tilts; a particle judgement grows under a faint copy", () => {
  const rot = 0.1;
  const m = (t) => S.judgementLook(t, "miss", rot);
  near(m(0).scale, 1.6, "a miss starts at 1.6x");
  near(m(100).scale, 1, "down to 1x in 100 ms");
  near(m(0).dy, -2, "2 px up");
  near(m(1100).dy, 8, "sinking to 8 px down");
  near(m(120).rotation, rot, "tilted over the fade-in");
  near(m(1100).rotation, 2 * rot, "twice as far by the end");
  const n = (t) => S.judgementLook(t, "new");
  near(n(0).scale, 0.9, "particle style: from 0.9x");
  near(n(1100).scale, 1.05, "growing to 1.05x");
  near(n(40).tempAlpha, 0.5, "the copy at half, 40 ms in");
  near(n(340).tempAlpha, 0, "and gone 300 ms later");
  near(n(168).tempScale, 1.05, "the copy bounces to 1.05x");
  H.eq(n(168).rotation, 0, "no tilt");
});

test("stable-skin: geki and katu at the end of a combo", () => {
  const run = (results) => {
    const j = new S.ComboJudge();
    return results.map((r, i) => j.key(1, r, i === results.length - 1)).pop();
  };
  H.eq(run([300, 300, 300]), "300g", "all 300s: geki");
  H.eq(run([300, 100, 300]), "300k", "100s but no 50 or miss, ending on a 300: katu 300");
  H.eq(run([300, 300, 100]), "100k", "ending on a 100: katu 100");
  H.eq(run([300, 50, 300]), "300", "a 50: plain");
  H.eq(run([300, 300, 0]), "0", "a miss: plain");
  const j = new S.ComboJudge();
  H.eq(j.key(1, 300, false), "300", "mid-combo: plain");
  H.eq(j.key(2, 100, true), "100k", "another combo is judged apart");
  H.eq(j.key(1, 300, true), "300g", "the first one still all 300s");
});

test("stable-skin: follow points every 32 osu! pixels", () => {
  H.eq(S.followPointDistances(200).join(), "48,80,112,144", "from 48 to less than 32 short of the end");
  H.eq(S.followPointDistances(80).length, 0, "none on a short gap");
  near(S.followPointPreempt(1200), 800, "800 ms ahead");
  near(S.followPointPreempt(300), 800 * 300 / 450, "less below 450 ms of approach");
});

test("stable-skin: spins per minute as lazer counts them: the turn over the last 595 ms", () => {
  const { SpmCalculator } = H.loadModule("scripts/spinnerspm.js");
  const spm = new SpmCalculator();
  // 5 turns a second, a frame every 10 ms
  let r = 0;
  for (let t = 0; t <= 1000; t += 10) { spm.set(r, t); r += 2 * Math.PI * 5 / 100; }
  near(spm.result, 300, "300 a minute", 1e-6);
  // it stops: the count falls as the window empties of turning
  for (let t = 1010; t <= 1300; t += 10) spm.set(r, t);
  H.assert(spm.result > 100 && spm.result < 200, "falling once it stops: " + spm.result);
  for (let t = 1310; t <= 2000; t += 10) spm.set(r, t);
  near(spm.result, 0, "0 once still for the window");
  H.eq(spm.set(r, 2000), 0, "two records at one time: no 0 / 0");
  spm.set(r + 2 * Math.PI, 1500);
  H.assert(Number.isFinite(spm.result), "back in time: starts afresh");
  H.assert(spm.records.length < 70, "old records go");
});

test("stable-skin: the newer spinner grows, turns and clears", () => {
  const sp = { glow: tex(10, 10), bottom: tex(10, 10), top: tex(10, 10), middle: tex(10, 10), middle2: tex(10, 10),
    approach: tex(10, 10), spin: tex(10, 10), clear: tex(10, 10) };
  const s = new S.StableSpinner(sp, 256, 192, 4, { hidden: false, fadeIn: 400 });
  H.eq(s.objects.length, 4, "discs, approach circle, SPIN!, CLEAR (no score font: no RPM)");
  s.update(800, 1000, 3000, 0, 0, 150);
  near(s.discs.alpha, 0, "hidden until fadeIn / 2 before it");
  s.update(1000, 1000, 3000, 0, 0, 150);
  near(s.discs.alpha, 1, "shown at its start");
  near(s.discs.scale.x, 0.8, "at 0.8x unspun");
  near(s.approach.scale.x, 1.86, "approach circle from 1.86x");
  H.eq(s.middle.tint, 0xffffff, "the middle white at first");
  s.update(2000, 1000, 3000, 4, 0.5, 150);
  near(s.top.rotation, 2, "the top turns half as fast as the middle");
  near(s.middle2.rotation, 4, "the middle as fast as the spin");
  near(s.bottom.rotation, 2 / 3, "the bottom a third of the top");
  near(s.discs.scale.x, 0.8 + 0.2 * 0.75, "grows with the spin (ease out)");
  near(s.approach.scale.x, 1.86 - 1.76 * 0.5, "approach circle halfway in");
  near(s.spin.alpha, 0, "SPIN! gone");
  H.eq(s.clear.alpha, 0, "not cleared yet");
  s.update(2500, 1000, 3000, 8, 1, 150);
  near(s.clear.scale.x, 2, "CLEAR from 2x");
  s.update(2740, 1000, 3000, 9, 1, 150);
  near(s.clear.scale.x, 0.8, "to 0.8x in 240 ms");
  s.update(2900, 1000, 3000, 9, 1, 150);
  near(s.clear.scale.x, 1, "and 1x 160 ms later");
  near(s.middle2.alpha, 0.25, "the spinning middle fades over the last 400 ms");
  H.assert((s.middle.tint & 0xff) < 30, "the middle nearly red by the end");
  s.update(3075, 1000, 3000, 9, 1, 150);
  near(s.discs.alpha, 0.5, "fades out after the end");

  // with the skin's score font: spinner-rpm and the number under it
  const font = {};
  for (let i = 0; i < 10; ++i) font[String(i)] = tex(30, 42);
  const r = new S.StableSpinner({ ...sp, rpm: tex(180, 30) }, 256, 192, 4, { hidden: false, fadeIn: 400, scoreFont: font, scoreOverlap: 0 });
  H.eq(r.objects.length, 5, "and the RPM");
  r.update(600, 1000, 3000, 0, 0, 150, 0);
  near(r.rpmBox.y, 197 + 50, "spinner-rpm starts 50 lower");
  r.update(1000, 1000, 3000, 0, 0, 150, 0);
  H.eq([r.rpmBox.x, r.rpmBox.y].join(), "-87,197", "risen into place by the start");
  r.update(2000, 1000, 3000, 4, 0.5, 150, 312.7);
  H.eq(r.rpmText.text, "312", "whole spins per minute");
  near(r.rpmText.x + r.rpmText.textWidth * 0.5625, 80, "its right edge at 80");
  near(r.rpm.alpha, 1, "shown with the spinner");
});

test("stable-skin: glyphs are laid out as osu! lays out its score font", () => {
  const font = {};
  for (let i = 0; i < 10; ++i) font[String(i)] = tex(i === 1 ? 20 : 30, 42);
  font["."] = tex(10, 42);
  font["%"] = tex(550, 50); // a skin's blank, wide percent sign
  const g = new HUD.GlyphText(font, 2);
  g.text = "1.0%";
  const xs = g.sprites.filter((s) => s.visible).map((s) => s.x);
  // digits take the width of "0" (the 1 centred in it); each advance less the overlap
  H.eq(xs.join(), [5, 28, 36, 64].join(), "positions");
  H.eq(g.textWidth, 64 + 550, "width: to the end of the last glyph");
  g.text = "1";
  H.eq(g.sprites.filter((s) => s.visible).length, 1, "unused glyphs hidden");
});

test("stable-skin: the skip button: the skin's play-skip at the screen's corner, clicked where it shows", () => {
  // owc's: 200 x 266.5 1x pixels, its diamond from (7, 119.5) to the corner
  const frame = tex(200, 266.5);
  const skip = new Skip({ width: 1280, height: 720 }, { playSkip: { frames: [frame], frameMs: 1000, box: [7, 119.5, 200, 266.5] } });
  const s = 720 / 480;
  near(skip.sprite.scale.x, s, "a 1x pixel is a 480th of the screen's height");
  H.eq([skip.sprite.x, skip.sprite.y].join(), "1280,720", "anchored at the bottom right corner");
  near(skip.rect.left, 1280 - 193 * s, "the diamond's left");
  near(skip.rect.top, 720 - 147 * s, "the diamond's top");
  H.assert(skip.contains(1270, 710) && !skip.contains(1280 - 195 * s, 710) && !skip.contains(1270, 720 - 150 * s), "only where it shows");
  skip.update(0, true, false);
  skip.update(100, true, false);
  near(skip.alpha, 0.5, "fades in over 200 ms");
  H.eq(skip.sprite.tint, 0xbbbbbb, "dim with the cursor elsewhere");
  skip.update(300, true, true);
  H.eq([skip.alpha, skip.sprite.tint].join(), [1, 0xffffff].join(), "bright with the cursor on it");
  skip.update(400, false, false);
  skip.update(700, false, false);
  H.eq(skip.visible, false, "gone 200 ms after it hides");
  // WebOsu's own, without a skin: a panel at the bottom right
  const own = new Skip({ width: 1280, height: 720 }, null);
  H.assert(own.rect.right < 1280 && own.rect.bottom < 720 && own.rect.left > 1000 && own.rect.top > 600, "WebOsu's panel at the bottom right");
  H.assert(own.contains((own.rect.left + own.rect.right) / 2, (own.rect.top + own.rect.bottom) / 2), "clicked on its middle");
  own.resize({ width: 640, height: 360 });
  H.assert(own.rect.right < 640 && own.rect.left > 500, "follows a resize");
});

test("stable-skin: HUD layout, combo pop and HP bar", () => {
  const font = {};
  for (let i = 0; i < 10; ++i) font[String(i)] = tex(30, 42);
  for (const c of [",", ".", "x"]) font[c] = tex(12, 42);
  font["%"] = tex(1100, 50);
  const colour = tex(374, 14);
  const skin = { scoreFont: font, comboFont: null, scoreOverlap: 0, comboOverlap: 0, scorebar: { bg: tex(1, 1), colour } };
  const v = (x) => ({ valueAt: () => x });
  const score = { score4display: v(1234), accuracy4display: v(1), HP4display: v(1), maxJudgeTotal: 0, combo: 0 };
  const hud = new HUD.default({ width: 1366, height: 768 }, skin, score, { start: -1500, first: 0, end: 10000 });
  hud.update(-750);
  near(hud.unit, 1, "768 units to the screen height");
  H.eq(hud.scoreText.text, "00001234", "8 digits");
  near(hud.scoreText.x + hud.scoreText.textWidth * 0.96, 1366 - 10, "score: 10 from the right");
  H.eq(hud.accuracyText.text, "100.00%", "accuracy");
  const accW = hud.accuracyText.textWidth * 0.576;
  near(hud.accuracyText.x + accW, 1366 - 17, "accuracy: 17 from the right");
  near(hud.accuracyText.y, 10 + 42 * 0.96 + 9, "9 under the score");
  near(hud.pie.x, 1366 - accW - 18 - 16.5, "the pie left of the accuracy");
  H.assert(hud.pie.x < 1366 / 2, "a wide percent sign pushes it all left");
  H.eq(hud.comboText.visible, false, "no combo, no counter");

  score.combo = 1;
  hud.update(100);
  near(hud.popOut.alpha, 0.6, "a raised combo pops out at 0.6");
  near(hud.popOut.scale.x, 1.28 * 1.56, "1.56x");
  H.eq(hud.comboText.visible, false, "the counter catches up later");
  hud.update(260);
  H.eq(hud.comboText.text, "1x", "160 ms later");
  near(hud.comboText.scale.x, 1.28 * 1.1, "with a small bounce");
  near(hud.comboText.y + 42 * hud.comboText.scale.y, 768 - 10, "bottom left");
  hud.update(400);
  near(hud.popOut.alpha, 0, "the pop-out is gone after 300 ms");
  near(hud.comboText.scale.x, 1.28, "settled");
  score.combo = 0;
  hud.update(410);
  hud.update(500);
  H.eq(hud.comboText.visible, false, "a broken combo counts down to nothing");

  score.HP4display = v(0.5);
  hud.update(510);
  near(hud.hp.width, 187, "the HP bar is cut, not squeezed");
  near(hud.hp.x, 4.8, "at osu!'s place");
  hud.destroy({ children: true });
});

test("stable-skin: an osu! skin's sliders in osu!'s colours (lazer's LegacySliderBody)", () => {
  const SM = H.loadModule("scripts/SliderMesh.js");
  const c = (p) => SM.legacySliderColour(p, 0xffc000, 0xffffff).map((v) => Math.round(v * 1000) / 1000);
  H.eq(c(1).join(), "0,0,0,0", "nothing at the rim");
  H.eq(c(1 - 5 / 128).join(), "0,0,0,0.125", "the shadow halfway to 25% black");
  H.eq(c(0.85).join(), "1,1,1,1", "the white border");
  H.eq(c(1 - 0.1875 - 1e-9).slice(0, 3).join(), [1 / 1.1, 192 / 255 / 1.1, 0].map((v) => Math.round(v * 1000) / 1000).join(), "the body's outer edge: the colour darkened by 0.1");
  H.eq(c(0).join(), "1,1,0.25,0.7", "the middle: lightened by 0.5, at 70%");
  H.eq(SM.legacySliderColour(0.85, 0xffc000, 0x123456).slice(0, 3).map((v) => Math.round(v * 255)).join(), "18,52,86", "the skin's border colour");
  // the hard edges are smoothed over about one screen pixel
  const row = (px) => SM.legacyTextureData([0xffc000], undefined, undefined, px).data;
  const alphaSteps = (d) => { let n = 0; for (let i = 4; i < d.length; i += 4) if (Math.abs(d[i + 3] - d[i - 1]) > 40) n++; return n; };
  H.eq(alphaSteps(row(1000)), 2, "a large slider: the body-border and border-shadow edges step within a texel");
  H.eq(alphaSteps(row(40)), 0, "a small one: each edge spread over a few texels");
});
