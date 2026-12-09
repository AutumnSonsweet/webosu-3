/*
* class: KeyBarsOverlay (extends PIXI.Container)
*
* The key counter as stream overlays draw it (after the key overlays made
* for tosu): one lane per key at the right edge, where each press leaves a
* bar as long as it was held, sliding left and fading over a second; at
* the end of the lane a box with the key's count and its tapping speed in
* BPM. K1 and K2 always; M1 and M2 once they are used.
*
* The BPM of a key is 30000 / the time between its presses, the stream
* BPM of quarter notes tapped with two keys in turn (or of half notes
* tapped with one), from the median of its last four gaps, so one late
* press doesn't swing it. It goes after 1.5 s without a press. Times are
* real (performance.now), so the speed is the player's whatever the song
* speed.
*
* Same use as KeyCounterOverlay: press(index) at the input event,
* autoPress() for Autoplay and Relax, update(held) per frame.
*
* Construct params
*   windowfield: {width, height} in real pixels
*/
import * as PIXI from '../lib/pixi.mjs';
import { hudText, sizeText, textWidth } from './hudtext.js';

export const KEY_COLOURS = [0xff66aa, 0x66ccff, 0x9be564, 0xffcc22];
const NAMES = ['K1', 'K2', 'M1', 'M2'];
export const SPAN_MS = 1000; // a bar crosses the lane in this time
const BPM_GAPS = 4;
const BPM_IDLE_MS = 1500;

