// The judgements shown on the game field: "great", "good", "meh", "miss"
// in WebOsu's own letters, or an osu! skin's sprites (one per whole
// object, as osu!stable shows them: a slider's at its last end, once its
// head, ticks and ends are all judged). Part of Playback, set up on it:
// installJudgement(playback) adds the methods below. A judgement left
// unjudged at its final time counts as its default score and is shown as
// that: a miss, but 50 for a slider whose head or a tick was hit (only a
// missed end does not make it a miss).
// Reads playback.skinJudgements, .comboJudge, .stableSkin, .hideGreat,
// .hitSpriteScale, .circleRadius, .scoreOverlay.
import * as PIXI from './lib/pixi.mjs';
import { newJudgementSprite, showJudgementSprite, updateJudgementSprite } from './stableplay.js';
import { objectResult } from './pp/live.js';

function judgementText(points) {
    switch (points) {
        case 0: return "miss";
        case 50: return "meh";
        case 100: return "good";
        case 300: return "great";
        default: throw "no such judgement";
    }
}
function judgementColor(points) {
    switch (points) {
        case 0: return 0xed1121;
        case 50: return 0xffcc22;
        case 100: return 0x88b300;
        case 300: return 0x66ccff;
        default: throw "no such judgement";
    }
}

export function installJudgement(self) {
    // hit: the object it belongs to (a slider's head and ends each
    // have one; with a skin only the slider's result shows, at its
    // last end).
    self.createJudgement = function (x, y, depth, finalTime, hit) {
        let judge;
        if (self.skinJudgements) {
            judge = newJudgementSprite();
            judge.scale.set(self.hitSpriteScale);
        } else {
            judge = new PIXI.BitmapText({ text: '', style: { fontFamily: 'Venera', fontSize: 20 } });
            judge.anchor.set(0.5);
            judge.scale.set(0.85 * self.hitSpriteScale, 1 * self.hitSpriteScale);
        }
        judge.hit = hit || null;
        judge.visible = false;
        judge.basex = judge.x = x;
        judge.basey = judge.y = y;
        judge.depth = depth;
        judge.points = -1;
        judge.finalTime = finalTime;
        judge.defaultScore = 0;
        return judge;
    };

    // A skin's judgement for a whole object, as osu!stable shows it.
    self.showSkinJudgement = function (judge, hit, points, time) {
        const key = hit ? self.comboJudge.key(hit.combo, points, hit.lastInCombo) : String(points);
        if (self.hideGreat && points === 300) {
            judge.visible = false;
            return;
        }
        const skin = self.skinJudgements;
        const frames = skin[key] || skin[String(points)];
        if (!frames || !frames.length) {
            judge.visible = false;
            return;
        }
        const kind = points === 0 ? 'miss' : self.stableSkin.particles.has(points) ? 'new' : 'old';
        showJudgementSprite(judge, frames, kind, time);
        self.updateJudgement(judge, time);
    };

    // A slider's result shows at its last end once its head, ticks
    // and ends are all judged.
    self.showSliderResult = function (hit, time) {
        if (hit.resultShown) return;
        const r = objectResult(hit);
        if (r === null) return;
        hit.resultShown = true;
        self.showSkinJudgement(hit.judgements[hit.judgements.length - 1], hit, r, time);
    };

    self.invokeJudgement = function (judge, points, time) {
        judge.visible = true;
        judge.points = points;
        judge.t0 = time;
        if (self.skinJudgements) {
            if (judge.hit && judge.hit.type === "slider") {
                judge.visible = false;
                self.showSliderResult(judge.hit, time);
            } else self.showSkinJudgement(judge, judge.hit, points, time);
            return;
        }
        if (!self.hideGreat || points != 300)
            judge.text = judgementText(points);
        judge.tint = judgementColor(points);
        self.updateJudgement(judge, time);
    };

    self.updateJudgement = function (judge, time) // set transform of judgement text
    {
        if (judge.points < 0 && time >= judge.finalTime) // miss
        {
            const h = judge.hit;
            self.scoreOverlay.hit(judge.defaultScore, 300, time, !!(h && h.type === "slider" && h.judgements && judge !== h.judgements[0]));
            self.invokeJudgement(judge, judge.defaultScore, time);
            return;
        }
        if (self.skinJudgements) {
            // a slider's last tick can be judged after its end
            if (judge.hit && judge.hit.type === "slider" && !judge.hit.resultShown && judge.points >= 0)
                self.showSliderResult(judge.hit, time);
            if (judge.visible)
                updateJudgementSprite(judge, time, self.hitSpriteScale, self.circleRadius / 64);
            return;
        }
        if (!judge.visible) return;

        let t = time - judge.t0;

        if (judge.points == 0) // miss
        {
            if (t > 800) {
                judge.visible = false;
                return;
            }
            judge.alpha = (t < 100) ? t / 100 : (t < 600) ? 1 : 1 - (t - 600) / 200;
            judge.y = judge.basey + 100 * Math.pow(t / 800, 5) * self.hitSpriteScale;
            judge.rotation = 0.7 * Math.pow(t / 800, 5);
        }
        else // meh, good, great
        {
            if (t > 500) {
                judge.visible = false;
                return;
            }
            judge.alpha = (t < 100) ? t / 100 : 1 - (t - 100) / 400;
            judge.letterSpacing = 70 * (Math.pow(t / 1800 - 1, 5) + 1);
        }
    };
}
