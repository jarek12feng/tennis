import { Color, Graphics, Label, Node, RigidBody2D, tween, UIOpacity, UITransform, Vec2, Vec3 } from "cc";
import { loadProfile, updateTrickBestLevel, getRankedTierDef, RANKED_TIERS } from "../system/GameData";

// ---------- 技巧挑战多关卡定义 ----------
type TrickLevel = {
    /** 目标序列 */
    targets: string[];
    /** 保留在场的球 name 列表（包含白球"0"） */
    keep: string[];
    /** 球初始位置 [name, x, y][] */
    positions: [string, number, number][];
    /** 奖励金币（胜利） */
    rewardWin: number;
    /** 关卡描述 */
    desc: string;
};

const TRICK_LEVELS: TrickLevel[] = [
    // ── 简单（第1-3关）───────────────────────────────────────────────
    {
        targets: ["1", "5", "8"],
        keep: ["0", "1", "5", "8"],
        positions: [
            ["0", 430, 320], ["1", 840, 360], ["5", 970, 320], ["8", 840, 280],
        ],
        rewardWin: 180,
        desc: "第1关：顺序击打 1→5→8",
    },
    {
        targets: ["3", "7", "8"],
        keep: ["0", "3", "7", "8", "2", "6"],
        positions: [
            ["0", 430, 330], ["3", 820, 380], ["7", 970, 340], ["8", 880, 310],
            ["2", 750, 270], ["6", 1020, 380],
        ],
        rewardWin: 260,
        desc: "第2关：顺序击打 3→7→8（有干扰球）",
    },
    {
        targets: ["2", "4", "6", "8"],
        keep: ["0", "2", "4", "6", "8", "1", "3", "9"],
        positions: [
            ["0", 440, 330], ["2", 800, 380], ["4", 900, 330], ["6", 990, 270],
            ["8", 850, 410], ["1", 710, 280], ["3", 1060, 330], ["9", 820, 250],
        ],
        rewardWin: 360,
        desc: "第3关：顺序击打 2→4→6→8（多干扰球）",
    },
    // ── 中级（第4-6关）───────────────────────────────────────────────
    {
        targets: ["1", "9", "3", "8"],
        keep: ["0", "1", "9", "3", "8", "2", "5", "7", "4"],
        positions: [
            ["0", 440, 340], ["1", 860, 335], ["9", 770, 385], ["3", 1000, 355],
            ["8", 800, 290], ["2", 690, 260], ["5", 940, 280], ["7", 730, 320],
            ["4", 1050, 295],
        ],
        rewardWin: 440,
        desc: "第4关：顺序击打 1→9→3→8（干扰球增加）",
    },
    {
        targets: ["5", "7", "2", "4", "8"],
        keep: ["0", "5", "7", "2", "4", "8", "1", "3", "9", "6"],
        positions: [
            ["0", 450, 320], ["5", 780, 390], ["7", 960, 315], ["2", 730, 280],
            ["4", 1060, 365], ["8", 870, 335], ["1", 650, 255], ["3", 710, 370],
            ["9", 1000, 270], ["6", 1020, 335],
        ],
        rewardWin: 520,
        desc: "第5关：5球连续，顺序击打 5→7→2→4→8",
    },
    {
        targets: ["6", "4", "10", "2", "8"],
        keep: ["0", "6", "4", "10", "2", "8", "1", "3", "5", "7", "9"],
        positions: [
            ["0", 440, 330], ["6", 760, 365], ["4", 880, 325], ["10", 1030, 285],
            ["2", 820, 285], ["8", 770, 310], ["1", 650, 300], ["3", 700, 365],
            ["5", 960, 385], ["7", 1050, 330], ["9", 730, 250],
        ],
        rewardWin: 600,
        desc: "第6关：满桌干扰，顺序击打 6→4→10→2→8",
    },
    // ── 高级（第7-9关）───────────────────────────────────────────────
    {
        targets: ["11", "7", "3", "5", "9", "8"],
        keep: ["0", "11", "7", "3", "5", "9", "8", "1", "2", "4", "6", "10"],
        positions: [
            ["0", 450, 320], ["11", 1080, 380], ["7", 670, 255], ["3", 950, 270],
            ["5", 800, 395], ["9", 1020, 320], ["8", 870, 340],
            ["1", 660, 340], ["2", 730, 275], ["4", 840, 265], ["6", 990, 385], ["10", 1080, 285],
        ],
        rewardWin: 680,
        desc: "第7关：6球连续，极限走位（顺序 11→7→3→5→9→8）",
    },
    {
        targets: ["13", "9", "5", "1", "7", "8"],
        keep: ["0", "13", "9", "5", "1", "7", "8", "2", "3", "4", "6", "10", "11"],
        positions: [
            ["0", 450, 320], ["13", 1060, 260], ["9", 920, 395], ["5", 720, 345],
            ["1", 980, 330], ["7", 800, 265], ["8", 870, 315],
            ["2", 660, 265], ["3", 740, 380], ["4", 840, 390],
            ["6", 1000, 375], ["10", 950, 265], ["11", 790, 395],
        ],
        rewardWin: 760,
        desc: "第8关：6球连续，极限角度（顺序 13→9→5→1→7→8）",
    },
    {
        targets: ["15", "11", "7", "3", "5", "8"],
        keep: ["0", "15", "11", "7", "3", "5", "8", "1", "2", "4", "6", "9", "10", "13"],
        positions: [
            ["0", 450, 320], ["15", 1090, 400], ["11", 970, 260], ["7", 790, 375],
            ["3", 880, 320], ["5", 700, 265], ["8", 1010, 335],
            ["1", 655, 340], ["2", 680, 265], ["4", 820, 260], ["6", 870, 405],
            ["9", 1070, 310], ["10", 930, 270], ["13", 740, 330],
        ],
        rewardWin: 840,
        desc: "第9关：极限关卡，精准走位必须（顺序 15→11→7→3→5→8）",
    },
    // ── 终极（第10关）────────────────────────────────────────────────
    {
        targets: ["1", "2", "3", "4", "5", "8"],
        keep: ["0", "1", "2", "3", "4", "5", "8", "6", "7", "9", "10", "11", "13", "15"],
        positions: [
            ["0", 450, 320], ["1", 720, 400], ["2", 840, 385], ["3", 1000, 360],
            ["4", 1060, 275], ["5", 970, 245], ["8", 880, 320],
            ["6", 660, 305], ["7", 660, 255], ["9", 780, 270], ["10", 790, 355],
            ["11", 930, 265], ["13", 1060, 365], ["15", 1080, 330],
        ],
        rewardWin: 960,
        desc: "第10关【终极】：清除全部6颗目标球（1→2→3→4→5→8）",
    },
];

