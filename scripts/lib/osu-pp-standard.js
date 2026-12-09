// osu-pp-standard 2026.706.0 (https://github.com/dotremilie/osu-pp-standard):
// osu!standard difficulty and pp, version 20260706 (ppy/osu 2026.711.0-lazer).
// MIT License, with ppy's MIT notice: see osu-pp-standard.LICENSE.txt.
// lib/index.mjs of the npm package; it imports ./osu-classes.js.
import { NoMod, NoFail, Easy, ModBitwise, ModType, DifficultyRange, HitResult, HitWindows, ScoreInfo, HitObject, Vector2, BeatmapDifficultySection, EventGenerator, SliderEventType, SliderPath, Hidden, HardRock, SuddenDeath, DoubleTime, Relax, HalfTime, Nightcore, Flashlight as Flashlight$1, Autoplay, Perfect, Cinema, ModCombination, RulesetBeatmap, BeatmapConverter, BeatmapProcessor, DifficultyAttributes, PerformanceAttributes, DifficultyHitObject, MathUtils, Skill as Skill$1, StrainSkill, DifficultyCalculator, PerformanceCalculator, Ruleset } from './osu-classes.js';

class StandardNoMod extends NoMod {
}

class StandardNoFail extends NoFail {
}

class StandardEasy extends Easy {
}

class StandardTouchDevice {
    constructor() {
        this.name = 'Touch Device';
        this.acronym = 'TD';
        this.bitwise = ModBitwise.TouchDevice;
        this.type = ModType.System;
        this.multiplier = 1;
        this.isRanked = true;
        this.incompatibles = ModBitwise.None;
    }
}

class StandardHitWindows extends HitWindows {
    constructor() {
        super(...arguments);
        this._greatWindow = 0;
        this._okWindow = 0;
        this._mehWindow = 0;
    }
    setDifficulty(difficulty) {
        this._greatWindow = Math.floor(DifficultyRange.map(difficulty, 80, 50, 20)) - 0.5;
        this._okWindow = Math.floor(DifficultyRange.map(difficulty, 140, 100, 60)) - 0.5;
        this._mehWindow = Math.floor(DifficultyRange.map(difficulty, 200, 150, 100)) - 0.5;
    }
    windowFor(result) {
        switch (result) {
            case HitResult.Great: return this._greatWindow;
            case HitResult.Ok: return this._okWindow;
            case HitResult.Meh: return this._mehWindow;
            case HitResult.Miss: return 400;
            default: return super.windowFor(result);
        }
    }
    isHitResultAllowed(result) {
        switch (result) {
            case HitResult.Great:
            case HitResult.Ok:
            case HitResult.Meh:
            case HitResult.Miss:
                return true;
        }
        return false;
    }
    _getRanges() {
        return StandardHitWindows.OSU_RANGES;
    }
}
StandardHitWindows.OSU_RANGES = [
    new DifficultyRange(HitResult.Great, 80, 50, 20),
    new DifficultyRange(HitResult.Ok, 140, 100, 60),
    new DifficultyRange(HitResult.Meh, 200, 150, 100),
    new DifficultyRange(HitResult.Miss, 400, 400, 400),
];

const StandardHitResult = {
    SliderTailHit: 15,
};

class StandardScoreInfo extends ScoreInfo {
    constructor() {
        super(...arguments);
        this.legacyTotalScore = null;
    }
}

class StandardHitObject extends HitObject {
    constructor() {
        super(...arguments);
        this.timePreempt = 600;
        this.timeFadeIn = 400;
        this._scale = 0.5;
        this._stackHeight = 0;
        this._stackOffset = new Vector2(0, 0);
        this.currentComboIndex = 0;
        this.comboIndex = 0;
        this.comboIndexWithOffsets = 0;
        this.comboOffset = 0;
        this.lastInCombo = false;
        this.isNewCombo = false;
        this.hitWindows = new StandardHitWindows();
    }
    get endPosition() {
        return this.startPosition;
    }
    get endX() {
        return this.endPosition.x;
    }
    set endX(value) {
        this.endPosition.x = value;
    }
    get endY() {
        return this.endPosition.y;
    }
    set endY(value) {
        this.endPosition.y = value;
    }
    get scale() {
        return this._scale;
    }
    set scale(value) {
        this._scale = value;
        const stackOffset = Math.fround(Math.fround(this._stackHeight * this._scale) * Math.fround(-6.4));
        this._stackOffset.x = this._stackOffset.y = stackOffset;
    }
    get radius() {
        return StandardHitObject.OBJECT_RADIUS * this._scale;
    }
    get stackHeight() {
        return this._stackHeight;
    }
    set stackHeight(value) {
        this._stackHeight = value;
        const stackOffset = Math.fround(Math.fround(this._stackHeight * this._scale) * Math.fround(-6.4));
        this._stackOffset.x = this._stackOffset.y = stackOffset;
        this.nestedHitObjects.forEach((n) => {
            n.stackHeight = this._stackHeight;
        });
    }
    get stackedOffset() {
        return this._stackOffset;
    }
    set stackedOffset(value) {
        this._stackOffset = value;
    }
    get stackedStartPosition() {
        return this.startPosition.fadd(this.stackedOffset);
    }
    get stackedEndPosition() {
        return this.endPosition.fadd(this.stackedOffset);
    }
    applyDefaultsToSelf(controlPoints, difficulty) {
        super.applyDefaultsToSelf(controlPoints, difficulty);
        this.timePreempt = Math.trunc(BeatmapDifficultySection.range(difficulty.approachRate, 1800, 1200, 450));
        this.timeFadeIn = 400 * Math.min(1, this.timePreempt / StandardHitObject.PREEMPT_MIN);
        const scale = Math.fround(Math.fround(0.7) * Math.fround(difficulty.circleSize - 5));
        this.scale = Math.fround(Math.fround(Math.fround(1 - Math.fround(scale / 5)) / 2) * Math.fround(1.00041));
    }
    clone() {
        const cloned = super.clone();
        cloned.stackHeight = this.stackHeight;
        cloned.scale = this.scale;
        cloned.currentComboIndex = this.currentComboIndex;
        cloned.comboIndex = this.comboIndex;
        cloned.comboIndexWithOffsets = this.comboIndexWithOffsets;
        cloned.comboOffset = this.comboOffset;
        cloned.lastInCombo = this.lastInCombo;
        return cloned;
    }
}
StandardHitObject.OBJECT_RADIUS = 64;
StandardHitObject.BASE_SCORING_DISTANCE = 100;
StandardHitObject.PREEMPT_MIN = 450;

class Circle extends StandardHitObject {
}

class SliderHead extends Circle {
}

class SliderTick extends StandardHitObject {
    constructor() {
        super(...arguments);
        this.spanIndex = 0;
        this.spanStartTime = 0;
        this.hitWindows = StandardHitWindows.empty;
    }
    applyDefaultsToSelf(controlPoints, difficulty) {
        super.applyDefaultsToSelf(controlPoints, difficulty);
        const offset = this.spanIndex > 0 ? 200 : this.timePreempt * Math.fround(0.66);
        this.timePreempt = (this.startTime - this.spanStartTime) / 2 + offset;
    }
    clone() {
        const cloned = super.clone();
        cloned.spanIndex = this.spanIndex;
        cloned.spanStartTime = this.spanStartTime;
        return cloned;
    }
}

class SliderEnd extends Circle {
    constructor(slider) {
        super();
        this.repeatIndex = 0;
        this.hitWindows = StandardHitWindows.empty;
        this._slider = slider;
    }
    get spanDuration() {
        return this._slider.spanDuration;
    }
    applyDefaultsToSelf(controlPoints, difficulty) {
        super.applyDefaultsToSelf(controlPoints, difficulty);
        if (this.repeatIndex > 0) {
            this.timeFadeIn = 0;
            this.timePreempt = this.spanDuration * 2;
            return;
        }
        const FIRST_END_CIRCLE_PREEMPT_ADJUST = Math.fround(2 / 3);
        this.timePreempt = this.startTime - this._slider.startTime
            + this._slider.timePreempt * FIRST_END_CIRCLE_PREEMPT_ADJUST;
    }
}

class SliderRepeat extends SliderEnd {
}

class SliderTail extends SliderEnd {
}

class SpinnerTick extends StandardHitObject {
    constructor() {
        super(...arguments);
        this.hitWindows = StandardHitWindows.empty;
    }
}

class SpinnerBonusTick extends SpinnerTick {
}

class StandardEventGenerator extends EventGenerator {
    static *generateSliderTicks(slider) {
        for (const event of EventGenerator.generate(slider)) {
            const offset = slider.path.positionAt(event.progress);
            switch (event.eventType) {
                case SliderEventType.Head: {
                    const head = new SliderHead();
                    head.startPosition = slider.startPosition;
                    head.startTime = event.startTime;
                    yield head;
                    break;
                }
                case SliderEventType.Repeat: {
                    const repeat = new SliderRepeat(slider);
                    repeat.repeatIndex = event.spanIndex;
                    repeat.startTime = event.startTime;
                    repeat.startPosition = slider.startPosition.fadd(offset);
                    repeat.scale = slider.scale;
                    yield repeat;
                    break;
                }
                case SliderEventType.Tail: {
                    const tail = new SliderTail(slider);
                    tail.repeatIndex = event.spanIndex;
                    tail.startTime = event.startTime;
                    tail.startPosition = slider.endPosition;
                    yield tail;
                    break;
                }
                case SliderEventType.Tick: {
                    const tick = new SliderTick();
                    tick.spanIndex = event.spanIndex;
                    tick.spanStartTime = event.spanStartTime;
                    tick.startTime = event.startTime;
                    tick.startPosition = slider.startPosition.fadd(offset);
                    tick.scale = slider.scale;
                    yield tick;
                }
            }
        }
    }
    static *generateSpinnerTicks(spinner) {
        const totalSpins = spinner.maximumBonusSpins + spinner.spinsRequired;
        for (let i = 0; i < totalSpins; ++i) {
            const tick = i < spinner.spinsRequired
                ? new SpinnerTick()
                : new SpinnerBonusTick();
            tick.startTime = spinner.startTime + (i + 1 / totalSpins) * spinner.duration;
            yield tick;
        }
    }
}

class Slider extends StandardHitObject {
    constructor() {
        super(...arguments);
        this.tickDistance = 0;
        this.tickRate = 1;
        this.velocity = 1;
        this.lazyTravelDistance = 0;
        this.lazyTravelTime = 0;
        this.hitWindows = StandardHitWindows.empty;
        this.path = new SliderPath();
        this.nodeSamples = [];
        this.repeats = 0;
        this.startPosition = new Vector2(0, 0);
    }
    get startX() {
        this._updateHeadPosition();
        return this.startPosition.floatX;
    }
    set startX(value) {
        this.startPosition.x = value;
        this._updateHeadPosition();
    }
    get startY() {
        this._updateHeadPosition();
        return this.startPosition.floatY;
    }
    set startY(value) {
        this.startPosition.y = value;
        this._updateHeadPosition();
    }
    get endX() {
        this._updateTailPosition();
        return this.endPosition.floatX;
    }
    set endX(value) {
        this.endPosition.x = value;
        this._updateTailPosition();
    }
    get endY() {
        this._updateTailPosition();
        return this.endPosition.floatY;
    }
    set endY(value) {
        this.endPosition.y = value;
        this._updateTailPosition();
    }
    get head() {
        const obj = this.nestedHitObjects.find((n) => n instanceof SliderHead);
        return obj || null;
    }
    get tail() {
        const obj = this.nestedHitObjects.find((n) => n instanceof SliderTail);
        return obj || null;
    }
    get distance() {
        return this.path.distance;
    }
    set distance(value) {
        this.path.distance = value;
    }
    get spans() {
        return this.repeats + 1;
    }
    get spanDuration() {
        return this.duration / this.spans;
    }
    get duration() {
        return this.endTime - this.startTime;
    }
    get endPosition() {
        const endPoint = this.path.curvePositionAt(1, this.spans);
        if (isFinite(endPoint.x) && isFinite(endPoint.y)) {
            return this.startPosition.fadd(endPoint);
        }
        const controlPoints = this.path.controlPoints;
        if (controlPoints.length) {
            return controlPoints[controlPoints.length - 1].position;
        }
        return this.startPosition;
    }
    get endTime() {
        return this.startTime + this.spans * this.distance / this.velocity;
    }
    applyDefaultsToSelf(controlPoints, difficulty) {
        super.applyDefaultsToSelf(controlPoints, difficulty);
        const timingPoint = controlPoints.timingPointAt(this.startTime);
        const difficultyPoint = controlPoints.difficultyPointAt(this.startTime);
        const scoringDistance = StandardHitObject.BASE_SCORING_DISTANCE
            * difficulty.sliderMultiplier * difficultyPoint.sliderVelocity;
        const generateTicks = difficultyPoint.generateTicks;
        this.velocity = scoringDistance / timingPoint.beatLength;
        this.tickDistance = generateTicks
            ? (scoringDistance / difficulty.sliderTickRate) * this.tickRate
            : Infinity;
    }
    createNestedHitObjects() {
        this.nestedHitObjects = [];
        for (const nested of StandardEventGenerator.generateSliderTicks(this)) {
            this.nestedHitObjects.push(nested);
        }
    }
    _updateHeadPosition() {
        if (this.head !== null) {
            this.head.startPosition = this.startPosition;
        }
    }
    _updateTailPosition() {
        if (this.tail !== null) {
            this.tail.startPosition = this.endPosition;
        }
    }
    clone() {
        const cloned = super.clone();
        cloned.nodeSamples = this.nodeSamples.map((n) => n.map((s) => s.clone()));
        cloned.velocity = this.velocity;
        cloned.repeats = this.repeats;
        cloned.path = this.path.clone();
        cloned.tickDistance = this.tickDistance;
        cloned.tickRate = this.tickRate;
        cloned.legacyLastTickOffset = this.legacyLastTickOffset;
        return cloned;
    }
}

class Spinner extends StandardHitObject {
    constructor() {
        super(...arguments);
        this.spinsRequired = 1;
        this.maximumBonusSpins = 1;
        this.endTime = 0;
        this.hitWindows = StandardHitWindows.empty;
    }
    get duration() {
        return this.endTime - this.startTime;
    }
    applyDefaultsToSelf(controlPoints, difficulty) {
        super.applyDefaultsToSelf(controlPoints, difficulty);
        const secondsDuration = this.duration / 1000;
        const minimumRotations = Spinner.STABLE_MATCHING_FUDGE
            * BeatmapDifficultySection.range(difficulty.overallDifficulty, 3, 5, 7.5);
        const rotationDifference = Spinner.MAXIMUM_ROTATIONS - minimumRotations;
        this.spinsRequired = Math.trunc(secondsDuration * minimumRotations);
        this.maximumBonusSpins = Math.trunc(secondsDuration * rotationDifference);
    }
    createNestedHitObjects() {
        this.nestedHitObjects = [];
        for (const nested of StandardEventGenerator.generateSpinnerTicks(this)) {
            this.nestedHitObjects.push(nested);
        }
    }
    clone() {
        const cloned = super.clone();
        cloned.endTime = this.endTime;
        cloned.spinsRequired = this.spinsRequired;
        cloned.maximumBonusSpins = this.maximumBonusSpins;
        return cloned;
    }
}
Spinner.STABLE_MATCHING_FUDGE = 0.6;
Spinner.MAXIMUM_ROTATIONS = 8;

