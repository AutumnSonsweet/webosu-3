// @ts-check
// When a hit key's release goes missing, the game would think the key is
// held until its next press: the key counter stays lit and sliders keep
// following. One browser lost every release of X before the page's first
// listener while Z's came through. A key that is really held auto-repeats,
// though: after the system's repeat delay, then at its repeat rate, and only
// the last key pressed (pressing another key stops it). So, for a key that
// has lost a release this visit, and whose auto-repeats have been seen
// arriving (they show how this system repeats, and that repeats get
// through), a key that is the last one pressed and stops repeating has been
// let go.
//
// Elsewhere nothing changes: a key whose releases come is never let go here,
// and neither is one that never auto-repeated (auto-repeat turned off).
// A key that is not the last one pressed stays held until its release or
// its next press, as before.
//
// Times: event time stamps and performance.now() (one clock), in ms.

/** how much later than the shortest delay seen the first repeat may come */
const DELAY_SLACK = 200;
/** how much later than twice the shortest gap seen the next repeat may come */
const GAP_SLACK = 150;

export class ReleaseGuess {
  constructor() {
    /** @type {Set<string>} keys (KeyboardEvent.code) whose release went missing */
    this.lost = new Set();
    /** @type {Set<string>} keys seen auto-repeating */
    this.repeating = new Set();
    /** the shortest wait seen from a press to its first auto-repeat (0: none yet) */
    this.delay = 0;
    /** the shortest gap seen between two auto-repeats (0: none yet) */
    this.gap = 0;
    /** @type {{ code: string, at: number, repeatAt: number } | null} the last key pressed, until its release */
    this.last = null;
  }

  /**
   * Any key down: another key's press stops the last one repeating.
   * @param {string} code
   * @param {boolean} repeat
   * @param {number} at the event's time stamp
   */
  down(code, repeat, at) {
    const last = this.last;
    if (!repeat) {
      this.last = code ? { code, at, repeatAt: 0 } : null;
      return;
    }
    if (!last || last.code !== code) return;
    const wait = at - (last.repeatAt || last.at);
    if (wait > 0) {
      if (last.repeatAt) { if (!this.gap || wait < this.gap) this.gap = wait; }
      else if (!this.delay || wait < this.delay) this.delay = wait;
    }
    last.repeatAt = at;
    this.repeating.add(code);
  }

  /** @param {string} code a key up */
  up(code) {
    if (this.last && this.last.code === code) this.last = null;
  }

  /** @param {string} code a key whose release went missing */
  markLost(code) {
    if (code) this.lost.add(code);
  }

  /**
   * The key that has been let go by now ("" for none); it is told once.
   * @param {number} now performance.now()
   */
  due(now) {
    const last = this.last;
    if (!last || !this.delay || !this.gap) return "";
    if (!this.lost.has(last.code) || !this.repeating.has(last.code)) return "";
    const quiet = last.repeatAt ? now - last.repeatAt > 2 * this.gap + GAP_SLACK
      : now - last.at > this.delay + DELAY_SLACK;
    if (!quiet) return "";
    this.last = null;
    return last.code;
  }
}