const TIME_RUSH_START_SEC = 75;
const TIME_RUSH_GOAL_SCORE = 10;
const TIME_RUSH_MAX_SEC = 120;
const TIME_RUSH_CLEAR_BONUS_SEC = 6;
const TIME_RUSH_EVENT_INTERVAL_SEC = 12;
const TIME_RUSH_GOLDEN_BALL_BONUS_SEC = 4;
const TIME_RUSH_GOLDEN_BALL_BONUS_SCORE = 2;

/** 经典8球/障碍台每杆限时（秒） */
const SHOT_CLOCK_SEC = 20;
// 排位赛每杆限时已移至 RANKED_TIERS 段位配置表（GameData.ts）

const TIME_RUSH_RACK_ORDER = ["1", "9", "2", "10", "8", "3", "11", "4", "12", "5", "13", "6", "14", "7", "15"];

function ensureHudPanel(host: any): Node | null {
    const playNode = host.node.getChildByPath("play");
    if (!playNode) return null;
    let panel = playNode.getChildByName("mode_hud_panel");
    if (!panel) {
        panel = new Node("mode_hud_panel");
        panel.setParent(playNode);
    }
    const ui = panel.getComponent(UITransform) || panel.addComponent(UITransform);
    ui.setContentSize(700, 70);
    const g = panel.getComponent(Graphics) || panel.addComponent(Graphics);
    g.clear();
    g.fillColor = new Color(8, 16, 28, 138);
    g.roundRect(-350, -35, 700, 70, 12);
    g.fill();
    // HUD panel 在玩家卡片（底部 y=263）下方 9px 处
    panel.setPosition(0, 222, 0);
    return panel;
}

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v));
}