class StandardHidden extends Hidden {
    applyToBeatmap(beatmap) {
        for (const hitObject of beatmap.hitObjects) {
            this._applyFadeAdjustments(hitObject);
        }
    }
    _applyFadeAdjustments(hitObject) {
        if (!(hitObject instanceof Slider)) {
            hitObject.timeFadeIn = hitObject.timePreempt * StandardHidden.FADE_IN_DURATION_MULTIPLIER;
        }
        for (const nestedObject of hitObject.nestedHitObjects) {
            this._applyFadeAdjustments(nestedObject);
        }
    }
}
StandardHidden.FADE_IN_DURATION_MULTIPLIER = 0.4;
StandardHidden.FADE_OUT_DURATION_MULTIPLIER = 0.3;

class StandardHardRock extends HardRock {
    applyToHitObjects(hitObjects) {
        hitObjects.forEach((hitObject) => {
            StandardHardRock._reflectVertically(hitObject);
        });
    }
    static _reflectVertically(hitObject) {
        hitObject.startY = StandardHardRock.BASE_SIZE.y - hitObject.startY;
        if (!(hitObject instanceof Slider))
            return;
        const slider = hitObject;
        const nestedHitObjects = slider.nestedHitObjects;
        nestedHitObjects.forEach((nested) => {
            if (nested instanceof SliderTick || nested instanceof SliderRepeat) {
                nested.startY = StandardHardRock.BASE_SIZE.y - nested.startY;
            }
        });
        slider.path.controlPoints.forEach((point) => {
            point.position.y *= -1;
        });
        slider.path.invalidate();
        slider.endY = slider.endPosition.y;
    }
}
StandardHardRock.BASE_SIZE = new Vector2(512, 384);

class StandardSuddenDeath extends SuddenDeath {
}

class StandardDoubleTime extends DoubleTime {
}

class StandardRelax extends Relax {
}

class StandardHalfTime extends HalfTime {
}

class StandardNightcore extends Nightcore {
}

class StandardFlashlight extends Flashlight$1 {
}

class StandardAutoplay extends Autoplay {
}

class StandardSpunOut {
    constructor() {
        this.name = 'Spun Out';
        this.acronym = 'SO';
        this.bitwise = ModBitwise.SpunOut;
        this.type = ModType.Automation;
        this.multiplier = 0.9;
        this.isRanked = true;
        this.incompatibles = ModBitwise.Autoplay |
            ModBitwise.Cinema |
            ModBitwise.Relax2;
    }
}

class StandardAutopilot {
    constructor() {
        this.name = 'Autopilot';
        this.acronym = 'AP';
        this.bitwise = ModBitwise.Relax2;
        this.type = ModType.Automation;
        this.multiplier = 1;
        this.isRanked = false;
        this.incompatibles = ModBitwise.NoFail |
            ModBitwise.SuddenDeath |
            ModBitwise.Perfect |
            ModBitwise.Autoplay |
            ModBitwise.Cinema |
            ModBitwise.Relax |
            ModBitwise.SpunOut;
    }
}

class StandardPerfect extends Perfect {
}

class StandardCinema extends Cinema {
}

class StandardClassic {
    constructor() {
        this.name = 'Classic';
        this.acronym = 'CL';
        this.bitwise = ModBitwise.None;
        this.type = ModType.System;
        this.multiplier = 1;
        this.isRanked = true;
        this.incompatibles = ModBitwise.None;
        this.noSliderHeadAccuracy = true;
    }
}

class StandardBlinds {
    constructor() {
        this.name = 'Blinds';
        this.acronym = 'BL';
        this.bitwise = ModBitwise.None;
        this.type = ModType.DifficultyIncrease;
        this.multiplier = 1;
        this.isRanked = true;
        this.incompatibles = ModBitwise.Flashlight;
    }
}

class StandardDaycore extends HalfTime {
    constructor() {
        super(...arguments);
        this.name = 'Daycore';
        this.acronym = 'DC';
        this.bitwise = ModBitwise.None;
    }
}

class StandardScoreV2 {
    constructor() {
        this.name = 'Score V2';
        this.acronym = 'SV2';
        this.bitwise = ModBitwise.ScoreV2;
        this.type = ModType.System;
        this.multiplier = 1;
        this.isRanked = true;
        this.incompatibles = ModBitwise.None;
    }
}

class StandardTraceable {
    constructor() {
        this.name = 'Traceable';
        this.acronym = 'TC';
        this.bitwise = ModBitwise.None;
        this.type = ModType.DifficultyIncrease;
        this.multiplier = 1;
        this.isRanked = true;
        this.incompatibles = ModBitwise.Hidden;
    }
}

class StandardModCombination extends ModCombination {
    constructor(input) {
        var _a;
        const acronyms = typeof input === 'string' ? (_a = input.toUpperCase().match(/SV2|.{2}/g)) !== null && _a !== void 0 ? _a : [] : [];
        const knownLegacyAcronyms = ['CL', 'BL', 'TC', 'DC', 'SV2'];
        const legacyInput = typeof input === 'string'
            ? acronyms.filter((acronym) => !knownLegacyAcronyms.includes(acronym)).join('') : input;
        super(legacyInput);
        for (const [acronym, mod] of [
            ['CL', new StandardClassic()],
            ['BL', new StandardBlinds()],
            ['TC', new StandardTraceable()],
            ['DC', new StandardDaycore()],
            ['SV2', new StandardScoreV2()],
        ]) {
            if (!acronyms.includes(acronym) || (acronym === 'SV2' && this.any(StandardScoreV2)))
                continue;
            const noMod = this.all.findIndex((mod) => mod instanceof StandardNoMod);
            if (noMod >= 0)
                this.all.splice(noMod, 1);
            this.all.push(mod);
        }
    }
    clone() {
        const cloned = new StandardModCombination(this.toString());
        const classic = this.all.find((mod) => mod instanceof StandardClassic);
        const clonedClassic = cloned.all.find((mod) => mod instanceof StandardClassic);
        if (classic && clonedClassic)
            clonedClassic.noSliderHeadAccuracy = classic.noSliderHeadAccuracy;
        return cloned;
    }
    equals(other) {
        const classic = this.all.find((mod) => mod instanceof StandardClassic);
        const otherClassic = other instanceof StandardModCombination
            ? other.all.find((mod) => mod instanceof StandardClassic) : undefined;
        return this.bitwise === other.bitwise && this.mode === other.mode &&
            (classic === null || classic === void 0 ? void 0 : classic.noSliderHeadAccuracy) === (otherClassic === null || otherClassic === void 0 ? void 0 : otherClassic.noSliderHeadAccuracy) &&
            this.any(StandardBlinds) === (other instanceof StandardModCombination && other.any(StandardBlinds)) &&
            this.any(StandardTraceable) === (other instanceof StandardModCombination && other.any(StandardTraceable)) &&
            this.any(StandardDaycore) === (other instanceof StandardModCombination && other.any(StandardDaycore));
    }
    has(input) {
        if (typeof input === 'string' && input.toUpperCase() === 'CL')
            return this.any(StandardClassic);
        if (typeof input === 'string' && input.toUpperCase() === 'BL')
            return this.any(StandardBlinds);
        if (typeof input === 'string' && input.toUpperCase() === 'TC')
            return this.any(StandardTraceable);
        if (typeof input === 'string' && input.toUpperCase() === 'DC')
            return this.any(StandardDaycore);
        if (typeof input === 'string' && input.toUpperCase() === 'SV2')
            return this.any(StandardScoreV2);
        return super.has(input);
    }
    get mode() {
        return 0;
    }
    get _availableMods() {
        return [
            new StandardNoMod(),
            new StandardNoFail(),
            new StandardEasy(),
            new StandardTouchDevice(),
            new StandardHidden(),
            new StandardHardRock(),
            new StandardSuddenDeath(),
            new StandardDoubleTime(),
            new StandardRelax(),
            new StandardHalfTime(),
            new StandardNightcore(),
            new StandardFlashlight(),
            new StandardAutoplay(),
            new StandardSpunOut(),
            new StandardAutopilot(),
            new StandardPerfect(),
            new StandardCinema(),
            new StandardScoreV2(),
        ];
    }
}

class StandardBeatmap extends RulesetBeatmap {
    constructor() {
        super(...arguments);
        this.mods = new StandardModCombination();
        this.hitObjects = [];
    }
    get mode() {
        return 0;
    }
    get maxCombo() {
        return this.hitObjects.reduce((combo, obj) => {
            if (obj instanceof Circle) {
                return combo + 1;
            }
            if (obj instanceof Slider) {
                return combo + obj.nestedHitObjects.length;
            }
            if (obj instanceof Spinner) {
                return combo + 1;
            }
            return combo;
        }, 0);
    }
    get circles() {
        return this.hitObjects.filter((h) => h instanceof Circle);
    }
    get sliders() {
        return this.hitObjects.filter((h) => h instanceof Slider);
    }
    get spinners() {
        return this.hitObjects.filter((h) => h instanceof Spinner);
    }
}

class StandardBeatmapConverter extends BeatmapConverter {
    canConvert(beatmap) {
        return beatmap.hitObjects.every((h) => {
            return h.startPosition;
        });
    }
    *convertHitObjects(beatmap) {
        const hitObjects = beatmap.hitObjects;
        for (const hitObject of hitObjects) {
            if (hitObject instanceof StandardHitObject) {
                yield hitObject.clone();
                continue;
            }
            yield this._convertHitObject(hitObject, beatmap);
        }
    }
    _convertHitObject(hitObject, beatmap) {
        const slidable = hitObject;
        const spinnable = hitObject;
        if (slidable.path) {
            return this._convertSlider(slidable, beatmap);
        }
        if (typeof spinnable.endTime === 'number') {
            return this._convertSpinner(spinnable);
        }
        return this._convertCircle(hitObject);
    }
    _convertCircle(obj) {
        const converted = new Circle();
        this._copyProperties(converted, obj);
        return converted;
    }
    _convertSlider(obj, beatmap) {
        var _a;
        const converted = new Slider();
        this._copyProperties(converted, obj);
        converted.repeats = obj.repeats;
        converted.nodeSamples = obj.nodeSamples;
        converted.path = obj.path;
        converted.legacyLastTickOffset = (_a = obj === null || obj === void 0 ? void 0 : obj.legacyLastTickOffset) !== null && _a !== void 0 ? _a : 0;
        converted.tickRate = 1;
        if (beatmap.fileFormat < 8) {
            const diffPoint = beatmap.controlPoints.difficultyPointAt(obj.startTime);
            converted.tickRate = Math.fround(1 / diffPoint.sliderVelocity);
        }
        return converted;
    }
    _convertSpinner(obj) {
        const converted = new Spinner();
        this._copyProperties(converted, obj);
        converted.endTime = obj.endTime;
        return converted;
    }
    _copyProperties(converted, obj) {
        var _a, _b, _c;
        const posObj = obj;
        const comboObj = obj;
        converted.startPosition = (_a = posObj === null || posObj === void 0 ? void 0 : posObj.startPosition) !== null && _a !== void 0 ? _a : new Vector2(0, 0);
        converted.startTime = obj.startTime;
        converted.hitType = obj.hitType;
        converted.hitSound = obj.hitSound;
        converted.samples = obj.samples;
        converted.comboOffset = (_b = comboObj === null || comboObj === void 0 ? void 0 : comboObj.comboOffset) !== null && _b !== void 0 ? _b : 0;
        converted.isNewCombo = (_c = comboObj === null || comboObj === void 0 ? void 0 : comboObj.isNewCombo) !== null && _c !== void 0 ? _c : false;
    }
    createBeatmap() {
        return new StandardBeatmap();
    }
}

class StandardBeatmapProcessor extends BeatmapProcessor {
    postProcess(beatmap) {
        super.postProcess(beatmap);
        beatmap.fileFormat >= 6
            ? this._applyStackingNew(beatmap)
            : this._applyStackingOld(beatmap);
        return beatmap;
    }
    _applyStackingNew(beatmap) {
        const hitObjects = beatmap.hitObjects;
        const stackLeniency = beatmap.general.stackLeniency;
        const stackDistance = StandardBeatmapProcessor.STACK_DISTANCE;
        const startIndex = 0;
        const endIndex = hitObjects.length - 1;
        let extendedEndIndex = endIndex;
        if (endIndex < hitObjects.length - 1) {
            for (let i = endIndex; i >= startIndex; --i) {
                let stackBaseIndex = i;
                for (let n = stackBaseIndex + 1; n < hitObjects.length; ++n) {
                    const stackBaseObject = hitObjects[stackBaseIndex];
                    if (stackBaseObject instanceof Spinner)
                        break;
                    const objectN = hitObjects[n];
                    if (objectN instanceof Spinner)
                        continue;
                    const endTime = stackBaseObject.endTime || stackBaseObject.startTime;
                    const stackThreshold = objectN.timePreempt * stackLeniency;
                    if (objectN.startTime - endTime > stackThreshold) {
                        break;
                    }
                    const distance1 = stackBaseObject.startPosition.fdistance(objectN.startPosition) < stackDistance;
                    const distance2 = (stackBaseObject instanceof Slider)
                        && stackBaseObject.endPosition.fdistance(objectN.startPosition) < stackDistance;
                    if (distance1 || distance2) {
                        stackBaseIndex = n;
                        objectN.stackHeight = 0;
                    }
                }
                if (stackBaseIndex > extendedEndIndex) {
                    extendedEndIndex = stackBaseIndex;
                    if (extendedEndIndex === hitObjects.length - 1) {
                        break;
                    }
                }
            }
        }
        let extendedStartIndex = startIndex;
        for (let i = extendedEndIndex; i > startIndex; --i) {
            let n = i;
            let objectI = hitObjects[i];
            if (objectI.stackHeight !== 0 || (objectI instanceof Spinner)) {
                continue;
            }
            const stackThreshold = objectI.timePreempt * stackLeniency;
            if (objectI instanceof Circle) {
                while (--n >= 0) {
                    const objectN = hitObjects[n];
                    if (objectN instanceof Spinner)
                        continue;
                    const endTime = objectN.endTime || objectN.startTime;
                    if (objectI.startTime - endTime > stackThreshold) {
                        break;
                    }
                    if (n < extendedStartIndex) {
                        objectN.stackHeight = 0;
                        extendedStartIndex = n;
                    }
                    const distanceNI = objectN.endPosition.fdistance(objectI.startPosition);
                    if ((objectN instanceof Slider) && distanceNI < stackDistance) {
                        const offset = objectI.stackHeight - objectN.stackHeight + 1;
                        for (let j = n + 1; j <= i; ++j) {
                            const objectJ = hitObjects[j];
                            const distanceNJ = objectN.endPosition.fdistance(objectJ.startPosition);
                            if (distanceNJ < stackDistance) {
                                objectJ.stackHeight -= offset;
                            }
                        }
                        break;
                    }
                    if (objectN.startPosition.fdistance(objectI.startPosition) < stackDistance) {
                        objectN.stackHeight = objectI.stackHeight + 1;
                        objectI = objectN;
                    }
                }
            }
            else if (objectI instanceof Slider) {
                while (--n >= startIndex) {
                    const objectN = hitObjects[n];
                    if (objectN instanceof Spinner)
                        continue;
                    if (objectI.startTime - objectN.startTime > stackThreshold) {
                        break;
                    }
                    const distance = objectN.endPosition.fdistance(objectI.startPosition);
                    if (distance < stackDistance) {
                        objectN.stackHeight = objectI.stackHeight + 1;
                        objectI = objectN;
                    }
                }
            }
        }
    }
    _applyStackingOld(beatmap) {
        const hitObjects = beatmap.hitObjects;
        const stackLeniency = beatmap.general.stackLeniency;
        const stackDistance = StandardBeatmapProcessor.STACK_DISTANCE;
        for (let i = 0, len = hitObjects.length; i < len; ++i) {
            const currHitObject = hitObjects[i];
            if (currHitObject.stackHeight !== 0 && !(currHitObject instanceof Slider)) {
                continue;
            }
            let startTime = currHitObject.endTime || currHitObject.startTime;
            let sliderStack = 0;
            for (let j = i + 1; j < len; ++j) {
                const stackThreshold = hitObjects[i].timePreempt * stackLeniency;
                if (hitObjects[j].startTime - stackThreshold > startTime) {
                    break;
                }
                const pos2 = currHitObject.endPosition;
                if (hitObjects[j].startPosition.fdistance(currHitObject.startPosition) < stackDistance) {
                    ++currHitObject.stackHeight;
                    startTime = hitObjects[j].endTime || hitObjects[j].startTime;
                }
                else if (hitObjects[j].startPosition.fdistance(pos2) < stackDistance) {
                    hitObjects[j].stackHeight -= ++sliderStack;
                    startTime = hitObjects[j].endTime || hitObjects[j].startTime;
                }
            }
        }
    }
}
StandardBeatmapProcessor.STACK_DISTANCE = 3;

