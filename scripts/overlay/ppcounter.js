/*
* class: PpCounter (extends PIXI.Container)
*
* One line at the bottom right while playing, after the stream overlays
* made for osu! (tosu's counters): the grade, the live pp, and the 100s,
* 50s, misses and slider breaks, each number over a small label in its
* colour. A dark strip with a pink edge underneath.
*
* The grade is WebOsu's, from the accuracy so far (as the results show
* it); pp and the 100 / 50 / miss counts are LiveStats' (scripts/pp/
* live.js: one judgement per object, as osu! counts them); slider breaks
* are the score's. The pp number rolls to its new value over about a
* tenth of a second.
*
* Construct params
*   windowfield: {width, height} in real pixels
*/
import * as PIXI from '../lib/pixi.mjs';
import { hudText, sizeText, textWidth } from './hudtext.js';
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

class PpCounter extends PIXI.Container {
    constructor(windowfield) {
        super();
        this.eventMode = 'none';
        this.panel = new PIXI.Graphics();
        this.addChild(this.panel);
        this.gradeText = hudText(10, '700');
        this.ppText = hudText(10, '700');
        this.ppUnit = hudText(10, '700', true, PINK);
        this.ppUnit.text = 'pp';
        this.addChild(this.gradeText, this.ppText, this.ppUnit);
        this.counts = COUNTS.map((c) => {
            const n = hudText(10, '600');
            const l = hudText(10, '600', false, c.colour);
            l.text = c.label;
            this.addChild(n, l);
            return { id: c.id, n, l, value: null };
        });
        this.shownPp = 0;
        this.targetPp = 0;
        this.lastTime = null;
        this.ppValue = null;
        this.gradeValue = null;
        this.ppRoom = 0;
        this.resize(windowfield);
        this.set('SS', 0, { ok: 0, meh: 0, miss: 0, sb: 0 });
    }

    resize(windowfield) {
        this.field = windowfield;
        const u = windowfield.height / 1080;
        this.u = u;
        sizeText(this.gradeText, 40 * u);
        sizeText(this.ppText, 34 * u);
        sizeText(this.ppUnit, 22 * u);
        for (const c of this.counts) {
            sizeText(c.n, 24 * u);
            sizeText(c.l, 13 * u);
        }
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
        const h = 56 * u;
        const pad = 16 * u;
        const gap = 14 * u;
        let x = pad;
        const mid = h / 2;
        const g = this.gradeText;
        g.x = x;
        g.y = mid - 40 * u * 0.62;
        x += Math.max(textWidth(g), this.widthOf(g, 'SS')) + gap;
        this.ppText.x = x;
        this.ppText.y = mid - 34 * u * 0.62;
        this.ppRoom = Math.max(textWidth(this.ppText), this.widthOf(this.ppText, '000'));
        x += this.ppRoom + 2 * u;
        this.ppUnit.y = this.ppText.y + 34 * u * 0.36;
        this.ppUnit.x = this.ppText.x + textWidth(this.ppText) + 2 * u;
        x += textWidth(this.ppUnit) + gap * 1.4;
        for (const c of this.counts) {
            c.room = Math.max(textWidth(c.n), this.widthOf(c.n, '00'), textWidth(c.l));
            c.x = x;
            c.n.x = x + (c.room - textWidth(c.n)) / 2;
            c.n.y = 6 * u;
            c.l.x = x + (c.room - textWidth(c.l)) / 2;
            c.l.y = 35 * u;
            x += c.room + gap;
        }
        const width = x - gap + pad;
        const p = this.panel;
        p.clear();
        p.roundRect(0, 0, width, h, 12 * u).fill({ color: 0x0a0910, alpha: 0.78 });
        p.rect(10 * u, h - 3 * u, width - 20 * u, 3 * u).fill({ color: PINK });
        this.x = this.field.width - width - 22 * u;
        this.y = this.field.height - h - 30 * u;
        this.w = width;
    }

    // The numbers to show; only what changed is touched.
    set(gradeLetter, pp, counts) {
        let relayout = false;
        if (gradeLetter !== this.gradeValue) {
            this.gradeValue = gradeLetter;
            this.gradeText.text = gradeLetter;
            this.gradeText.tint = GRADE_COLOURS[gradeLetter] || 0xffffff;
        }
        const ppStr = String(Math.round(pp));
        if (ppStr !== this.ppValue) {
            this.ppValue = ppStr;
            this.ppText.text = ppStr;
            const w = textWidth(this.ppText);
            if (w > this.ppRoom) relayout = true;
            else this.ppUnit.x = this.ppText.x + w + 2 * this.u;
        }
        for (const c of this.counts) {
            const v = counts[c.id] || 0;
            if (v !== c.value) {
                c.value = v;
                c.n.text = String(v);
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
        const dt = this.lastTime === null ? 1000 : Math.max(0, time - this.lastTime);
        this.lastTime = time;
        this.targetPp = live ? live.pp : 0;
        if (dt > 1000) this.shownPp = this.targetPp; // a seek, a pause
        else this.shownPp += (this.targetPp - this.shownPp) * (1 - Math.exp(-dt / ROLL_MS));
        if (Math.abs(this.targetPp - this.shownPp) < 0.5) this.shownPp = this.targetPp;
        const acc = score.maxJudgeTotal > 0 ? score.judgeTotal / score.maxJudgeTotal : 1;
        this.set(grade(acc), this.shownPp, {
            ok: live ? live.ok : 0,
            meh: live ? live.meh : 0,
            miss: live ? live.miss : 0,
            sb: score.sliderBreaks || 0,
        });
    }
}

export default PpCounter;