/** 限时冲刺当前目标分（随轮次提升） */
function getTimeRushCurrentGoal(host: any): number {
    return TIME_RUSH_GOAL_SCORE + (host.timeRushRound || 0) * 3;
}

/** 更新每杆倒计时 HUD（经典8球/排位赛） */
function updateShotClockHud(host: any) {
    const playNode = host.node.getChildByPath("play");
    if (!playNode) return;
    const sec = host.shotClockSec || 0;
    const isRanked = host.currentMode === "ranked";
    const timeoutLimit = Math.max(1, Number(host.rankedTimeoutForfeitLimit) || 3);
    const timeoutCount = Math.max(0, Number(host.rankedTimeoutCount) || 0);
    const label = host.ensureRuntimeLabel("shot_clock_label", playNode, 280, 264);
    label.fontSize = 22;
    label.outlineWidth = 2;
    if (sec <= 0) {
        label.node.active = false;
        return;
    }
    label.node.active = true;
    const timeoutStr = isRanked ? `  超时${timeoutCount}/${timeoutLimit}` : "";
    label.string = `⏱ ${sec}s${timeoutStr}`;
    const warnByTimeout = isRanked && timeoutCount >= timeoutLimit - 1;
    label.color = (sec <= 5 || warnByTimeout) ? new Color(255, 80, 60, 255) : new Color(240, 220, 120, 255);
}

/**
 * 技巧挑战：将意外落袋的球恢复到台面左侧安全区域。
 * ballNode 是 play/balls/X 父节点（in_bag_balls 中存储的节点）。
 */