class StandardDifficultyAttributes extends DifficultyAttributes {
    constructor() {
        super(...arguments);
        this.aimDifficulty = 0;
        this.aimDifficultSliderCount = 0;
        this.aimDifficultStrainCount = 0;
        this.aimTopWeightedSliderFactor = 0;
        this.speedDifficulty = 0;
        this.speedDifficultStrainCount = 0;
        this.speedTopWeightedSliderFactor = 0;
        this.readingDifficulty = 0;
        this.readingDifficultNoteCount = 0;
        this.speedNoteCount = 0;
        this.flashlightDifficulty = 0;
        this.sliderFactor = 0;
        this.approachRate = 0;
        this.overallDifficulty = 0;
        this.greatHitWindow = 0;
        this.okHitWindow = 0;
        this.mehHitWindow = 0;
        this.drainRate = 0;
        this.hitCircleCount = 0;
        this.sliderCount = 0;
        this.spinnerCount = 0;
        this.nestedScorePerObject = 0;
        this.legacyScoreBaseMultiplier = 0;
        this.maximumLegacyComboScore = 0;
    }
}

class StandardPerformanceAttributes extends PerformanceAttributes {
    constructor(mods, totalPerformance) {
        super(mods, totalPerformance);
        this.aimPerformance = 0;
        this.speedPerformance = 0;
        this.accuracyPerformance = 0;
        this.readingPerformance = 0;
        this.speedDeviation = null;
        this.flashlightPerformance = 0;
        this.effectiveMissCount = 0;
        this.mods = mods;
    }
}

var _a;
class StandardDifficultyHitObject extends DifficultyHitObject {
    get smallCircleBonus() {
        return Math.max(1, 1 + (30 - this.baseObject.radius) / 70);
    }
    get overallDifficulty() {
        return (79.5 - this.hitWindowGreat / 2) / 6;
    }
    constructor(hitObject, lastObject, clockRate, objects, index) {
        super(hitObject, lastObject, clockRate, objects, index);
        this.jumpDistance = 0;
        this.normalisedVectorAngle = null;
        this.lazyJumpDistance = 0;
        this.minimumJumpDistance = 0;
        this.minimumJumpTime = 0;
        this.travelDistance = 0;
        this.travelTime = 0;
        this.angle = null;
        this.hitWindowGreat = 0;
        this.baseObject = hitObject;
        this.lastObject = lastObject;
        this.strainTime = Math.max(this.deltaTime, _a.MIN_DELTA_TIME);
        this.adjustedDeltaTime = this.strainTime;
        const previous = this.previous(0);
        this.lastObjectEndDeltaTime = previous
            ? Math.max(this.startTime - previous.endTime, _a.MIN_DELTA_TIME)
            : this.adjustedDeltaTime;
        this.preempt = this.baseObject.timePreempt / clockRate;
        this.hitWindowGreat = this.baseObject instanceof Slider && this.baseObject.head
            ? 2 * this.baseObject.head.hitWindows.windowFor(HitResult.Great) / clockRate
            : 2 * this.baseObject.hitWindows.windowFor(HitResult.Great) / clockRate;
        this._setDistances(clockRate);
    }
    opacityAt(time, hidden) {
        if (time > this.baseObject.startTime)
            return 0;
        const fadeInStartTime = this.baseObject.startTime - this.baseObject.timePreempt;
        const fadeInDuration = 400 * Math.min(1, this.baseObject.timePreempt / StandardHitObject.PREEMPT_MIN);
        if (hidden) {
            const fadeOutStartTime = this.baseObject.startTime -
                this.baseObject.timePreempt + this.baseObject.timeFadeIn;
            const fadeOutDuration = this.baseObject.timePreempt *
                StandardHidden.FADE_OUT_DURATION_MULTIPLIER;
            return Math.min(MathUtils.clamp((time - fadeInStartTime) / fadeInDuration, 0, 1), 1.0 - MathUtils.clamp((time - fadeOutStartTime) / fadeOutDuration, 0, 1));
        }
        return MathUtils.clamp((time - fadeInStartTime) / fadeInDuration, 0, 1);
    }
    calculateDoubleTapFeasibility(next) {
        if (next === null)
            return 0;
        const currentDelta = Math.max(1, this.deltaTime);
        const nextDelta = Math.max(1, next.deltaTime);
        const deltaDifference = Math.abs(nextDelta - currentDelta);
        const speedRatio = currentDelta / Math.max(currentDelta, deltaDifference);
        const windowRatio = Math.pow(Math.min(1, currentDelta / this.hitWindowGreat), 5);
        const distanceFactor = Math.pow(MathUtils.clamp((this.lazyJumpDistance - 100) / (50 - 100), 0, 1), 2);
        return 1 - Math.pow(speedRatio, distanceFactor * (1 - windowRatio));
    }
    _setDistances(clockRate) {
        var _b, _c, _d, _e;
        const baseObj = this.baseObject;
        const lastObj = this.lastObject;
        this.minimumJumpTime = this.adjustedDeltaTime;
        if (baseObj instanceof Slider) {
            this._computeSliderCursorPosition(baseObj);
            this.travelDistance = baseObj.lazyTravelDistance * Math.max(1, Math.pow(baseObj.repeats, 0.3));
            this.travelTime = Math.max(baseObj.lazyTravelTime / clockRate, _a.MIN_DELTA_TIME);
        }
        if (baseObj instanceof Spinner || lastObj instanceof Spinner) {
            return;
        }
        const scalingFactor = Math.fround(_a.NORMALIZED_RADIUS / Math.fround(baseObj.radius));
        const lastCursorPosition = this._getEndCursorPosition(lastObj);
        this.jumpDistance = Math.fround(baseObj.stackedStartPosition.fsubtract(lastObj.stackedStartPosition).flength() * scalingFactor);
        this.lazyJumpDistance = Math.fround(baseObj.stackedStartPosition.fsubtract(lastCursorPosition).flength() * scalingFactor);
        this.minimumJumpDistance = this.lazyJumpDistance;
        const lastDifficultyObject = this.previous(0);
        if (lastObj instanceof Slider && lastDifficultyObject !== null) {
            const lastTraveTime = Math.max(lastObj.lazyTravelTime / clockRate, _a.MIN_DELTA_TIME);
            this.minimumJumpTime = Math.max(this.adjustedDeltaTime - lastTraveTime, _a.MIN_DELTA_TIME);
            const tailStackPos = (_c = (_b = lastObj.tail) === null || _b === void 0 ? void 0 : _b.stackedStartPosition) !== null && _c !== void 0 ? _c : lastObj.stackedStartPosition;
            const baseStackPos = baseObj.stackedStartPosition;
            const tailJumpDistance = Math.fround(tailStackPos.fsubtract(baseStackPos).flength() * scalingFactor);
            const maxSliderRadius = _a.MAXIMUM_SLIDER_RADIUS;
            const assumedSliderRadius = _a.ASSUMED_SLIDER_RADIUS;
            this.minimumJumpDistance = Math.max(0, Math.min(this.lazyJumpDistance - (maxSliderRadius - assumedSliderRadius), tailJumpDistance - maxSliderRadius));
        }
        const lastLastDifficultyObject = this.previous(1);
        if (lastLastDifficultyObject !== null && !(lastLastDifficultyObject.baseObject instanceof Spinner)) {
            let lastLastCursorPosition = this._getEndCursorPosition(lastLastDifficultyObject.baseObject);
            let angleCursorPosition = lastCursorPosition;
            if ((lastDifficultyObject === null || lastDifficultyObject === void 0 ? void 0 : lastDifficultyObject.baseObject) instanceof Slider && lastDifficultyObject.travelDistance > 0) {
                angleCursorPosition = (_e = (_d = lastDifficultyObject.baseObject.head) === null || _d === void 0 ? void 0 : _d.stackedStartPosition) !== null && _e !== void 0 ? _e : lastObj.stackedStartPosition;
            }
            const angle = this._calculateAngle(baseObj.stackedStartPosition, angleCursorPosition, lastLastCursorPosition);
            const sliderCursorPosition = this._getEndCursorPosition(lastObj);
            if ((lastDifficultyObject === null || lastDifficultyObject === void 0 ? void 0 : lastDifficultyObject.baseObject) instanceof Slider && lastDifficultyObject.travelDistance > 0) {
                const nested = lastDifficultyObject.baseObject.nestedHitObjects;
                lastLastCursorPosition = nested[nested.length - 2].stackedStartPosition;
            }
            const sliderAngle = this._calculateAngle(baseObj.stackedStartPosition, sliderCursorPosition, lastLastCursorPosition);
            const movement = baseObj.stackedStartPosition.fsubtract(angleCursorPosition);
            this.normalisedVectorAngle = Math.atan2(Math.abs(movement.floatY), Math.abs(movement.floatX));
            this.angle = Math.min(angle, sliderAngle);
        }
    }
    _calculateAngle(current, last, lastLast) {
        const v1 = lastLast.fsubtract(last);
        const v2 = current.fsubtract(last);
        const dot = v1.fdot(v2);
        const det = Math.fround(v1.floatX * v2.floatY - v1.floatY * v2.floatX);
        return Math.abs(Math.atan2(det, dot));
    }
    _computeSliderCursorPosition(slider) {
        if (slider.lazyEndPosition)
            return;
        let trackingEndTime = Math.max(slider.endTime + _a.TAIL_LENIENCY, slider.startTime + slider.duration / 2);
        const lastTick = [...slider.nestedHitObjects].reverse().find((nested) => nested instanceof SliderTick);
        let nestedObjects = slider.nestedHitObjects;
        if (lastTick && lastTick.startTime > trackingEndTime) {
            trackingEndTime = lastTick.startTime;
            nestedObjects = slider.nestedHitObjects.filter((nested) => nested !== lastTick).concat(lastTick);
        }
        slider.lazyTravelTime = trackingEndTime - slider.startTime;
        let endTimeMin = slider.lazyTravelTime / slider.spanDuration;
        endTimeMin = endTimeMin % 2 >= 1 ? 1 - endTimeMin % 1 : endTimeMin % 1;
        const endPosition = slider.path.positionAt(endTimeMin);
        slider.lazyEndPosition = slider.stackedStartPosition.fadd(endPosition);
        let currCursorPosition = slider.stackedStartPosition;
        const scalingFactor = _a.NORMALIZED_RADIUS / slider.radius;
        for (let i = 1; i < nestedObjects.length; ++i) {
            const currMovementObj = nestedObjects[i];
            let currMovement = currMovementObj.stackedStartPosition.fsubtract(currCursorPosition);
            let currMovementLength = scalingFactor * currMovement.flength();
            let requiredMovement = _a.ASSUMED_SLIDER_RADIUS;
            if (i === nestedObjects.length - 1) {
                const lazyMovement = slider.lazyEndPosition.fsubtract(currCursorPosition);
                if (lazyMovement.flength() < currMovement.flength()) {
                    currMovement = lazyMovement;
                }
                currMovementLength = scalingFactor * currMovement.flength();
            }
            else if (currMovementObj instanceof SliderRepeat) {
                requiredMovement = _a.NORMALIZED_RADIUS;
            }
            if (currMovementLength > requiredMovement) {
                const movementScale = Math.fround((currMovementLength - requiredMovement) / currMovementLength);
                currCursorPosition = currCursorPosition.fadd(currMovement.fscale(movementScale));
                currMovementLength *= (currMovementLength - requiredMovement) / currMovementLength;
                slider.lazyTravelDistance += currMovementLength;
            }
            if (i === nestedObjects.length - 1) {
                slider.lazyEndPosition = currCursorPosition;
            }
        }
    }
    _getEndCursorPosition(hitObject) {
        var _b;
        if (hitObject instanceof Slider) {
            this._computeSliderCursorPosition(hitObject);
            return (_b = hitObject.lazyEndPosition) !== null && _b !== void 0 ? _b : hitObject.stackedStartPosition;
        }
        return hitObject.stackedStartPosition;
    }
}
_a = StandardDifficultyHitObject;
StandardDifficultyHitObject.NORMALIZED_RADIUS = 50;
StandardDifficultyHitObject.MIN_DELTA_TIME = 25;
StandardDifficultyHitObject.TAIL_LENIENCY = -36;
StandardDifficultyHitObject.MAXIMUM_SLIDER_RADIUS = Math.fround(_a.NORMALIZED_RADIUS * Math.fround(2.4));
StandardDifficultyHitObject.ASSUMED_SLIDER_RADIUS = Math.fround(_a.NORMALIZED_RADIUS * Math.fround(1.8));

