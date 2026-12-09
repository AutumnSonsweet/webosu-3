// @ts-check
// When a hit key's release goes missing, the game would think the key is
// held until its next press: the key counter stays lit and sliders keep
// following. In one browser something (an extension, on every site) took
// every release of X, while Z's came through, and its presses and
// auto-repeats still came. A key that is really held auto-repeats, though:
// after the system's repeat delay, then at its repeat rate, and only the
// last key pressed (pressing another key stops it). So, for a key that has
// lost a release this visit:
// - pressed last and not auto-repeating by the repeat delay: a tap, let go;
// - auto-repeating and then quiet: let go;
// - another key pressed before it auto-repeated: most likely a tap too
//   (keys alternating in a stream), let go at that press;
// - another key pressed while it auto-repeated: it was held, and stays held
//   until its release or its next press (a slider held under a tap).
//
// The delay and the rate are learned from any key's auto-repeats; until
// then the longest delay and the slowest rate Windows offers stand in, so a
// key held for real is not let go early.
//
// A key whose releases come is never let go here.
//
// Times: event time stamps and performance.now() (one clock), in ms.

/** how much later than the shortest delay seen the first repeat may come */
const DELAY_SLACK = 200;
/** how much later than twice the shortest gap seen the next repeat may come */
const GAP_SLACK = 150;
/** before any auto-repeat is seen: the longest repeat delay Windows offers */
const DEFAULT_DELAY = 1000;
/** before two auto-repeats are seen: the slowest repeat rate Windows offers (about 2.5 a second) */
const DEFAULT_GAP = 400;

export class ReleaseGuess {
  constructor() {
    /** @type {Set<string>} keys (KeyboardEvent.code) whose release went missing */
    this.lost = new Set();
    /** the shortest wait seen from a press to its first auto-repeat (0: none yet) */
    this.delay = 0;
    /** the shortest gap seen between two auto-repeats (0: none yet) */
    this.gap = 0;
    /** @type {{ code: string, at: number, repeatAt: number } | null} the last key pressed, until its release */
    this.last = null;
    /** @type {string[]} lost keys let go by another key's press, not told yet */
    this.gone = [];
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
      if (code) this.gone = this.gone.filter((c) => c !== code);
      if (last && last.code !== code && this.lost.has(last.code) && (!last.repeatAt || this.quiet(last, at))) {
        this.gone.push(last.code);
      }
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
  }

  /** @param {string} code a key up */
  up(code) {
    if (this.last && this.last.code === code) this.last = null;
    if (code) this.gone = this.gone.filter((c) => c !== code);
  }

  /** @param {string} code a key whose release went missing */
  markLost(code) {
    if (code) this.lost.add(code);
  }

  /**
   * Whether the last key would have auto-repeated by now if still held.
   * @param {{ at: number, repeatAt: number }} last
   * @param {number} now
   */
  quiet(last, now) {
    return last.repeatAt ? now - last.repeatAt > 2 * (this.gap || DEFAULT_GAP) + GAP_SLACK
      : now - last.at > (this.delay || DEFAULT_DELAY) + DELAY_SLACK;
  }

  /**
   * A key that has been let go by now ("" for none); each is told once, so
   * ask until "".
   * @param {number} now performance.now()
   */
  due(now) {
    const gone = this.gone.shift();
    if (gone) return gone;
    const last = this.last;
    if (!last || !this.lost.has(last.code) || !this.quiet(last, now)) return "";
    this.last = null;
    return last.code;
  }
}
