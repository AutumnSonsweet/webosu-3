// @ts-check
// The hit buttons of a play, in one place: the keys K1 and K2, the mouse
// buttons M1 and M2 (touches press those too), and what holds each. A
// button is down while anything holds it and goes up when the last holder
// lets go, so the mouse letting go of M1 does not let go of a finger that
// holds it too. Autoplay and Relax press through "auto" alone.
//
// The game reads game.K1down, K2down, M1down, M2down (the key counter) and
// game.down (any of them, or auto, or a finger aiming: sliders, spinners,
// the cursor's pulse); they are written here only, whenever something
// changes. A finger aiming on a touch screen holds sliders and spinners
// without a button, as in osu!droid, once it has given its button to the
// tapping hand (touchinput.js).

/** @typedef {"K1" | "K2" | "M1" | "M2"} Button */
/**
 * @typedef {{
 *   K1down?: boolean, K2down?: boolean, M1down?: boolean, M2down?: boolean,
 *   down?: boolean,
 * }} ButtonFlags
 */

/** What holds a button (bits: a button may have several holders). */
export const KEY = 1;
export const MOUSE = 2;
export const TOUCH = 4;

/** @type {Button[]} */
export const BUTTONS = ["K1", "K2", "M1", "M2"];

export class HitButtons {
  /** @param {ButtonFlags} game where the flags are kept */
  constructor(game) {
    this.game = game;
    /** @type {Record<Button, number>} the holders of each button */
    this.holders = { K1: 0, K2: 0, M1: 0, M2: 0 };
    /** Autoplay or Relax holding */
    this.auto = false;
    /** a finger aiming on a touch screen */
    this.touchHold = false;
    this.sync();
  }

  /**
   * holder starts holding button.
   * @param {Button} button
   * @param {number} holder KEY, MOUSE or TOUCH
   * @returns {boolean} whether the button went down now (a new press: a
   *   button something else holds already does not hit again)
   */
  press(button, holder) {
    const was = this.holders[button];
    this.holders[button] = was | holder;
    if (was) return false;
    this.sync();
    return true;
  }

  /**
   * holder lets go of button.
   * @param {Button} button
   * @param {number} holder
   * @returns {boolean} whether the button went up (no holder left)
   */
  release(button, holder) {
    const was = this.holders[button];
    if (!(was & holder)) return false;
    this.holders[button] = was & ~holder;
    if (this.holders[button]) return false;
    this.sync();
    return true;
  }

  /** @param {Button} button @returns {boolean} held by anything */
  held(button) {
    return this.holders[button] !== 0;
  }

  /** @param {Button} button @param {number} holder @returns {boolean} */
  heldBy(button, holder) {
    return (this.holders[button] & holder) !== 0;
  }

  /** @param {boolean} on Autoplay or Relax holding, or not */
  setAuto(on) {
    if (this.auto === on) return;
    this.auto = on;
    this.sync();
  }

  /** @param {boolean} on a finger aiming holds sliders and spinners, or not */
  setTouchHold(on) {
    if (this.touchHold === on) return;
    this.touchHold = on;
    this.sync();
  }

  /** Everything lets go (pause, resume): nothing held keeps hitting. */
  releaseAll() {
    for (const b of BUTTONS) this.holders[b] = 0;
    this.auto = false;
    this.touchHold = false;
    this.sync();
  }

  /** The flags the game reads, from the holders. */
  sync() {
    const g = this.game, h = this.holders;
    g.K1down = h.K1 !== 0;
    g.K2down = h.K2 !== 0;
    g.M1down = h.M1 !== 0;
    g.M2down = h.M2 !== 0;
    g.down = this.auto || this.touchHold || g.K1down || g.K2down || g.M1down || g.M2down;
  }
}
