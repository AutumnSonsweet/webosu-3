// McOsu's scrubbing timeline (OsuHUD::drawScrubbingTimeline), shown while
// Shift is held during play (scripts/seek.js): a line across the screen at
// the cursor's height from 0 to the end of the last object, the breaks as
// grey blocks under it, a green marker and the time where the play is, the
// first object's time at the left and the end at the right.
import * as PIXI from '../lib/pixi.mjs';
import { clockText, breakSpans } from '../seek.js';

const GREEN = 0x00ff00;
const GREY = 0xbbbbbb;
const GREY_DARK = 0x777777;

// a line of text with McOsu's 1 px black shadow
class ShadowText extends PIXI.Container {
    constructor(colour) {
        super();
        this.shadow = new PIXI.BitmapText({ text: '', style: { fontFamily: 'Venera', fontSize: 16 } });
        this.shadow.tint = 0x000000;
        this.shadow.position.set(1, 1);
        this.main = new PIXI.BitmapText({ text: '', style: { fontFamily: 'Venera', fontSize: 16 } });
        this.main.tint = colour;
        this.addChild(this.shadow, this.main);
    }

    set text(s) {
        if (this.main.text === s) return;
        this.main.text = s;
        this.shadow.text = s;
    }

    get text() { return this.main.text; }
    get textWidth() {
        try {
            return this.main.width * this.scale.x;
        } catch (e) {
            return 0; // the font not loaded yet: nothing to measure by
        }
    }
}

class ScrubTimeline extends PIXI.Container {
    constructor(windowfield) {
        super();
        this.eventMode = 'none';
        this.visible = false;
        this.marks = new PIXI.Graphics();
        this.marker = new PIXI.Graphics();
        this.now = new ShadowText(GREEN);
        this.start = new ShadowText(GREY_DARK);
        this.end = new ShadowText(GREY_DARK);
        this.addChild(this.marks, this.marker, this.now, this.start, this.end);
        this.resize(windowfield);
    }

    resize(windowfield) {
        this.field = windowfield;
        this.unit = Math.max(0.7, windowfield.height / 768);
        for (const t of [this.now, this.start, this.end]) t.scale.set(this.unit * 0.9);
        this.drawn = null;
    }

    // Each frame. shown: Shift held; y: the cursor's height (screen px);
    // time: the play's; first, end: the first object's time and the last
    // one's end; breaks: [{start, end}] (ms).
    update(shown, y, time, first, end, breaks) {
        this.visible = shown;
        if (!shown || !(end > 0)) return;
        const W = this.field.width, s = this.unit;
        const lineY = Math.round(y);
        const breakHeight = 15 * s;
        if (this.drawn !== lineY || this.drawnBreaks !== breaks) {
            this.drawn = lineY;
            this.drawnBreaks = breaks;
            const g = this.marks;
            g.clear();
            for (const b of breakSpans(breaks, end)) {
                g.rect(W * b.from, lineY + 1, Math.max(2, W * (b.to - b.from)), breakHeight).fill({ color: GREY, alpha: 0.73 });
            }
            g.rect(0, lineY + 1, W, 1).fill({ color: 0x000000 });
            g.rect(0, lineY, W, 1).fill({ color: GREY });
            const below = lineY + 5 * s + breakHeight;
            this.start.text = "(" + clockText(first) + ")";
            this.start.position.set(Math.round(5 * s + breakHeight), Math.round(below));
            this.end.text = clockText(end);
            this.end.position.set(Math.round(W - this.end.textWidth - 5 * s - breakHeight), Math.round(below));
        }
        const x = W * Math.max(0, Math.min(1, time / end));
        const h = 14 * s, half = 8 * s;
        const m = this.marker;
        m.clear();
        m.poly([x - half + 1, lineY - h + 1, x + half + 1, lineY - h + 1, x + 1, lineY + 1]).fill({ color: 0x000000 });
        m.poly([x - half, lineY - h, x + half, lineY - h, x, lineY]).fill({ color: GREEN });
        this.now.text = clockText(time);
        const w = this.now.textWidth;
        this.now.position.set(Math.round(Math.max(5 * s, Math.min(W - w - 5 * s, x - w / 2))),
            Math.round(lineY - h - 7 * s - 18 * s));
    }
}

export default ScrubTimeline;
