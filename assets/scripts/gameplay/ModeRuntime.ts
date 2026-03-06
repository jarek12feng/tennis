import { Color, Graphics, Node, RigidBody2D, UITransform, Vec2 } from "cc";
import { loadProfile } from "../system/GameData";

const TIME_RUSH_START_SEC = 75;
const TIME_RUSH_GOAL_SCORE = 10;
const TIME_RUSH_MAX_SEC = 120;
const TIME_RUSH_CLEAR_BONUS_SEC = 6;
const TIME_RUSH_EVENT_INTERVAL_SEC = 12;
const TIME_RUSH_GOLDEN_BALL_BONUS_SEC = 4;
const TIME_RUSH_GOLDEN_BALL_BONUS_SCORE = 2;

const TIME_RUSH_RACK_ORDER = ["1", "9", "2", "10", "8", "3", "11", "4", "12", "5", "13", "6", "14", "7", "15"];

function ensureHudPanel(host: any): Node | null {
    const playNode = host.node.getChildByPath("play");
    if (!playNode) return null;
    let panel = playNode.getChildByName("mode_hud_panel");
    if (!panel) {
        panel = new Node("mode_hud_panel");
        panel.setParent(playNode);
        panel.addComponent(UITransform).setContentSize(760, 88);
        const g = panel.addComponent(Graphics);
        g.clear();
        g.fillColor = new Color(8, 16, 28, 176);
        g.roundRect(-380, -44, 760, 88, 14);
        g.fill();
    }
    // Move mode/goal info below top identity bar to avoid covering user profile.
    panel.setPosition(0, 222, 0);
    return panel;
}

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v));
}

function clearBallVelocity(ballNode: Node) {
    const base = ballNode.getChildByPath("base_ball");
    if (!base) return;
    const body = base.getComponent(RigidBody2D);
    if (!body) return;
    body.linearVelocity = new Vec2(0, 0);
    body.angularVelocity = 0;
}

function pickTimeRushGoldenBall(host: any) {
    const active = host.all_ball_without_white.filter((v: Node) => v.active);
    if (active.length <= 0) {
        host.timeRushGoldenBall = "";
        host.timeRushGoldenBonusSec = 0;
        return;
    }
    const idx = Math.floor(Math.random() * active.length);
    const target = active[idx];
    host.timeRushGoldenBall = target?.name || "";
    host.timeRushGoldenBonusSec = TIME_RUSH_GOLDEN_BALL_BONUS_SEC;
    host.showTips(`黄金球事件：打进 ${host.timeRushGoldenBall} 号球可额外 +${TIME_RUSH_GOLDEN_BALL_BONUS_SEC} 秒`);
}

function rerackTimeRushBalls(host: any) {
    const byName = new Map<string, Node>();
    host.all_ball_without_white.forEach((ball: Node) => {
        byName.set(ball.name, ball);
    });

    const orderedBalls = TIME_RUSH_RACK_ORDER
        .map((name) => byName.get(name))
        .filter((v): v is Node => !!v);

    if (orderedBalls.length <= 0) return;

    const used = new Set<Node>();
    const ballRadius = host.ball_radius || 20;
    const stepX = ballRadius * 1.76;
    const stepY = ballRadius * 2.02;
    const startX = 220;
    let idx = 0;

    for (let row = 0; row < 5 && idx < orderedBalls.length; row += 1) {
        for (let col = 0; col <= row && idx < orderedBalls.length; col += 1) {
            const ball = orderedBalls[idx++];
            used.add(ball);
            ball.active = true;
            const base = ball.getChildByPath("base_ball");
            if (!base) continue;
            const x = startX + row * stepX;
            const y = (col - row / 2) * stepY;
            base.setPosition(x, y, 0);
            clearBallVelocity(ball);
        }
    }

    let spill = 0;
    host.all_ball_without_white.forEach((ball: Node) => {
        if (used.has(ball)) return;
        ball.active = true;
        const base = ball.getChildByPath("base_ball");
        if (!base) return;
        base.setPosition(160 + spill * 42, -200, 0);
        clearBallVelocity(ball);
        spill += 1;
    });

    const whiteBody = host.white_ball_node?.getComponent(RigidBody2D);
    if (whiteBody) {
        whiteBody.linearVelocity = new Vec2(0, 0);
        whiteBody.angularVelocity = 0;
    }

    host.white_ball_node.parent.active = true;
    host.white_ball_node.active = true;
    if (host.free_ball_node && host.free_ball_node.isValid) {
        host.free_ball_node.active = false;
    }
    host.is_putting_free_ball = false;
    host.player_target_type = 0;
}

