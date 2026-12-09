// @ts-check
// The wheel's volume during play, as in osu!: it turns the master volume,
// the music's or the effects', whichever meter the cursor is on (the
// master when the meters come up). 5% a notch; a touchpad's small steps
// add up. playback.js applies the volumes and settings.js keeps them.

/** @typedef {"master" | "music" | "effects"} VolumeKind */

/** @type {VolumeKind[]} */
export const VOLUME_KINDS = ["master", "music", "effects"];
// where the game keeps them (0..1) and the settings (0..100)
const GAME_KEY = { master: "masterVolume", music: "musicVolume", effects: "effectVolume" };
export const SETTING_KEY = { master: "mastervolume", music: "musicvolume", effects: "effectvolume" };
const PERCENT_PER_NOTCH = 5;
const PIXELS_PER_NOTCH = 100;

/**
 * A wheel event's turn in notches, up (louder) positive.
 * @param {{deltaY: number, deltaMode?: number}} e
 */
export function wheelNotches(e) {
    let d = Number(e.deltaY) || 0;
    if (e.deltaMode === 1) d *= PIXELS_PER_NOTCH / 3; // lines, 3 a notch
    else if (e.deltaMode === 2) d *= PIXELS_PER_NOTCH; // pages
    return -d / PIXELS_PER_NOTCH;
}

export class VolumeControl {
    /** @param {Record<string, any>} game */
    constructor(game) {
        this.game = game;
        /** @type {VolumeKind} */
        this.selected = "master";
        this.rest = 0; // a part of a percent turned so far
    }

    /** @param {VolumeKind} kind */
    percent(kind) {
        const v = this.game[GAME_KEY[kind]];
        return Math.round((typeof v === "number" ? v : 1) * 100);
    }

    /** @param {VolumeKind} kind */
    select(kind) {
        if (kind === this.selected) return;
        this.selected = kind;
        this.rest = 0;
    }

    /**
     * Turns the chosen volume. True when it changed.
     * @param {number} notches
     */
    turn(notches) {
        // back the other way: what was turned before doesn't count
        if (this.rest * notches < 0) this.rest = 0;
        this.rest += notches * PERCENT_PER_NOTCH;
        const steps = Math.trunc(this.rest);
        if (!steps) return false;
        this.rest -= steps;
        const was = this.percent(this.selected);
        const now = Math.max(0, Math.min(100, was + steps));
        if (now === was) return false;
        this.game[GAME_KEY[this.selected]] = now / 100;
        return true;
    }

    /** the settings' values: {mastervolume: 0..100, ...} */
    settings() {
        /** @type {Record<string, number>} */
        const out = {};
        for (const k of VOLUME_KINDS) out[SETTING_KEY[k]] = this.percent(k);
        return out;
    }
}
