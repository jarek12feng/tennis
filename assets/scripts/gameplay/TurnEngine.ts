import { Color, Graphics, Intersection2D, Label, macro, Node, tween, Tween, UIOpacity, UITransform, Vec2, Vec3 } from "cc";

// ---------- AI 思考动画 ----------
function showAiThinking(host: any) {
    const playNode = host.node.getChildByPath("play");
    if (!playNode) return;

    let panel = playNode.getChildByName("ai_thinking_panel");
    if (!panel) {
        panel = new Node("ai_thinking_panel");
        panel.setParent(playNode);
        panel.addComponent(UITransform).setContentSize(320, 68);
        panel.setPosition(0, 210, 0);

        const g = panel.addComponent(Graphics);
        g.fillColor = new Color(14, 22, 38, 200);
        g.roundRect(-160, -34, 320, 68, 18);
        g.fill();
        g.strokeColor = new Color(100, 200, 255, 180);
        g.lineWidth = 2;
        g.roundRect(-160, -34, 320, 68, 18);
        g.stroke();

        const textNode = new Node("text");
        textNode.setParent(panel);
        textNode.addComponent(UITransform).setContentSize(300, 56);
        const label = textNode.addComponent(Label);
        label.string = "AI 思考中...";
        label.fontSize = 30;
        label.lineHeight = 36;
        label.color = new Color(130, 210, 255, 255);
        label.outlineColor = new Color(0, 0, 0, 200);
        label.outlineWidth = 2;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.useSystemFont = true;
        label.fontFamily = "";
    }

    panel.active = true;
    const opacity = panel.getComponent(UIOpacity) || panel.addComponent(UIOpacity);
    opacity.opacity = 255;
    Tween.stopAllByTarget(panel);
    // 轻微上下浮动动画，表现"思考感"
    tween(panel)
        .to(0.4, { position: new Vec3(0, 218, 0) })
        .to(0.4, { position: new Vec3(0, 210, 0) })
        .union()
        .repeatForever()
        .start();
    host._aiThinkingPanel = panel;
}

function hideAiThinking(host: any) {
    const panel = host._aiThinkingPanel as Node | undefined;
    if (!panel || !panel.isValid) return;
    Tween.stopAllByTarget(panel);
    const opacity = panel.getComponent(UIOpacity) || panel.addComponent(UIOpacity);
    tween(opacity).to(0.2, { opacity: 0 }).call(() => {
        if (panel.isValid) panel.active = false;
        opacity.opacity = 255;
    }).start();
    host._aiThinkingPanel = null;
}

const TIPS_CUE_IN_BAG = ["白球入袋，交换击球。", "犯规：白球落袋。", "进入自由摆球。"];
const TIPS_FOUL_SWITCH = ["未进球，交换回合。", "本杆未得分，换人。", "回合结束，轮到对手。"];
const TIPS_NORMAL_SWITCH = ["正常换人。", "回合切换。", "到对手击球。"];
const TIPS_CONTINUE = ["进球有效，继续击球。", "漂亮，继续连击。", "保持手感，继续。"];
const TIPS_SOLO_MISS = ["未进球，继续调整角度。", "本杆未进，下一杆继续。", "差一点，再来一杆。"];
const TIPS_SOLO_CUE_IN_BAG = ["白球入袋，罚时 -4 秒。", "白球落袋，本杆判罚。", "白球犯规，请重新摆白球。"];

function randTip(arr: string[]) {
    return arr[Math.floor(Math.random() * arr.length)];
}

function isSoloChallengeMode(host: any) {
    return host.currentMode === "timeRush" || host.currentMode === "trickShot";
}

function resetPlayerStreak(host: any) {
    host.player_streak = 0;
}

function addPlayerStreak(host: any, pottedCount: number) {
    if (pottedCount <= 0) return host.player_streak || 0;
    host.player_streak = (host.player_streak || 0) + pottedCount;
    host.best_streak = Math.max(host.best_streak || 0, host.player_streak);
    return host.player_streak;
}

function setFreeBallForPlayer(host: any) {
    host.white_ball_node.parent.active = true;
    host.white_ball_node.active = false;
    host.free_ball_node.active = true;
    host.free_ball_node.setWorldPosition(host.white_ball_node.getWorldPosition());
    host.is_putting_free_ball = true;
}

function rotate2D(direction: Vec3, deg: number) {
    const r = deg * Math.PI / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return new Vec3(direction.x * c - direction.y * s, direction.x * s + direction.y * c, direction.z);
}