class AgilityEvaluator {
    static evaluateDifficultyOf(current) {
        if (current.baseObject instanceof Spinner)
            return 0;
        const previous = current.index > 0 ? current.previous(0) : null;
        const distance = ((previous === null || previous === void 0 ? void 0 : previous.baseObject) instanceof Slider ? previous.baseObject.lazyTravelDistance : 0) +
            current.lazyJumpDistance;
        const distanceScaled = Math.min(distance, 120) / 120;
        const difficulty = distanceScaled * 1000 / current.adjustedDeltaTime *
            Math.pow(current.smallCircleBonus, 1.5);
        return difficulty / (1 - Math.pow(0.2, current.adjustedDeltaTime / 1000));
    }
}

function reverseLerp(value, start, end) {
    return MathUtils.clamp((value - start) / (end - start), 0, 1);
}
function smoothstep(value, start, end) {
    const x = reverseLerp(value, start, end);
    return x * x * (3 - 2 * x);
}
function smootherstep(value, start, end) {
    const x = reverseLerp(value, start, end);
    return x * x * x * (x * (6 * x - 15) + 10);
}

class SnapAimEvaluator {
    static evaluateDifficultyOf(current, withSliderTravelDistance) {
        const previous = current.previous(0);
        if (current.baseObject instanceof Spinner || current.index <= 1 ||
            (previous === null || previous === void 0 ? void 0 : previous.baseObject) instanceof Spinner || !previous)
            return 0;
        const previous2 = current.previous(2);
        const currentDistance = withSliderTravelDistance ? current.lazyJumpDistance : current.jumpDistance;
        const previousDistance = withSliderTravelDistance ? previous.lazyJumpDistance : previous.jumpDistance;
        let currentVelocity = currentDistance / current.adjustedDeltaTime;
        if (previous.baseObject instanceof Slider && withSliderTravelDistance) {
            currentVelocity = Math.max(currentVelocity, (previous.baseObject.lazyTravelDistance + current.lazyJumpDistance) / current.adjustedDeltaTime);
        }
        const previousVelocity = previousDistance / previous.adjustedDeltaTime;
        let difficulty = currentVelocity * this._vectorAngleRepetition(current, previous);
        if (current.angle !== null && previous.angle !== null) {
            const currentAngle = current.angle;
            const previousAngle = previous.angle;
            const velocityInfluence = Math.min(currentVelocity, previousVelocity);
            let acuteBonus = 0;
            if (Math.max(current.adjustedDeltaTime, previous.adjustedDeltaTime) <
                1.25 * Math.min(current.adjustedDeltaTime, previous.adjustedDeltaTime)) {
                acuteBonus = this.angleAcuteness(currentAngle);
                acuteBonus *= 0.08 + 0.92 * (1 - Math.min(acuteBonus, Math.pow(this.angleAcuteness(previousAngle), 3)));
                acuteBonus *= velocityInfluence *
                    smootherstep(60000 / (current.adjustedDeltaTime * 2), 300, 400) *
                    smootherstep(currentDistance, 0, 200);
            }
            let wideBonus = smoothstep(currentAngle, 40 * Math.PI / 180, 140 * Math.PI / 180);
            wideBonus *= 0.25 + 0.75 * (1 - Math.min(wideBonus, Math.pow(smoothstep(previousAngle, 40 * Math.PI / 180, 140 * Math.PI / 180), 3)));
            let wideCurrentVelocity = currentDistance / Math.pow(current.adjustedDeltaTime, 1.45);
            const widePreviousVelocity = previousDistance / Math.pow(previous.adjustedDeltaTime, 1.45);
            if (previous.baseObject instanceof Slider && withSliderTravelDistance) {
                wideCurrentVelocity = Math.max(wideCurrentVelocity, (previous.baseObject.lazyTravelDistance + current.lazyJumpDistance) / Math.pow(current.adjustedDeltaTime, 1.45));
            }
            wideBonus *= Math.min(wideCurrentVelocity, widePreviousVelocity);
            if (previous2) {
                const distance = previous2.baseObject.stackedStartPosition.fsubtract(previous.baseObject.stackedStartPosition).flength();
                if (distance < 1)
                    wideBonus *= 1 - 0.55 * (1 - distance);
            }
            difficulty += Math.max(acuteBonus * 2.41, wideBonus * 9.67);
            const wiggleBonus = velocityInfluence *
                smootherstep(currentDistance, 50, 100) *
                Math.pow(reverseLerp(currentDistance, 300, 100), 1.8) *
                smootherstep(currentAngle, 110 * Math.PI / 180, 60 * Math.PI / 180) *
                smootherstep(previousDistance, 50, 100) *
                Math.pow(reverseLerp(previousDistance, 300, 100), 1.8) *
                smootherstep(previousAngle, 110 * Math.PI / 180, 60 * Math.PI / 180);
            difficulty += wiggleBonus * 1.02;
        }
        if (Math.max(previousVelocity, currentVelocity) !== 0) {
            if (withSliderTravelDistance)
                currentVelocity = currentDistance / current.adjustedDeltaTime;
            const velocityDifference = Math.abs(previousVelocity - currentVelocity);
            const distanceRatio = smoothstep(velocityDifference / Math.max(previousVelocity, currentVelocity), 0, 1);
            const overlapVelocityBuff = Math.min(125 / Math.min(current.adjustedDeltaTime, previous.adjustedDeltaTime), velocityDifference);
            const rhythmRatio = Math.min(current.adjustedDeltaTime, previous.adjustedDeltaTime) /
                Math.max(current.adjustedDeltaTime, previous.adjustedDeltaTime);
            difficulty += overlapVelocityBuff * distanceRatio * Math.pow(rhythmRatio, 2) * 0.9;
        }
        if (current.baseObject instanceof Slider && withSliderTravelDistance) {
            const sliderBonus = current.travelDistance / current.travelTime;
            difficulty += (sliderBonus < 1 ? sliderBonus : Math.pow(sliderBonus, 0.75)) * 1.5;
        }
        difficulty *= current.smallCircleBonus;
        return difficulty / (1 - Math.pow(0.03, Math.pow(current.adjustedDeltaTime / 1000, 0.65)));
    }
    static angleAcuteness(angle) {
        return smoothstep(angle, 140 * Math.PI / 180, 40 * Math.PI / 180);
    }
    static _vectorAngleRepetition(current, previous) {
        if (current.angle === null || previous.angle === null)
            return 1;
        let constantAngleCount = 0;
        for (let index = 0; index < 6; ++index) {
            const earlier = current.previous(index);
            if (!earlier)
                break;
            if (Math.max(current.adjustedDeltaTime, earlier.adjustedDeltaTime) >
                1.1 * Math.min(current.adjustedDeltaTime, earlier.adjustedDeltaTime))
                break;
            if (earlier.normalisedVectorAngle !== null && current.normalisedVectorAngle !== null) {
                const angleDifference = Math.abs(current.normalisedVectorAngle - earlier.normalisedVectorAngle);
                constantAngleCount += Math.cos(8 * Math.min(Math.PI / 16, angleDifference));
            }
        }
        const vectorRepetition = Math.pow(Math.min(0.5 / constantAngleCount, 1), 2);
        const stackFactor = smootherstep(current.lazyJumpDistance, 0, 100);
        const angleDifference = Math.abs(current.angle - previous.angle);
        const angleDifferenceAdjusted = Math.cos(2 * Math.min(Math.PI / 4, angleDifference * stackFactor));
        const baseNerf = 1 - 0.15 * this.angleAcuteness(previous.angle) * angleDifferenceAdjusted;
        return Math.pow(baseNerf + (1 - baseNerf) * vectorRepetition * 0.5 * stackFactor, 2);
    }
}

class FlowAimEvaluator {
    static evaluateDifficultyOf(current, withSliderTravelDistance) {
        const previous = current.previous(0);
        if (current.baseObject instanceof Spinner || current.index <= 1 ||
            (previous === null || previous === void 0 ? void 0 : previous.baseObject) instanceof Spinner || !previous)
            return 0;
        const previousPrevious = current.previous(1);
        const currentDistance = withSliderTravelDistance ? current.lazyJumpDistance : current.jumpDistance;
        const previousDistance = withSliderTravelDistance ? previous.lazyJumpDistance : previous.jumpDistance;
        let currentVelocity = currentDistance / current.adjustedDeltaTime;
        if (previous.baseObject instanceof Slider && withSliderTravelDistance) {
            currentVelocity = Math.max(currentVelocity, (previous.baseObject.lazyTravelDistance + current.lazyJumpDistance) / current.adjustedDeltaTime);
        }
        const previousVelocity = previousDistance / previous.adjustedDeltaTime;
        let difficulty = currentVelocity * Math.sqrt(current.smallCircleBonus);
        const timeDifference = Math.max(current.adjustedDeltaTime, previous.adjustedDeltaTime) -
            Math.min(current.adjustedDeltaTime, previous.adjustedDeltaTime);
        difficulty *= 1 + Math.min(0.25, Math.pow(timeDifference / 50, 4));
        if (current.angle !== null && previous.angle !== null) {
            const angleDifference = Math.abs(current.angle - previous.angle);
            const angularVelocity = Math.sin(angleDifference / 2) * 180 / (current.adjustedDeltaTime * 0.1);
            difficulty *= 0.8 + Math.sqrt(angularVelocity / 270);
        }
        let overlapWeight = 1;
        if (current.index > 2) {
            overlapWeight = 1 - this._overlap(current, previous) *
                this._overlap(current, previousPrevious) *
                this._overlap(previous, previousPrevious);
        }
        if (current.angle !== null) {
            difficulty += currentVelocity * SnapAimEvaluator.angleAcuteness(current.angle) * overlapWeight;
        }
        if (Math.max(previousVelocity, currentVelocity) !== 0) {
            if (withSliderTravelDistance)
                currentVelocity = currentDistance / current.adjustedDeltaTime;
            const velocityDifference = Math.abs(previousVelocity - currentVelocity);
            const distanceRatio = smoothstep(velocityDifference / Math.max(previousVelocity, currentVelocity), 0, 1);
            const overlapVelocityBuff = Math.min(125 / Math.min(current.adjustedDeltaTime, previous.adjustedDeltaTime), velocityDifference);
            difficulty += overlapVelocityBuff * distanceRatio * overlapWeight * 0.52;
        }
        if (current.baseObject instanceof Slider && withSliderTravelDistance) {
            difficulty += current.travelDistance / current.travelTime;
        }
        return Math.pow(difficulty, 1.45) * smootherstep(currentDistance, 0, 50);
    }
    static _overlap(first, second) {
        const radius = first.baseObject.radius;
        const distance = first.baseObject.stackedStartPosition.fsubtract(second.baseObject.stackedStartPosition).flength();
        return Math.max(0, Math.min(1, 1 - Math.pow(Math.max(distance - radius, 0) / radius, 2)));
    }
}

class AimEvaluator {
    static evaluateDifficultyOf(current, withSliders, mods = new StandardModCombination()) {
        const standardCurrent = current;
        const snap = SnapAimEvaluator.evaluateDifficultyOf(standardCurrent, withSliders) * 70.9;
        const agility = AgilityEvaluator.evaluateDifficultyOf(standardCurrent) * 2.35;
        let flow = FlowAimEvaluator.evaluateDifficultyOf(standardCurrent, withSliders) * 242;
        let combinedSnap = Math.pow(Math.pow(snap, 1.2) + Math.pow(agility, 1.2), 1 / 1.2);
        const ratio = flow / combinedSnap;
        const snapProbability = ratio === 0 ? 0 : Number.isNaN(ratio)
            ? 1 : 1 / (1 + Math.exp(-7.27 * Math.log(ratio)));
        if (mods.any(StandardTouchDevice)) {
            combinedSnap = Math.pow(Math.pow(Math.pow(snap, 0.89), 1.2) + Math.pow(agility, 1.2), 1 / 1.2);
        }
        if (mods.any(StandardRelax)) {
            combinedSnap *= 0.75;
            flow *= 0.6;
        }
        const total = (combinedSnap * snapProbability + flow * (1 - snapProbability)) * 1.12;
        return total * (0.985 + Math.pow(Math.max(0, standardCurrent.overallDifficulty), 2) / 4000);
    }
}

class Skill extends Skill$1 {
    constructor() {
        super(...arguments);
        this._objectDifficulties = [];
    }
    process(current) {
        this._objectDifficulties.push(this._processObject(current));
    }
    get objectDifficulties() {
        return this._objectDifficulties;
    }
}

class StandardStrainSkill extends Skill {
    constructor(mods, decayWeight = 0.9, maxSectionLength = 400) {
        super(mods);
        this._currentSectionPeak = 0;
        this._currentSectionBegin = 0;
        this._currentSectionEnd = 0;
        this._strainPeaks = [];
        this._queuedStrains = [];
        this._totalLength = 0;
        this._finalPeak = null;
        this._decayWeight = decayWeight;
        this._maxSectionLength = maxSectionLength;
        this._maxStoredLength = 11 / (1 - decayWeight);
    }
    _processObject(current) {
        if (this._objectDifficulties.length === 0) {
            this._currentSectionBegin = current.startTime;
            this._currentSectionEnd = this._currentSectionBegin + this._maxSectionLength;
            this._currentSectionPeak = this._strainValueAt(current);
            return this._currentSectionPeak;
        }
        this._backfillPeaks(current);
        const currentStrain = this._strainValueAt(current);
        if (currentStrain > this._currentSectionPeak) {
            this._queuedStrains.length = 0;
            this._saveCurrentPeak(current.startTime - this._currentSectionBegin);
            this._currentSectionBegin = current.startTime;
            this._currentSectionEnd = this._currentSectionBegin + this._maxSectionLength;
            this._currentSectionPeak = currentStrain;
        }
        else {
            while (this._queuedStrains.length > 0 &&
                this._queuedStrains[this._queuedStrains.length - 1].value < currentStrain) {
                this._queuedStrains.pop();
            }
            this._queuedStrains.push({
                value: currentStrain,
                startTime: current.startTime,
            });
        }
        return currentStrain;
    }
    getCurrentStrainPeaks() {
        if (this._finalPeak === null) {
            this._finalPeak = this._makePeak(this._currentSectionPeak, this._currentSectionEnd - this._currentSectionBegin);
            this._insertPeak(this._finalPeak);
        }
        return this._strainPeaks;
    }
    countTopWeightedStrains(difficultyValue) {
        if (this._objectDifficulties.length === 0)
            return 0;
        const consistentTopStrain = difficultyValue * (1 - this._decayWeight);
        if (consistentTopStrain === 0)
            return this._objectDifficulties.length;
        return this._objectDifficulties.reduce((sum, strain) => {
            return sum + 1.1 / (1 + Math.exp(-10 * (strain / consistentTopStrain - 0.88)));
        }, 0);
    }
    _backfillPeaks(current) {
        while (current.startTime > this._currentSectionEnd) {
            this._saveCurrentPeak(this._currentSectionEnd - this._currentSectionBegin);
            this._currentSectionBegin = this._currentSectionEnd;
            if (this._queuedStrains.length > 0) {
                const queued = this._queuedStrains.shift();
                this._currentSectionEnd = queued.startTime + this._maxSectionLength;
                this._currentSectionPeak = Math.max(this._calculateInitialStrain(this._currentSectionBegin, current), queued.value);
            }
            else {
                this._currentSectionEnd = this._currentSectionBegin + this._maxSectionLength;
                this._currentSectionPeak = this._calculateInitialStrain(this._currentSectionBegin, current);
            }
        }
    }
    _saveCurrentPeak(sectionLength) {
        if (this._finalPeak !== null) {
            this._strainPeaks.splice(this._strainPeaks.indexOf(this._finalPeak), 1);
            this._finalPeak = null;
        }
        const peak = this._makePeak(this._currentSectionPeak, sectionLength);
        this._insertPeak(peak);
        this._totalLength += sectionLength;
        while (this._totalLength > this._maxStoredLength * this._maxSectionLength) {
            this._totalLength -= this._strainPeaks[this._strainPeaks.length - 1].sectionLength;
            this._strainPeaks.pop();
        }
    }
    _insertPeak(peak) {
        const index = this._strainPeaks.findIndex((stored) => stored.value < peak.value);
        this._strainPeaks.splice(index < 0 ? this._strainPeaks.length : index, 0, peak);
    }
    _makePeak(value, sectionLength) {
        const rounded = Math.round(sectionLength);
        const evenRounded = sectionLength - Math.floor(sectionLength) === 0.5 && rounded % 2 !== 0
            ? rounded - 1
            : rounded;
        return {
            value,
            sectionLength: evenRounded,
        };
    }
}

