// Tests: trimming a beatmap before the cache keeps it (scripts/oszstrip.js),
// on .osz files made here. The result is read back by an independent zip
// reader that checks every entry's sizes and CRC.
// NOTE: plain-script eval at module top; see liked.test.js.
const fs = require("fs");
const zlib = require("zlib");
const crypto = require("crypto");
const H = require("./helpers");

global.window = {};
eval(fs.readFileSync(global.ROOT + "/scripts/oszstrip.js", "utf8"));
const stripOsz = window.stripOsz;

// files [{name, data, store?}] -> zip Buffer; descriptor: sizes after the data
function zip(files, descriptor = false) {
  const parts = [], central = [];
  let off = 0;
  for (const f of files) {
    const data = Buffer.from(f.data);
    const comp = f.store ? data : zlib.deflateRawSync(data);
    const method = f.store ? 0 : 8, crc = zlib.crc32(data), name = Buffer.from(f.name, "utf8");
    const flag = 0x800 | (descriptor ? 8 : 0);
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(flag, 6); lh.writeUInt16LE(method, 8);
    lh.writeUInt32LE(descriptor ? 0 : crc, 14); lh.writeUInt32LE(descriptor ? 0 : comp.length, 18);
    lh.writeUInt32LE(descriptor ? 0 : data.length, 22); lh.writeUInt16LE(name.length, 26);
    parts.push(lh, name, comp);
    let len = 30 + name.length + comp.length;
    if (descriptor) {
      const dd = Buffer.alloc(16);
      dd.writeUInt32LE(0x08074b50, 0); dd.writeUInt32LE(crc, 4); dd.writeUInt32LE(comp.length, 8); dd.writeUInt32LE(data.length, 12);
      parts.push(dd); len += 16;
    }
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(flag, 8);
    ch.writeUInt16LE(method, 10); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42);
    central.push(ch, name);
    off += len;
  }
  const cd = Buffer.concat(central), eo = Buffer.alloc(22);
  eo.writeUInt32LE(0x06054b50, 0); eo.writeUInt16LE(files.length, 8); eo.writeUInt16LE(files.length, 10);
  eo.writeUInt32LE(cd.length, 12); eo.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, eo]);
}

// zip Buffer -> Map name -> contents, checking headers, sizes and CRCs
function unzip(buf) {
  const e = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  const count = buf.readUInt16LE(e + 10);
  const out = new Map();
  let p = buf.readUInt32LE(e + 16);
  for (let i = 0; i < count; i++) {
    H.eq(buf.readUInt32LE(p), 0x02014b50, "central header");
    const method = buf.readUInt16LE(p + 10), crc = buf.readUInt32LE(p + 16), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24);
    const n = buf.readUInt16LE(p + 28), x = buf.readUInt16LE(p + 30), c = buf.readUInt16LE(p + 32), off = buf.readUInt32LE(p + 42);
    const name = buf.toString("utf8", p + 46, p + 46 + n);
    H.eq(buf.readUInt32LE(off), 0x04034b50, "local header of " + name);
    H.eq(buf.readUInt16LE(off + 6) & 8, 0, "no data descriptor: " + name);
    H.eq(buf.readUInt32LE(off + 14), crc, "local CRC of " + name);
    H.eq(buf.readUInt32LE(off + 18), csize, "local size of " + name);
    const start = off + 30 + buf.readUInt16LE(off + 26) + buf.readUInt16LE(off + 28);
    const comp = buf.subarray(start, start + csize);
    const data = method === 0 ? comp : zlib.inflateRawSync(comp);
    H.eq(data.length, usize, "size of " + name);
    H.eq(zlib.crc32(data), crc, "CRC of " + name);
    out.set(name, data.toString("latin1"));
    p += 46 + n + x + c;
  }
  return out;
}