export function applyModePreset(host: any) {
    const profile = loadProfile();
    const selected = profile.selectedMode || "classic8";
    host.currentMode = ["classic8", "timeRush", "trickShot"].indexOf(selected) >= 0 ? selected : "classic8";

    host.modeScore = 0;
    host.trickIndex = 0;
    host.bossHp = 0;
    host.playerHp = 0;
    host.player_streak = 0;
    host.best_streak = 0;
    host.player_target_type = 0;
    host.is_ai_turn = false;
    host.timeRushEventTick = 0;
    host.timeRushGoldenBall = "";
    host.timeRushGoldenBonusSec = 0;

    stopModeTimer(host);
    host.all_ball_nodes.forEach((ball: Node) => {
        ball.active = true;
    });

    if (host.currentMode === "timeRush") {
        host.modeTimerSec = TIME_RUSH_START_SEC;
        pickTimeRushGoldenBall(host);
        startModeTimer(host);
    }

    if (host.currentMode === "trickShot") {
        const keep = new Set(["0", "1", "5", "8"]);
        host.all_ball_nodes.forEach((ball: Node) => {
            ball.active = keep.has(ball.name);
        });
        setBallPosition(host, "0", -250, 0);
        setBallPosition(host, "1", 220, 70);
        setBallPosition(host, "5", 300, 0);
        setBallPosition(host, "8", 220, -70);
    }

    updateModeHud(host);
}

export function setBallPosition(host: any, name: string, x: number, y: number) {
    const node = host.node.getChildByPath(`play/balls/${name}/base_ball`);
    if (!node) return;
    node.setPosition(x, y, 0);
}

export function startModeTimer(host: any) {
    stopModeTimer(host);
    host.modeTimerRef = setInterval(() => {
        if (host.is_game_over || host.currentSceneName !== "Scene_Gameplay") return;
        host.modeTimerSec -= 1;
        if (host.currentMode === "timeRush") {
            host.timeRushEventTick = Math.max(0, (host.timeRushEventTick || 0) + 1);
            if (host.timeRushEventTick % TIME_RUSH_EVENT_INTERVAL_SEC === 0) {
                pickTimeRushGoldenBall(host);
            }
        }
        updateModeHud(host);
        if (host.modeTimerSec <= 0) {
            const win = host.modeScore >= TIME_RUSH_GOAL_SCORE;
            const reward = win ? 260 : 70;
            endModeBattle(host, win, reward);
        }
    }, 1000);
}

export function stopModeTimer(host: any) {
    if (host.modeTimerRef) {
        clearInterval(host.modeTimerRef);
        host.modeTimerRef = null;
    }
}

