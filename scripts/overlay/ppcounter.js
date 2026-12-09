/*
* class: PpCounter (extends PIXI.Container)
*
* One strip at the bottom right while playing, after the stream overlays
* made for osu! (tosu's counters): the grade on a badge of its colour, the
* live pp, and the 100s, 50s, misses and slider breaks, each number over a
* small label in its colour, dimmed while it is still 0.
*
* The grade is drawn as the results and the history draw theirs: Exo 2
* SemiBold Italic, lighter at the top, glowing in its colour. The numbers
* are in the same face.
*
* The grade is WebOsu's, from the accuracy so far (as the results show
* it); pp and the 100 / 50 / miss counts are LiveStats' (scripts/pp/
* live.js: one judgement per object, as osu! counts them); slider breaks
* are the score's. The pp number rolls to its new value over about a
* tenth of a second; a new grade pops in.
*
* Construct params
*   windowfield: {width, height} in real pixels
*/
import * as PIXI from '../lib/pixi.mjs';
import { hudText, sizeText, textStyle, textWidth } from './hudtext.js';
import { grade } from './score.js';

const PINK = 0xff66aa;
export const GRADE_COLOURS = { SS: 0xffe066, S: 0xffcc22, A: 0x9be564, B: 0x66ccff, C: 0xc9a0ff, D: 0xff4d6d };
export const COUNTS = [
    { id: 'ok', label: '100', colour: 0x9be564 },
    { id: 'meh', label: '50', colour: 0xffcc22 },
    { id: 'miss', label: 'Miss', colour: 0xff4d6d },
    { id: 'sb', label: 'SB', colour: 0xc9b8ff },
];
const ROLL_MS = 100;
// a new grade grows a little and settles back
const POP_MS = 250, POP_SCALE = 0.18;
// sizes at 1080p
const H = 60, RADIUS = 12, BADGE = 80, PAD = 16, GAP = 14;
const GRADE_PX = 44, PP_PX = 34, UNIT_PX = 20, COUNT_PX = 24, LABEL_PX = 13;
// The grade is drawn at this size once and scaled, so it stays sharp up
// to about twice 1080p.
const GRADE_FONT = 100;
// a count still at 0, and its label
const ZERO_ALPHA = 0.35, ZERO_LABEL_ALPHA = 0.5;

/** A colour part of the way to white (k from 0 to 1). */
export function lighten(colour, k) {
    const mix = (v) => Math.round(v + (255 - v) * k);
    return mix(colour >> 16 & 255) << 16 | mix(colour >> 8 & 255) << 8 | mix(colour & 255);
}

// A grade's letter. It changes only with the grade, so each grade's is a
// canvas text made once. Its gradient, if any, is the text's .gradient
// (the HUD is destroyed without its styles).
function gradeLetter(g) {
    const colour = GRADE_COLOURS[g] || 0xffffff;
    const style = textStyle('600', false, true);
    style.fontSize = GRADE_FONT;
    style.letterSpacing = g.length > 1 ? -GRADE_FONT * 0.06 : 0;
    style.padding = GRADE_FONT * 0.2; // room for the glow
    style.fill = colour;
    style.dropShadow = { color: colour, alpha: 0.6, blur: GRADE_FONT * 0.14, distance: 0, angle: 0 };
    const t = new PIXI.Text({ text: g, style });
    t.anchor.set(0.5);
    t.visible = false;
    t.gradient = null;
    let gradient = null;
    try {
        gradient = new PIXI.FillGradient({
            type: 'linear', start: { x: 0, y: 0 }, end: { x: 0, y: 1 }, textureSpace: 'local',
            colorStops: [{ offset: 0.2, color: lighten(colour, 0.7) }, { offset: 0.8, color: colour }],
        });
        t.style.fill = gradient; // made into a texture here: needs a canvas
        t.gradient = gradient;
    } catch (e) {
        // no canvas (the tests): the plain colour
        t.style.fill = colour;
        if (gradient) try { gradient.destroy(); } catch (e2) { /* never drawn */ }
    }
    return t;
}

