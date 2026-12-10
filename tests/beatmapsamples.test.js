// The map's own hitsound files (scripts/beatmapsamples.js): which files a
// difficulty uses, how they load, and how they are looked up.
"use strict";
const H = require("./helpers");

const BS = H.loadModule("scripts/beatmapsamples.js");

function entry(name, bytes) {
  return {
    name,
    getBlob(mime, cb) {
      if (bytes === null) { cb(null); return; }
      const data = new Uint8Array(bytes);
      cb({ size: bytes, arrayBuffer: () => Promise.resolve(data.buffer) });
    },
  };
}
function fakeCtx(failing) {
  return {
    decoded: [],
    decodeAudioData(data, ok, fail) {
      this.decoded.push(data.byteLength);
      if (failing && failing(data.byteLength)) setTimeout(() => fail(new Error("cannot decode")), 0);
      else setTimeout(() => ok({ length: data.byteLength, duration: 0.1 }), 0);
    },
    createBufferSource() { return { playbackRate: {}, connect() {}, start() {} }; },
    createGain() { return { gain: {}, connect() {} }; },
    destination: {},
  };
}

test("map hitsounds: index 0 is the skin's, 1 the plain name, 2 and up numbered", () => {
  H.eq(BS.sampleKey(2, "hitclap", 0), null, "the skin's");
  H.eq(BS.sampleKey(2, "hitclap", 1), "soft-hitclap");
  H.eq(BS.sampleKey(3, "hitnormal", 4), "drum-hitnormal4");
  H.eq(BS.sampleKey(1, "slidertick", 2), "normal-slidertick2");
  H.eq(BS.sampleKey(0, "hitclap", 1), null, "no bank: none");
});

test("map hitsounds: only the files at the indices the difficulty uses, and the files it names", () => {
  const entries = [
    entry("soft-hitclap.wav", 500), entry("SOFT-HITCLAP.ogg", 500), entry("soft-hitclap2.wav", 500),
    entry("drum-hitnormal3.ogg", 500), entry("normal-hitwhistle1.wav", 500), entry("normal-hitwhistle02.wav", 500),
    entry("bg.jpg", 500), entry("kick.wav", 500), entry("unused.wav", 500), entry("normal-sliderslide.wav", 500),
    { name: "sb", directory: true },
  ];
  const track = {
    timingPoints: [{ sampleIndex: 0 }, { sampleIndex: 1 }],
    hitObjects: [{ hitSample: { index: 3, filename: "" } }, { hitSample: { index: 0, filename: "Kick.WAV" } }, {}],
  };
  const files = BS.wantedFiles(entries, track);
  H.deepEq([...files.keys()].sort(), ["drum-hitnormal3", "kick", "soft-hitclap"], "indices 1 and 3, and kick");
  H.eq(files.get("soft-hitclap").name, "soft-hitclap.wav", "the first of a name");
  H.eq(BS.wantedFiles(entries, { timingPoints: [{ sampleIndex: 0 }], hitObjects: [] }).size, 0, "a difficulty on the skin's sounds loads none");
});

test("map hitsounds: loaded and decoded once each; empty files are silence, undecodable ones the skin's", async () => {
  const zip = { children: [entry("soft-hitclap.wav", 800), entry("normal-hitnormal.wav", 0), entry("drum-hitwhistle.wav", 44),
    entry("soft-hitfinish.ogg", 900), entry("normal-hitclap.wav", null)] };
  const track = { timingPoints: [{ sampleIndex: 1 }], hitObjects: [] };
  const ctx = fakeCtx((n) => n === 900);
  const s = await BS.loadBeatmapSamples(zip, track, ctx);
  H.deepEq(ctx.decoded, [800, 900], "only what holds sound is decoded");
  H.assert(s.get(2, "hitclap", 1).buffer, "a decoded file");
  H.eq(s.get(1, "hitnormal", 1), BS.SILENT, "an empty file: silence");
  H.eq(s.get(3, "hitwhistle", 1), BS.SILENT, "a bare WAV header: silence");
  H.eq(s.get(2, "hitfinish", 1), undefined, "undecodable (an ogg in old Safari): the skin's");
  H.eq(s.get(1, "hitclap", 1), undefined, "unreadable: the skin's");
  H.eq(s.get(2, "hitclap", 0), undefined, "index 0: the skin's");
  H.eq(s.get(2, "hitclap", 2), undefined, "an index the map lacks: the skin's");
  const none = await BS.loadBeatmapSamples(zip, track, null);
  H.eq(none.size, 0, "no audio context: none");
});

test("map hitsounds: a decoded file plays at the volume and rate set before play()", () => {
  const started = [];
  const ctx = fakeCtx();
  ctx.createBufferSource = () => ({ playbackRate: {}, connect() {}, start() { started.push(this.playbackRate.value); } });
  let gain = null;
  ctx.createGain = () => (gain = { gain: {}, connect() {} });
  const s = BS.bufferSample(ctx, { length: 10 });
  s.volume = 0.4;
  s.playbackRate = 1.5;
  s.play();
  H.deepEq(started, [1.5], "at the play's rate");
  H.eq(gain.gain.value, 0.4, "and volume");
});
