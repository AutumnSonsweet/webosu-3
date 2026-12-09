// The volume meters the wheel brings up during play (scripts/volumecontrol.js):
// the master volume, the music's and the effects', one above the other at
// the left of the screen over a shade, as osu!lazer's VolumeOverlay lays
// them out.
// Each is a ring three quarters round, filled as loud as it is; the one the
// wheel turns stands out. They stay while the cursor is on them, else go
// 1.5 s after the last turn.
import * as PIXI from '../lib/pixi.mjs';

const KINDS = ["master", "music", "effects"];
const LABEL = { master: "MASTER", music: "MUSIC", effects: "EFFECTS" };
const COLOUR = { master: 0xff66aa, music: 0x66ccff, effects: 0x66ccff };
const RADIUS = { master: 62, music: 44, effects: 44 }; // at 1080 px tall
const GAP = 16;
const MARGIN = 14;
const SHADE_WIDTH = 300;
const SHADE_STEPS = 60;
const SHOWN_MS = 1500;
const FADE_MS = 300;
const ARC_FROM = Math.PI * 0.75; // the gap at the bottom
const ARC_SPAN = Math.PI * 1.5;

class Meter extends PIXI.Container {
    constructor(kind) {
        super();
        this.kind = kind;
        this.ring = new PIXI.Graphics();
        this.number = new PIXI.BitmapText({ text: '', style: { fontFamily: 'Venera', fontSize: 40 } });
        this.number.anchor.set(0.5);
        this.label = new PIXI.BitmapText({ text: LABEL[kind], style: { fontFamily: 'Venera', fontSize: 16 } });
        this.label.anchor.set(0, 0.5);
        this.addChild(this.ring, this.number, this.label);
        this.r = 0;
        this.drawn = null;
    }

    layout(r) {
        this.r = r;
        this.number.scale.set(r * 0.4 / 40);
        this.label.scale.set(Math.max(0.6, r / 44));
        this.label.x = r + r * 0.25;
        this.drawn = null;
    }

    draw(percent, selected) {
        const key = percent + (selected ? "s" : "");
        if (key === this.drawn) return;
        this.drawn = key;
        const r = this.r, arc = r * 0.8, width = r * 0.13;
        const g = this.ring;
        g.clear();
        g.circle(0, 0, r).fill({ color: 0x000000, alpha: selected ? 0.75 : 0.6 });
        g.moveTo(arc * Math.cos(ARC_FROM), arc * Math.sin(ARC_FROM))
            .arc(0, 0, arc, ARC_FROM, ARC_FROM + ARC_SPAN)
            .stroke({ width, color: 0xffffff, alpha: 0.15, cap: 'round' });
        if (percent > 0) {
            const end = ARC_FROM + ARC_SPAN * percent / 100;
            g.moveTo(arc * Math.cos(ARC_FROM), arc * Math.sin(ARC_FROM))
                .arc(0, 0, arc, ARC_FROM, end)
                .stroke({ width, color: COLOUR[this.kind], alpha: selected ? 1 : 0.7, cap: 'round' });
        }
        if (selected) g.circle(0, 0, r).stroke({ width: Math.max(1, r * 0.04), color: COLOUR[this.kind], alpha: 0.9 });
        this.number.text = String(percent);
        this.number.alpha = selected ? 1 : 0.75;
        this.label.alpha = selected ? 1 : 0.6;
        this.scale.set(selected ? 1.06 : 1);
    }
}

class VolumeMenu extends PIXI.Container {
    constructor(windowfield) {
        super();
        this.visible = false;
        this.t0 = 0;
        this.changed = false;
        // black at three quarters, to nothing at its right
        this.shade = new PIXI.Graphics();
        this.addChild(this.shade);
        this.meters = {};
        for (const kind of KINDS) {
            this.meters[kind] = new Meter(kind);
            this.addChild(this.meters[kind]);
        }
        this.resize(windowfield);
    }

    resize(windowfield) {
        const s = Math.max(0.5, windowfield.height / 1080 * 1.2);
        this.unit = s;
        const total = KINDS.reduce((h, k) => h + 2 * RADIUS[k] * s, 0) + GAP * s * (KINDS.length - 1);
        let y = windowfield.height / 2 - total / 2;
        for (const kind of KINDS) {
            const m = this.meters[kind], r = RADIUS[kind] * s;
            m.layout(r);
            m.position.set(MARGIN * s + r, y + r);
            y += 2 * r + GAP * s;
        }
        const g = this.shade, w = SHADE_WIDTH * s / SHADE_STEPS;
        g.clear();
        for (let i = 0; i < SHADE_STEPS; ++i) {
            g.rect(i * w, 0, w + 0.5, windowfield.height).fill({ color: 0x000000, alpha: 0.75 * (1 - (i + 0.5) / SHADE_STEPS) });
        }
    }

    // The meter at (x, y) in screen pixels: its row, out to past its label.
    meterAt(x, y) {
        const pad = GAP * this.unit / 2;
        for (const kind of KINDS) {
            const m = this.meters[kind];
            if (Math.abs(y - m.y) <= m.r + pad && x <= m.x + m.r + 170 * this.unit) return kind;
        }
        return null;
    }

    // after a turn: shown afresh
    show() {
        this.changed = true;
    }

    // Each frame. control: a VolumeControl (its volumes and choice);
    // hovered: the cursor on a meter keeps them up.
    update(timestamp, control, hovered) {
        if (this.changed) {
            this.visible = true;
            this.t0 = timestamp;
            this.changed = false;
        }
        if (!this.visible) return;
        if (hovered) this.t0 = timestamp;
        const dt = timestamp - this.t0;
        if (dt > SHOWN_MS) {
            this.visible = false;
            return;
        }
        this.alpha = dt < SHOWN_MS - FADE_MS ? 1 : (SHOWN_MS - dt) / FADE_MS;
        if (control) for (const kind of KINDS) this.meters[kind].draw(control.percent(kind), control.selected === kind);
    }
}

export default VolumeMenu;