/** The BPM of a key from its press times (ms, oldest first), at now. */
export function keyBpm(times, now) {
    const n = times.length;
    if (n < 2 || now - times[n - 1] > BPM_IDLE_MS) return 0;
    const gaps = [];
    for (let i = n - 1; i > 0 && gaps.length < BPM_GAPS; --i) {
        const g = times[i] - times[i - 1];
        if (g > BPM_IDLE_MS) break;
        gaps.push(g);
    }
    if (!gaps.length) return 0;
    gaps.sort((a, b) => a - b);
    const m = gaps.length % 2 ? gaps[gaps.length >> 1] : (gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2;
    return m > 0 ? Math.round(30000 / m) : 0;
}

class KeyBarsOverlay extends PIXI.Container {
    constructor(windowfield) {
        super();
        this.eventMode = 'none';
        this.track = new PIXI.Graphics();
        this.bars = new PIXI.Graphics();
        this.boxes = new PIXI.Graphics();
        this.addChild(this.track, this.bars, this.boxes);
        this.keys = NAMES.map((name, i) => {
            const count = hudText(10, '700', false);
            count.text = name;
            const bpm = hudText(10, '600', false, 0xdddddd);
            bpm.visible = false;
            this.addChild(count, bpm);
            return {
                name, index: i, colour: KEY_COLOURS[i], count: 0, countText: count, bpmText: bpm,
                shown: i < 2, down: false, presses: [], times: [], bpm: 0, lane: 0,
            };
        });
        this.autoAction = 1;
        this.dirty = true;
        this.resize(windowfield);
    }

    get shownKeys() { return this.keys.filter((k) => k.shown); }

    resize(windowfield) {
        this.field = windowfield;
        const u = windowfield.height / 1080;
        this.u = u;
        this.laneH = 40 * u;
        this.laneGap = 8 * u;
        this.boxW = 72 * u;
        this.trackW = 230 * u;
        for (const k of this.keys) {
            sizeText(k.countText, 20 * u);
            sizeText(k.bpmText, 12 * u);
        }
        this.layout();
    }

    layout() {
        const u = this.u;
        const keys = this.shownKeys;
        const total = keys.length * this.laneH + (keys.length - 1) * this.laneGap;
        this.x = this.field.width - 12 * u - this.boxW - 8 * u - this.trackW;
        this.y = this.field.height * 0.5 - total / 2;
        this.boxX = this.trackW + 8 * u;
        keys.forEach((k, i) => { k.lane = i * (this.laneH + this.laneGap); });
        for (const k of this.keys) {
            k.countText.visible = k.shown;
            if (!k.shown) k.bpmText.visible = false;
        }
        const t = this.track;
        t.clear();
        for (const k of keys) t.roundRect(0, k.lane, this.trackW, this.laneH, 6 * u).fill({ color: 0xffffff, alpha: 0.05 });
        for (const k of keys) this.placeTexts(k);
        this.drawBoxes();
        this.dirty = true;
    }

    placeTexts(k) {
        const u = this.u;
        const cx = this.boxX + this.boxW / 2;
        const withBpm = k.bpmText.visible;
        k.countText.x = cx - textWidth(k.countText) / 2;
        k.countText.y = k.lane + (withBpm ? 3 * u : 9 * u);
        k.bpmText.x = cx - textWidth(k.bpmText) / 2;
        k.bpmText.y = k.lane + 24 * u;
    }

    drawBoxes() {
        const u = this.u;
        const g = this.boxes;
        g.clear();
        for (const k of this.shownKeys) {
            if (k.down) g.roundRect(this.boxX, k.lane, this.boxW, this.laneH, 6 * u).fill({ color: k.colour, alpha: 0.9 });
            else {
                g.roundRect(this.boxX, k.lane, this.boxW, this.laneH, 6 * u).fill({ color: 0x14121c, alpha: 0.85 });
                g.roundRect(this.boxX, k.lane, this.boxW, this.laneH, 6 * u).stroke({ color: k.colour, alpha: 0.7, width: 2 * u });
            }
            k.countText.tint = k.down ? 0x111111 : 0xffffff;
            k.bpmText.tint = k.down ? 0x222222 : 0xdddddd;
        }
    }

    show(k) {
        if (k.shown) return;
        k.shown = true;
        this.layout();
    }

    keyDown(k, now) {
        k.down = true;
        k.presses.push({ start: now, end: null });
        this.show(k);
        this.drawBoxes();
        this.dirty = true;
    }

    keyUp(k, now) {
        k.down = false;
        const last = k.presses[k.presses.length - 1];
        if (last && last.end === null) last.end = now;
        this.drawBoxes();
        this.dirty = true;
    }

    // A press of button 0..3 (K1, K2, M1, M2), counted at the input event.
    press(index) {
        const k = this.keys[index];
        if (!k) return;
        const now = performance.now();
        k.count++;
        k.countText.text = String(k.count);
        k.times.push(now);
        if (k.times.length > BPM_GAPS + 1) k.times.shift();
        if (!k.down) this.keyDown(k, now);
        this.refreshBpm(k, now);
        this.placeTexts(k);
    }

    // An automatic press (Autoplay, Relax): K1 and K2 in turn.
    autoPress() {
        this.autoAction = 1 - this.autoAction;
        this.press(this.autoAction);
    }

    refreshBpm(k, now) {
        const bpm = keyBpm(k.times, now);
        if (bpm === k.bpm) return;
        k.bpm = bpm;
        const visible = bpm > 0 && k.shown;
        const was = k.bpmText.visible;
        k.bpmText.visible = visible;
        if (visible) k.bpmText.text = bpm + 'bpm';
        if (visible || was) this.placeTexts(k);
    }

    // Per frame, with whether each button is held ([K1, K2, M1, M2]).
    // Draws nothing while no bar is on its way.
    update(held) {
        const now = performance.now();
        for (let i = 0; i < this.keys.length; ++i) {
            const k = this.keys[i];
            if (held[i] && !k.down) this.keyDown(k, now);
            else if (!held[i] && k.down) this.keyUp(k, now);
            if (k.bpm) this.refreshBpm(k, now);
            while (k.presses.length && k.presses[0].end !== null && now - k.presses[0].end > SPAN_MS) {
                k.presses.shift();
                this.dirty = true;
            }
            if (k.presses.length) this.dirty = true;
        }
        if (!this.dirty) return;
        this.dirty = false;
        this.drawBars(now);
    }

    drawBars(now) {
        const u = this.u;
        const g = this.bars;
        g.clear();
        const v = this.trackW / SPAN_MS;
        const inset = 6 * u;
        for (const k of this.shownKeys) {
            for (const p of k.presses) {
                const end = p.end === null ? now : p.end;
                const right = this.trackW - (now - end) * v;
                const left = Math.max(0, this.trackW - (now - p.start) * v);
                if (right <= 0) continue;
                const w = Math.max(3 * u, right - left);
                const age = (now - end) / SPAN_MS;
                g.roundRect(Math.min(left, right - w), k.lane + inset, w, this.laneH - 2 * inset, 3 * u)
                    .fill({ color: k.colour, alpha: 0.9 * Math.max(0, 1 - age) ** 0.7 });
            }
        }
    }
}

export default KeyBarsOverlay;