function _restoreTrickBall(host: any, ballNode: Node) {
    const base = ballNode.getChildByPath("base_ball");
    if (!base) return;
    const r = (host.ball_radius || 20) * 2.6;
    // 桌面左侧安全区域（世界坐标）
    const spots: [number, number][] = [
        [520, 320], [520, 390], [520, 255],
        [450, 320], [450, 390], [450, 255],
        [590, 320], [590, 390], [590, 255],
        [400, 320], [400, 390], [400, 255],
    ];
    // 收集当前所有激活球的世界坐标
    const occupied: { x: number; y: number }[] = [];
    host.all_ball_nodes.forEach((other: Node) => {
        if (!other.active || other === ballNode) return;
        const ob = other.getChildByPath("base_ball");
        if (!ob) return;
        const p = ob.getWorldPosition();
        occupied.push({ x: p.x, y: p.y });
    });
    // 找到不与其他球重叠的落点
    let tx = 520, ty = 320;
    for (const [cx, cy] of spots) {
        const blocked = occupied.some(p => {
            const dx = p.x - cx, dy = p.y - cy;
            return Math.sqrt(dx * dx + dy * dy) < r;
        });
        if (!blocked) { tx = cx; ty = cy; break; }
    }
    base.setWorldPosition(tx, ty, 0);
    ballNode.active = true;
    const body = base.getComponent(RigidBody2D);
    if (body) { body.linearVelocity = new Vec2(0, 0); body.angularVelocity = 0; }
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

function loadTrickLevel(host: any, levelIdx: number) {
    const lvl = TRICK_LEVELS[Math.min(levelIdx, TRICK_LEVELS.length - 1)];
    const keep = new Set(lvl.keep);
    // 先全部 deactivate，确保物理体被移除
    host.all_ball_nodes.forEach((ball: Node) => { ball.active = false; });
    // 在 inactive 状态下设好世界坐标
    lvl.positions.forEach(([name, x, y]) => {
        const baseNode = host.node.getChildByPath(`play/balls/${name}/base_ball`);
        if (baseNode) { baseNode.setWorldPosition(x, y, 0); }
    });
    // 再激活 keep 球：物理体在正确世界坐标创建
    host.all_ball_nodes.forEach((ball: Node) => {
        ball.active = keep.has(ball.name);
    });
    // 激活后重置速度
    lvl.positions.forEach(([name]) => {
        const baseNode = host.node.getChildByPath(`play/balls/${name}/base_ball`);
        if (baseNode) {
            const body = baseNode.getComponent(RigidBody2D);
            if (body) { body.linearVelocity = new Vec2(0, 0); body.angularVelocity = 0; }
        }
    });
    // 确保白球可见
    if (host.white_ball_node) {
        host.white_ball_node.parent.active = true;
        host.white_ball_node.active = true;
    }
    if (host.free_ball_node && host.free_ball_node.isValid) {
        host.free_ball_node.active = false;
    }
    host.is_putting_free_ball = false;
    host.trickTargets = [...lvl.targets];
    host.trickIndex = 0;
    host.trickLevelRewardWin = lvl.rewardWin;
    host.player_target_type = 0;
}

export function applyModePreset(host: any) {
    const profile = loadProfile();
    const selected = profile.selectedMode || "classic8";
    host.currentMode = ["classic8", "timeRush", "trickShot", "obstacle", "ranked"].indexOf(selected) >= 0 ? selected : "classic8";

    host.modeScore = 0;
    host.trickIndex = 0;
    host.trickLevel = 0; // 当前关卡索引（0-based）
    host.trickLevelRewardWin = TRICK_LEVELS[0].rewardWin;
    host.bossHp = 0;
    host.playerHp = 0;
    host.player_streak = 0;
    host.best_streak = 0;
    host.playerPottedThisMatch = 0;
    host.player_target_type = 0;
    host.is_ai_turn = false;
    host.timeRushEventTick = 0;
    host.timeRushGoldenBall = "";
    host.timeRushGoldenBonusSec = 0;
    host.timeRushRound = 0; // 限时冲刺轮次（每次清台+1，用于渐进难度）
    host.rankedTimeoutCount = 0;

    stopModeTimer(host);
    host.all_ball_nodes.forEach((ball: Node) => {
        ball.active = true;
    });

    if (host.currentMode === "timeRush") {
        host.modeTimerSec = TIME_RUSH_START_SEC;
        pickTimeRushGoldenBall(host);
        // 不在此处启动计时器——等待开球倒计时结束后再开始，避免倒计时吃掉游戏时间
    }

    if (host.currentMode === "trickShot") {
        loadTrickLevel(host, 0);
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
        if (!host.node || !host.node.isValid) { stopModeTimer(host); return; }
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
            const currentGoal = getTimeRushCurrentGoal(host);
            const win = host.modeScore >= currentGoal;
            const reward = win ? 180 : 40;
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
    if (host.currentMode === "ranked") return false;

    const isPlayerShot = !host.is_ai_turn;
    const potted = host.in_bag_balls.filter((v: Node) => v.name !== "0");
    const pottedNames = new Set(potted.map((v: Node) => v.name));

    if (host.currentMode === "obstacle") {
        // 弹射连锁倍率链：连续弹射进球累积倍率，断链则重置
        const CHAIN_MULTS = [1, 1.5, 2, 2.5, 3, 3.5];
        if (!host.is_ai_turn && potted.length > 0 && host.obstacleHitThisTurn) {
            host.obstacleComboHits = (host.obstacleComboHits || 0) + potted.length;
            host.obstacleChain = (host.obstacleChain || 0) + 1;
            const mult = CHAIN_MULTS[Math.min((host.obstacleChain || 1) - 1, CHAIN_MULTS.length - 1)];
            const bonus = Math.round(potted.length * 10 * mult);
            host.modeScore = (host.modeScore || 0) + bonus;
            const chainStr = (host.obstacleChain || 0) >= 2 ? `🔥连锁×${host.obstacleChain}！` : "";
            const coinHint = Math.floor((host.modeScore || 0) / 10) * 15;
            host.showTips(`${chainStr}弹射 ×${potted.length}（${mult}倍）+${bonus}分  💰≈${coinHint}`);
        } else if (!host.is_ai_turn) {
            if ((host.obstacleChain || 0) > 0) {
                host.showTips("链断了！继续弹射积累连锁倍率");
            }
            host.obstacleChain = 0;
        }
        host.obstacleHitThisTurn = false;
        return false;
    }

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
            host.timeRushRound = (host.timeRushRound || 0) + 1;
            const round = host.timeRushRound;
            // 渐进难度：清台加时随轮次递减（最少 +2 秒），每次目标分 +3
            const clearBonus = Math.max(2, TIME_RUSH_CLEAR_BONUS_SEC - (round - 1) * 1);
            const nextGoal = getTimeRushCurrentGoal(host);
            host.modeScore += 2;
            host.modeTimerSec = clamp(host.modeTimerSec + clearBonus, 0, TIME_RUSH_MAX_SEC);
            rerackTimeRushBalls(host);
            pickTimeRushGoldenBall(host);
            host.showTips(`第${round}轮清台！+${clearBonus}秒，目标升至 ${nextGoal} 分`);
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
                host.showTips(`命中目标球 ${target} ✓`);
            } else if (potted.length > 0) {
                host.showTips(`顺序错误，应先击打 ${target} 号球`);
            }
            if (host.in_bag_balls.find((v: Node) => v.name === "0")) {
                endModeBattle(host, false, 40);
                return true;
            }
            // 恢复意外落袋的非目标球（含已命中目标之外的所有落袋球）
            const justPottedTarget = pottedNames.has(target) ? target : null;
            potted.forEach((ballNode: Node) => {
                if (ballNode.name === "0") return; // 白球已处理
                if (justPottedTarget !== null && ballNode.name === justPottedTarget) return; // 正确命中的目标球不恢复
                _restoreTrickBall(host, ballNode);
            });
        }
        updateModeHud(host);
        if (host.trickIndex >= host.trickTargets.length) {
            const currentLevel = host.trickLevel || 0;
            const nextLevel = currentLevel + 1;
            if (nextLevel < TRICK_LEVELS.length) {
                // 记录最高通关数
                updateTrickBestLevel(currentLevel + 1);
                // 进入下一关
                host.trickLevel = nextLevel;
                const lvlDef = TRICK_LEVELS[nextLevel];
                host.showTips(`第${currentLevel + 1}关完成！${lvlDef.desc}`);
                // 延迟重置，让玩家看到提示
                if (typeof host.scheduleOnce === "function") {
                    host.scheduleOnce(() => {
                        loadTrickLevel(host, nextLevel);
                        updateModeHud(host);
                    }, 1.2);
                }
                return false; // 不结束游戏，继续
            } else {
                // 全部关卡通关，胜利
                updateTrickBestLevel(TRICK_LEVELS.length);
                const totalReward = TRICK_LEVELS.reduce((s, l) => s + l.rewardWin, 0);
                endModeBattle(host, true, totalReward);
                return true;
            }
        }
        return false;
    }

    return false;
}

