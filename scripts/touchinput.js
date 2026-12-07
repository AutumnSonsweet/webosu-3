// @ts-check
// Touch play (phones, tablets, touchscreens), as osu!droid and Pad2Tab's
// touch mode: one hand aims in the playfield, sliding or tapping the
// objects; the other taps a zone beside the playfield, which hits at the
// cursor without moving it. Two fingers there alternate the two buttons,
// for streams.
//
// - Each touch gets its role where it lands and keeps it until it lifts:
//   "aim" in the playfield (and everywhere when the zone is off), "tap" in
//   the zone. A finger sliding across the edge does not change role.
// - Once the finger aiming keeps the cursor, a new touch in the playfield
//   is a tap too, wherever it lands, unless it lands on an object that can
//   be hit now (as osu!lazer's touch input). It keeps the cursor when it
//   landed on an object, has slid some way (lockDistance) since it landed,
//   or the zone has been tapped while it is down: one hand holds or drags
//   the cursor, the other taps anywhere, and two fingers tapping the
//   objects themselves still aim each tap.
// - An aim touch puts the cursor where it lands and hits there. The newest
//   aim touch drives the cursor; when it lifts, the cursor goes back to the
//   most recent one still down (the finger still holding a slider).
// - A press takes the first free button, M1 then M2; with both held the
//   touch does not hit (osu! has two hit buttons).
// - A tap frees the buttons aim touches hold (as osu!lazer's
//   touch input does once the tap hand is in use), so the aim hand only
//   aims and the tap hand alternates both buttons. The tap presses first
//   and the aim touch lets go after, so a slider held through the switch
//   does not break. With no free button the tap takes the aim touch's.
// - In one event the aim touches are handled first: a tap landing in the
//   same event hits where the aim touch just moved the cursor.
// - Every touch releases only the button it pressed, when it lifts or is
//   cancelled. Nothing is pressed again on its own.
// - While a finger aims, it holds sliders and spinners (env.hold), as in
//   osu!droid, with or without a button: the aim hand follows a slider
//   while the tap hand keeps both buttons for the rhythm.

/** @typedef {"M1" | "M2"} Button */
/** @typedef {{ id: number, x: number, y: number }} TouchPoint */
/** @typedef {{ side: "left" | "right", edge: number }} TapZone */
/**
 * @typedef {{
 *   held(b: Button): boolean,
 *   press(b: Button, e?: unknown): void,
 *   release(b: Button): void,
 *   moveCursor(x: number, y: number, jump: boolean): void,
 *   zone(): TapZone | null,
 *   lockDistance?: () => number,
 *   onObject?: (x: number, y: number) => boolean,
 *   hold?: (on: boolean) => void,
 *   aims: boolean,
 *   hits: boolean,
 * }} TouchEnv
 * held: the button is down (by a touch, the mouse or anything else).
 * press: put it down and judge a hit at the cursor (e: the event, for its
 * time). moveCursor: in screen pixels; jump: the cursor jumped there
 * (no trail, no movement prediction across it). lockDistance: how far
 * (screen pixels) the finger aiming slides before other touches only tap;
 * onObject: a touch there would hit an object. hold: a finger aiming
 * holds sliders and spinners, or none does now. aims: touches move the
 * cursor (not under Autopilot); hits: touches press (not under Relax).
 */

/** @type {Button[]} */
export const BUTTONS = ["M1", "M2"];
/** The zone must be at least this wide (CSS pixels, about a fingertip). */
export const MIN_ZONE_WIDTH = 44;
export const TAP_ZONE_SIDES = ["left", "right", "off"];

/**
 * The tap zone: the strip beside the playfield that no hit circle reaches,
 * on `side`. Null when off, or too narrow (a phone held upright).
 * @param {string} side "left" | "right" | "off"
 * @param {number} viewWidth
 * @param {number} fieldLeft left edge of the playfield
 * @param {number} fieldWidth
 * @param {number} radius hit circle radius on screen
 * @returns {TapZone | null}
 */
export function tapZone(side, viewWidth, fieldLeft, fieldWidth, radius) {
  if (side !== "left" && side !== "right") return null;
  var reach = radius * 1.15; // a circle on the edge, and a little more
  var left = fieldLeft - reach;
  var right = viewWidth - (fieldLeft + fieldWidth + reach);
  if (side === "left") return left >= MIN_ZONE_WIDTH ? { side: "left", edge: left } : null;
  return right >= MIN_ZONE_WIDTH ? { side: "right", edge: viewWidth - right } : null;
}

/**
 * @param {TapZone | null} zone
 * @param {number} x
 */
export function inTapZone(zone, x) {
  if (!zone) return false;
  return zone.side === "left" ? x < zone.edge : x > zone.edge;
}

/**
 * @typedef {{ id: number, role: "aim" | "tap", x: number, y: number, button: Button | null,
 *   travel: number, direct: boolean, paired: boolean }} Contact
 * direct: it landed on an object; paired: the zone was tapped while it
 * was down (two hands at play)
 */

export class TouchInput {
  /** @param {TouchEnv} env */
  constructor(env) {
    this.env = env;
    /** @type {Map<number, Contact>} */
    this.contacts = new Map();
    /** aim touches, in the order they landed; the last drives the cursor */
    /** @type {number[]} */
    this.aimOrder = [];
    /** which touch pressed each button */
    /** @type {Record<Button, number | null>} */
    this.owner = { M1: null, M2: null };
    /** what env.hold was last told */
    this.holding = false;
  }

  /** Tell env.hold whether a finger aims now. */
  syncHold() {
    var on = this.env.hits && this.aimOrder.length > 0;
    if (on === this.holding) return;
    this.holding = on;
    if (this.env.hold) this.env.hold(on);
  }