export function handleModeAfterShot(host: any): boolean {
    if (host.currentMode === "classic8") return false;

    const isPlayerShot = !host.is_ai_turn;
    const potted = host.in_bag_balls.filter((v: Node) => v.name !== "0");
    const pottedNames = new Set(potted.map((v: Node) => v.name));

    if (host.currentMode === "timeRush") {
        if (isPlayerShot && potted.length > 0) {
            host.modeScore += potted.length;
            const bonusSec = Math.min(4, potted.length) + (potted.length >= 2 ? 1 : 0);
            host.modeTimerSec = clamp(host.modeTimerSec + bonusSec, 0, TIME_RUSH_MAX_SEC);
            if (bonusSec >= 3) {
                host.showTips(`连进 ${potted.length} 球，时间 +${bonusSec} 秒`);
            }

            const golden = String(host.timeRushGoldenBall || "");
            if (golden && pottedNames.has(golden)) {
                host.modeScore += TIME_RUSH_GOLDEN_BALL_BONUS_SCORE;
                host.modeTimerSec = clamp(host.modeTimerSec + TIME_RUSH_GOLDEN_BALL_BONUS_SEC, 0, TIME_RUSH_MAX_SEC);
                host.showTips(`命中黄金球 ${golden}：时间 +${TIME_RUSH_GOLDEN_BALL_BONUS_SEC} 秒，额外得分 +${TIME_RUSH_GOLDEN_BALL_BONUS_SCORE}`);
                pickTimeRushGoldenBall(host);
            }
        }

        const remain = host.all_ball_without_white.filter((v: Node) => v.active).length;
        if (remain === 0) {
            host.modeScore += 2;
            host.modeTimerSec = clamp(host.modeTimerSec + TIME_RUSH_CLEAR_BONUS_SEC, 0, TIME_RUSH_MAX_SEC);
            rerackTimeRushBalls(host);
            pickTimeRushGoldenBall(host);
            host.showTips(`清台奖励：+${TIME_RUSH_CLEAR_BONUS_SEC} 秒，继续冲刺！`);
        }

        updateModeHud(host);
        return false;
    }

    if (host.currentMode === "trickShot") {
        if (isPlayerShot && host.trickIndex < host.trickTargets.length) {
            const target = host.trickTargets[host.trickIndex];
            if (pottedNames.has(target)) {
                host.trickIndex += 1;
                host.modeScore = host.trickIndex;
                host.showTips(`命中目标球 ${target}`);
            } else if (potted.length > 0) {
                host.showTips(`顺序错误，应先击打 ${target} 号球`);
            }
            if (host.in_bag_balls.find((v: Node) => v.name === "0")) {
                endModeBattle(host, false, 40);
                return true;
            }
        }
        updateModeHud(host);
        if (host.trickIndex >= host.trickTargets.length) {
            endModeBattle(host, true, 300);
            return true;
        }
        return false;
    }

    return false;
}

export function endModeBattle(host: any, win: boolean, reward: number) {
    if (host.is_game_over) return;
    host.is_game_over = true;
    stopModeTimer(host);
    host.gotoResultSceneWithReward(win, reward);
}

export function updateModeHud(host: any) {
    const panel = ensureHudPanel(host);
    const playNode = host.node.getChildByPath("play");
    if (!playNode || !panel) return;

    const modeLabel = host.ensureRuntimeLabel("mode_rule_label", playNode, 0, 236);
    const progressLabel = host.ensureRuntimeLabel("mode_progress_label", playNode, 0, 208);
    modeLabel.fontSize = 25;
    progressLabel.fontSize = 22;
    modeLabel.lineHeight = 30;
    progressLabel.lineHeight = 27;
    modeLabel.outlineWidth = 3;
    progressLabel.outlineWidth = 3;

    const streak = Math.max(0, host.player_streak || 0);
    const bestStreak = Math.max(0, host.best_streak || 0);

    if (host.currentMode === "classic8") {
        modeLabel.string = "模式：经典8球";
        progressLabel.string = `目标：清光自己球组后打进8号球｜连击 ${streak}（最高 ${bestStreak}）`;
        return;
    }

    if (host.currentMode === "timeRush") {
        modeLabel.string = `模式：限时冲刺（剩余 ${Math.max(0, host.modeTimerSec)} 秒）`;
        const golden = String(host.timeRushGoldenBall || "");
        const eventText = golden ? `｜黄金球 ${golden}号(+${TIME_RUSH_GOLDEN_BALL_BONUS_SEC}秒)` : "";
        progressLabel.string = `目标：${TIME_RUSH_START_SEC}秒内得分达到${TIME_RUSH_GOAL_SCORE}，当前 ${host.modeScore}/${TIME_RUSH_GOAL_SCORE}｜连击 ${streak}${eventText}`;
        return;
    }

    const nextTarget = host.trickTargets[host.trickIndex] || "完成";
    modeLabel.string = "模式：技巧挑战";
    progressLabel.string = `目标序列：1 -> 5 -> 8，当前目标 ${nextTarget}｜连击 ${streak}`;
}
