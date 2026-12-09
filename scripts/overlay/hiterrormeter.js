/*
* class: ErrorMeterOverlay (extends PIXI.Container)
* responsible for calculating & displaying combo, score, HP, accuracy...
* 
* Construct params
*   windowfield: {width, height} in real pixels
*   r300, r100, r50: hit judgement window radius (in milliseconds)
*   opts: { ur: show the unstable rate above the meter, rate: the speed }
*
* The unstable rate is 10 times the standard deviation of the hit errors,
* in real time (as osu! shows it); it appears from the second hit on.
*/

// Hit-error meter overlay (ES module).
import * as PIXI from '../lib/pixi.mjs';
import { hudText, textWidth } from './hudtext.js';

// the unstable rate: number and label sizes (px), the space between them,
// and how far above the bar the number's top is (clear of the ticks)
const UR_PX = 16, UR_LABEL_PX = 10, UR_GAP = 3, UR_ABOVE = 42;
    class ErrorMeter extends PIXI.Container {
        constructor(r300, r100, r50) {
            super();

            const barheight = 220;
            const color300 = 0x66ccff;
            const color100 = 0x88b300;
            const color50 = 0xffcc22;
            this.lscale = barheight / 2 / r50; // pixel per millisecond

            // Helper to create a bar piece
            const newbarpiece = (height, tint) => {
                let piece = new PIXI.Sprite(Skin["errormeterbar.png"]);
                piece.width = 2;
                piece.height = height;
                piece.tint = tint;
                piece.anchor.set(0.5);
                piece.x = 0;
                piece.y = 0;
                return piece;
            };

            this.addChild(newbarpiece(barheight, color50));
            this.addChild(newbarpiece(barheight * r100 / r50, color100));
            this.addChild(newbarpiece(barheight * r300 / r50, color300));

            let centerline = new PIXI.Sprite(Skin["errormeterbar.png"]);
            centerline.width = 5;
            centerline.height = 2;
            centerline.anchor.set(0, 0.5);
            centerline.tint = color300;
            centerline.x = 0;
            centerline.y = 0;
            this.addChild(centerline);

            this.avgmarker = new PIXI.Sprite(Skin["reversearrow.png"]);
            this.avgmarker.scale.set(0.08);
            this.avgmarker.anchor.set(0.5);
            this.avgmarker.x = -8;
            this.avgmarker.y = 0;
            this.addChild(this.avgmarker);

            this.ticks = [];
            this.poolsize = 20;
            for (let i = 0; i < this.poolsize; ++i) {
                let tick = new PIXI.Sprite(Skin["errormeterindicator.png"]);
                tick.scale.set(0.2);
                tick.anchor.set(0, 0.5);
                tick.alpha = 0;
                tick.t0 = -23333;
                tick.faded = true; // alpha settled at 0: nothing to update
                tick.x = 2;
                this.ticks.push(tick);
                this.addChild(tick);
            }
            this.poolptr = 0;
            this.avgerror = 0;
        }

        update(time) {
            // The exponential never reaches 0, so every tick used to get a
            // new alpha (and a vertex update) every frame forever. Below
            // 1/512 it is invisible at 8-bit color: snap to 0 and stop.
            for (let i = 0; i < this.poolsize; ++i) {
                const tick = this.ticks[i];
                if (tick.faded) continue;
                let a = Math.exp(-(time - tick.t0) / 1000);
                if (a < 1 / 512) {
                    a = 0;
                    tick.faded = true;
                }
                tick.alpha = a;
            }
        }

        hit(hiterror, time) {
            let tick = this.ticks[this.poolptr];
            this.poolptr = (this.poolptr + 1) % this.poolsize;
            tick.t0 = time;
            tick.faded = false;
            tick.y = hiterror * this.lscale;
            this.avgerror = this.avgerror * 0.9 + hiterror * 0.1;
            this.avgmarker.y = this.avgerror * this.lscale;
        }
    }

    // One meter at the bottom center, as in osu!: the vertical meter
    // turned a quarter, so early hits land left of the center line and late
    // ones right of it, with the ticks above the bar and the average marker
    // below it.
    class ErrorMeterOverlay extends PIXI.Container {
        constructor(windowfield, r300, r100, r50, opts = {}) {
            super();
            this.bar = new ErrorMeter(r300, r100, r50);
            this.bar.rotation = -Math.PI / 2;
            this.record = [];
            this.addChild(this.bar);
            this.rate = opts.rate > 0 ? opts.rate : 1;
            this.sum = 0;
            this.sumSq = 0;
            this.urValue = null;
            this.urNumber = null;
            if (opts.ur) {
                // small and quiet, just over the ticks: a number and its
                // unit on one baseline
                this.urNumber = hudText(UR_PX, '600');
                this.urNumber.alpha = 0.9;
                this.urLabel = hudText(UR_LABEL_PX, '700', true, 0x9a9a9a);
                this.urLabel.text = 'UR';
                this.urNumber.visible = this.urLabel.visible = false;
                this.addChild(this.urNumber, this.urLabel);
            }
            this.resize(windowfield);
        }

        resize(windowfield) {
            this.bar.x = windowfield.width / 2;
            this.bar.y = windowfield.height - 22;
            this.placeUr();
        }

        get unstableRate() {
            const n = this.record.length;
            if (n < 2) return 0;
            const mean = this.sum / n;
            return 10 * Math.sqrt(Math.max(0, this.sumSq / n - mean * mean)) / this.rate;
        }

        placeUr() {
            if (!this.urNumber) return;
            const wn = textWidth(this.urNumber), wl = textWidth(this.urLabel);
            const left = this.bar.x - (wn + UR_GAP + wl) / 2;
            this.urNumber.x = left;
            this.urNumber.y = this.bar.y - UR_ABOVE;
            this.urLabel.x = left + wn + UR_GAP;
            // the baseline sits about 0.9 of the size below the top
            this.urLabel.y = this.urNumber.y + (UR_PX - UR_LABEL_PX) * 0.9;
        }

        hit(hiterror, time) {
            this.bar.hit(hiterror, time);
            this.record.push(hiterror);
            this.sum += hiterror;
            this.sumSq += hiterror * hiterror;
            if (this.urNumber && this.record.length >= 2) {
                const v = String(Math.round(this.unstableRate));
                if (v !== this.urValue) {
                    this.urValue = v;
                    this.urNumber.text = v;
                    this.urNumber.visible = this.urLabel.visible = true;
                    this.placeUr();
                }
            }
        }

        update(time) {
            this.bar.update(time);
        }

        // nothing hit yet: a seek starts the score again
        reset() {
            this.record = [];
            this.sum = this.sumSq = 0;
            this.urValue = null;
            if (this.urNumber) this.urNumber.visible = this.urLabel.visible = false;
            for (const tick of this.bar.ticks) {
                tick.alpha = 0;
                tick.faded = true;
                tick.t0 = -23333;
            }
            this.bar.avgerror = 0;
            this.bar.avgmarker.y = 0;
        }

        destroy(options) {
            super.destroy(options);
        }
    }

    export default ErrorMeterOverlay;
