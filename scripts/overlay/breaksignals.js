// The signals around breaks, timed as McOsu does (OsuBeatmap::update):
//
// - Warning arrows at the left and right edges of the playfield blink
//   seven times over the last 1.7 s before play resumes after a gap of
//   more than a second (before the first object too). They go 0.4 s before
//   the next object.
// - Halfway through a break, section-pass (half the HP or more) or
//   section-fail at the middle of the screen, as playsounds.js plays the
//   sound: a few quick flashes, then held, fading out by 1.48 s.
//
// An osu! skin's play-warningarrow, section-pass and section-fail when it
// has them, in its 1x pixels (a 480th of the screen's height); a blank one
// hides the signal. Without them, WebOsu draws its own.
import * as PIXI from '../lib/pixi.mjs';

export const ARROW_GAP_MS = 1000; // a shorter gap shows none
export const ARROW_LAST_MS = 400; // the last blink ends this long before the object
export const BLINK_MS = 100;
const BLINKS = 7;
export const SECTION_MS = 1480;
const SECTION_FADE_MS = 200;

/**
 * Whether the arrows show this long before the next object.
 * @param {number} nextDelta ms until the object
 */
export function arrowsOn(nextDelta) {
    if (!(nextDelta > ARROW_LAST_MS) || nextDelta > ARROW_LAST_MS + (2 * BLINKS - 1) * BLINK_MS) return false;
    return Math.ceil((nextDelta - ARROW_LAST_MS) / BLINK_MS) % 2 === 1;
}

/**
 * How visible section-pass or section-fail is, ms after the middle of
 * the break: on at 20-100, 160-230 and 280-1480 ms (pass) or 130-230 and
 * 280-1480 ms (fail), fading over the last 200.
 * @param {number} d @param {boolean} pass
 */
export function sectionAlpha(d, pass) {
    const on = pass
        ? (d >= 20 && d <= 100) || (d >= 160 && d <= 230) || (d >= 280 && d <= SECTION_MS)
        : (d >= 130 && d <= 230) || (d >= 280 && d <= SECTION_MS);
    if (!on) return 0;
    const fadeFrom = SECTION_MS - SECTION_FADE_MS;
    return d > fadeFrom ? 1 - (d - fadeFrom) / SECTION_FADE_MS : 1;
}

/**
 * Where play resumes: the time until the next object, when the gap
 * before it is long enough for the arrows. Moves along with the clock
 * (starting over when it goes back).
 */
export class GapTracker {
    /** @param {{ time: number, endTime: number }[]} hits in time order */
    constructor(hits) {
        this.hits = hits || [];
        // the latest end of the objects up to each one (sliders overlap)
        this.endBy = [];
        let end = -Infinity;
        for (const h of this.hits) {
            end = Math.max(end, h.endTime !== undefined ? h.endTime : h.time);
            this.endBy.push(end);
        }
        this.next = 0;
        this.last = -Infinity;
    }
    /** ms until the next object if the arrows are due for it, else null */
    nextDelta(time) {
        if (time < this.last) this.next = 0;
        this.last = time;
        const hits = this.hits;
        while (this.next < hits.length && hits[this.next].time <= time) this.next++;
        if (this.next >= hits.length) return null;
        const at = hits[this.next].time;
        // after an object, the gap counts from a second past its end (McOsu)
        const from = this.next > 0 ? this.endBy[this.next - 1] + 1000 : 0;
        if (!(at - from > ARROW_GAP_MS)) return null;
        return at - time;
    }
}