class PpCounter extends PIXI.Container {
    constructor(windowfield) {
        super();
        this.eventMode = 'none';
        this.panel = new PIXI.Graphics();
        // drawn white, tinted with the grade's colour
        this.badge = new PIXI.Graphics();
        this.letters = new PIXI.Container();
        this.letterOf = {};
        this.gradeText = null;
        this.addChild(this.panel, this.badge, this.letters);
        this.ppText = hudText(10, '600', false, 0xffffff, true);
        this.ppUnit = hudText(10, '600', false, PINK, true);
        this.ppUnit.text = 'pp';
        this.addChild(this.ppText, this.ppUnit);
        this.counts = COUNTS.map((c) => {
            const n = hudText(10, '600', false, 0xffffff, true);
            const l = hudText(10, '600', false, c.colour, true);
            l.text = c.label;
            this.addChild(n, l);
            return { id: c.id, n, l, value: null };
        });
        this.shownPp = 0;
        this.targetPp = 0;
        this.lastTime = null;
        this.ppValue = null;
        this.gradeValue = null;
        this.popAt = null;
        this.ppRoom = 0;
        this.jumped = true; // the first frame, a seek, a pause
        this.resize(windowfield);
        this.set('SS', 0, { ok: 0, meh: 0, miss: 0, sb: 0 });
    }

    resize(windowfield) {
        this.field = windowfield;
        const u = windowfield.height / 1080;
        this.u = u;
        sizeText(this.ppText, PP_PX * u);
        sizeText(this.ppUnit, UNIT_PX * u);
        for (const c of this.counts) {
            sizeText(c.n, COUNT_PX * u);
            sizeText(c.l, LABEL_PX * u);
        }
        this.letters.scale.set(GRADE_PX * u / GRADE_FONT);
        this.layout();
    }

    // The width of a text with other content (the room a number may
    // grow into before the strip has to widen).
    widthOf(t, str) {
        const keep = t.text;
        t.text = str;
        const w = textWidth(t);
        t.text = keep;
        return w;
    }

    // Everything placed from the left of the strip, then the strip moved
    // so that it ends a margin from the right edge. Numbers get room for
    // a digit or two more than they have, so most changes move nothing.
    layout() {
        const u = this.u;
        const h = H * u, r = RADIUS * u, bw = BADGE * u, pad = PAD * u, gap = GAP * u;
        const mid = h / 2;
        this.letters.position.set(bw / 2, mid);
        let x = bw + pad;
        // a text's top for its middle at y (the font's capitals sit a
        // little below the middle of its line)
        const top = (px, y) => y - px * 0.6;
        this.ppText.x = x;
        this.ppText.y = top(PP_PX * u, mid);
        this.ppRoom = Math.max(textWidth(this.ppText), this.widthOf(this.ppText, '000'));
        // the unit on the number's baseline
        this.ppUnit.y = this.ppText.y + (PP_PX - UNIT_PX) * u * 0.8;
        this.ppUnit.x = this.ppText.x + textWidth(this.ppText) + 3 * u;
        x += this.ppRoom + 3 * u + textWidth(this.ppUnit) + pad;
        const divider = x;
        x += pad;
        for (const c of this.counts) {
            c.room = Math.max(textWidth(c.n), this.widthOf(c.n, '00'), textWidth(c.l));
            c.x = x;
            c.n.x = x + (c.room - textWidth(c.n)) / 2;
            c.n.y = top(COUNT_PX * u, 23 * u);
            c.l.x = x + (c.room - textWidth(c.l)) / 2;
            c.l.y = top(LABEL_PX * u, 45 * u);
            x += c.room + gap;
        }
        const width = x - gap + pad;
        const p = this.panel;
        p.clear();
        p.roundRect(0, 0, width, h, r).fill({ color: 0x0b0a12, alpha: 0.82 });
        const line = Math.max(1, u);
        p.roundRect(line / 2, line / 2, width - line, h - line, r).stroke({ width: line, color: 0xffffff, alpha: 0.1 });
        p.rect(divider, h * 0.24, line, h * 0.52).fill({ color: 0xffffff, alpha: 0.14 });
        // the badge: the strip's left end, square on its right
        const b = this.badge;
        b.clear();
        b.moveTo(bw, 0).lineTo(r, 0).arcTo(0, 0, 0, r, r).lineTo(0, h - r).arcTo(0, h, r, h, r).lineTo(bw, h).closePath()
            .fill({ color: 0xffffff, alpha: 0.16 });
        b.rect(bw - line, 0, line, h).fill({ color: 0xffffff, alpha: 0.5 });
        this.x = this.field.width - width - 22 * u;
        this.y = this.field.height - h - 30 * u;
        this.w = width;
        this.h = h;
    }