class Aim extends StandardStrainSkill {
    constructor(mods, includeSliders) {
        super(mods);
        this._currentStrain = 0;
        this._sliderStrains = [];
        this._includeSliders = includeSliders;
    }
    _calculateInitialStrain(time, current) {
        var _a, _b;
        return this._currentStrain * this._decay(time - ((_b = (_a = current.previous(0)) === null || _a === void 0 ? void 0 : _a.startTime) !== null && _b !== void 0 ? _b : 0));
    }
    _strainValueAt(current) {
        if (this._mods.any(StandardAutopilot))
            return 0;
        const standardCurrent = current;
        const decay = this._decay(standardCurrent.adjustedDeltaTime);
        const difficulty = AimEvaluator.evaluateDifficultyOf(standardCurrent, this._includeSliders, this._mods);
        this._currentStrain *= decay;
        this._currentStrain += difficulty * (1 - decay);
        if (standardCurrent.baseObject instanceof Slider)
            this._sliderStrains.push(this._currentStrain);
        return this._currentStrain;
    }
    _decay(ms) {
        return Math.pow(0.2, ms / 1000);
    }
    getDifficultSliders() {
        if (this._sliderStrains.length === 0)
            return 0;
        const maxStrain = Math.max(...this._sliderStrains);
        if (maxStrain === 0)
            return 0;
        return this._sliderStrains.reduce((sum, strain) => {
            return sum + 1 / (1 + Math.exp(-(strain / maxStrain * 12 - 6)));
        }, 0);
    }
    countTopWeightedSliders(difficultyValue) {
        if (this._sliderStrains.length === 0)
            return 0;
        const consistentTopStrain = difficultyValue * (1 - this._decayWeight);
        if (consistentTopStrain === 0)
            return 0;
        return this._sliderStrains.reduce((sum, strain) => {
            return sum + 1.1 / (1 + Math.exp(10 * (0.88 - strain / consistentTopStrain)));
        }, 0);
    }
    get difficultyValue() {
        let difficulty = 0;
        let time = 0;
        for (const strain of this._reducedStrainPeaks()) {
            const endTime = time + strain.sectionLength / this._maxSectionLength;
            const weight = Math.pow(this._decayWeight, time) - Math.pow(this._decayWeight, endTime);
            difficulty += strain.value * weight;
            time = endTime;
        }
        return difficulty / (1 - this._decayWeight);
    }
    _reducedStrainPeaks() {
        const strains = this.getCurrentStrainPeaks().filter((peak) => peak.value > 0);
        const chunkSize = 20;
        let time = 0;
        let skipCount = 0;
        while (strains.length > skipCount && time < 4000) {
            const strain = strains[skipCount];
            for (let addedTime = 0; addedTime < strain.sectionLength; addedTime += chunkSize) {
                const scale = Math.log10(1 + 9 * Math.min(1, (time + addedTime) / 4000));
                strains.push({
                    value: strain.value * (0.727 + (1 - 0.727) * scale),
                    sectionLength: Math.min(chunkSize, strain.sectionLength - addedTime),
                });
            }
            time += strain.sectionLength;
            skipCount++;
        }
        return strains.slice(skipCount).sort((a, b) => b.value - a.value);
    }
}

class FlashlightEvaluator {
    static evaluateDifficultyOf(current, hidden) {
        if (current.baseObject instanceof Spinner)
            return 0;
        const osuCurrent = current;
        const osuHitObject = osuCurrent.baseObject;
        const scalingFactor = 52 / osuHitObject.radius;
        let smallDistNerf = 1;
        let cumulativeStrainTime = 0;
        let result = 0;
        let angleRepeatCount = 0;
        let lastObj = osuCurrent;
        for (let i = 0; i < Math.min(current.index, 10); i++) {
            const currentObj = current.previous(i);
            const currentHitObject = currentObj.baseObject;
            cumulativeStrainTime += lastObj.adjustedDeltaTime;
            if (!(currentObj.baseObject instanceof Spinner)) {
                const jumpDistance = osuHitObject.stackedStartPosition
                    .fsubtract(currentHitObject.stackedEndPosition)
                    .flength();
                if (i === 0) {
                    smallDistNerf = Math.min(1, jumpDistance / 75);
                }
                const stackNerf = Math.min(1, (currentObj.lazyJumpDistance / scalingFactor) / 25);
                const opacity = osuCurrent.opacityAt(currentHitObject.startTime, hidden);
                const opacityBonus = 1 + this.MAX_OPACITY_BONUS * (1 - opacity);
                result += stackNerf * opacityBonus * scalingFactor * jumpDistance / cumulativeStrainTime;
                if (currentObj.angle !== null && osuCurrent.angle !== null) {
                    if (Math.abs(currentObj.angle - osuCurrent.angle) < 0.02) {
                        angleRepeatCount += Math.max(1 - 0.1 * i, 0);
                    }
                }
            }
            lastObj = currentObj;
        }
        result = Math.pow(smallDistNerf * result, 2.0);
        if (hidden)
            result *= 1 + this.HIDDEN_BONUS;
        result *= this.MIN_ANGLE_MULTIPLIER +
            (1 - this.MIN_ANGLE_MULTIPLIER) / (angleRepeatCount + 1);
        let sliderBonus = 0;
        if (osuCurrent.baseObject instanceof Slider) {
            const slider = osuCurrent.baseObject;
            const pixelTravelDistance = slider.lazyTravelDistance / scalingFactor;
            const max1 = Math.max(0, pixelTravelDistance / osuCurrent.travelTime - this.MIN_VELOCITY);
            sliderBonus = Math.pow(max1, 0.5);
            sliderBonus *= pixelTravelDistance;
            if (slider.repeats > 0) {
                sliderBonus /= (slider.repeats + 1);
            }
        }
        result += sliderBonus * this.SLIDER_MULTIPLIER;
        return result;
    }
}
FlashlightEvaluator.MAX_OPACITY_BONUS = 0.4;
FlashlightEvaluator.HIDDEN_BONUS = 0.2;
FlashlightEvaluator.MIN_VELOCITY = 0.5;
FlashlightEvaluator.SLIDER_MULTIPLIER = 1.3;
FlashlightEvaluator.MIN_ANGLE_MULTIPLIER = 0.2;

class ReadingEvaluator {
    static evaluateDifficultyOf(current, hidden) {
        if (current.baseObject instanceof Spinner || current.index === 0)
            return 0;
        const next = current.next(0);
        const velocity = Math.max(1, current.lazyJumpDistance / current.adjustedDeltaTime);
        const visibleDensity = this._currentVisibleObjectDensity(current);
        const pastInfluence = this._pastObjectDifficultyInfluence(current);
        const angleNerf = this._constantAngleNerfFactor(current);
        let futureInfluence = Math.sqrt(visibleDensity);
        if (next)
            futureInfluence *= this._smootherstep(next.lazyJumpDistance, 15, this.DISTANCE_THRESHOLD);
        const density = Math.pow(Math.max(0, Math.pow(pastInfluence + futureInfluence, 1.7) * 0.4 * angleNerf * velocity - 2.5), 0.45) * 2.4;
        const preempt = Math.pow(Math.max(0, 500 - current.preempt), 2.5) / 140000 * angleNerf * velocity;
        let hiddenDifficulty = 0;
        if (hidden) {
            const preemptFactor = Math.pow(current.preempt, 2.2) * 0.01;
            const densityFactor = Math.pow(visibleDensity + pastInfluence, 3.3) * 3;
            hiddenDifficulty = Math.pow((preemptFactor + densityFactor) * angleNerf * velocity * 0.01, 0.4) * 0.28;
            const previous = current.previous(0);
            if (previous && current.lazyJumpDistance === 0 &&
                current.opacityAt(previous.baseObject.startTime, true) === 0 &&
                previous.startTime > current.startTime - current.preempt) {
                hiddenDifficulty += 0.28 * 2500 / Math.pow(current.adjustedDeltaTime, 1.5);
            }
        }
        const difficulty = Math.pow(Math.pow(preempt, 1.5) + Math.pow(hiddenDifficulty, 1.5) + Math.pow(density, 1.5), 1 / 1.5);
        return difficulty / (1 - Math.pow(0.8, current.adjustedDeltaTime / 1000));
    }
    static _pastObjectDifficultyInfluence(current) {
        let influence = 0;
        for (let i = 0; i < current.index; ++i) {
            const previous = current.previous(i);
            if (!previous || current.startTime - previous.startTime > this.READING_WINDOW ||
                previous.startTime < current.startTime - current.preempt)
                break;
            influence += current.opacityAt(previous.baseObject.startTime, false) *
                this._smootherstep(previous.lazyJumpDistance, 15, this.DISTANCE_THRESHOLD) *
                this._timeNerf(current.startTime - previous.startTime);
        }
        return influence;
    }
    static _currentVisibleObjectDensity(current) {
        let density = 0;
        let next = current.next(0);
        while (next) {
            if (next.startTime - current.startTime > this.READING_WINDOW ||
                current.startTime < next.startTime - next.preempt)
                break;
            density += next.opacityAt(current.baseObject.startTime, false) *
                this._timeNerf(next.startTime - current.startTime);
            next = next.next(0);
        }
        return density;
    }
    static _constantAngleNerfFactor(current) {
        let constantAngleCount = 0;
        let index = 0;
        let currentTimeGap = 0;
        let previous0 = current;
        let previous1 = null;
        let previous2 = null;
        while (currentTimeGap < 2000) {
            const loop = current.previous(index);
            if (!loop)
                break;
            const longIntervalFactor = 1 - this._reverseLerp(loop.adjustedDeltaTime, 200, 2000);
            if (loop.angle !== null && current.angle !== null) {
                const difference = Math.abs(current.angle - loop.angle);
                let alternating = Math.PI;
                if (previous0.angle !== null && previous1 !== null && previous1.angle !== null &&
                    previous2 !== null && previous2.angle !== null) {
                    alternating = Math.abs(previous1.angle - loop.angle) +
                        Math.abs(previous2.angle - previous0.angle);
                    const weight = this._reverseLerp(Math.min(loop.angle, previous0.angle) * 180 / Math.PI, 20, 5) *
                        this._reverseLerp(Math.max(loop.angle, previous0.angle) * 180 / Math.PI, 60, 120);
                    alternating = Math.PI + (0.1 * alternating - Math.PI) * weight;
                }
                const stackFactor = this._smootherstep(loop.lazyJumpDistance, 0, 50);
                constantAngleCount += Math.cos(3 * Math.min(Math.PI / 6, Math.min(difference, alternating) * stackFactor)) * longIntervalFactor;
            }
            currentTimeGap = current.startTime - loop.startTime;
            index++;
            previous2 = previous1;
            previous1 = previous0;
            previous0 = loop;
        }
        return MathUtils.clamp(2 / constantAngleCount, 0.2, 1);
    }
    static _timeNerf(deltaTime) {
        return MathUtils.clamp(2 - deltaTime / (this.READING_WINDOW / 2), 0, 1);
    }
    static _reverseLerp(value, start, end) {
        return MathUtils.clamp((value - start) / (end - start), 0, 1);
    }
    static _smootherstep(value, start, end) {
        const x = this._reverseLerp(value, start, end);
        return x * x * x * (x * (6 * x - 15) + 10);
    }
}
ReadingEvaluator.READING_WINDOW = 3000;
ReadingEvaluator.DISTANCE_THRESHOLD = 150;