function getAiConfig(host: any) {
    const beginner = !!host.beginnerMode;
    const diff: string = host.selectedDifficulty || "normal";

    // 排位赛：AI 难度根据段位自动调整（不受 selectedDifficulty 影响）
    if (host.currentMode === "ranked" && !beginner) {
        const rankedDiff: string = host.rankedAiDifficulty || "normal";
        if (rankedDiff === "easy") {
            return { aimErrorDeg: 5.0, powerJitter: 0.20, missChance: 0.35 };
        }
        if (rankedDiff === "hard") {
            return { aimErrorDeg: 1.4, powerJitter: 0.05, missChance: 0.04 };
        }
        if (rankedDiff === "master") {
            // 白金段位：极高精度AI，几乎不失误
            return { aimErrorDeg: 0.8, powerJitter: 0.03, missChance: 0.02 };
        }
        // normal（白银）
        return { aimErrorDeg: 2.4, powerJitter: 0.08, missChance: 0.09 };
    }

    // 经典8球根据难度档位调整 AI 参数
    if (host.currentMode === "classic8" && !beginner) {
        if (diff === "easy") {
            return { aimErrorDeg: 5.5, powerJitter: 0.22, missChance: 0.38 };
        }
        if (diff === "hard") {
            return { aimErrorDeg: 1.4, powerJitter: 0.05, missChance: 0.04 };
        }
        // normal（默认）
        return { aimErrorDeg: 2.4, powerJitter: 0.08, missChance: 0.09 };
    }

    // 新手模式 / 其他模式
    let aimErrorDeg = beginner ? 4.8 : 2.8;
    let powerJitter = beginner ? 0.18 : 0.1;
    let missChance  = beginner ? 0.24 : 0.12;
    return { aimErrorDeg, powerJitter, missChance };
}

export function checkCanChangeTurn(host: any) {
    const isPlayerShot = !host.is_ai_turn;
    const cueInBag = host.in_bag_balls.some((v: Node) => v.name === "0");
    const pottedNoCue = host.in_bag_balls.filter((v: Node) => v.name !== "0");

    if (isSoloChallengeMode(host)) {
        host.is_ai_turn = false;
        if (cueInBag) {
            host.white_ball_node.setPosition(new Vec3(0, 0, 0));
            resetPlayerStreak(host);
            host.showTips(randTip(TIPS_SOLO_CUE_IN_BAG));

            if (host.currentMode === "timeRush" && Number.isFinite(host.modeTimerSec)) {
                host.modeTimerSec = Math.max(0, host.modeTimerSec - 4);
            }
            if (host.currentMode === "trickShot" && Number.isFinite(host.trickIndex)) {
                host.trickIndex = Math.max(0, host.trickIndex - 1);
                host.modeScore = host.trickIndex;
            }
            setFreeBallForPlayer(host);
            if (typeof host.updateModeHud === "function") host.updateModeHud();
            return;
        }

        if (pottedNoCue.length <= 0) {
            const oldStreak = host.player_streak || 0;
            resetPlayerStreak(host);
            host.showTips(randTip(TIPS_SOLO_MISS));
            // 连击中断特效
            if (oldStreak >= 2 && typeof host.playStreakBreakEffect === "function") {
                host.playStreakBreakEffect();
            }
        } else {
            const streak = addPlayerStreak(host, pottedNoCue.length);
            host.showTips(streak >= 2 ? `连进 ${streak} 球，手感火热！` : randTip(TIPS_CONTINUE));
            // 连击特效触发
            if (typeof host.playStreakEffect === "function") {
                try {
                    host.playStreakEffect(streak);
                } catch (err) {
                    console.error("[streak] playStreakEffect call failed", err);
                }
            }
        }
        if (typeof host.updateModeHud === "function") host.updateModeHud();
        return;
    }

    if (cueInBag) {
        const oldStreak = isPlayerShot ? (host.player_streak || 0) : 0;
        host.white_ball_node.setPosition(new Vec3(0, 0, 0));
        host.is_ai_turn = !host.is_ai_turn;
        if (isPlayerShot) {
            resetPlayerStreak(host);
            if (oldStreak >= 2 && typeof host.playStreakBreakEffect === "function") {
                host.playStreakBreakEffect();
            }
        }
        host.showTips(randTip(TIPS_CUE_IN_BAG));
        if (!host.is_ai_turn) {
            setFreeBallForPlayer(host);
        }
        return;
    }

    if (host.in_bag_balls.length === 0) {
        const oldStreak = isPlayerShot ? (host.player_streak || 0) : 0;
        host.is_ai_turn = !host.is_ai_turn;
        if (isPlayerShot) {
            resetPlayerStreak(host);
            if (oldStreak >= 2 && typeof host.playStreakBreakEffect === "function") {
                host.playStreakBreakEffect();
            }
        }
        host.showTips(randTip(TIPS_FOUL_SWITCH));
        return;
    }

    let currentTargetType = host.is_ai_turn ? -host.player_target_type : host.player_target_type;
    if (currentTargetType === 0) {
        currentTargetType = parseInt(host.in_bag_balls[0].name, 10) > 8 ? 1 : -1;
        host.player_target_type = host.is_ai_turn ? -currentTargetType : currentTargetType;
    }
    const targetBalls = host.in_bag_balls.filter((v: Node) => Math.sign(parseInt(v.name, 10) - 8) === currentTargetType);
    if (targetBalls.length === 0) {
        const oldStreak = isPlayerShot ? (host.player_streak || 0) : 0;
        host.is_ai_turn = !host.is_ai_turn;
        if (isPlayerShot) {
            resetPlayerStreak(host);
            if (oldStreak >= 2 && typeof host.playStreakBreakEffect === "function") {
                host.playStreakBreakEffect();
            }
        }
        host.showTips(randTip(TIPS_NORMAL_SWITCH));
        return;
    }
    if (isPlayerShot) {
        const streak = addPlayerStreak(host, targetBalls.length);
        host.showTips(streak >= 2 ? `连击 x${streak}，继续进攻！` : randTip(TIPS_CONTINUE));
        if (typeof host.playStreakEffect === "function") {
            try {
                host.playStreakEffect(streak);
            } catch (err) {
                console.error("[streak] playStreakEffect call failed", err);
            }
        }
        return;
    }
    host.showTips(randTip(TIPS_CONTINUE));
}

