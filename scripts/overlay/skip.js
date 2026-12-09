// The skip button (osu!'s play-skip), at the bottom right while the intro
// can be skipped: a click on it, or a hit key with the cursor over it,
// skips (playback.js). An osu! skin's play-skip when the skin has one, as
// osu! draws it: anchored at the screen's bottom right corner, a 1x pixel
// a 480th of the screen's height, animated when it has frames. Else
// WebOsu's: a dark panel with SKIP and two chevrons in the HUD's font.
// Dim until the cursor is over it.
import * as PIXI from '../lib/pixi.mjs';

const FADE_MS = 200;
const DIM = 0xbbbbbb; // tint while the cursor is elsewhere

export default class SkipButton extends PIXI.Container {
    /**
     * @param {{width: number, height: number}} windowfield screen size
     * @param {any} stableSkin scripts/skin.js skin, or null
     */
    constructor(windowfield, stableSkin) {
        super();
        this.visible = false;
        this.alpha = 0;
        this.fade = 0; // 0 hidden .. 1 shown
        this.lastTime = null;
        this.shownAt = 0;
        this.hover = false;
        const ps = stableSkin && stableSkin.playSkip;
        if (ps && ps.frames && ps.frames.length) {
            this.frames = ps.frames;
            this.frameMs = ps.frameMs || 1000;
            this.box = ps.box || null;
            this.sprite = new PIXI.Sprite(ps.frames[0]);
            this.sprite.anchor.set(1, 1);
            this.addChild(this.sprite);
        } else {
            this.frames = null;
            this.panel = new PIXI.Container();
            const w = 200, h = 64;
            const g = new PIXI.Graphics()
                .roundRect(-w, -h, w, h, 14).fill({ color: 0x14141e, alpha: 0.82 })
                .roundRect(-w, -h, w, h, 14).stroke({ color: 0xffffff, width: 2.5 });
            const text = new PIXI.BitmapText({ text: 'SKIP', style: { fontFamily: 'Venera', fontSize: 26 } });
            text.anchor.set(0.5);
            text.position.set(-w / 2 - 16, -h / 2);
            const chevrons = new PIXI.Graphics();
            for (const dx of [0, 13]) {
                chevrons.moveTo(-58 + dx, -h / 2 - 11).lineTo(-48 + dx, -h / 2).lineTo(-58 + dx, -h / 2 + 11);
            }
            chevrons.stroke({ color: 0xffffff, width: 4, cap: 'round', join: 'round' });
            this.panel.addChild(g, text, chevrons);
            this.addChild(this.panel);
            this.panelSize = { w, h };
        }
        this.resize(windowfield);
    }

    resize(windowfield) {
        const W = windowfield.width, H = windowfield.height;
        if (this.sprite) {
            const s = H / 480; // the frames are in 1x pixels
            this.sprite.scale.set(s);
            this.sprite.position.set(W, H);
            const tex = this.sprite.texture;
            const tw = tex.orig ? tex.orig.width : tex.width, th = tex.orig ? tex.orig.height : tex.height;
            const b = this.box || [0, 0, tw, th];
            // the box is from the image's top left; the image ends at W, H
            this.rect = { left: W - (tw - b[0]) * s, top: H - (th - b[1]) * s, right: W - (tw - b[2]) * s, bottom: H - (th - b[3]) * s };
        } else {
            const s = H / 1080 * 1.1;
            const margin = 0.03 * H;
            this.panel.scale.set(s);
            this.panel.position.set(W - margin, H - 0.06 * H);
            const { w, h } = this.panelSize;
            this.rect = { left: this.panel.x - w * s, top: this.panel.y - h * s, right: this.panel.x, bottom: this.panel.y };
        }
    }

    /** Whether a point on the screen (CSS pixels) is on the button. */
    contains(x, y) {
        const r = this.rect;
        return !!r && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }

    /**
     * Each frame: fades in while shown, out after; brighter with the
     * cursor over it.
     * @param {number} timestamp ms
     * @param {boolean} shown
     * @param {boolean} hover
     */
    update(timestamp, shown, hover) {
        const dt = this.lastTime === null ? 0 : Math.max(0, timestamp - this.lastTime);
        this.lastTime = timestamp;
        if (shown && this.fade === 0) this.shownAt = timestamp;
        this.fade = Math.max(0, Math.min(1, this.fade + (shown ? dt : -dt) / FADE_MS));
        this.visible = this.fade > 0;
        if (!this.visible) return;
        this.alpha = this.fade;
        const tint = hover ? 0xffffff : DIM;
        if (this.sprite) {
            this.sprite.tint = tint;
            if (this.frames.length > 1) {
                const i = Math.floor((timestamp - this.shownAt) / this.frameMs) % this.frames.length;
                if (this.sprite.texture !== this.frames[i]) this.sprite.texture = this.frames[i];
            }
        } else {
            this.panel.tint = tint;
        }
        this.hover = hover;
    }

    destroy(options) {
        super.destroy(options);
    }
}