// WebOsu's own drawings, in 1x pixels
function drawArrow() {
    // pointing right, from its left end
    return new PIXI.Graphics()
        .poly([0, -11, 30, -11, 30, -26, 62, 0, 30, 26, 30, 11, 0, 11])
        .fill({ color: 0xff4d6d, alpha: 0.92 })
        .stroke({ color: 0xffffff, width: 3, join: 'round' });
}
function drawSection(pass) {
    const colour = pass ? 0x9be564 : 0xff4d6d;
    const g = new PIXI.Graphics()
        .circle(0, 0, 80).fill({ color: 0x0a0910, alpha: 0.55 })
        .circle(0, 0, 80).stroke({ color: colour, width: 7 });
    if (pass) g.moveTo(-38, 2).lineTo(-12, 28).lineTo(40, -30);
    else g.moveTo(-30, -30).lineTo(30, 30).moveTo(30, -30).lineTo(-30, 30);
    g.stroke({ color: 0xffffff, width: 13, cap: 'round', join: 'round' });
    return g;
}
/**
 * The skin's image, null when it is blank, or WebOsu's drawing.
 * @param {any} tex @param {() => PIXI.Container} own @param {number} ax
 */
function signal(tex, own, ax) {
    if (tex === 'blank') return null;
    if (tex) {
        const s = new PIXI.Sprite(tex);
        s.anchor.set(ax, 0.5);
        return s;
    }
    return own();
}

export default class BreakSignals extends PIXI.Container {
    /**
     * @param {{ width: number, height: number }} windowfield
     * @param {any} stableSkin scripts/skin.js skin, or null
     * @param {{ time: number, endTime: number }[]} hits
     */
    constructor(windowfield, stableSkin, hits) {
        super();
        this.eventMode = 'none';
        this.gaps = new GapTracker(hits);
        const images = (stableSkin && stableSkin.breakImages) || {};
        /** @type {PIXI.Container[]} */
        this.arrows = [];
        for (let i = 0; i < 4; ++i) {
            const a = signal(images.warningArrow, drawArrow, 0);
            if (!a) break;
            a.visible = false;
            this.arrows.push(a);
            this.addChild(a);
        }
        this.passSign = signal(images.sectionPass, () => drawSection(true), 0.5);
        this.failSign = signal(images.sectionFail, () => drawSection(false), 0.5);
        for (const s of [this.passSign, this.failSign]) if (s) { s.visible = false; this.addChild(s); }
        /** @type {{ at: number, pass: boolean } | null} */
        this.flash = null;
        // how much a section sign covers the middle of the screen: 1 while
        // it shows, back to 0 as it fades (the break countdown gives way)
        this.cover = 0;
        this.resize(windowfield);
    }

    resize(windowfield) {
        const W = windowfield.width, H = windowfield.height;
        const s = H / 480;
        // the playfield as playback.js lays it out: 512x384, 80% of the screen
        const pfH = Math.min(H, W / 512 * 384) * 0.8;
        const top = (H - pfH) / 2;
        const part = pfH / 18;
        const edge = 28 * H / 768;
        this.arrows.forEach((a, i) => {
            const right = i >= 2;
            a.scale.set(right ? -s : s, s);
            a.position.set(right ? W - edge : edge, top + part * (i % 2 ? 15 : 2));
        });
        for (const sign of [this.passSign, this.failSign]) {
            if (!sign) continue;
            sign.scale.set(s);
            sign.position.set(W / 2, H / 2);
        }
    }

    /** halfway through a break (playsounds.js), at map time `at` */
    showSection(at, pass) {
        this.flash = { at, pass };
    }

    update(time) {
        const d = this.gaps.nextDelta(time);
        const on = d !== null && arrowsOn(d);
        for (const a of this.arrows) if (a.visible !== on) a.visible = on;
        const f = this.flash;
        let pass = 0, fail = 0;
        this.cover = 0;
        if (f) {
            const since = time - f.at;
            if (since < 0 || since > SECTION_MS) this.flash = null;
            else {
                if (f.pass) pass = sectionAlpha(since, true);
                else fail = sectionAlpha(since, false);
                if (f.pass ? this.passSign : this.failSign) this.cover = Math.min(1, (SECTION_MS - since) / SECTION_FADE_MS);
            }
        }
        if (this.passSign) { this.passSign.visible = pass > 0; this.passSign.alpha = pass; }
        if (this.failSign) { this.failSign.visible = fail > 0; this.failSign.alpha = fail; }
    }
}