export function aiHit(host: any) {
    if (host.is_game_over) return false;

    if (host.runtimeTargetRing && host.runtimeTargetRing.isValid) {
        host.runtimeTargetRing.active = false;
    }
    if (host.runtimeSuggestLine && host.runtimeSuggestLine.isValid) {
        const g = host.runtimeSuggestLine.getComponent(Graphics);
        if (g) g.clear();
    }

    host.power_percent = 0.9;
    const targetType = -1 * host.player_target_type;
    const backupArr: { direction: Vec3; angle: number }[] = [];
    const aiConfig = getAiConfig(host);
    const allActiveBalls = host.all_ball_nodes.filter((v: Node) => v.active);
    const allActiveBallsWithoutWhite = host.all_ball_without_white.filter((v: Node) => v.active);
    let allTargetBalls = getTargetBalls(allActiveBallsWithoutWhite, targetType);
    if (allTargetBalls.length === 0) {
        allTargetBalls = [host.node.getChildByPath("play/balls/8")];
    }

    if (!host.white_ball_node.parent.active) {
        const bagPointsNode = host.node.getChildByPath("play/bag_points");
        const hasTargetNode = bagPointsNode && bagPointsNode.children.find((bagNode: Node) => {
            return allTargetBalls.find((targetBallNode: Node) => {
                const baseBallNode = targetBallNode.getChildByPath("base_ball");
                if (!baseBallNode) return false;
                const blockBall = getBlockBall(allActiveBalls, targetBallNode, baseBallNode, bagNode, host.ball_radius);
                if (blockBall) return false;

                const nowPos = baseBallNode.getWorldPosition().add(
                    bagNode.getWorldPosition().subtract(baseBallNode.getWorldPosition()).normalize().multiplyScalar(host.ball_radius * -4)
                );
                const existsBall = allActiveBallsWithoutWhite.find((ballNode: Node) => {
                    const bb = ballNode.getChildByPath("base_ball");
                    return bb && bb.getWorldPosition().subtract(nowPos).length() < host.ball_radius * 2;
                });
                if (!existsBall && host.isInTable(nowPos)) {
                    host.white_ball_node.setWorldPosition(nowPos);
                    host.white_ball_node.parent.active = true;
                    return targetBallNode;
                }
                return false;
            });
        });
        if (!hasTargetNode) {
            host.white_ball_node.setPosition(new Vec3(0, 0, 0));
            host.white_ball_node.parent.active = true;
        }
    }

    const bagPointsNode2 = host.node.getChildByPath("play/bag_points");
    if (!bagPointsNode2) return;
    bagPointsNode2.children.forEach((bagNode: Node) => {
        allTargetBalls.forEach((targetBall: Node) => {
            const baseBallNode = targetBall.getChildByPath("base_ball");
            if (!baseBallNode) return;
            const blockBall = getBlockBall(allActiveBalls, targetBall, baseBallNode, bagNode, host.ball_radius);
            if (blockBall) return;

            const shadowBallPos = baseBallNode.getWorldPosition().add(
                baseBallNode.getWorldPosition().subtract(bagNode.getWorldPosition()).normalize().multiplyScalar(host.ball_radius * 2)
            );
            const blockBall2 = allActiveBallsWithoutWhite
                .filter((v: Node) => v.name !== targetBall.name)
                .find((v: Node) => {
                    const bb = v.getChildByPath("base_ball");
                    if (!bb) return false;
                    return Intersection2D.pointLineDistance(
                        bb.getWorldPosition().toVec2(),
                        shadowBallPos.clone().toVec2(),
                        host.white_ball_node.getWorldPosition().toVec2(),
                        true
                    ) < host.ball_radius * 2;
                });

            if (!blockBall2) {
                backupArr.push({
                    direction: shadowBallPos.clone().subtract(host.white_ball_node.getWorldPosition()),
                    angle: Vec3.angle(
                        shadowBallPos.clone().subtract(host.white_ball_node.getWorldPosition()),
                        bagNode.getWorldPosition().subtract(baseBallNode.getWorldPosition())
                    ) * macro.DEG,
                });
            }
        });
    });

    if (backupArr.length) {
        backupArr.sort((a, b) => a.angle - b.angle);
        let pickIndex = 0;
        if (backupArr.length > 1 && Math.random() < aiConfig.missChance * 0.45) {
            pickIndex = Math.min(backupArr.length - 1, 1 + Math.floor(Math.random() * Math.min(3, backupArr.length - 1)));
        }
        const best = backupArr[pickIndex];
        const hardMiss = Math.random() < aiConfig.missChance;
        const err = (Math.random() * 2 - 1) * (aiConfig.aimErrorDeg + (hardMiss ? 7 + Math.random() * 8 : 0));
        host.setPolePos(rotate2D(best.direction, err));

        const dist = best.direction.length();
        let p = dist / 250;
        if (best.angle > 8) p += 0.12;
        if (best.angle > 16) p += 0.08;
        p += (Math.random() * 2 - 1) * aiConfig.powerJitter;
        host.power_percent = Math.max(0.56, Math.min(1, p));
    } else {
        const fallbackTarget = allTargetBalls
            .filter((v: Node) => v && v.active)
            .sort((a: Node, b: Node) => {
                const da = a.getChildByPath("base_ball").getWorldPosition().subtract(host.white_ball_node.getWorldPosition()).length();
                const db = b.getChildByPath("base_ball").getWorldPosition().subtract(host.white_ball_node.getWorldPosition()).length();
                return da - db;
            })[0];
        if (fallbackTarget) {
            const dir = fallbackTarget.getChildByPath("base_ball").getWorldPosition().subtract(host.white_ball_node.getWorldPosition());
            const hardMiss = Math.random() < aiConfig.missChance;
            const err = (Math.random() * 2 - 1) * (aiConfig.aimErrorDeg * 1.2 + (hardMiss ? 8 : 0));
            host.setPolePos(rotate2D(dir, err));
        }
        host.power_percent = 0.64 + Math.random() * 0.32;
    }

    showAiThinking(host);
    const thinkDelay = 0.55 + Math.random() * 0.65;
    host.scheduleOnce(() => {
        hideAiThinking(host);
        host.poleHit();
    }, thinkDelay);
    return true;
}

export function getTargetBalls(allActiveBallsWithoutWhite: Node[], targetType: number) {
    return allActiveBallsWithoutWhite.filter((v) => {
        if (targetType === 0) return v.name !== "8";
        return Math.sign(parseInt(v.name, 10) - 8) === targetType;
    });
}

export function getBlockBall(allActiveBalls: Node[], targetBall: Node, baseBallNode: Node, bagNode: Node, ballRadius: number) {
    const otherBalls = allActiveBalls.filter((v) => v.name !== targetBall.name);
    return otherBalls.find((v: Node) => {
        return Intersection2D.pointLineDistance(
            v.getChildByPath("base_ball").getWorldPosition().toVec2(),
            baseBallNode.getWorldPosition().toVec2(),
            bagNode.getWorldPosition().toVec2(),
            true
        ) < ballRadius * 2;
    });
}
