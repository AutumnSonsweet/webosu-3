// The difficulty of a map, worked out off the main thread (scripts/pp/source.js
// starts it): the attributes up to each object take a while on a long map
// (seconds on a phone), and the game must not stall for them.
//
// in:  ppInput() (engine.js) and { timed }: false for the whole map only
// out: { full }, then { timed: [...] } every 50 ms or so, then { done };
//      { error } if the map cannot be read
import { prepare, fullAttributes, timedAttributes } from './engine.js';

self.onmessage = (e) => {
    const input = e.data;
    try {
        const calc = prepare(input);
        self.postMessage({ full: fullAttributes(calc, input) });
        if (input.timed !== false) {
            let batch = [];
            let last = performance.now();
            for (const t of timedAttributes(calc, input)) {
                batch.push(t);
                const now = performance.now();
                if (now - last >= 50) {
                    self.postMessage({ timed: batch });
                    batch = [];
                    last = now;
                }
            }
            if (batch.length) self.postMessage({ timed: batch });
        }
        self.postMessage({ done: true });
    } catch (err) {
        self.postMessage({ error: String((err && err.message) || err) });
    }
};