    // The numbers to show; only what changed is touched.
    set(gradeLetterText, pp, counts) {
        let relayout = false;
        if (gradeLetterText !== this.gradeValue) {
            this.gradeValue = gradeLetterText;
            if (this.gradeText) this.gradeText.visible = false;
            let t = this.letterOf[gradeLetterText];
            if (!t) {
                t = this.letterOf[gradeLetterText] = gradeLetter(gradeLetterText);
                this.letters.addChild(t);
            }
            t.visible = true;
            t.scale.set(1);
            this.gradeText = t;
            // not the grade a play starts on, or a seek lands on
            this.popAt = this.jumped ? null : this.lastTime;
            this.badge.tint = GRADE_COLOURS[gradeLetterText] || 0xffffff;
        }
        const ppStr = String(Math.round(pp));
        if (ppStr !== this.ppValue) {
            this.ppValue = ppStr;
            this.ppText.text = ppStr;
            const w = textWidth(this.ppText);
            if (w > this.ppRoom) relayout = true;
            else this.ppUnit.x = this.ppText.x + w + 3 * this.u;
        }
        for (const c of this.counts) {
            const v = counts[c.id] || 0;
            if (v !== c.value) {
                c.value = v;
                c.n.text = String(v);
                c.n.alpha = v ? 1 : ZERO_ALPHA;
                c.l.alpha = v ? 1 : ZERO_LABEL_ALPHA;
                const w = textWidth(c.n);
                if (w > c.room) relayout = true;
                else c.n.x = c.x + (c.room - w) / 2;
            }
        }
        if (relayout) this.layout();
    }

    // Per frame. time: ms; live: LiveStats (or null: no pp); score: the
    // score overlay (accuracy, slider breaks).
    update(time, live, score) {
        const dt = this.lastTime === null ? Infinity : Math.max(0, time - this.lastTime);
        this.lastTime = time;
        this.jumped = dt > 1000; // the first frame, a seek, a pause
        this.targetPp = live ? live.pp : 0;
        if (this.jumped) this.shownPp = this.targetPp;
        else this.shownPp += (this.targetPp - this.shownPp) * (1 - Math.exp(-dt / ROLL_MS));
        if (Math.abs(this.targetPp - this.shownPp) < 0.5) this.shownPp = this.targetPp;
        const acc = score.maxJudgeTotal > 0 ? score.judgeTotal / score.maxJudgeTotal : 1;
        this.set(grade(acc), this.shownPp, {
            ok: live ? live.ok : 0,
            meh: live ? live.meh : 0,
            miss: live ? live.miss : 0,
            sb: score.sliderBreaks || 0,
        });
        if (this.popAt !== null) {
            const k = Math.min(1, Math.max(0, (time - this.popAt) / POP_MS));
            this.gradeText.scale.set(1 + POP_SCALE * Math.pow(1 - k, 3));
            if (k >= 1) this.popAt = null;
        }
    }

    destroy(options) {
        const gradients = Object.values(this.letterOf).map((t) => t.gradient).filter(Boolean);
        super.destroy(options);
        for (const g of gradients) {
            try { g.destroy(); } catch (e) { console.debug("grade gradient not destroyed:", e); }
        }
    }
}

export default PpCounter;
