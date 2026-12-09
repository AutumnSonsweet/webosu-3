// A map's difficulty attributes as they become known (engine.js does the
// maths). They are worked out in a worker (worker.js) while the play goes
// on: the whole map's first, in well under a second, then the map up to
// each object, which runs far ahead of the player. Without workers (or
// when one fails) they are worked out here instead: the whole map at
// once, the rest a little per frame (pump), as the counters ask for them.
//
// The last map's results are kept, so a retry needs no new work.
import { prepare, fullAttributes, timedAttributes, inputKey } from './engine.js';

let kept = null; // { key, full, timed, complete: whether timed has every object }

export class PpSource {
    /**
     * input: ppInput() (engine.js); timed: whether the attributes up to
     * each object are wanted (a live counter shows them), or only the
     * whole map's.
     */
    constructor(input, timed = true) {
        this.input = input;
        this.wantTimed = timed;
        this.full = null;
        /** @type {{ time: number, attr: object }[]} */
        this.timed = [];
        this.done = false;
        this.error = null;
        /** counts up whenever new attributes arrive */
        this.version = 0;
        this.worker = null;
        this.gen = null;
        this.calc = null;
        this.key = inputKey(input);
        if (kept && kept.key === this.key && (kept.complete || !timed)) {
            this.full = kept.full;
            if (timed) this.timed = kept.timed;
            this.done = true;
            this.version = 1;
            return;
        }
        if (!this.startWorker()) this.startHere();
    }

    startWorker() {
        if (typeof Worker === 'undefined') return false;
        try {
            const w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
            w.onmessage = (e) => this.receive(e.data);
            w.onerror = (e) => {
                if (e && e.preventDefault) e.preventDefault();
                console.warn('pp worker failed, working here instead:', e && e.message);
                this.stopWorker();
                if (!this.done) this.startHere();
            };
            w.postMessage(Object.assign({}, this.input, { timed: this.wantTimed }));
            this.worker = w;
            return true;
        } catch (e) {
            console.debug('no pp worker:', e);
            return false;
        }
    }

    stopWorker() {
        if (this.worker) {
            try { this.worker.terminate(); } catch (e) { /* gone already */ }
            this.worker = null;
        }
    }

    receive(m) {
        if (m.error) {
            this.error = m.error;
            console.warn('pp unavailable:', m.error);
            this.stopWorker();
            return;
        }
        if (m.full) this.full = m.full;
        if (m.timed) for (const t of m.timed) this.timed.push(t);
        if (m.done) {
            this.done = true;
            this.stopWorker();
            this.keep();
        }
        this.version++;
    }

    startHere() {
        try {
            this.calc = prepare(this.input);
            this.full = fullAttributes(this.calc, this.input);
            this.gen = this.wantTimed ? timedAttributes(this.calc, this.input) : null;
            if (!this.gen) {
                this.done = true;
                this.keep();
            }
            this.version++;
        } catch (e) {
            this.error = String((e && e.message) || e);
            console.warn('pp unavailable:', e);
        }
    }

    keep() {
        if (kept && kept.key === this.key && kept.complete && !this.wantTimed) return;
        kept = { key: this.key, full: this.full, timed: this.timed, complete: this.done && this.wantTimed };
    }

    /** Without a worker: work on the attributes for up to budgetMs. */
    pump(budgetMs = 2) {
        if (!this.gen) return;
        const end = (typeof performance !== 'undefined' ? performance.now() : Date.now()) + budgetMs;
        let added = false;
        for (;;) {
            const r = this.gen.next();
            if (r.done) {
                this.gen = null;
                this.done = true;
                this.keep();
                break;
            }
            this.timed.push(r.value);
            added = true;
            if ((typeof performance !== 'undefined' ? performance.now() : Date.now()) >= end) break;
        }
        if (added || this.done) this.version++;
    }

    /** Work everything out now (tests, and a play that ends first). */
    finish() {
        while (this.gen) this.pump(1000);
    }

    /**
     * The attributes of the map up to the object ending at time (map ms),
     * or null while they aren't known yet. Before the second object it is
     * the first two objects' (as lazer's counter).
     */
    attributesAt(time) {
        const t = this.timed;
        if (!t.length) return null;
        // the last one ending at or before time (1 ms for rounding)
        let lo = 0, hi = t.length - 1;
        if (t[0].time > time + 1) return t[0].attr;
        if (t[hi].time <= time + 1) {
            // past what is known: only right if nothing is left to know
            return this.done ? t[hi].attr : (t[hi].time >= time - 1 ? t[hi].attr : null);
        }
        while (hi - lo > 1) {
            const mid = (lo + hi) >> 1;
            if (t[mid].time <= time + 1) lo = mid;
            else hi = mid;
        }
        return t[lo].attr;
    }

    destroy() {
        this.stopWorker();
        this.gen = null;
    }
}
