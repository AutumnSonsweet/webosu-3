# Bundles an extracted osu! skin for WebOsu: copies the elements WebOsu draws
# into skins/<id>/ of the site as lossless WebP, composes the cursor, converts
# hitsounds to WAV and the other game sounds to AAC for Safari, and writes
# skin.json (format: skins/README.md).
#
# usage: python -I bundle_skin.py <extracted skin dir> <site skins/<id> dir>
# needs Pillow and ffmpeg.
import json, os, shutil, subprocess, sys
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
os.makedirs(dst, exist_ok=True)


def pick(name):
    """The @2x file if there is one, else the 1x file; (None, 0) when missing."""
    for n, scale in ((name + "@2x.png", 2), (name + ".png", 1)):
        p = os.path.join(src, n)
        if os.path.exists(p):
            return n, scale
    return None, 0


def save_webp(im, path):
    """Lossless WebP: the PNG's pixels at about a third of the size (only the
    colour of fully transparent pixels may change, which nothing draws)."""
    im.convert("RGBA").save(path, "WEBP", lossless=True, quality=100, method=6)


def blank(path):
    """Fully transparent (skins blank an element out this way)."""
    im = Image.open(path).convert("RGBA")
    return im.getchannel("A").getbbox() is None


def entry(name, out_name=None, bbox=False):
    """{file, scale} for an element (copied), {blank: true}, or None. bbox:
    also the part of the image that is not transparent, [left, top, right,
    bottom] in the file's pixels (what takes a click)."""
    n, scale = pick(name)
    if not n:
        return None
    if blank(os.path.join(src, n)):
        # its size still counts where images are laid out side by side
        w, h = Image.open(os.path.join(src, n)).size
        return {"blank": True, "scale": scale, "width": w, "height": h}
    out = (out_name or name) + ("@2x.webp" if scale == 2 else ".webp")
    im = Image.open(os.path.join(src, n))
    save_webp(im, os.path.join(dst, out))
    e = {"file": out, "scale": scale}
    if bbox:
        e["bbox"] = list(im.convert("RGBA").getchannel("A").getbbox())
    return e


images = {}


def add(name, out_name=None, bbox=False):
    e = entry(name, out_name, bbox)
    if e:
        images[out_name or name] = e
    return e


def add_animation(name, bbox=False):
    """osu! plays name-0, name-1... when name-0 exists, else name."""
    frames = []
    i = 0
    while pick("%s-%d" % (name, i))[0]:
        frames.append(entry("%s-%d" % (name, i), bbox=bbox))
        i += 1
    if frames:
        images[name] = {"frames": frames}
    else:
        add(name, bbox=bbox)


ini = {}
section = None
for line in open(os.path.join(src, "skin.ini"), encoding="utf-8-sig", errors="replace"):
    line = line.split("//")[0].strip()
    if not line:
        continue
    if line.startswith("[") and line.endswith("]"):
        section = line[1:-1]
        continue
    if ":" in line and section in ("General", "Fonts", "Colours"):
        k, v = line.split(":", 1)
        ini[k.strip()] = v.strip()


def num(k, d):
    try:
        return float(ini.get(k, d))
    except ValueError:
        return d


def colour(k):
    v = ini.get(k)
    if not v:
        return None
    try:
        return [int(x) for x in v.split(",")[:3]]
    except ValueError:
        return None


# hit circles and sliders
for e in ["hitcircle", "hitcircleoverlay", "approachcircle", "sliderb0", "sliderfollowcircle",
          "reversearrow", "sliderscorepoint"]:
    add(e)
prefix = ini.get("HitCirclePrefix", "default")
for i in range(10):
    add("%s-%d" % (prefix, i), "default-%d" % i)
add_animation("followpoint")

# judgements (each may be animated)
for e in ["hit0", "hit50", "hit100", "hit100k", "hit300", "hit300g", "hit300k"]:
    add_animation(e)
# a particle image changes how osu! animates that judgement (not drawn here)
particles = [n for n in (50, 100, 300) if pick("particle%d" % n)[0]]

# HUD: score font (score, accuracy, combo), HP bar, input overlay
score_prefix = ini.get("ScorePrefix", "score")
for ch in [str(i) for i in range(10)] + ["comma", "dot", "percent", "x"]:
    add("%s-%s" % (score_prefix, ch), "score-" + ch)
combo_prefix = ini.get("ComboPrefix", score_prefix)
if combo_prefix != score_prefix:
    for ch in [str(i) for i in range(10)] + ["x"]:
        add("%s-%s" % (combo_prefix, ch), "combo-" + ch)
for e in ["scorebar-bg", "scorebar-colour", "scorebar-marker", "scorebar-ki"]:
    add(e)
add("inputoverlay-background")
add("inputoverlay-key")