const big = (kb) => crypto.randomBytes(kb * 1024).toString("latin1");
const osu = (mode, audio, events) => `osu file format v14\r\n\r\n[General]\r\nAudioFilename: ${audio}\r\nMode: ${mode}\r\n\r\n[Events]\r\n${events.join("\r\n")}\r\n\r\n[TimingPoints]\r\n0,500,4,1,0,100,1,0\r\n`;
const SET = [
  { name: "Artist - Song (Mapper) [Hard].osu", data: osu(0, "audio.mp3", ['Video,0,"clip.mp4"', '0,0,"BG.jpg",0,0', "2,1000,2000"]) },
  { name: "Artist - Song (Mapper) [Taiko].osu", data: osu(1, "audio.mp3", ['0,0,"taiko.jpg",0,0']) },
  { name: "audio.mp3", data: big(40), store: true },
  { name: "bg.jpg", data: big(20), store: true },
  { name: "taiko.jpg", data: big(20), store: true },
  { name: "clip.mp4", data: big(300), store: true },
  { name: "Artist - Song (Mapper).osb", data: "[Events]\r\nSprite,Foreground,Centre,\"sb\\star.png\",320,240\r\n" },
  { name: "SB/star.png", data: big(300), store: true },
  { name: "soft-hitclap2.wav", data: big(4), store: true },
];
const blobOf = (buf) => new Blob([buf]);
async function strip(buf, opts) {
  const out = await stripOsz(blobOf(buf), opts);
  return out && unzip(Buffer.from(await out.arrayBuffer()));
}

test("oszstrip: keeps osu!standard difficulties, their audio and background", async () => {
  const files = await strip(zip(SET), { video: false });
  H.eq([...files.keys()].join(" | "), "Artist - Song (Mapper) [Hard].osu | audio.mp3 | bg.jpg");
  for (const f of SET) if (files.has(f.name)) H.eq(files.get(f.name), Buffer.from(f.data).toString("latin1"), "same bytes: " + f.name);
});

test("oszstrip: keeps the video when videos are on", async () => {
  const files = await strip(zip(SET), { video: true });
  H.assert(files.has("clip.mp4"), "video kept");
  H.assert(!files.has("SB/star.png"), "storyboard still dropped");
});

test("oszstrip: entries with a data descriptor come out with their sizes in place", async () => {
  const files = await strip(zip(SET, true), { video: false });
  H.eq(files.size, 3);
});

test("oszstrip: names are found in any case, with backslashes, or by the bare name", async () => {
  const set = [
    { name: "x [Normal].osu", data: osu(0, "Audio.MP3", ['0,0,"img\\Back.PNG",0,0']) },
    { name: "audio.mp3", data: big(10), store: true },
    { name: "IMG/back.png", data: big(10), store: true },
    { name: "SB/huge.png", data: big(400), store: true },
  ];
  const files = await strip(zip(set), {});
  H.eq([...files.keys()].join(" | "), "x [Normal].osu | audio.mp3 | IMG/back.png");
});

test("oszstrip: keeps the download whole when in doubt or when little is saved", async () => {
  const missingAudio = SET.map((f) => (f.name === "audio.mp3" ? { ...f, name: "renamed.mp3" } : f));
  H.eq(await stripOsz(blobOf(zip(missingAudio)), {}), null, "the named audio is not there");
  const taikoOnly = SET.filter((f) => !f.name.includes("[Hard]"));
  H.eq(await stripOsz(blobOf(zip(taikoOnly)), {}), null, "no osu!standard difficulty");
  const lean = SET.filter((f) => f.name !== "clip.mp4" && f.name !== "SB/star.png");
  H.eq(await stripOsz(blobOf(zip(lean)), {}), null, "saves too little");
  H.eq(await stripOsz(blobOf(Buffer.from("not a zip at all")), {}), null, "not a zip");
  const damaged = zip(SET);
  damaged.writeUInt32LE(0, damaged.lastIndexOf(Buffer.from([0x50, 0x4b, 1, 2])));
  H.eq(await stripOsz(blobOf(damaged), {}), null, "damaged");
});
