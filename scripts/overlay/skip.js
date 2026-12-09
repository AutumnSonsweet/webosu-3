// The skip button, at the bottom right while the intro can be skipped: a
// click on it, or a hit key with the cursor over it, skips (playback.js).
// WebOsu's own for every skin, as osu!lazer has its own: a skin's play-skip
// was a big corner image over the PP counter. A dark rounded button above
// the PP counter, right-aligned with it: "Skip" and three chevrons that
// light up in turn, and along its bottom a bar for the time left to skip.
// With the cursor over it, it turns pink and grows a little.
import * as PIXI from '../lib/pixi.mjs';
import { textStyle, FONT_SIZE } from './hudtext.js';

const FADE_MS = 200;
const HOVER_MS = 120;
/** one sweep of light across the chevrons */
const SWEEP_MS = 1100;
// sizes in pixels of a 1080 px tall screen
const W = 236, H = 68, RADIUS = 14;
const RIGHT = 22; // from the screen's right edge, as the PP counter
const BOTTOM = 106; // from the screen's bottom edge: above the PP counter
const PINK = 0xff66aa;

/** A chevron's brightness: a pulse sweeping left to right. */
export function chevronAlpha(i, t) {
    const phase = ((t / SWEEP_MS - i * 0.18) % 1 + 1) % 1;
    const pulse = Math.max(0, 1 - Math.abs(phase - 0.3) / 0.3); // 0 .. 1 .. 0
    return 0.35 + 0.65 * pulse;
}

export default class SkipButton extends PIXI.Container {
    /** @param {{width: number, height: number}} windowfield screen size */
    constructor(windowfield) {
        super();
        this.visible = false;
        this.alpha = 0;
        this.fade = 0; // 0 hidden .. 1 shown
        this.grow = 0; // 0 .. 1 with the cursor over it
        this.lastTime = null;
        this.showing = false;
        this.shownAt = 0;
        this.hover = null;
        this.span = 0; // time left to skip when it showed
        this.left = 0;

        this.panel = new PIXI.Container();
        this.panel.pivot.set(W / 2, H / 2); // grows from its middle
        this.bg = new PIXI.Graphics();
        this.text = new PIXI.BitmapText({ text: 'Skip', style: textStyle('700', false) });
        this.text.scale.set(30 / FONT_SIZE);
        this.chevrons = [0, 1, 2].map(() => {
            const c = new PIXI.Graphics().moveTo(0, -10).lineTo(8, 0).lineTo(0, 10)
                .stroke({ color: 0xffffff, width: 4, cap: 'round', join: 'round' });
            return c;
        });
        this.track = new PIXI.Graphics();
        this.bar = new PIXI.Graphics();
        this.panel.addChild(this.bg, this.text, ...this.chevrons, this.track, this.bar);
        this.addChild(this.panel);
        this.layout();
        this.paint(false);
        this.resize(windowfield);
    }

    // "Skip" and the chevrons, centred together; the bar's track
    layout() {
        let tw = 0;
        try { tw = this.text.width; } catch (e) { /* no canvas */ }
        if (!Number.isFinite(tw) || tw <= 0) tw = 4 * 30 * 0.56; // a guess (tests)
        const gap = 14, step = 12, cw = 2 * step + 8;
        const x0 = (W - (tw + gap + cw)) / 2;
        this.text.position.set(x0, H / 2 - 30 * 0.62 - 3);
        this.chevrons.forEach((c, i) => c.position.set(x0 + tw + gap + i * step, H / 2 - 3));
        this.barBox = { x: RADIUS, y: H - 10, w: W - 2 * RADIUS, h: 4 };
        const b = this.barBox;
        this.track.clear().roundRect(b.x, b.y, b.w, b.h, 2).fill({ color: 0xffffff, alpha: 0.16 });
    }

    // the panel's colours: dark, or pink with the cursor over it
    paint(hover) {
        if (hover === this.hover) return;
        this.hover = hover;
        this.bg.clear().roundRect(0, 0, W, H, RADIUS).fill(hover ? { color: PINK, alpha: 0.95 } : { color: 0x16151f, alpha: 0.86 });
        if (!hover) this.bg.roundRect(0, 0, W, H, RADIUS).stroke({ color: 0xffffff, alpha: 0.18, width: 1.5 });
        this.text.tint = hover ? 0xffffff : 0xdddddd;
    }

    resize(windowfield) {
        const u = windowfield.height / 1080;
        this.u = u;
        this.panel.position.set(windowfield.width - (RIGHT + W / 2) * u, windowfield.height - (BOTTOM + H / 2) * u);
        this.applyScale();
        const cx = this.panel.x, cy = this.panel.y;
        this.rect = { left: cx - W / 2 * u, top: cy - H / 2 * u, right: cx + W / 2 * u, bottom: cy + H / 2 * u };
    }

    applyScale() {
        const k = 1 + 0.05 * this.grow * this.grow * (3 - 2 * this.grow);
        this.panel.scale.set(this.u * k);
    }

    /** Whether a point on the screen (CSS pixels) is on the button. */
    contains(x, y) {
        const r = this.rect;
        return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }

    /**
     * Each frame: fades in while shown, out after; pink with the cursor
     * over it; the bar shows the time left to skip.
     * @param {number} timestamp ms
     * @param {boolean} shown
     * @param {boolean} hover
     * @param {number} [left] song time (ms) left to skip
     */
    update(timestamp, shown, hover, left) {
        const dt = this.lastTime === null ? 0 : Math.max(0, timestamp - this.lastTime);
        this.lastTime = timestamp;
        if (shown && !this.showing) { this.shownAt = timestamp; this.span = 0; }
        this.showing = shown;
        if (shown && left > 0) {
            if (left > this.span) this.span = left;
            this.left = left;
        }
        this.fade = Math.max(0, Math.min(1, this.fade + (shown ? dt : -dt) / FADE_MS));
        this.visible = this.fade > 0;
        if (!this.visible) return;
        this.alpha = this.fade;
        const on = !!(hover && shown);
        this.paint(on);
        const grow = Math.max(0, Math.min(1, this.grow + (on ? dt : -dt) / HOVER_MS));
        if (grow !== this.grow) { this.grow = grow; this.applyScale(); }
        const t = timestamp - this.shownAt;
        this.chevrons.forEach((c, i) => { c.alpha = chevronAlpha(i, t); });
        const b = this.barBox;
        const f = this.span > 0 ? Math.max(0, Math.min(1, this.left / this.span)) : 1;
        this.bar.clear();
        if (f > 0) this.bar.roundRect(b.x, b.y, Math.max(b.h, b.w * f), b.h, 2).fill({ color: 0xffffff, alpha: 0.9 });
    }

    destroy(options) {
        super.destroy(options);
    }
}
