// The pp library behind one small interface: star rating and difficulty
// attributes of a map, and the pp of a score against them. The library is
// osu-pp-standard (lib/osu-pp-standard.js, the July 2026 osu!standard
// algorithm); a newer algorithm means a newer copy of it, and the numbers
// in tests/pp.test.js tell when the results move.
//
// The map is the .osu file itself, decoded by osu-parsers, so the objects
// are the ones osu! itself rates, not WebOsu's. The play's settings go in
// as numbers rather than mods: the circle size, approach rate, overall
// difficulty and HP the play runs at (Easy, Hard Rock and the Mods
// screen's values already applied, scripts/mods.js resolveDifficulty) and
// the speed, which may be any value between 0.5x and 2x. The mods named
// are the ones that change more than those numbers: Hidden, Relax and
// Autopilot, which the formulas look at; Hard Rock, whose flip changes how
// stacked notes sit (it doesn't change the numbers again here); and
// Classic, since WebOsu judges sliders as osu!stable does (a slider's head
// doesn't count for accuracy).
//
// Attributes leave here as plain objects (the worker posts them).
import { BeatmapDecoder } from '../lib/osu-parsers.js';
import { HitResult } from '../lib/osu-classes.js';
import { StandardRuleset, StandardScoreInfo, StandardDifficultyAttributes } from '../lib/osu-pp-standard.js';
import { arOfApproachMs, odOfGreatMs } from '../mods.js';

export const ENGINE = 'osu-pp-standard 2026.706.0';

const ruleset = new StandardRuleset();

/**
 * What the calculation needs, all plain data.
 * text: the .osu file; difficulty: resolveDifficulty()'s result (times in
 * map time); rate: the playback rate; flags: { hidden, hardrock, relax,
 * autopilot }.
 */
export function ppInput(text, difficulty, rate, flags = {}) {
    return {
        text,
        cs: difficulty.cs,
        // the times in map time say what the beatmap would have to be set to
        ar: arOfApproachMs(difficulty.approachTime),
        od: odOfGreatMs(difficulty.windows.great),
        hp: difficulty.hp,
        rate: rate > 0 ? rate : 1,
        mods: (flags.hidden ? 'HD' : '') + (flags.hardrock ? 'HR' : '')
            + (flags.relax ? 'RX' : flags.autopilot ? 'AP' : '') + 'CL',
    };
}

/** Same input, same numbers: what the results may be kept by. */
export function inputKey(input) {
    return [input.cs, input.ar, input.od, input.hp, input.rate, input.mods, input.text.length, input.text].join('|');
}

/** The difficulty calculator of a map at a play's settings. */
export function prepare(input) {
    const parsed = new BeatmapDecoder().decodeFromString(input.text, {
        parseStoryboard: false, parseColours: false, parseEditor: false,
    });
    const d = parsed.difficulty;
    d.circleSize = input.cs;
    d.approachRate = input.ar;
    d.overallDifficulty = input.od;
    d.drainRate = input.hp;
    const mods = ruleset.createModCombination(input.mods);
    // the values above are final: Hard Rock only flips the notes
    for (const m of mods.all) if (m.acronym === 'HR') m.applyToDifficulty = () => {};
    const beatmap = ruleset.applyToBeatmapWithMods(parsed, mods);
    return ruleset.createDifficultyCalculator(beatmap);
}

function plain(attributes) {
    const out = {};
    for (const k of Object.keys(attributes)) if (k !== 'mods') out[k] = attributes[k];
    return out;
}

/** The whole map's attributes. */
export function fullAttributes(calc, input) {
    return plain(calc.calculate(input.rate));
}

/**
 * The attributes of the map up to each object, in order, from the second
 * object on (as lazer's): { time (map ms, the object's end), attr }.
 */
export function* timedAttributes(calc, input) {
    for (const t of calc.calculateTimed(input.rate)) yield { time: t.time, attr: plain(t.attributes) };
}

const modsCache = new Map();
function modsOf(acronyms) {
    let m = modsCache.get(acronyms);
    if (!m) modsCache.set(acronyms, m = ruleset.createModCombination(acronyms));
    return m;
}

/**
 * pp of a score: attr from above, counts { great, ok, meh, miss }, the
 * score's best combo, and the mods of the input.
 */
export function performance(attr, counts, maxCombo, acronyms) {
    const mods = modsOf(acronyms);
    const attributes = Object.assign(new StandardDifficultyAttributes(mods, attr.starRating), attr);
    attributes.mods = mods;
    const score = new StandardScoreInfo({ mods, maxCombo });
    score.statistics.set(HitResult.Great, counts.great);
    score.statistics.set(HitResult.Ok, counts.ok);
    score.statistics.set(HitResult.Meh, counts.meh);
    score.statistics.set(HitResult.Miss, counts.miss);
    return ruleset.createPerformanceCalculator(attributes, score).calculateAttributes().totalPerformance;
}

/** pp of a perfect play. */
export function perfectPerformance(attr, acronyms) {
    const n = attr.hitCircleCount + attr.sliderCount + attr.spinnerCount;
    return performance(attr, { great: n, ok: 0, meh: 0, miss: 0 }, attr.maxCombo, acronyms);
}