class Island {
    constructor(delta) {
        this.deltaCount = 1;
        this.occurrences = 1;
        this.delta = Math.max(delta, 25);
    }
    addDelta(delta) {
        if (this.delta === 2147483647)
            this.delta = Math.max(delta, 25);
        this.deltaCount++;
    }
    isSimilarPolarity(other, epsilon) {
        if (this.deltaCount <= 1 || other.deltaCount <= 1)
            return false;
        return Math.abs(this.delta - other.delta) < epsilon &&
            this.deltaCount % 2 === other.deltaCount % 2;
    }
    almostEquals(other, epsilon) {
        return Math.abs(this.delta - other.delta) < epsilon && this.deltaCount === other.deltaCount;
    }
}
class RhythmEvaluator {
    static evaluateDifficultyOf(current) {
        if (current.baseObject instanceof Spinner)
            return 0;
        const historicalNoteCount = Math.min(current.index, this.HISTORY_OBJECTS_MAX);
        if (historicalNoteCount < 3)
            return 1;
        const deltaEpsilon = current.hitWindowGreat * 0.3;
        const islands = [];
        let island = new Island(2147483647);
        let previousIsland = new Island(2147483647);
        let rhythmComplexitySum = 0;
        let startDifficulty = 0;
        let firstDeltaSwitch = false;
        let rhythmStart = 0;
        while (rhythmStart < historicalNoteCount - 2 &&
            current.startTime - current.previous(rhythmStart).startTime < this.HISTORY_TIME_MAX) {
            rhythmStart++;
        }
        let previous = current.previous(rhythmStart);
        let previousPrevious = current.previous(rhythmStart + 1);
        for (let i = rhythmStart; i > 0; --i) {
            const object = current.previous(i - 1);
            if (object.baseObject instanceof Spinner)
                continue;
            const timeDecay = (this.HISTORY_TIME_MAX - (current.startTime - object.startTime)) / this.HISTORY_TIME_MAX;
            const noteDecay = (historicalNoteCount - i) / historicalNoteCount;
            const historicalDecay = Math.min(noteDecay, timeDecay);
            const currentDelta = Math.max(object.deltaTime, 1e-7);
            const previousDelta = Math.max(previous.deltaTime, 1e-7);
            const deltaDifference = Math.abs(previousDelta - currentDelta);
            if (island.delta === 2147483647)
                island = new Island(Math.trunc(currentDelta));
            const deltaRatio = Math.max(previousDelta, currentDelta) / Math.min(previousDelta, currentDelta);
            const differenceMultiplier = MathUtils.clamp(2 - deltaRatio / 8, 0, 1);
            const windowPenalty = MathUtils.clamp((deltaDifference - deltaEpsilon) / deltaEpsilon, 0, 1);
            let effectiveDifficulty = this._effectiveDifficulty(deltaRatio) * windowPenalty * differenceMultiplier;
            if (previous.baseObject instanceof Slider) {
                const lazyDelta = object.minimumJumpTime;
                const lazyRatio = Math.max(lazyDelta, currentDelta) / Math.min(lazyDelta, currentDelta);
                const realDelta = object.lastObjectEndDeltaTime;
                const realRatio = Math.max(realDelta, currentDelta) / Math.min(realDelta, currentDelta);
                effectiveDifficulty = Math.min(effectiveDifficulty, this._effectiveDifficulty(lazyRatio), this._effectiveDifficulty(realRatio));
            }
            if (deltaDifference < deltaEpsilon)
                island.addDelta(Math.trunc(currentDelta));
            if (firstDeltaSwitch) {
                if (deltaDifference > deltaEpsilon) {
                    if (object.baseObject instanceof Slider)
                        effectiveDifficulty *= 0.5;
                    if (island.isSimilarPolarity(previousIsland, deltaEpsilon))
                        effectiveDifficulty *= 0.5;
                    if (Math.max(previousPrevious.deltaTime, 1e-7) > previousDelta + deltaEpsilon &&
                        previousDelta > currentDelta + deltaEpsilon)
                        effectiveDifficulty *= 0.125;
                    if (previousIsland.deltaCount === island.deltaCount)
                        effectiveDifficulty *= 0.5;
                    if (previousDelta > currentDelta + deltaEpsilon)
                        effectiveDifficulty *= 0.65;
                    let found = false;
                    for (const existing of islands) {
                        if (!existing.almostEquals(island, deltaEpsilon))
                            continue;
                        if (previousIsland.almostEquals(island, deltaEpsilon))
                            existing.occurrences++;
                        const power = 2.75 / (1 + Math.exp(0.24 * (58.33 - island.delta)));
                        effectiveDifficulty *= Math.min(3 / existing.occurrences, Math.pow(1 / existing.occurrences, power));
                        found = true;
                        break;
                    }
                    if (!found && island.deltaCount > 0)
                        islands.push(island);
                    effectiveDifficulty *= 1 - previous.calculateDoubleTapFeasibility(object) * 0.75;
                    rhythmComplexitySum += island.deltaCount > 1
                        ? Math.sqrt(effectiveDifficulty * startDifficulty) * historicalDecay
                        : 0.7 * historicalDecay;
                    startDifficulty = effectiveDifficulty;
                    if (previousDelta + deltaEpsilon < currentDelta)
                        firstDeltaSwitch = false;
                    previousIsland = island;
                    island = new Island(Math.trunc(currentDelta));
                }
            }
            else if (previousDelta > currentDelta + deltaEpsilon) {
                firstDeltaSwitch = true;
                if (object.baseObject instanceof Slider)
                    effectiveDifficulty *= 0.6;
                if (previous.baseObject instanceof Slider)
                    effectiveDifficulty *= 0.6;
                startDifficulty = effectiveDifficulty;
                island = new Island(Math.trunc(currentDelta));
            }
            previousPrevious = previous;
            previous = object;
        }
        rhythmComplexitySum *= MathUtils.clamp((island.deltaCount - 22) / (3 - 22), 0, 1);
        return Math.sqrt(4 + rhythmComplexitySum * this.RHYTHM_MULTIPLIER) / 2;
    }
    static _effectiveDifficulty(deltaRatio) {
        const fraction = deltaRatio - Math.trunc(deltaRatio);
        const x = MathUtils.clamp((0.5 - Math.abs(fraction - 0.5)) * 2, 0, 1);
        const bellCurve = x * x * (3 - 2 * x);
        return 1 + 26 * Math.min(0.5, bellCurve);
    }
}
RhythmEvaluator.HISTORY_TIME_MAX = 5000;
RhythmEvaluator.HISTORY_OBJECTS_MAX = 32;
RhythmEvaluator.RHYTHM_MULTIPLIER = 0.95;

class SpeedEvaluator {
    static evaluateDifficultyOf(current) {
        if (current.baseObject instanceof Spinner)
            return 0;
        let strainTime = current.adjustedDeltaTime;
        const next = current.next(0);
        const doubleTapFeasibility = 1 - current.calculateDoubleTapFeasibility(next);
        strainTime /= MathUtils.clamp((strainTime / current.hitWindowGreat) / 0.93, 0.92, 1);
        let speedBonus = 0;
        if (60000 / (strainTime * 4) > 200) {
            speedBonus = 0.75 * Math.pow((75 - strainTime) / 40, 2);
        }
        const speedDifficulty = (1 + speedBonus) * 1000 / strainTime;
        const highBpmBonus = 1 / (1 - Math.pow(0.3, current.adjustedDeltaTime / 1000));
        return speedDifficulty * highBpmBonus * doubleTapFeasibility;
    }
}

class Flashlight extends StrainSkill {
    constructor(mods, totalObjects) {
        super(mods);
        this._currentStrain = 0;
        this._totalObjects = totalObjects;
        this._hasHiddenMod = mods.any(StandardHidden);
    }
    _strainDecay(ms) {
        return Math.pow(Flashlight.STRAIN_DECAY_BASE, ms / 1000);
    }
    _calculateInitialStrain(time, current) {
        var _a, _b;
        return this._currentStrain * this._strainDecay(time - ((_b = (_a = current.previous(0)) === null || _a === void 0 ? void 0 : _a.startTime) !== null && _b !== void 0 ? _b : 0));
    }
    _strainValueAt(current) {
        if (!this._mods.any(StandardFlashlight))
            return 0;
        this._currentStrain *= this._strainDecay(current.deltaTime);
        let flashlightValue = FlashlightEvaluator
            .evaluateDifficultyOf(current, this._hasHiddenMod);
        if (this._mods.any(StandardTouchDevice))
            flashlightValue = Math.pow(flashlightValue, 0.9);
        if (this._mods.any(StandardRelax))
            flashlightValue *= 0.7;
        if (this._mods.any(StandardAutopilot))
            flashlightValue *= 0.4;
        const standardCurrent = current;
        flashlightValue *= 0.985 + Math.pow(Math.max(0, standardCurrent.overallDifficulty), 2) / 4000;
        this._currentStrain += flashlightValue * Flashlight.SKILL_MULTIPLIER;
        return this._currentStrain;
    }
    get difficultyValue() {
        const strainSum = [...this.getCurrentStrainPeaks()].reduce((p, c) => p + c);
        return strainSum * (0.7 + 0.1 * Math.min(1, this._totalObjects / 200) +
            (this._totalObjects > 200 ? 0.2 * Math.min(1, (this._totalObjects - 200) / 200) : 0));
    }
}
Flashlight.SKILL_MULTIPLIER = 0.058;
Flashlight.STRAIN_DECAY_BASE = 0.15;

class HarmonicSkill extends Skill {
    constructor() {
        super(...arguments);
        this._objectWeightSum = 0;
    }
    get _harmonicScale() {
        return 1;
    }
    get _decayExponent() {
        return 0.9;
    }
    _processObject(current) {
        return this._objectDifficultyOf(current);
    }
    _getTransformedDifficulties(difficulties) {
        return difficulties;
    }
    get difficultyValue() {
        this._objectWeightSum = 0;
        const difficulties = this._getTransformedDifficulties([...this._objectDifficulties])
            .filter((value) => value > 0)
            .sort((a, b) => b - a);
        let difficulty = 0;
        difficulties.forEach((value, index) => {
            const scale = this._harmonicScale / (1 + index);
            const weight = (1 + scale) / (Math.pow(index, this._decayExponent) + 1 + scale);
            this._objectWeightSum += weight;
            difficulty += value * weight;
        });
        return difficulty;
    }
    countTopWeightedObjectDifficulties(difficultyValue) {
        if (this._objectWeightSum === 0)
            return 0;
        const consistentTopObject = difficultyValue / this._objectWeightSum;
        if (consistentTopObject === 0)
            return 0;
        return this._objectDifficulties.reduce((sum, value) => {
            const logistic = 1.1 / (1 + Math.exp(10 * (0.88 - value / consistentTopObject)));
            return sum + logistic;
        }, 0);
    }
    static difficultyToPerformance(difficulty) {
        return 4 * Math.pow(difficulty, 3);
    }
}

class Reading extends HarmonicSkill {
    constructor() {
        super(...arguments);
        this._currentStrain = 0;
        this._objects = [];
    }
    _objectDifficultyOf(current) {
        this._objects.push(current);
        const standardCurrent = current;
        const decay = Math.pow(0.8, current.deltaTime / 1000);
        let difficulty = ReadingEvaluator.evaluateDifficultyOf(standardCurrent, this._mods.any(StandardHidden));
        if (this._mods.any(StandardTouchDevice))
            difficulty = Math.pow(difficulty, 0.89);
        if (this._mods.any(StandardRelax))
            difficulty *= 0.4;
        if (this._mods.any(StandardAutopilot))
            difficulty *= 0.1;
        difficulty *= 0.825 + Math.pow(Math.max(0, standardCurrent.overallDifficulty), 2.2) / 1125;
        this._currentStrain *= decay;
        this._currentStrain += difficulty * (1 - decay) * 2.5;
        return this._currentStrain;
    }
    _getTransformedDifficulties(difficulties) {
        const positive = difficulties.filter((value) => value > 0);
        if (this._objects.length === 0)
            return positive;
        const reducedDuration = this._objects[0].startTime + 60000;
        const reducedNoteCount = this._objects.findIndex((object) => object.startTime > reducedDuration);
        const count = reducedNoteCount < 0 ? this._objects.length : reducedNoteCount;
        for (let i = 0; i < Math.min(positive.length, count); ++i) {
            positive[i] *= Math.log10(1 + 9 * i / count);
        }
        return positive;
    }
    countTopWeightedObjectDifficulties(difficultyValue) {
        if (this._objectDifficulties.length === 0 || this._objectWeightSum === 0)
            return 0;
        const consistentTopObject = difficultyValue / this._objectWeightSum;
        if (consistentTopObject === 0)
            return 0;
        return this._objectDifficulties.reduce((sum, value) => {
            return sum + 1.1 / (1 + Math.exp(5 * (1.15 - value / consistentTopObject)));
        }, 0);
    }
}

class Speed extends HarmonicSkill {
    constructor() {
        super(...arguments);
        this._currentStrain = 0;
        this._sliderStrains = [];
    }
    get _harmonicScale() {
        return 20;
    }
    _objectDifficultyOf(current) {
        if (this._mods.any(StandardRelax))
            return 0;
        const standardCurrent = current;
        const decay = Math.pow(0.3, standardCurrent.adjustedDeltaTime / 1000);
        let difficulty = SpeedEvaluator.evaluateDifficultyOf(standardCurrent);
        if (this._mods.any(StandardAutopilot))
            difficulty *= 0.5;
        this._currentStrain *= decay;
        this._currentStrain += difficulty * (1 - decay) * 1.16;
        const totalStrain = this._currentStrain * RhythmEvaluator.evaluateDifficultyOf(standardCurrent);
        if (standardCurrent.baseObject instanceof Slider)
            this._sliderStrains.push(totalStrain);
        return totalStrain;
    }
    relevantObjectCount() {
        if (this._objectDifficulties.length === 0)
            return 0;
        const maxStrain = Math.max(...this._objectDifficulties);
        if (maxStrain === 0)
            return 0;
        return this._objectDifficulties.reduce((sum, strain) => {
            return sum + 1 / (1 + Math.exp(-(strain / maxStrain * 12 - 6)));
        }, 0);
    }
    countTopWeightedSliders(difficultyValue) {
        if (this._sliderStrains.length === 0 || this._objectWeightSum === 0)
            return 0;
        const consistentTopObject = difficultyValue / this._objectWeightSum;
        if (consistentTopObject === 0)
            return 0;
        return this._sliderStrains.reduce((sum, strain) => {
            return sum + 1.1 / (1 + Math.exp(10 * (0.88 - strain / consistentTopObject)));
        }, 0);
    }
}

