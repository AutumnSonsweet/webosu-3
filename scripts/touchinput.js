// @ts-check
// Touch play (phones, tablets, touchscreens), as osu!droid: every finger is
// a cursor of its own. No finger is the aiming one or the tapping one, and
// no finger takes the cursor from another.
//
// - A finger landing presses. It hits the earliest object that can be hit
//   now, under it or under any other finger down at the time (osu!droid's
//   GameObject.isPressOnObject): one hand rests on or slides along the
//   objects while the other taps anywhere (beside the playfield is out of
//   the way), or two fingers tap the objects themselves; either hand, in
//   any order. env.press gets the places to judge, the finger's own first.
// - While any finger is down, sliders and spinners are held (env.hold). A
//   slider is followed while a finger is in its follow circle, and a
//   spinner turns with the finger turning most (playback.js reads the
//   fingers through game.touchPoints, playerActions.js).
// - Every finger draws a cursor and a trail of its own (touchmarks.js);
//   the game's single cursor is not drawn. Its place (game.mouseX/Y)
//   stays with one finger until it lifts, then goes to the newest finger
//   still down (osu!droid's main cursor), for what follows one cursor:
//   Flashlight, Relax. It decides nothing about hits, sliders or
//   spinners.
// - Each press takes a button, for the key counter: the first free, M1
//   then M2; with both held by fingers, the one held longest. Every press
//   hits.
// - Every touch releases only the button it pressed, when it lifts or is
//   cancelled. Nothing is pressed again on its own.
// - A touch whose end never came (the system took the fingers for a
//   gesture, an element under it went away) must not stay down: a touch
//   landing with its id (browsers reuse them) ends it first, and the
//   caller ends any no longer on the screen (lost).

/** @typedef {"M1" | "M2"} Button */
/** @typedef {{ id: number, x: number, y: number }} TouchPoint */
/**
 * @typedef {{
 *   held(b: Button): boolean,
 *   press(b: Button | null, e: unknown, at: TouchPoint[]): void,
 *   release(b: Button): void,
 *   moveCursor(x: number, y: number, jump: boolean): void,
 *   hold?: (on: boolean) => void,
 *   aims: boolean,
 *   hits: boolean,
 * }} TouchEnv
 * held: the button is down (by a touch, the mouse or anything else).
 * press: put it down (null: none free) and judge a hit; at: the places
 * to judge it at, the pressing finger's first, then every other finger
 * down; e: the event, for its time. moveCursor: in screen pixels; jump:
 * the cursor jumped there (no trail, no movement prediction across it).
 * hold: a finger is down, holding sliders and spinners, or none is now.
 * aims: fingers move the cursor (not under Autopilot); hits: fingers
 * press (not under Relax).
 */

/** @type {Button[]} */
export const BUTTONS = ["M1", "M2"];

/**
 * @typedef {{ id: number, x: number, y: number, button: Button | null, order: number }} Contact
 * order: when it landed (higher is newer)
 */

export class TouchInput {
  /** @param {TouchEnv} env */
  constructor(env) {
    this.env = env;
    /** @type {Map<number, Contact>} by touch id, in the order they landed */
    this.contacts = new Map();
    /** the finger the cursor is with */
    /** @type {number | null} */
    this.mainId = null;
    /** which touch pressed each button */
    /** @type {Record<Button, number | null>} */
    this.owner = { M1: null, M2: null };
    /** what env.hold was last told */
    this.holding = false;
    this.landed = 0;
  }

  /**
   * Tell env.hold whether a finger is down: each time, as a pause lets go
   * of everything while fingers may stay down.
   */
  syncHold() {
    var on = this.env.hits && this.contacts.size > 0;
    this.holding = on;
    if (this.env.hold) this.env.hold(on);
  }

  /** @param {Contact} c */
  holds(c) {
    return !!c.button && this.owner[c.button] === c.id && this.env.held(c.button);
  }

  /**
   * The button for a press: the first free; else the one a finger has
   * held longest, let go first.
   * @returns {Button | null}
   */
  buttonFor() {
    for (var i = 0; i < BUTTONS.length; ++i) if (!this.env.held(BUTTONS[i])) return BUTTONS[i];
    /** @type {Contact | null} */
    var oldest = null;
    for (var c of this.contacts.values()) {
      if (this.holds(c) && (!oldest || c.order < oldest.order)) oldest = c;
    }
    if (!oldest) return null; // the keys or the mouse hold both
    var b = oldest.button;
    this.letGo(oldest);
    return b;
  }

