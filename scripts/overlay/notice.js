// A line of text that comes up over the play on a dark band across the
// screen and fades, as McOsu's notifications: the local offset as it
// changes, or kept from before as the play starts.
import * as PIXI from '../lib/pixi.mjs';

const SHOWN_MS = 1500;
const FADE_MS = 400;

class NoticeOverlay extends PIXI.Container {
    constructor(windowfield) {
        super();
        this.band = new PIXI.Graphics();
        this.text = new PIXI.BitmapText({ text: '', style: { fontFamily: 'Venera', fontSize: 24 } });
        this.text.anchor.set(0.5);
        this.addChild(this.band, this.text);
        this.visible = false;
        this.pending = false;
        this.t0 = 0;
        this.resize(windowfield);
    }

    resize(windowfield) {
        const s = Math.max(0.6, windowfield.height / 1080 * 1.2);
        const y = Math.round(windowfield.height * 0.3);
        this.text.scale.set(s * 0.85);
        this.text.position.set(windowfield.width / 2, y);
        this.band.clear();
        this.band.rect(0, y - 24 * s, windowfield.width, 48 * s).fill({ color: 0x000000, alpha: 0.5 });
    }

    show(message) {
        this.text.text = message;
        this.pending = true;
    }

    update(timestamp) {
        if (this.pending) {
            this.pending = false;
            this.visible = true;
            this.t0 = timestamp;
        }
        if (!this.visible) return;
        const dt = timestamp - this.t0;
        if (dt > SHOWN_MS) {
            this.visible = false;
            return;
        }
        this.alpha = dt < SHOWN_MS - FADE_MS ? 1 : (SHOWN_MS - dt) / FADE_MS;
    }
}

export default NoticeOverlay;