export function retryTrickLevel(host: any) {
    host.is_game_over = false;
    loadTrickLevel(host, host.trickLevel || 0);
    updateModeHud(host);
}

export function endModeBattle(host: any, win: boolean, reward: number) {
    if (host.is_game_over) return;
    host.is_game_over = true;
    stopModeTimer(host);
    // 技巧挑战失败时，先询问是否花费金币重试，由 main.ts 注入 promptTrickRevive 处理
    if (!win && host.currentMode === "trickShot" && typeof host.promptTrickRevive === "function") {
        host.promptTrickRevive(reward);
        return;
    }
    host.gotoResultSceneWithReward(win, reward);
}

export function updateModeHud(host: any) {
    const panel = ensureHudPanel(host);
    const playNode = host.node.getChildByPath("play");
    if (!playNode || !panel) return;

    // HUD labels 放在玩家卡片(CARD_Y=300,H=74,底部y=263)下方，留 10px 间距
    const modeLabel = host.ensureRuntimeLabel("mode_rule_label", playNode, 0, 234);
    const progressLabel = host.ensureRuntimeLabel("mode_progress_label", playNode, 0, 209);
    modeLabel.fontSize = 23;
    progressLabel.fontSize = 20;
    modeLabel.lineHeight = 27;
    progressLabel.lineHeight = 24;
    modeLabel.outlineWidth = 2;
    progressLabel.outlineWidth = 2;

    const streak = Math.max(0, host.player_streak || 0);
    const bestStreak = Math.max(0, host.best_streak || 0);

    if (host.currentMode === "classic8") {
        modeLabel.string = "模式：经典8球";
        progressLabel.string = `目标：清光自己球组后打进8号球｜连击 ${streak}（最高 ${bestStreak}）`;
        return;
    }

    if (host.currentMode === "ranked") {
        const rs = loadProfile().rankedScore || 1000;
        const tier = getRankedTierDef(rs);
        const tierIdx = RANKED_TIERS.indexOf(tier);
        const nextTier = tierIdx < RANKED_TIERS.length - 1 ? RANKED_TIERS[tierIdx + 1] : null;
        const timeoutLimit = Math.max(1, Number(host.rankedTimeoutForfeitLimit) || 3);
        const timeoutCount = Math.max(0, Number(host.rankedTimeoutCount) || 0);
        modeLabel.string = `排位赛 · ${tier.name}【${rs}分】`;
        let nextStr: string;
        if (nextTier) {
            const gap = nextTier.floor - rs;
            const range = nextTier.floor - tier.floor;
            const pct = Math.round(((rs - tier.floor) / range) * 100);
            nextStr = `距${nextTier.name}差${gap}分（${pct}%）`;
        } else {
            nextStr = "最高段位";
        }
        const clockStr = `限时${tier.shotClockSec}秒`;
        const timeoutStr = `超时${timeoutCount}/${timeoutLimit}`;
        progressLabel.string = `${nextStr} · ${clockStr} · ${timeoutStr} · 连击 ${streak}（最高 ${bestStreak}）`;

        // 段位进度条（在 HUD 面板下方绘制）
        const playNode = host.node?.getChildByPath("play");
        if (playNode) {
            let bar = playNode.getChildByName("ranked_tier_bar");
            if (!bar) {
                bar = new Node("ranked_tier_bar");
                bar.setParent(playNode);
                bar.setPosition(0, 296, 0);
                bar.addComponent(UITransform).setContentSize(700, 10);
            }
            const g = bar.getComponent(Graphics) || bar.addComponent(Graphics);
            g.clear();
            // 背景
            g.fillColor = new Color(20, 20, 30, 180);
            g.roundRect(-350, -5, 700, 10, 5);
            g.fill();
            // 进度
            if (nextTier) {
                const range = nextTier.floor - tier.floor;
                const fill = Math.min(1, Math.max(0, (rs - tier.floor) / range));
                const fillW = Math.max(10, 700 * fill);
                // 颜色根据段位
                const colors: Record<string, Color> = {
                    bronze: new Color(205, 127, 50, 230),
                    silver: new Color(192, 192, 192, 230),
                    gold: new Color(255, 215, 0, 230),
                    platinum: new Color(229, 228, 226, 230),
                };
                g.fillColor = colors[tier.id] || new Color(100, 200, 255, 230);
                g.roundRect(-350, -5, fillW, 10, 5);
                g.fill();
            } else {
                // 满段
                g.fillColor = new Color(229, 228, 226, 230);
                g.roundRect(-350, -5, 700, 10, 5);
                g.fill();
            }
        }
        return;
    }

    if (host.currentMode === "obstacle") {
        const chain = host.obstacleChain || 0;
        const CHAIN_MULTS = [1, 1.5, 2, 2.5, 3, 3.5];
        const mult = CHAIN_MULTS[Math.min(Math.max(chain - 1, 0), CHAIN_MULTS.length - 1)];
        const chainText = chain >= 2 ? `  🔥连锁×${chain}（${mult}倍）` : (chain === 1 ? "  弹射中…" : "");
        const layoutName = host.obstacleLayoutName || "";
        modeLabel.string = layoutName ? `障碍台·${layoutName}` : "模式：障碍台";
        const scoreBonus = Math.floor((host.modeScore || 0) / 10) * 15;
        const bonusHint = scoreBonus > 0 ? `  💰+${scoreBonus}` : "";
        progressLabel.string = `弹射 ${host.obstacleComboHits || 0} 球${chainText}｜得分 ${host.modeScore || 0}${bonusHint}`;
        return;
    }

    if (host.currentMode === "timeRush") {
        const round = host.timeRushRound || 0;
        const currentGoal = getTimeRushCurrentGoal(host);
        const roundText = round > 0 ? `第${round + 1}轮｜` : "";
        modeLabel.string = `模式：限时冲刺（剩余 ${Math.max(0, host.modeTimerSec)} 秒）`;
        const golden = String(host.timeRushGoldenBall || "");
        const eventText = golden ? `｜黄金球 ${golden}号(+${TIME_RUSH_GOLDEN_BALL_BONUS_SEC}秒)` : "";
        progressLabel.string = `${roundText}目标 ${currentGoal} 分，当前 ${host.modeScore}/${currentGoal}｜连击 ${streak}${eventText}`;
        return;
    }

    const currentLevel = (host.trickLevel || 0) + 1;
    const totalLevels = TRICK_LEVELS.length;
    const lvlDef = TRICK_LEVELS[Math.min((host.trickLevel || 0), totalLevels - 1)];
    const nextTarget = host.trickTargets[host.trickIndex] || "完成";
    const seqStr = (host.trickTargets || lvlDef.targets).join(" → ");
    modeLabel.string = `模式：技巧挑战（第${currentLevel}/${totalLevels}关）`;
    progressLabel.string = `目标：${seqStr}，当前目标 ${nextTarget}｜连击 ${streak}`;
}

