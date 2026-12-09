// An osu! skin's sounds besides its hitsounds (skins/README.md): menuhit
// as a map starts and when the intro is skipped, the pause menu's
// pause-loop, pause-hover and clicks, applause with the results,
// sectionpass or sectionfail halfway through a break, and spinnerspin
// while a spinner turns. initgame.js hands over the skin's sounds once
// they have loaded (lib/sound.js objects); a skin without one, as WebOsu's
// own, stays quiet there. They play at the effects volume (master x
// effects) and at their own speed whatever the mods.

/** @type {Record<string, any>} */
let sounds = {};
/** @type {Set<string>} the loops playing */
const looping = new Set();

/** The skin's sounds by name, or null for none. */
export function setSkinSounds(map) {
    for (const name of Array.from(looping)) stopLoop(name);
    sounds = map || {};
}

export function hasSkinSound(name) {
    return !!(sounds[name] && sounds[name].buffer);
}

function effectsVolume() {
    const g = /** @type {any} */ (globalThis).game || {};
    const master = typeof g.masterVolume === "number" ? g.masterVolume : 1;
    const effects = typeof g.effectVolume === "number" ? g.effectVolume : 1;
    return master * effects;
}

/** Plays a sound once; false when the skin has none. */
export function playSkinSound(name) {
    const s = sounds[name];
    if (!s || !s.buffer || looping.has(name)) return false;
    try {
        s.loop = false;
        s.playbackRate = 1;
        s.startOffset = 0;
        s.volume = effectsVolume();
        s.play();
        return true;
    } catch (e) {
        console.debug("skin sound " + name + " not played:", e);
        return false;
    }
}

/** Starts a sound looping (once: a loop playing goes on). */
export function startLoop(name, rate = 1) {
    const s = sounds[name];
    if (!s || !s.buffer) return false;
    if (looping.has(name)) return true;
    try {
        s.loop = true;
        s.playbackRate = rate;
        s.startOffset = 0;
        s.volume = effectsVolume();
        s.play();
        looping.add(name);
        return true;
    } catch (e) {
        console.debug("skin sound " + name + " not looped:", e);
        return false;
    }
}

/** The speed of a loop playing (spinnerspin rises as a spinner fills). */
export function setLoopRate(name, rate) {
    const s = sounds[name];
    if (!s || !looping.has(name)) return;
    s.playbackRate = rate;
    try { if (s.soundNode) s.soundNode.playbackRate.value = rate; } catch (e) { console.debug("loop speed not set:", e); }
}

export function stopLoop(name) {
    const s = sounds[name];
    if (!looping.delete(name) || !s) return;
    try {
        if (s.playing && s.soundNode) s.soundNode.stop(0);
    } catch (e) { console.debug("skin sound " + name + " not stopped:", e); }
    s.playing = false;
    s.loop = false;
    s.startOffset = 0;
}

/** A volume change reaches the loops playing too. */
export function refreshLoopVolume() {
    for (const name of looping) {
        const s = sounds[name];
        if (s) s.volume = effectsVolume();
    }
}