# spinner: osu!'s newer style (spinner-top...), when the skin has no old one
if not pick("spinner-background")[0]:
    for e in ["spinner-approachcircle", "spinner-glow", "spinner-bottom", "spinner-top",
              "spinner-middle", "spinner-middle2"]:
        add(e)
for e in ["spinner-spin", "spinner-clear", "spinner-rpm"]:
    add(e)

# the skip button, and where it can be clicked
add_animation("play-skip", bbox=True)

# around breaks: the warning arrows, section-pass and section-fail
for e in ["play-warningarrow", "section-pass", "section-fail"]:
    add(e)

# cursor + cursormiddle, centred (CursorCentre: 1), as one image
cn, cs = pick("cursor")
if cn:
    cur = Image.open(os.path.join(src, cn)).convert("RGBA")
    mn, ms = pick("cursormiddle")
    if mn:
        mid = Image.open(os.path.join(src, mn)).convert("RGBA")
        if ms != cs:
            f = cs / ms
            mid = mid.resize((round(mid.width * f), round(mid.height * f)), Image.LANCZOS)
        size = max(cur.width, mid.width), max(cur.height, mid.height)
        canvas = Image.new("RGBA", size, (0, 0, 0, 0))
        canvas.alpha_composite(cur, ((size[0] - cur.width) // 2, (size[1] - cur.height) // 2))
        canvas.alpha_composite(mid, ((size[0] - mid.width) // 2, (size[1] - mid.height) // 2))
        cur = canvas
    out = "cursor@2x.webp" if cs == 2 else "cursor.webp"
    save_webp(cur, os.path.join(dst, out))
    images["cursor"] = {"file": out, "scale": cs}
add("cursortrail")

# hitsounds WebOsu plays; WAV copies for Safari
sounds = []
for bank in ["normal", "soft", "drum"]:
    for s in ["hitnormal", "hitwhistle", "hitfinish", "hitclap", "slidertick"]:
        sounds.append(bank + "-" + s)
sounds.append("combobreak")
have = []
for s in sounds:
    p = os.path.join(src, s + ".ogg")
    if not os.path.exists(p):
        continue
    shutil.copyfile(p, os.path.join(dst, s + ".ogg"))
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", p, "-c:a", "pcm_s16le", os.path.join(dst, s + ".wav")], check=True)
    have.append(s)

# the other sounds WebOsu plays (scripts/skinsounds.js): menus, results,
# breaks, the spinner. Ogg Vorbis, and AAC for Safari (WAV copies of these
# longer sounds would be large). osu! finds a skin's files whatever their
# case, and as .wav or .mp3 too.
GAME_SOUNDS = ["menuhit", "menuback", "pause-loop", "pause-hover", "pause-continue-click",
               "pause-retry-click", "pause-back-click", "applause", "sectionpass", "sectionfail",
               "spinnerspin"]
files = {f.lower(): f for f in os.listdir(src)}
game_sounds = []
for s in GAME_SOUNDS:
    found = next((files[s + ext] for ext in (".ogg", ".wav", ".mp3") if s + ext in files), None)
    if not found:
        continue
    p = os.path.join(src, found)
    if found.lower().endswith(".ogg"):
        shutil.copyfile(p, os.path.join(dst, s + ".ogg"))
    else:
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", p, "-c:a", "libvorbis", "-q:a", "5", os.path.join(dst, s + ".ogg")], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", p, "-c:a", "aac", "-b:a", "128k", os.path.join(dst, s + ".m4a")], check=True)
    game_sounds.append(s)

manifest = {
    "name": ini.get("Name", ""),
    "author": ini.get("Author", ""),
    "images": images,
    "sounds": have,
    "gameSounds": game_sounds,
    "hitCircleOverlap": num("HitCircleOverlap", -2),
    "scoreOverlap": num("ScoreOverlap", 0),
    "comboOverlap": num("ComboOverlap", num("ScoreOverlap", 0)),
    "allowSliderBallTint": num("AllowSliderBallTint", 0) == 1,
    "cursorExpand": num("CursorExpand", 1) == 1,
    # cursormiddle present: osu!'s long, continuous cursor trail
    "cursorTrailLong": bool(pick("cursormiddle")[0]),
    "inputOverlayText": colour("InputOverlayText") or [0, 0, 0],
    "particles": particles,
}
if num("AnimationFramerate", -1) > 0:
    manifest["animationFramerate"] = num("AnimationFramerate", -1)
combos = [c for c in (colour("Combo%d" % i) for i in range(1, 9)) if c]
if combos:
    manifest["combos"] = combos
for k in ["SliderBorder", "SliderTrackOverride"]:
    if colour(k):
        manifest[k[0].lower() + k[1:]] = colour(k)
json.dump(manifest, open(os.path.join(dst, "skin.json"), "w", encoding="utf-8"), indent=2)
print(json.dumps({k: v for k, v in manifest.items() if k != "images"}, indent=1))
print("images:", ", ".join(sorted(images)))
