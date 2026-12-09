// Text for the HUD's counters (stats.js, ppcounter.js, keybars.js, the
// unstable rate in hiterrormeter.js): a bitmap font Pixi makes from one
// style as glyphs are needed, so changing a number costs no texture
// upload. Glyphs are made white at FONT_SIZE and drawn scaled and tinted.
import * as PIXI from '../lib/pixi.mjs';

export const FONT_SIZE = 48;

function family() {
    let f = 'Exo 2'; // the site's font, when the page has it
    try {
        if (typeof document !== 'undefined' && document.fonts && document.fonts.check && !document.fonts.check('16px "Exo 2"')) f = 'Arial';
    } catch (e) { f = 'Arial'; }
    return f;
}

/**
 * The style: weight '600' or '700', with or without a soft shadow,
 * upright or italic. The page has Exo 2 in two faces, Regular and
 * SemiBold Italic: an upright 600 or 700 is Regular made bold by the
 * browser, an italic 600 is the real face (the grades of the results and
 * the history are in it).
 */
export function textStyle(weight = '600', shadow = true, italic = false) {
    const style = {
        fontFamily: [family(), 'Arial', 'sans-serif'],
        fontSize: FONT_SIZE,
        fontWeight: weight,
        fill: 0xffffff,
    };
    if (italic) style.fontStyle = 'italic';
    if (shadow) style.dropShadow = { color: 0x000000, alpha: 0.85, blur: 3, distance: 2, angle: Math.PI / 2 };
    return style;
}

/** A text of the HUD, px tall on screen (set again with sizeText). */
export function hudText(px, weight = '600', shadow = true, tint = 0xffffff, italic = false) {
    const t = new PIXI.BitmapText({ text: '', style: textStyle(weight, shadow, italic) });
    t.scale.set(px / FONT_SIZE);
    t.tint = tint;
    return t;
}

export function sizeText(t, px) {
    t.scale.set(px / FONT_SIZE);
}

/** Its width on screen; a guess where the font can't be measured (tests). */
export function textWidth(t) {
    try {
        const w = t.width;
        if (Number.isFinite(w)) return w;
    } catch (e) { /* no canvas */ }
    return String(t.text).length * FONT_SIZE * 0.56 * Math.abs(t.scale.x);
}