  /** @param {Contact} c */
  holds(c) {
    return !!c.button && this.owner[c.button] === c.id && this.env.held(c.button);
  }

  /** @returns {Button | null} */
  freeButton() {
    for (var i = 0; i < BUTTONS.length; ++i) if (!this.env.held(BUTTONS[i])) return BUTTONS[i];
    return null;
  }

  /** @param {Contact} c @param {Button} b @param {unknown} e */
  take(c, b, e) {
    this.owner[b] = c.id;
    c.button = b;
    this.env.press(b, e);
  }

  /** @param {Contact} c */
  letGo(c) {
    var b = c.button;
    if (!b) return;
    if (this.holds(c)) this.env.release(b);
    if (this.owner[b] === c.id) this.owner[b] = null;
    c.button = null;
  }

  /** @returns {Contact | undefined} */
  driver() {
    return this.contacts.get(this.aimOrder[this.aimOrder.length - 1]);
  }

  /**
   * A touch landing in the playfield only taps: the finger aiming keeps
   * the cursor (it landed on an object, or has slid some way), and the
   * touch is not on an object.
   * @param {boolean} onObject
   */
  tapsOnly(onObject) {
    var d = this.driver();
    if (!d || onObject) return false;
    if (d.direct || d.paired) return true;
    var env = this.env;
    return !!env.lockDistance && d.travel >= env.lockDistance();
  }

  /**
   * Touches landing (touchstart's changedTouches). Returns how many were
   * taken (the caller keeps the browser from scrolling for those).
   * @param {TouchPoint[]} points
   * @param {unknown} [e]
   */
  start(points, e) {
    var env = this.env;
    var zone = env.zone();
    /** @type {Contact[]} */
    var aims = [];
    /** @type {Contact[]} */
    var taps = [];
    for (var i = 0; i < points.length; ++i) {
      var p = points[i];
      if (this.contacts.has(p.id)) continue;
      // Autopilot aims: every touch only hits, at the cursor
      var inZone = !env.aims || inTapZone(zone, p.x);
      var onObject = !inZone && !!(env.onObject && env.onObject(p.x, p.y));
      var tap = inZone || this.tapsOnly(onObject);
      /** @type {Contact} */
      var c = { id: p.id, role: tap ? "tap" : "aim", x: p.x, y: p.y, button: null, travel: 0,
        direct: !tap && onObject, paired: false };
      this.contacts.set(p.id, c);
      (tap ? taps : aims).push(c);
      // the zone tapped: the fingers aiming keep the cursor from now on
      if (inZone && env.aims) this.pairAims();
    }
    for (var a = 0; a < aims.length; ++a) {
      var aim = aims[a];
      this.aimOrder.push(aim.id);
      env.moveCursor(aim.x, aim.y, true);
      if (!env.hits) continue;
      var b = this.freeButton();
      if (b) this.take(aim, b, e);
    }
    for (var t = 0; t < taps.length; ++t) {
      if (!env.hits) break;
      this.tapLanded(taps[t], e);
    }
    this.syncHold();
    return aims.length + taps.length;
  }

  /** The fingers aiming now keep the cursor until they lift. */
  pairAims() {
    for (var i = 0; i < this.aimOrder.length; ++i) {
      var a = this.contacts.get(this.aimOrder[i]);
      if (a) a.paired = true;
    }
  }

  /** @param {Contact} c @param {unknown} e */
  tapLanded(c, e) {
    var holding = [];
    for (var i = 0; i < this.aimOrder.length; ++i) {
      var aim = this.contacts.get(this.aimOrder[i]);
      if (aim && this.holds(aim)) holding.push(aim);
    }
    var b = this.freeButton();
    if (b) {
      this.take(c, b, e);
    } else if (holding.length) {
      // no free button: take the newest aim touch's
      var from = /** @type {Contact} */ (holding.pop());
      b = /** @type {Button} */ (from.button);
      this.letGo(from);
      this.take(c, b, e);
    }
    // the aim hand gives its buttons back, after the tap pressed
    for (var j = 0; j < holding.length; ++j) this.letGo(holding[j]);
  }

  /**
   * Touches moving (touchmove's changedTouches).
   * @param {TouchPoint[]} points
   */
  move(points) {
    if (!this.env.aims) return 0;
    var d = this.driver();
    var used = 0;
    for (var i = 0; i < points.length; ++i) {
      var c = this.contacts.get(points[i].id);
      if (!c) continue;
      if (c.role !== "aim") {
        // a tap finger only moves its mark (the feedback under it)
        c.x = points[i].x;
        c.y = points[i].y;
        continue;
      }
      used++;
      c.travel += Math.hypot(points[i].x - c.x, points[i].y - c.y);
      c.x = points[i].x;
      c.y = points[i].y;
      if (c === d) this.env.moveCursor(c.x, c.y, false);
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
      var wasDriver = this.driver() === c;
      this.letGo(c);
      this.contacts.delete(c.id);
      if (c.role !== "aim") continue;
      this.aimOrder.splice(this.aimOrder.indexOf(c.id), 1);
      var d = this.driver();
      // back to the finger still down, as where it is now
      if (wasDriver && d && this.env.aims) this.env.moveCursor(d.x, d.y, true);
    }
    this.syncHold();
    return used;
  }

  /** Forget every touch (the map ended or restarted). */
  reset() {
    var self = this;
    this.contacts.forEach(function (c) { self.letGo(c); });
    this.contacts.clear();
    this.aimOrder = [];
    this.owner = { M1: null, M2: null };
    this.syncHold();
  }
}
