// @ts-check
// A spinner's spins per minute, as osu!lazer's SpinnerSpmCalculator (MIT,
// osu.Game.Rulesets.Osu/Skinning/Default/SpinnerSpmCalculator.cs): the
// turn over the last 595 ms (not 600, against frame rounding), from the
// newest record older than that. playback.js feeds it the total turn times
// the play's rate against the map's clock, so it counts real minutes, as
// lazer's rate-adjusted rotation does.

const SPM_COUNT_DURATION = 595;

export class SpmCalculator {
    constructor() {
        /** @type {{rotation: number, time: number}[]} */
        this.records = [];
        this.head = 0; // records before it are gone
        this.result = 0;
    }

    reset() {
        this.records.length = 0;
        this.head = 0;
        this.result = 0;
    }

    /**
     * @param {number} rotation  the total turn so far, in radians
     * @param {number} time  ms
     * @returns {number} the spins per minute now
     */
    set(rotation, time) {
        const r = this.records;
        if (r.length > this.head) {
            const last = r[r.length - 1];
            // back in time: start afresh
            if (time < last.time) {
                r.length = 0;
                this.head = 0;
            } else if (Math.abs(time - last.time) < 1e-7) {
                // never from two records at one time (0 / 0)
                return this.result;
            }
        }
        if (r.length > this.head) {
            let record = r[this.head];
            while (r.length > this.head && time - r[this.head].time > SPM_COUNT_DURATION) record = r[this.head++];
            this.result = (rotation - record.rotation) / (time - record.time) * 1000 * 60 / (2 * Math.PI);
        }
        r.push({ rotation, time });
        if (this.head > 64) {
            r.splice(0, this.head);
            this.head = 0;
        }
        return this.result;
    }
}