  /** @param {Contact} c */
  letGo(c) {
    var b = c.button;
    if (!b) return;
    if (this.holds(c)) this.env.release(b);
    if (this.owner[b] === c.id) this.owner[b] = null;
    c.button = null;
  }

  /** The finger the cursor is with. @returns {Contact | undefined} */
  driver() {
    return this.mainId === null ? undefined : this.contacts.get(this.mainId);
  }

  /**
   * Where a press by c is judged: c, then the cursor's finger, then the
   * others, newest first.
   * @param {Contact} c
   * @returns {TouchPoint[]}
   */
  placesFor(c) {
    /** @type {TouchPoint[]} */
    var out = [{ id: c.id, x: c.x, y: c.y }];
    var d = this.driver();
    if (d && d !== c) out.push({ id: d.id, x: d.x, y: d.y });
    var rest = [];
    for (var o of this.contacts.values()) if (o !== c && o !== d) rest.push(o);
    for (var i = rest.length - 1; i >= 0; --i) out.push({ id: rest[i].id, x: rest[i].x, y: rest[i].y });
    return out;
  }

  /**
   * Touches landing (touchstart's changedTouches). Returns how many were
   * taken (the caller keeps the browser from scrolling for those).
   * @param {TouchPoint[]} points
   * @param {unknown} [e]
   */
  start(points, e) {
    var env = this.env;
    /** @type {Contact[]} */
    var fresh = [];
    for (var i = 0; i < points.length; ++i) {
      var p = points[i];
      // the same id down again: its end was lost
      if (this.contacts.has(p.id)) this.end([p]);
      /** @type {Contact} */
      var c = { id: p.id, x: p.x, y: p.y, button: null, order: ++this.landed };
      this.contacts.set(p.id, c);
      fresh.push(c);
    }
    if (!fresh.length) return 0;
    // no finger has the cursor: the newest takes it
    if (!this.driver()) {
      var n = fresh[fresh.length - 1];
      this.mainId = n.id;
      if (env.aims) env.moveCursor(n.x, n.y, true);
    }
    // every finger of the event is down before any press is judged: one
    // landing on an object with another tapping elsewhere hits it
    if (env.hits) {
      for (var f = 0; f < fresh.length; ++f) {
        var t = fresh[f];
        var b = this.buttonFor();
        if (b) {
          this.owner[b] = t.id;
          t.button = b;
        }
        env.press(b, e, this.placesFor(t));
      }
    }
    this.syncHold();
    return fresh.length;
  }

  /**
   * Touches moving (touchmove's changedTouches).
   * @param {TouchPoint[]} points
   */
  move(points) {
    var used = 0;
    for (var i = 0; i < points.length; ++i) {
      var c = this.contacts.get(points[i].id);
      if (!c) continue;
      used++;
      c.x = points[i].x;
      c.y = points[i].y;
      if (c.id === this.mainId && this.env.aims) this.env.moveCursor(c.x, c.y, false);
    }
    return used;
  }

  /**
   * Touches lifting or cancelled (touchend / touchcancel).
   * @param {TouchPoint[]} points
   */
  end(points) {
    var used = 0;
    for (var i = 0; i < points.length; ++i) {
      var c = this.contacts.get(points[i].id);
      if (!c) continue;
      used++;
      // gone first: a release that throws must not leave it down
      this.contacts.delete(c.id);
      this.letGo(c);
      if (c.id !== this.mainId) continue;
      // the cursor goes to the newest finger still down, where it is now
      this.mainId = null;
      /** @type {Contact | null} */
      var next = null;
      for (var o of this.contacts.values()) if (!next || o.order > next.order) next = o;
      if (next) {
        this.mainId = next.id;
        if (this.env.aims) this.env.moveCursor(next.x, next.y, true);
      }
    }
    this.syncHold();
    return used;
  }

  /**
   * The touches whose end never came: those down here but not among the
   * touches on the screen now (an event's touches). Ends them; returns
   * their ids.
   * @param {Iterable<number>} onScreen
   * @returns {number[]}
   */
  lost(onScreen) {
    /** @type {Set<number>} */
    var on = new Set(onScreen);
    /** @type {TouchPoint[]} */
    var gone = [];
    for (var c of this.contacts.values()) if (!on.has(c.id)) gone.push({ id: c.id, x: c.x, y: c.y });
    if (gone.length) this.end(gone);
    return gone.map(function (p) { return p.id; });
  }

  /** Forget every touch (the map ended or restarted). */
  reset() {
    var self = this;
    this.contacts.forEach(function (c) { self.letGo(c); });
    this.contacts.clear();
    this.mainId = null;
    this.owner = { M1: null, M2: null };
    this.syncHold();
  }
}