// 段位信息已迁移至 GameData.ts RANKED_TIERS 配置表

/** 开始每杆计时（classic8/ranked 均需出杆限时，AI回合时跳过） */
export function startShotClock(host: any) {
    stopShotClock(host);
    // classic8 也需要计时，否则玩家可以无限思考
    const validModes: string[] = [];
    validModes.push("classic8");
    validModes.push("ranked");
    if (validModes.indexOf(host.currentMode) < 0 || host.is_game_over || host.is_ai_turn) return;
    if (host.currentMode === "ranked") {
        const rs = loadProfile().rankedScore || 1000;
        host.shotClockSec = getRankedTierDef(rs).shotClockSec;
    } else {
        host.shotClockSec = SHOT_CLOCK_SEC;
    }
    updateShotClockHud(host);
    host.shotClockRef = setInterval(() => {
        if (!host.node || !host.node.isValid || host.is_game_over || host.currentSceneName !== "Scene_Gameplay") {
            stopShotClock(host);
            return;
        }
        host.shotClockSec = Math.max(0, (host.shotClockSec || 0) - 1);
        updateShotClockHud(host);
        if (host.shotClockSec <= 0) {
            stopShotClock(host);
            host.onShotClockExpired?.();
        }
    }, 1000);
}

/** 停止每杆计时并隐藏 HUD */
export function stopShotClock(host: any) {
    if (host.shotClockRef) {
        clearInterval(host.shotClockRef);
        host.shotClockRef = null;
    }
    host.shotClockSec = 0;
    updateShotClockHud(host);
}

export function showModeHudAfterShot(host: any) {
    const panel = ensureHudPanel(host);
    const playNode = host.node.getChildByPath("play");
    if (!playNode || !panel) return;

    const modeLabelNode = playNode.getChildByName("mode_rule_label");
    const progressLabelNode = playNode.getChildByName("mode_progress_label");
    const hudNodes = [panel, modeLabelNode, progressLabelNode].filter((v): v is Node => !!v);

    hudNodes.forEach((node) => {
        node.active = true;
        const opacity = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
        opacity.opacity = 255;
        tween(opacity).stop();
    });

    const prevTask = host.modeHudFadeTask as (() => void) | undefined;
    if (prevTask && typeof host.unschedule === "function") {
        host.unschedule(prevTask);
    }

    const fadeTask = () => {
        hudNodes.forEach((node) => {
            const opacity = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
            tween(opacity).stop();
            tween(opacity).to(0.35, { opacity: 0 }).start();
        });
    };

    host.modeHudFadeTask = fadeTask;
    if (typeof host.scheduleOnce === "function") {
        host.scheduleOnce(fadeTask, 2);
    }
}
