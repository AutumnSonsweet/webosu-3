// skinsounds.js: an osu! skin's sounds besides its hitsounds; playsounds.js:
// sectionpass / sectionfail halfway through a break, spinnerspin while a
// spinner turns.
"use strict";
const H = require("./helpers");

global.window = global.window || {};
const S = H.loadModule("scripts/skinsounds.js");
const { breaksOf, installSounds } = H.loadModule("scripts/playsounds.js");

// a lib/sound.js sound: play() starts a source, stop() ends it
function fakeSound() {
  const s = {
    buffer: {}, plays: 0, stops: 0, playing: false, loop: false, playbackRate: 1, volume: 1, startOffset: 0, soundNode: null,
    play() {
      this.plays++;
      this.playing = true;
      this.soundNode = { loop: this.loop, playbackRate: { value: this.playbackRate }, stop: () => { this.stops++; } };
    },
  };
  return s;
}

test("skinsounds: plays the skin's sounds at the effects volume; quiet without them", () => {
  global.game = { masterVolume: 0.5, effectVolume: 0.8 };
  const hit = fakeSound();
  S.setSkinSounds({ menuhit: hit });
  H.eq(S.playSkinSound("menuhit"), true, "played");
  H.eq(hit.plays, 1, "once");
  H.near(hit.volume, 0.4, 1e-9, "master x effects");
  H.eq(hit.playbackRate, 1, "at its own speed");
  H.eq(S.playSkinSound("applause"), false, "a sound the skin lacks plays nothing");
  S.setSkinSounds(null);
  H.eq(S.playSkinSound("menuhit"), false, "WebOsu's own skin has none");
  H.eq(hit.plays, 1, "nothing more played");
  delete global.game;
});

test("skinsounds: a loop starts once, follows its speed and stops; a new skin stops it", () => {
  const loop = fakeSound();
  S.setSkinSounds({ "pause-loop": loop, spinnerspin: fakeSound() });
  H.eq(S.startLoop("pause-loop"), true, "started");
  H.eq(S.startLoop("pause-loop"), true, "already playing");
  H.eq(loop.plays, 1, "one source");
  H.eq(loop.soundNode.loop, true, "looping");
  S.setLoopRate("pause-loop", 1.25);
  H.eq(loop.soundNode.playbackRate.value, 1.25, "the playing source follows the speed");
  S.stopLoop("pause-loop");
  H.eq([loop.stops, loop.playing].join(), "1,false", "stopped");
  S.stopLoop("pause-loop");
  H.eq(loop.stops, 1, "a second stop does nothing");
  S.startLoop("pause-loop");
  S.setSkinSounds({});
  H.eq(loop.stops, 2, "another skin stops what the last one was playing");
});

test("playsounds: the map's breaks from its events", () => {
  const events = [["0", "0", "\"bg.jpg\"", "0", "0"], ["2", "12000", "18000"], ["Break", "4000", "9000"], ["2", "5", "5"], ["Video", "0", "\"v.mp4\""]];
  H.eq(JSON.stringify(breaksOf(events)), JSON.stringify([{ start: 4000, end: 9000 }, { start: 12000, end: 18000 }]), "both spellings, in order, empty ones dropped");
  H.eq(breaksOf(undefined).length, 0, "no events");
});

test("playsounds: sectionpass or sectionfail halfway through each break, once", () => {
  const pass = fakeSound(), fail = fakeSound();
  S.setSkinSounds({ sectionpass: pass, sectionfail: fail });
  const self = { track: { events: [["2", "1000", "5000"], ["2", "10000", "14000"], ["2", "20000", "24000"]], timingPoints: [] }, scoreOverlay: { HP: 0.8 }, game: {} };
  installSounds(self);
  const shown = [];
  self.breakSignals = { showSection: (at, pass) => shown.push(at + (pass ? " pass" : " fail")) };
  self.updateSections(0);
  self.updateSections(2999);
  H.eq(pass.plays + fail.plays, 0, "not before the middle");
  self.updateSections(3000);
  self.updateSections(3100);
  H.eq([pass.plays, fail.plays].join(), "1,0", "pass with HP over half, once");
  self.scoreOverlay.HP = 0.3;
  self.updateSections(11990);
  self.updateSections(12010);
  H.eq([pass.plays, fail.plays].join(), "1,1", "fail with less");
  // a jump past the third break's middle (a skip or a seek) stays quiet
  self.updateSections(23000);
  self.updateSections(30000);
  H.eq(pass.plays + fail.plays, 2, "a break whose middle was jumped over");
  // back to before the second one: it plays again when reached
  self.updateSections(9000);
  self.updateSections(12000);
  H.eq(fail.plays, 2, "after going back");
  H.deepEq(shown, ["3000 pass", "12000 fail", "12000 fail"], "the image with each sound, from the break's middle");
  S.setSkinSounds(null);
});

test("playsounds: spinnerspin while a spinner turns, rising as it fills", () => {
  const spin = fakeSound();
  S.setSkinSounds({ spinnerspin: spin });
  const self = { track: { events: [], timingPoints: [] }, game: {} };
  installSounds(self);
  const hit = { time: 1000, endTime: 3000, rotationProgress: 0, rotationRequired: 10 };
  self.updateSpinnerSound(hit, 1000);
  H.eq(spin.plays, 0, "still: quiet");
  hit.rotationProgress = 2;
  self.updateSpinnerSound(hit, 1016);
  H.eq([spin.plays, spin.playing].join(), "1,true", "turning: it loops");
  H.near(spin.soundNode.playbackRate.value, 0.7, 1e-9, "half speed plus how full it is");
  hit.rotationProgress = 20;
  self.updateSpinnerSound(hit, 1032);
  H.near(spin.soundNode.playbackRate.value, 1.5, 1e-9, "1.5x once full");
  H.eq(spin.plays, 1, "the same loop");
  self.updateSpinnerSound(hit, 1100);
  H.eq(spin.playing, true, "a moment without turning keeps it");
  self.updateSpinnerSound(hit, 1140);
  H.eq(spin.playing, false, "stopped after a tenth of a second still");
  hit.rotationProgress = 21;
  self.updateSpinnerSound(hit, 2990);
  H.eq(spin.playing, true, "turning again");
  hit.rotationProgress = 22;
  self.updateSpinnerSound(hit, 3010);
  H.eq(spin.playing, false, "stops at the spinner's end");
  S.setSkinSounds(null);
});