function erf(value) {
    if (value === 0)
        return 0;
    if (value === Infinity)
        return 1;
    if (value === -Infinity)
        return -1;
    if (Number.isNaN(value))
        return NaN;
    const t = 1 / (1 + 0.3275911 * Math.abs(value));
    const tau = t * (0.254829592 + t * (-0.284496736 + t *
        (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
    const result = 1 - tau * Math.exp(-value * value);
    return value >= 0 ? result : -result;
}
function erfInv(value) {
    if (value <= -1)
        return -Infinity;
    if (value >= 1)
        return Infinity;
    if (value === 0)
        return 0;
    const sign = Math.sign(value);
    const x = Math.abs(value);
    const a = 0.147;
    const ln = Math.log(1 - x * x);
    const t1 = 2 / (Math.PI * a) + ln / 2;
    const t2 = ln / a;
    const baseApprox = Math.sqrt(t1 * t1 - t2) - t1;
    const correction = x >= 0.85 ? Math.pow((x - 0.85) / 0.293, 8) : 0;
    return sign * (Math.sqrt(baseApprox) + correction);
}
function norm(exponent, ...values) {
    return Math.pow(values.reduce((sum, value) => sum + Math.pow(value, exponent), 0), 1 / exponent);
}
function cognitionValue(reading, flashlight) {
    if (reading <= 0)
        return flashlight;
    if (flashlight <= 0)
        return reading;
    const flashlightFactor = Math.max(0.25, Math.min(1, flashlight / reading));
    return norm(1.1, reading, flashlight * flashlightFactor);
}

function roundToEven(value) {
    const integer = Math.floor(value);
    const fraction = value - integer;
    return fraction === 0.5 ? integer + (integer % 2 === 0 ? 0 : 1) : Math.round(value);
}
function spinnerHalfSpins(spinner) {
    const duration = spinner.duration / 1000;
    const halfSpins = Math.trunc(duration * 477 / 60 * 2);
    const beforeBonus = Math.trunc(duration * 3) + 3;
    const fullSpins = Math.trunc(halfSpins / 2);
    const bonusSpins = Math.max(0, Math.trunc((halfSpins - beforeBonus) / 2) - Math.trunc(fullSpins / 2));
    return {
        fullSpins,
        bonusSpins,
    };
}
function baseMultiplier(beatmap) {
    const objects = beatmap.hitObjects;
    if (objects.length === 0)
        return 0;
    const breaks = beatmap.events.breaks.reduce((sum, event) => sum + roundToEven(event.endTime) - roundToEven(event.startTime), 0);
    const drainLength = Math.trunc((roundToEven(objects[objects.length - 1].startTime) -
        roundToEven(objects[0].startTime) - breaks) / 1000);
    const ratio = drainLength === 0 ? 16 : Math.max(0, Math.min(objects.length / drainLength * 8, 16));
    const difficulty = beatmap.difficulty;
    return roundToEven((difficulty.drainRate + difficulty.overallDifficulty +
        difficulty.circleSize + ratio) / 38 * 5);
}
function calculateLegacyScoreAttributes(beatmap) {
    var _a;
    const multiplier = baseMultiplier((_a = beatmap.base) !== null && _a !== void 0 ? _a : beatmap);
    let nestedScore = 0;
    let combo = 0;
    let comboScore = 0;
    const scoreMainObject = () => {
        comboScore += Math.trunc(Math.max(0, combo - 1) * 12 * multiplier);
        combo++;
    };
    for (const object of beatmap.hitObjects) {
        if (object instanceof Slider) {
            nestedScore += (2 + object.repeats) * 30 +
                object.nestedHitObjects.filter((nested) => nested instanceof SliderTick).length * 10;
            combo += object.nestedHitObjects.length;
            comboScore += Math.trunc(Math.max(0, combo - 1) * 12 * multiplier);
        }
        else if (object instanceof Spinner) {
            const { fullSpins, bonusSpins } = spinnerHalfSpins(object);
            nestedScore += fullSpins * 100 + bonusSpins * 1000;
            scoreMainObject();
        }
        else if (object instanceof Circle) {
            scoreMainObject();
        }
    }
    return {
        nestedScorePerObject: beatmap.hitObjects.length > 0 ? nestedScore / beatmap.hitObjects.length : 0,
        legacyScoreBaseMultiplier: multiplier,
        maximumLegacyComboScore: comboScore,
    };
}

class StandardDifficultyCalculator extends DifficultyCalculator {
    constructor() {
        super(...arguments);
        this._DIFFICULTY_MULTIPLIER = 0.0675;
    }
    _createDifficultyAttributes(beatmap, mods, skills, clockRate) {
        if (beatmap.hitObjects.length === 0) {
            return new StandardDifficultyAttributes(mods, 0);
        }
        const aim = skills[0];
        const aimWithoutSliders = skills[1];
        const speed = skills[2];
        const reading = skills[3];
        const aimValue = aim.difficultyValue;
        const aimWithoutSlidersValue = aimWithoutSliders.difficultyValue;
        const speedValue = speed.difficultyValue;
        const readingValue = reading.difficultyValue;
        const aimRating = Math.pow(aimValue, 0.63) * 0.02275;
        const aimRatingNoSliders = Math.pow(aimWithoutSlidersValue, 0.63) * 0.02275;
        const speedRating = Math.sqrt(speedValue) * this._DIFFICULTY_MULTIPLIER;
        const readingRating = Math.sqrt(readingValue) * this._DIFFICULTY_MULTIPLIER;
        const flashlightRating = mods.any(StandardFlashlight)
            ? Math.sqrt(skills[4].difficultyValue) * this._DIFFICULTY_MULTIPLIER : 0;
        const speedNoteCount = speed.relevantObjectCount();
        const sliderFactor = aimRating > 0 ? aimRatingNoSliders / aimRating : 1;
        const baseAimPerformance = 4 * Math.pow(aimRating, 3);
        const baseSpeedPerformance = 4 * Math.pow(speedRating, 3);
        const baseReadingPerformance = 4 * Math.pow(readingRating, 3);
        const baseFlashlightPerformance = 25 * Math.pow(flashlightRating, 2);
        const cognitionPerformance = cognitionValue(baseReadingPerformance, baseFlashlightPerformance);
        const basePerformance = norm(1.1, baseAimPerformance, baseSpeedPerformance, cognitionPerformance);
        const starRating = Math.cbrt(basePerformance * 1.12);
        const approachRate = beatmap.difficulty.approachRate;
        const preempt = DifficultyRange.map(approachRate, 1800, 1200, 450) / clockRate;
        const circles = beatmap.hitObjects.filter((h) => h instanceof Circle);
        const sliders = beatmap.hitObjects.filter((h) => h instanceof Slider);
        const spinners = beatmap.hitObjects.filter((h) => h instanceof Spinner);
        const nested = sliders.reduce((sum, slider) => sum + slider.nestedHitObjects.length, 0);
        const hitWindows = new StandardHitWindows();
        hitWindows.setDifficulty(beatmap.difficulty.overallDifficulty);
        const hitWindowGreat = hitWindows.windowFor(HitResult.Great) / clockRate;
        const hitWindowOk = hitWindows.windowFor(HitResult.Ok) / clockRate;
        const hitWindowMeh = hitWindows.windowFor(HitResult.Meh) / clockRate;
        const legacyScore = calculateLegacyScoreAttributes(beatmap);
        const attributes = new StandardDifficultyAttributes(mods, starRating);
        attributes.aimDifficulty = aimRating;
        attributes.aimDifficultSliderCount = aim.getDifficultSliders();
        attributes.aimDifficultStrainCount = aim.countTopWeightedStrains(aimValue);
        attributes.speedDifficulty = speedRating;
        attributes.speedDifficultStrainCount = speed.countTopWeightedObjectDifficulties(speedValue);
        attributes.readingDifficulty = readingRating;
        attributes.readingDifficultNoteCount = reading.countTopWeightedObjectDifficulties(readingValue);
        attributes.speedNoteCount = speedNoteCount;
        attributes.flashlightDifficulty = flashlightRating;
        attributes.sliderFactor = sliderFactor;
        const aimWithoutSlidersTopWeightedSliders = aimWithoutSliders.countTopWeightedSliders(aimWithoutSlidersValue);
        const aimWithoutSlidersStrains = aimWithoutSliders.countTopWeightedStrains(aimWithoutSlidersValue);
        const speedTopWeightedSliders = speed.countTopWeightedSliders(speedValue);
        attributes.aimTopWeightedSliderFactor = aimWithoutSlidersTopWeightedSliders /
            Math.max(1, aimWithoutSlidersStrains - aimWithoutSlidersTopWeightedSliders);
        attributes.speedTopWeightedSliderFactor = speedTopWeightedSliders /
            Math.max(1, attributes.speedDifficultStrainCount - speedTopWeightedSliders);
        attributes.hitCircleCount = circles.length;
        attributes.sliderCount = sliders.length;
        attributes.spinnerCount = spinners.length;
        attributes.nestedScorePerObject = legacyScore.nestedScorePerObject;
        attributes.legacyScoreBaseMultiplier = legacyScore.legacyScoreBaseMultiplier;
        attributes.maximumLegacyComboScore = legacyScore.maximumLegacyComboScore;
        attributes.maxCombo = circles.length + spinners.length + nested;
        attributes.drainRate = beatmap.difficulty.drainRate;
        attributes.overallDifficulty = (79.5 - hitWindowGreat) / 6;
        attributes.greatHitWindow = hitWindowGreat;
        attributes.okHitWindow = hitWindowOk;
        attributes.mehHitWindow = hitWindowMeh;
        attributes.approachRate = preempt > 1200
            ? (1800 - preempt) / 120
            : (1200 - preempt) / 150 + 5;
        return attributes;
    }
    _createDifficultyHitObjects(beatmap, clockRate) {
        const difficultyObjects = [];
        for (let i = 1; i < beatmap.hitObjects.length; ++i) {
            const last = beatmap.hitObjects[i - 1];
            const current = beatmap.hitObjects[i];
            const object = new StandardDifficultyHitObject(current, last, clockRate, difficultyObjects, difficultyObjects.length);
            difficultyObjects.push(object);
        }
        return difficultyObjects;
    }
    _createSkills(beatmap, mods) {
        return [
            new Aim(mods, true),
            new Aim(mods, false),
            new Speed(mods),
            new Reading(mods),
            new Flashlight(mods, beatmap.hitObjects.length),
        ];
    }
    get difficultyMods() {
        return [
            new StandardDoubleTime(),
            new StandardHalfTime(),
            new StandardEasy(),
            new StandardHardRock(),
            new StandardTouchDevice(),
            new StandardHidden(),
            new StandardFlashlight(),
        ];
    }
}

class StandardPerformanceCalculator extends PerformanceCalculator {
    constructor(ruleset, attributes, score) {
        super(ruleset, attributes, score);
        this._mods = new StandardModCombination();
        this._scoreMaxCombo = 0;
        this._countGreat = 0;
        this._countOk = 0;
        this._countMeh = 0;
        this._countMiss = 0;
        this._countSliderTickMiss = 0;
        this._countSliderEndsDropped = 0;
        this._accuracy = 1;
        this._legacyTotalScore = null;
        this._effectiveMissCount = 0;
        this._speedDeviation = null;
        this._aimEstimatedSliderBreaks = 0;
        this._speedEstimatedSliderBreaks = 0;
        this._addParams(attributes, score);
    }
    calculateAttributes(attributes, score) {
        this._addParams(attributes, score);
        if (!this.attributes)
            return new StandardPerformanceAttributes(this._mods, 0);
        const difficulty = this.attributes;
        const comboMisses = this._calculateComboBasedEstimatedMissCount(difficulty);
        const estimatedMisses = this._usingClassicSliderAccuracy && !this._mods.any(StandardScoreV2) &&
            this._legacyTotalScore !== null
            ? this._calculateLegacyScoreEstimatedMissCount(difficulty) : comboMisses;
        this._effectiveMissCount = Math.min(this._totalHits, Math.max(this._countMiss, estimatedMisses));
        this._speedDeviation = this._calculateSpeedDeviation(difficulty);
        this._aimEstimatedSliderBreaks = this._effectiveMissCount > 0
            ? this._calculateEstimatedSliderBreaks(difficulty.aimTopWeightedSliderFactor, difficulty) : 0;
        this._speedEstimatedSliderBreaks = this._effectiveMissCount > 0
            ? this._calculateEstimatedSliderBreaks(difficulty.speedTopWeightedSliderFactor, difficulty) : 0;
        let multiplier = StandardPerformanceCalculator.PERFORMANCE_BASE_MULTIPLIER;
        if (this._mods.any(StandardNoFail))
            multiplier *= Math.max(0.9, 1 - 0.02 * this._effectiveMissCount);
        if (this._mods.any(StandardSpunOut) && this._totalHits > 0) {
            multiplier *= 1 - Math.pow(difficulty.spinnerCount / this._totalHits, 0.85);
        }
        if (this._mods.any(StandardRelax)) {
            const od = difficulty.overallDifficulty;
            const okMultiplier = 0.75 * Math.max(0, od > 0 ? 1 - od / 13.33 : 1);
            const mehMultiplier = Math.max(0, od > 0 ? 1 - Math.pow(od / 13.33, 5) : 1);
            this._effectiveMissCount = Math.min(this._totalHits, this._effectiveMissCount + this._countOk * okMultiplier + this._countMeh * mehMultiplier);
        }
        const aim = this._computeAimValue(difficulty);
        const speed = this._computeSpeedValue(difficulty);
        const accuracy = this._computeAccuracyValue(difficulty);
        const reading = this._computeReadingValue(difficulty);
        const flashlight = this._computeFlashlightValue(difficulty);
        const total = norm(1.1, aim, speed, accuracy, cognitionValue(reading, flashlight)) * multiplier;
        const performance = new StandardPerformanceAttributes(this._mods, total);
        performance.aimPerformance = aim;
        performance.speedPerformance = speed;
        performance.accuracyPerformance = accuracy;
        performance.readingPerformance = reading;
        performance.flashlightPerformance = flashlight;
        performance.effectiveMissCount = this._effectiveMissCount;
        performance.speedDeviation = this._speedDeviation;
        return performance;
    }
    _computeAimValue(attributes) {
        if (this._mods.any(StandardAutopilot))
            return 0;
        let aimDifficulty = attributes.aimDifficulty;
        if (attributes.sliderCount > 0 && attributes.aimDifficultSliderCount > 0) {
            const improperlyFollowed = Math.max(0, Math.min(attributes.aimDifficultSliderCount, this._usingClassicSliderAccuracy
                ? Math.min(this._totalImperfectHits, attributes.maxCombo - this._scoreMaxCombo)
                : this._countSliderEndsDropped + this._countSliderTickMiss));
            const sliderNerf = (1 - attributes.sliderFactor) *
                Math.pow(1 - improperlyFollowed / attributes.aimDifficultSliderCount, 3) + attributes.sliderFactor;
            aimDifficulty *= sliderNerf;
        }
        let value = 4 * Math.pow(aimDifficulty, 3);
        const lengthBonus = 0.95 + 0.35 * Math.min(1, this._totalHits / 2000) +
            (this._totalHits > 2000 ? Math.log10(this._totalHits / 2000) * 0.5 : 0);
        value *= lengthBonus;
        if (this._effectiveMissCount > 0) {
            const relevantMisses = Math.min(this._effectiveMissCount + this._aimEstimatedSliderBreaks, this._totalImperfectHits + this._countSliderTickMiss);
            value *= this._missPenalty(relevantMisses, attributes.aimDifficultStrainCount);
        }
        if (this._mods.any(StandardBlinds)) {
            value *= 1.3 + (this._totalHits * (0.0016 / (1 + 2 * this._effectiveMissCount)) *
                Math.pow(this._accuracy, 16)) * (1 - 0.003 * attributes.drainRate * attributes.drainRate);
        }
        else if (this._mods.any(StandardTraceable)) {
            value *= 1 + this._calculateTraceableBonus(attributes);
        }
        return value * this._accuracy;
    }
    _computeSpeedValue(attributes) {
        if (this._mods.any(StandardRelax) || this._speedDeviation === null)
            return 0;
        let value = 4 * Math.pow(attributes.speedDifficulty, 3);
        if (this._effectiveMissCount > 0) {
            const relevantMisses = Math.min(this._effectiveMissCount + this._speedEstimatedSliderBreaks, this._totalImperfectHits + this._countSliderTickMiss);
            value *= this._missPenalty(relevantMisses, attributes.speedDifficultStrainCount);
        }
        if (this._mods.any(StandardBlinds))
            value *= 1.12;
        value *= this._speedHighDeviationNerf(attributes);
        const effectiveHitWindow = 20 * Math.pow(4 / attributes.speedDifficulty, 0.35);
        const effectiveAccuracy = erf(effectiveHitWindow / this._speedDeviation);
        return value * Math.pow(effectiveAccuracy, 2);
    }
    _computeAccuracyValue(attributes) {
        if (this._mods.any(StandardRelax))
            return 0;
        const accuracyObjects = attributes.hitCircleCount +
            (this._usingClassicSliderAccuracy && !this._mods.any(StandardScoreV2) ? 0 : attributes.sliderCount);
        const betterAccuracy = accuracyObjects > 0 ? Math.max(0, ((this._countGreat - Math.max(this._totalHits - accuracyObjects, 0)) * 6 +
            this._countOk * 2 + this._countMeh) / (accuracyObjects * 6)) : 0;
        let value = Math.pow(1.52163, attributes.overallDifficulty) *
            Math.pow(betterAccuracy, 24) * 2.83;
        value *= accuracyObjects < 1000 ? Math.pow(accuracyObjects / 1000, 0.3)
            : Math.pow(accuracyObjects / 1000, 0.1);
        if (this._mods.any(StandardBlinds))
            value *= 1.14;
        else if (this._mods.any(StandardTraceable)) {
            value *= 1 + 0.08 * reverseLerp(attributes.approachRate, 11.5, 10);
        }
        return value;
    }
    _computeFlashlightValue(attributes) {
        if (!this._mods.any(StandardFlashlight))
            return 0;
        let value = 25 * Math.pow(attributes.flashlightDifficulty, 2);
        if (this._effectiveMissCount > 0) {
            value *= 0.97 * Math.pow(1 - Math.pow(this._effectiveMissCount / this._totalHits, 0.775), Math.pow(this._effectiveMissCount, 0.875));
        }
        value *= this._comboScalingFactor(attributes);
        return value * (0.5 + this._accuracy / 2);
    }
    _computeReadingValue(attributes) {
        let value = 4 * Math.pow(attributes.readingDifficulty, 3);
        if (this._effectiveMissCount > 0) {
            value *= this._missPenalty(this._effectiveMissCount + this._aimEstimatedSliderBreaks, attributes.readingDifficultNoteCount);
        }
        return value * Math.pow(this._accuracy, 3);
    }
    _calculateComboBasedEstimatedMissCount(attributes) {
        if (attributes.sliderCount <= 0)
            return this._countMiss;
        let misses = this._countMiss;
        if (this._usingClassicSliderAccuracy) {
            const likelyTailPortion = 0.04 + 0.06 *
                Math.pow(Math.min(attributes.aimTopWeightedSliderFactor, 1), 2);
            const fullComboThreshold = attributes.maxCombo -
                Math.min(4 + likelyTailPortion * attributes.sliderCount, attributes.sliderCount);
            if (this._scoreMaxCombo < fullComboThreshold) {
                misses = fullComboThreshold / Math.max(1, this._scoreMaxCombo);
            }
            misses = Math.min(misses, this._totalImperfectHits);
            const possibleBreaks = Math.min(attributes.sliderCount, Math.trunc((attributes.maxCombo - this._scoreMaxCombo) / 2));
            return misses - this._countMiss > possibleBreaks ? this._countMiss + possibleBreaks : misses;
        }
        const fullComboThreshold = attributes.maxCombo - this._countSliderEndsDropped;
        if (this._scoreMaxCombo < fullComboThreshold)
            misses = fullComboThreshold / Math.max(1, this._scoreMaxCombo);
        return Math.min(misses, this._countSliderTickMiss + this._countMiss);
    }
    _calculateLegacyScoreEstimatedMissCount(attributes) {
        if (attributes.maxCombo === 0 || this._legacyTotalScore === null)
            return 0;
        const multiplier = attributes.legacyScoreBaseMultiplier * this._legacyScoreMultiplier();
        const rawComboScore = attributes.maximumLegacyComboScore /
            (12 * attributes.legacyScoreBaseMultiplier);
        const relevantComboPerObject = (attributes.maxCombo - 2) * attributes.maxCombo /
            Math.max(attributes.maxCombo + 2 * (rawComboScore - 1), 1);
        const maximumMissCount = this._calculateMaximumLegacyMissCount(attributes);
        const scoreDuringMaxCombo = this._calculateScoreAtCombo(this._scoreMaxCombo, relevantComboPerObject, multiplier, attributes);
        const remainingScore = this._legacyTotalScore - scoreDuringMaxCombo;
        if (remainingScore <= 0)
            return maximumMissCount;
        const expectedRemainingScore = this._calculateScoreAtCombo(attributes.maxCombo - this._scoreMaxCombo, relevantComboPerObject, multiplier, attributes);
        return Math.min(Math.max(expectedRemainingScore / remainingScore, 1), maximumMissCount);
    }
    _calculateScoreAtCombo(combo, relevantComboPerObject, multiplier, attributes) {
        const estimatedObjects = combo / relevantComboPerObject - 1;
        let comboScore = relevantComboPerObject > 0
            ? (2 * (relevantComboPerObject - 1) + (estimatedObjects - 1) * relevantComboPerObject) * estimatedObjects / 2 : 0;
        comboScore *= this._accuracy * 12 * multiplier;
        const objectsHit = this._totalSuccessfulHits * combo / attributes.maxCombo;
        const nonComboScore = (300 + attributes.nestedScorePerObject) * this._accuracy * objectsHit;
        return comboScore + nonComboScore;
    }
    _calculateMaximumLegacyMissCount(attributes) {
        if (attributes.sliderCount <= 0)
            return this._countMiss;
        const likelyTailPortion = 0.04 + 0.06 *
            Math.pow(Math.min(attributes.aimTopWeightedSliderFactor, 1), 2);
        const fullComboThreshold = attributes.maxCombo -
            Math.min(4 + likelyTailPortion * attributes.sliderCount, attributes.sliderCount);
        let misses = this._scoreMaxCombo < fullComboThreshold
            ? Math.pow(fullComboThreshold / Math.max(1, this._scoreMaxCombo), 2.5) : 0;
        misses = Math.min(misses, this._totalImperfectHits);
        const possibleBreaks = Math.min(attributes.sliderCount, Math.trunc((attributes.maxCombo - this._scoreMaxCombo) / 2));
        return misses - this._countMiss > possibleBreaks ? this._countMiss + possibleBreaks : misses;
    }
    _legacyScoreMultiplier() {
        if (this._mods.any(StandardRelax) || this._mods.any(StandardAutopilot))
            return 0;
        let multiplier = 1;
        if (this._mods.any(StandardNoFail))
            multiplier *= 0.5;
        if (this._mods.any(StandardEasy))
            multiplier *= 0.5;
        if (this._mods.any(StandardHalfTime) || this._mods.any(StandardDaycore))
            multiplier *= 0.3;
        if (this._mods.any(StandardHidden))
            multiplier *= 1.06;
        if (this._mods.any(StandardHardRock))
            multiplier *= 1.06;
        if (this._mods.any(StandardDoubleTime) || this._mods.any(StandardNightcore))
            multiplier *= 1.12;
        if (this._mods.any(StandardFlashlight))
            multiplier *= 1.12;
        if (this._mods.any(StandardSpunOut))
            multiplier *= 0.9;
        return multiplier;
    }
    _calculateEstimatedSliderBreaks(factor, attributes) {
        const nonMissMistakes = this._countOk + this._countMeh;
        if (!this._usingClassicSliderAccuracy || nonMissMistakes === 0)
            return 0;
        const missedComboPercent = 1 - this._scoreMaxCombo / attributes.maxCombo;
        let estimated = Math.min(nonMissMistakes, this._effectiveMissCount * factor);
        const mistakeAdjustment = (nonMissMistakes - estimated + 4.5) / (nonMissMistakes + 4);
        estimated *= smoothstep(this._effectiveMissCount, 1, 2);
        return estimated * mistakeAdjustment / (1 + Math.exp(15 * (0.33 - missedComboPercent)));
    }
    _calculateSpeedDeviation(attributes) {
        if (this._totalSuccessfulHits === 0)
            return null;
        const speedNotes = attributes.speedNoteCount + (this._totalHits - attributes.speedNoteCount) * 0.1;
        const misses = Math.min(this._countMiss, speedNotes);
        const mehs = Math.min(this._countMeh, speedNotes - misses);
        const oks = Math.min(this._countOk, speedNotes - misses - mehs);
        const greats = Math.max(0, speedNotes - misses - mehs - oks);
        return this._calculateDeviation(greats, oks, mehs, attributes);
    }
    _calculateDeviation(greats, oks, mehs, attributes) {
        if (greats + oks + mehs <= 0)
            return null;
        const n = Math.max(1, greats + oks);
        const p = greats / n;
        const z = 2.32634787404;
        const lowerBound = Math.min(p, (n * p + z * z / 2) / (n + z * z) - z / (n + z * z) *
            Math.sqrt(n * p * (1 - p) + z * z / 4));
        let deviation;
        if (lowerBound > 0.01) {
            deviation = attributes.greatHitWindow / (Math.SQRT2 * erfInv(lowerBound));
            const okTailAmount = Math.sqrt(2 / Math.PI) * attributes.okHitWindow *
                Math.exp(-0.5 * Math.pow(attributes.okHitWindow / deviation, 2)) /
                (deviation * erf(attributes.okHitWindow / (Math.SQRT2 * deviation)));
            deviation *= Math.sqrt(1 - okTailAmount);
        }
        else {
            deviation = attributes.okHitWindow / Math.sqrt(3);
        }
        const mehVariance = (Math.pow(attributes.mehHitWindow, 2) +
            attributes.okHitWindow * attributes.mehHitWindow +
            Math.pow(attributes.okHitWindow, 2)) / 3;
        return Math.sqrt(((greats + oks) * Math.pow(deviation, 2) + mehs * mehVariance) /
            (greats + oks + mehs));
    }
    _speedHighDeviationNerf(attributes) {
        if (this._speedDeviation === null)
            return 0;
        const speedValue = 4 * Math.pow(attributes.speedDifficulty, 3);
        const cutoff = 100 + 220 * Math.pow(22 / this._speedDeviation, 6.5);
        if (speedValue <= cutoff)
            return 1;
        const scale = 50;
        let adjusted = scale * (Math.log((speedValue - cutoff) / scale + 1) + cutoff / scale);
        const interpolation = 1 - reverseLerp(this._speedDeviation, 22, 27);
        adjusted += (speedValue - adjusted) * interpolation;
        return adjusted / speedValue;
    }
    _missPenalty(missCount, difficultStrainCount) {
        return 0.93 / (missCount / (4 * Math.log(Math.max(1, difficultStrainCount))) + 1);
    }
    _calculateTraceableBonus(attributes) {
        const sliderVisibility = Math.pow(attributes.sliderFactor, 6);
        const highApproachRateSliderVisibility = 0.5 + sliderVisibility / 2;
        const approachRate = attributes.approachRate;
        let bonus = 0.0275 + 0.025 * (12 - Math.max(approachRate, 7)) *
            highApproachRateSliderVisibility;
        if (approachRate < 7)
            bonus += 0.025 * (7 - Math.max(approachRate, 0)) * sliderVisibility;
        if (approachRate < 0)
            bonus += 0.025 * (1 - Math.pow(1.5, approachRate)) * sliderVisibility;
        return bonus;
    }
    _comboScalingFactor(attributes) {
        return attributes.maxCombo <= 0 ? 1
            : Math.min(Math.pow(this._scoreMaxCombo, 0.8) / Math.pow(attributes.maxCombo, 0.8), 1);
    }
    _addParams(attributes, score) {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l;
        if (attributes) {
            this.attributes = attributes;
            this._mods = this.attributes.mods;
        }
        if (!score)
            return;
        this._mods = (_a = score.mods) !== null && _a !== void 0 ? _a : this._mods;
        this._scoreMaxCombo = (_b = score.maxCombo) !== null && _b !== void 0 ? _b : this._scoreMaxCombo;
        this._countGreat = (_c = score.statistics.get(HitResult.Great)) !== null && _c !== void 0 ? _c : 0;
        this._countOk = (_d = score.statistics.get(HitResult.Ok)) !== null && _d !== void 0 ? _d : 0;
        this._countMeh = (_e = score.statistics.get(HitResult.Meh)) !== null && _e !== void 0 ? _e : 0;
        this._countMiss = (_f = score.statistics.get(HitResult.Miss)) !== null && _f !== void 0 ? _f : 0;
        this._countSliderTickMiss = (_g = score.statistics.get(HitResult.LargeTickMiss)) !== null && _g !== void 0 ? _g : 0;
        const tailHits = score.statistics.get(StandardHitResult.SliderTailHit);
        this._countSliderEndsDropped = tailHits === undefined ? 0
            : Math.max(0, ((_j = (_h = this.attributes) === null || _h === void 0 ? void 0 : _h.sliderCount) !== null && _j !== void 0 ? _j : 0) - tailHits);
        this._accuracy = (_k = score.accuracy) !== null && _k !== void 0 ? _k : this._accuracy;
        this._legacyTotalScore = (_l = score.legacyTotalScore) !== null && _l !== void 0 ? _l : null;
    }
    get _totalHits() {
        return this._countGreat + this._countOk + this._countMeh + this._countMiss;
    }
    get _totalSuccessfulHits() {
        return this._countGreat + this._countOk + this._countMeh;
    }
    get _totalImperfectHits() {
        return this._countOk + this._countMeh + this._countMiss;
    }
    get _usingClassicSliderAccuracy() {
        return this._mods.all.some((mod) => mod instanceof StandardClassic && mod.noSliderHeadAccuracy);
    }
}
StandardPerformanceCalculator.PERFORMANCE_BASE_MULTIPLIER = 1.12;

class StandardRuleset extends Ruleset {
    get id() {
        return 0;
    }
    applyToBeatmap(beatmap) {
        return super.applyToBeatmap(beatmap);
    }
    applyToBeatmapWithMods(beatmap, mods) {
        return super.applyToBeatmapWithMods(beatmap, mods);
    }
    resetMods(beatmap) {
        return super.resetMods(beatmap);
    }
    createModCombination(input) {
        return new StandardModCombination(input);
    }
    _createBeatmapProcessor() {
        return new StandardBeatmapProcessor();
    }
    _createBeatmapConverter() {
        return new StandardBeatmapConverter();
    }
    _createReplayConverter() {
        throw new Error('Replay conversion is outside the scope of this PP calculator.');
    }
    createDifficultyCalculator(beatmap) {
        return new StandardDifficultyCalculator(beatmap, this);
    }
    createPerformanceCalculator(attributes, score) {
        return new StandardPerformanceCalculator(this, attributes, score);
    }
}

export { Aim, Circle, Flashlight, Reading, Slider, SliderEnd, SliderHead, SliderRepeat, SliderTail, SliderTick, Speed, Spinner, SpinnerBonusTick, SpinnerTick, StandardAutopilot, StandardAutoplay, StandardBeatmap, StandardBeatmapConverter, StandardBeatmapProcessor, StandardBlinds, StandardCinema, StandardClassic, StandardDaycore, StandardDifficultyAttributes, StandardDifficultyCalculator, StandardDifficultyHitObject, StandardDoubleTime, StandardEasy, StandardEventGenerator, StandardFlashlight, StandardHalfTime, StandardHardRock, StandardHidden, StandardHitObject, StandardHitResult, StandardHitWindows, StandardModCombination, StandardNightcore, StandardNoFail, StandardNoMod, StandardPerfect, StandardPerformanceAttributes, StandardPerformanceCalculator, StandardRelax, StandardRuleset, StandardScoreInfo, StandardScoreV2, StandardSpunOut, StandardStrainSkill, StandardSuddenDeath, StandardTouchDevice, StandardTraceable };
