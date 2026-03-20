import { _decorator, AudioSource, Button, CircleCollider2D, Collider2D, Color, Component, Contact2DType, director, Graphics, Intersection2D, Label, macro, Node, NodeEventType, RigidBody2D, Sprite, sys, tween, Tween, UIOpacity, UITransform, Vec2, Vec3 } from 'cc';
import { checkAndUnlockAchievements as checkAchievementsImpl, consumeNextMatchPowerBonusPct, flushPendingCoinOps, getCuePowerMultiplier, getCueUpgradeLevel as getCueUpgradeLevelImpl, getDifficultyReward as getDifficultyRewardImpl, getCoinBalance as getCoinBalanceImpl, getRankedTier as getRankedTierImpl, getRankedTierDef as getRankedTierDefImpl, getWinStreak as getWinStreakImpl, loadProfile, saveResult, saveSelectedDifficulty as saveSelectedDifficultyImpl, settleMatchReward, trySpendCoin as trySpendCoinImpl, updateRankedScore as updateRankedScoreImpl, updateTimeRushBestScore, updateDailyBestStreak } from './scripts/system/GameData';
import { uploadAllRankScores as uploadAllRankScoresImpl } from './scripts/system/FriendRank';
import { applyModePreset as applyModePresetImpl, endModeBattle as endModeBattleImpl, handleModeAfterShot as handleModeAfterShotImpl, retryTrickLevel as retryTrickLevelImpl, setBallPosition as setBallPositionImpl, startModeTimer as startModeTimerImpl, stopModeTimer as stopModeTimerImpl, updateModeHud as updateModeHudImpl, showModeHudAfterShot as showModeHudAfterShotImpl, startShotClock as startShotClockImpl, stopShotClock as stopShotClockImpl } from './scripts/gameplay/ModeRuntime';
import { applyPowerCurve as applyPowerCurveImpl, applySpinCorrection as applySpinCorrectionImpl, bindShotInput as bindShotInputImpl, calcPower as calcPowerImpl, clearGuide as clearGuideImpl, refreshAimGuide as refreshAimGuideImpl, resetPowerAfterShot as resetPowerAfterShotImpl } from './scripts/gameplay/ShotInputRuntime';
import { aiHit as aiHitImpl, checkCanChangeTurn as checkCanChangeTurnImpl, getBlockBall as getBlockBallImpl, getTargetBalls as getTargetBallsImpl } from './scripts/gameplay/TurnEngine';
import { trackMatchEnd, trackMatchStart, trackModeEnter } from './scripts/system/Analytics';
import { setupGameplayScene as setupGameplaySceneImpl, setupHomeScene as setupHomeSceneImpl, setupModeSelectScene as setupModeSelectSceneImpl, setupResultScene as setupResultSceneImpl, setupShopScene as setupShopSceneImpl } from './scripts/ui/SceneFlowRuntime';
const { ccclass, property } = _decorator;

// ---------- Stage 1: tips ----------
const TIPS_BLACK8_EARLY = ["\u8fc7\u65e9\u6253\u8fdb8\u53f7\u7403\u3002", "\u9ed1\u516b\u63d0\u524d\u5165\u888b\uff0c\u5224\u8d1f\u3002", "8\u53f7\u7403\u65f6\u673a\u4e0d\u5bf9\u3002"];
const TIPS_WIN = ["\u672c\u5c40\u80dc\u5229\uff01", "\u606d\u559c\u83b7\u80dc\uff01", "\u4f60\u8d62\u4e86\uff01"];
const TIPS_LOSE = ["\u672c\u5c40\u5931\u5229\u3002", "\u5dee\u4e00\u70b9\uff0c\u518d\u6765\u4e00\u5c40\u3002", "\u7ee7\u7eed\u52a0\u6cb9\uff01"];
const TIPS_BEGINNER_BOOST = ["\u65b0\u624b\u8f85\u52a9\uff1a\u81ea\u52a8\u8865\u529b\u5ea6\u3002", "\u529b\u5ea6\u8fc7\u4f4e\uff0c\u5df2\u81ea\u52a8\u4fee\u6b63\u3002"];

const CRIT_FULL_POWER_THRESHOLD = 0.95;   // 婊″姏搴﹂槇鍊?
const CRIT_FULL_CHANCE = 0.3;             // 婊″姏鏆村嚮姒傜巼 30%
const CRIT_RANDOM_CHANCE = 0.1;           // 浠绘剰鍔涘害灏忛鏆村嚮 10%
const BEGINNER_POWER_THRESHOLD = 0.04;    // Assist only for near-zero accidental taps.
const BEGINNER_POWER_MIN = 0.08;          // Very small boost, still close to weak shot.
const DISABLE_STREAK_FX = false;          // Re-enabled after renderable-component conflict fix.
const RANKED_TIMEOUT_FORFEIT_LIMIT = 3;   // 排位赛连续超时达到该次数后直接判负
const CUE_VISUAL_THEME_MAP: Record<string, { shaft: Color; glow: Color; tip: Color }> = {
    "标准球杆": { shaft: new Color(184, 154, 114, 255), glow: new Color(238, 214, 170, 175), tip: new Color(250, 250, 250, 255) },
    "迅捷球杆": { shaft: new Color(86, 188, 255, 255), glow: new Color(132, 226, 255, 205), tip: new Color(231, 247, 255, 255) },
    "泰坦球杆": { shaft: new Color(196, 168, 255, 255), glow: new Color(228, 198, 255, 230), tip: new Color(252, 246, 255, 255) },
    "黑曜球杆": { shaft: new Color(180, 140, 60,  255), glow: new Color(220, 180, 80,  160), tip: new Color(250, 240, 200, 255) },
    "冰霜球杆": { shaft: new Color(140, 210, 255, 255), glow: new Color(200, 240, 255, 185), tip: new Color(230, 248, 255, 255) },
    "凤凰球杆": { shaft: new Color(255, 200, 80,  255), glow: new Color(255, 238, 160, 240), tip: new Color(255, 252, 230, 255) },
    "极光球杆": { shaft: new Color(60,  220, 180, 255), glow: new Color(120, 255, 200, 185), tip: new Color(220, 255, 240, 255) },
    "烈焰球杆": { shaft: new Color(220, 60,  20,  255), glow: new Color(255, 130, 30,  200), tip: new Color(255, 220, 180, 255) },
    "暗夜球杆": { shaft: new Color(120, 20,  180, 255), glow: new Color(180, 60,  255, 195), tip: new Color(230, 200, 255, 255) },
    "战术球杆": { shaft: new Color(100, 110, 130, 255), glow: new Color(160, 175, 200, 160), tip: new Color(210, 220, 235, 255) },
};

@ccclass('main')
export class main extends Component {
    pole_node: Node;
    white_ball_node: Node;
    in_bag_balls = [];
    all_ball_nodes: Node[];
    is_ai_turn: boolean = false;
    is_ball_running: boolean = false;
    is_putting_free_ball: boolean = false;
    check_rolling_timer: number;
    player_target_type: number = 0;//  鍙€夊€硷細 -1鍏ㄨ壊鐞冿紝0鏈‘璁わ紝1鑺辫壊鐞?
    all_ball_without_white: Node[];
    power = 760;
    power_percent = 1;
    shot_power_percent = 1;
    is_playing_audio = ""//姝ｅ湪鎾斁鐨勯煶鏁?
    is_game_over = false;
    is_hitting = false;

    /** 闃舵1锛氭毚鍑?- 鏈潌鏄惁鏆村嚮 */
    isCritHit = false;
    /** 闃舵1锛氭毚鍑?- 鏈潌寰楀垎绯绘暟锛? / 1.5 / 2锛?*/
    critScoreMultiplier = 1;
    /** 闃舵1锛氭毚鍑?- 鏈潌鐞冮€熺郴鏁帮紙1 鎴?2锛?*/
    critSpeedMultiplier = 1;
    /** 闃舵1锛氭柊鎵嬫ā寮忥紙鏈湴瀛樺偍閿?beginner_mode锛?*/
    beginnerMode = false;
    /** 开球倒计时期间禁止操作 */
    is_counting_down = false;

    private readonly ball_radius = 20;
    aid_path_node: Node;
    aid_ball_node: Node;
    free_ball_node: Node;
    power_btn_node: Node;
    currentSceneName = "";
    currentMode = "classic8";
    modeTimerSec = 0;
    modeTimerRef: any = null;
    modeScore = 0;
    trickTargets: string[] = ["1", "5", "8"];
    trickIndex = 0;
    trickLevel = 0;
    promptTrickRevive: ((skippedReward: number) => void) | null = null;
    matchBetAmount = 0;
    matchStreakInsured = false;
    bossHp = 8;
    playerHp = 5;
    player_streak = 0;
    best_streak = 0;
    playerPottedThisMatch = 0;
    
    // 连击视觉反馈系统
    streakEffectNode: Node | null = null;
    streakLabelNode: Node | null = null;
    screenShakeTween: any = null;
    streakFxVersion = 0;
    selectedDifficulty = "normal";
    timeRushRound = 0;

    // 击打点旋转修正状态
    cueHitShotDir: Vec3 | null = null;
    spinCorrectionDone = false;
    cueHitX = 0;
    cueHitY = 0;
    // 障碍台弹射标记
    obstacleHitThisTurn = false;
    obstacleLayoutName = "";
    // 对局开始时间戳
    matchStartTime = 0;
    // 排位赛：当局段位AI难度（开局时锁定，局内不变）
    rankedAiDifficulty = "normal";
    // 排位赛：玩家连续超时次数（每局重置）
    rankedTimeoutCount = 0;
    rankedTimeoutForfeitLimit = RANKED_TIMEOUT_FORFEIT_LIMIT;
    // 运行时 UI 节点（由 SceneFlowRuntime 注入）
    runtimePlayerTurnMark: Node | null = null;
    runtimeAiTurnMark: Node | null = null;
    runtimePlayerTargetSlots: Node[] = [];
    runtimeAiTargetSlots: Node[] = [];
    runtimeTipsToastToken = 0;

    onDestroy() {
        if (this.check_rolling_timer) clearInterval(this.check_rolling_timer);
        if (this.modeTimerRef) { clearInterval(this.modeTimerRef); this.modeTimerRef = null; }
        if ((this as any).shotClockRef) { clearInterval((this as any).shotClockRef); (this as any).shotClockRef = null; }
    }

    onLoad() {
        this.initWxCloud();
        flushPendingCoinOps();
        this.currentSceneName = director.getScene()?.name || "scene";
        if (this.currentSceneName === "Scene_Home") {
            this.setupHomeScene();
            return;
        }
        if (this.currentSceneName === "Scene_ModeSelect") {
            const openShop = sys.localStorage.getItem("open_shop_scene") === "1";
            if (openShop) {
                sys.localStorage.removeItem("open_shop_scene");
                this.setupShopScene();
            } else {
                this.setupModeSelectScene();
            }
            return;
        }
        if (this.currentSceneName === "Scene_Result") {
            this.setupResultScene();
            return;
        }
        if (this.currentSceneName === "Scene_Gameplay") {
            this.setupGameplayScene();
        }
        // 棣栭〉鍒版父鎴忛〉鐨勭浉浜掕烦杞?
        const indexStartBtn = this.node.getChildByPath("index/start_btn");
        if (indexStartBtn) {
            indexStartBtn.on(Button.EventType.CLICK, () => {
                const indexNode = this.node.getChildByPath("index");
                const playNode = this.node.getChildByPath("play");
                if (indexNode) indexNode.active = false;
                if (playNode) playNode.active = true;
                this.playEffect("btn_press");
            });
        }
        const returnBtn = this.node.getChildByPath("play/return");
        if (returnBtn) {
            returnBtn.on(Button.EventType.CLICK, () => {
                this.returnHome();
                this.playEffect("btn_press");
            });
        }

        // 鍒濆鍖栨垚鍔熶笌澶辫触寮规鐨勮繑鍥為椤垫寜閽?
        // 场景节点实际命名：标题="Label"(y≈122)，正文="Label-001"(y≈37)，无"title"节点
        const succeedTitle = this.node.getChildByPath("play/succeed_modal/modal/Label")?.getComponent(Label);
        const succeedBody = this.node.getChildByPath("play/succeed_modal/modal/Label-001")?.getComponent(Label);
        const succeedBtnLabel = this.node.getChildByPath("play/succeed_modal/modal/common_btn/Label")?.getComponent(Label);
        this.setReadableLabel(succeedTitle, "本局胜利");
        this.setReadableLabel(succeedBody, "漂亮，继续保持手感！");
        this.setReadableLabel(succeedBtnLabel, "进入结算");

        const failTitle = this.node.getChildByPath("play/failed_modal/modal/Label")?.getComponent(Label);
        const failBody = this.node.getChildByPath("play/failed_modal/modal/Label-001")?.getComponent(Label);
        const failBtnLabel = this.node.getChildByPath("play/failed_modal/modal/common_btn/Label")?.getComponent(Label);
        this.setReadableLabel(failTitle, "本局结束");
        this.setReadableLabel(failBody, "差一点，再来一局。");
        this.setReadableLabel(failBtnLabel, "进入结算");

        const succeedBtn = this.node.getChildByPath("play/succeed_modal/modal/common_btn");
        if (succeedBtn) {
            succeedBtn.on(Button.EventType.CLICK, () => {
                const modal = this.node.getChildByPath("play/succeed_modal");
                if (modal) modal.active = false;
                this.gotoResultScene(true);
                this.playEffect("btn_press");
            });
        }
        const failedBtn = this.node.getChildByPath("play/failed_modal/modal/common_btn");
        if (failedBtn) {
            failedBtn.on(Button.EventType.CLICK, () => {
                const modal = this.node.getChildByPath("play/failed_modal");
                if (modal) modal.active = false;
                this.gotoResultScene(false);
                this.playEffect("btn_press");
            });
        }

        // 技巧挑战复活：由 endModeBattle 注入调用，弹出重试选项
        this.promptTrickRevive = (skippedReward: number) => {
            const modal = this.node.getChildByPath("play/failed_modal");
            if (!modal) { this.gotoResultSceneWithReward(false, skippedReward); return; }
            const titleLabel = modal.getChildByPath("modal/Label")?.getComponent(Label);
            const bodyLabel  = modal.getChildByPath("modal/Label-001")?.getComponent(Label);
            const btn        = modal.getChildByPath("modal/common_btn");
            const btnLabel   = btn?.getChildByName("Label")?.getComponent(Label);
            this.setReadableLabel(titleLabel, "关卡失败");
            const balance = getCoinBalanceImpl();
            // 复活费用按关卡递增：关卡1-3=30，4-6=60，7-10=120
            const reviveCost = this.trickLevel <= 3 ? 30 : this.trickLevel <= 6 ? 60 : 120;
            const canRetry = balance >= reviveCost;
            this.setReadableLabel(bodyLabel, canRetry
                ? `白球落袋！\n花费 ${reviveCost} 金币重试本关？\n（当前余额 ${balance} 金币）`
                : `白球落袋！金币不足（余额 ${balance}），无法重试。`);
            this.setReadableLabel(btnLabel, canRetry ? `花${reviveCost}金币重试` : "进入结算");
            // 移除旧监听，挂载新逻辑
            btn?.targetOff(this);
            if (canRetry) {
                btn?.on(Button.EventType.CLICK, () => {
                    const res = trySpendCoinImpl(reviveCost, "trick_revive");
                    if (!res.ok) { return; }
                    modal.active = false;
                    this.playEffect("btn_press");
                    retryTrickLevelImpl(this);
                }, this);
                // 辅助"跳过结算"按钮（动态创建，避免修改场景文件）
                let skipBtn = modal.getChildByPath("modal/skip_btn");
                if (!skipBtn) {
                    skipBtn = new Node("skip_btn");
                    skipBtn.setParent(modal.getChildByName("modal") || modal);
                    const skipUi = skipBtn.addComponent(UITransform);
                    skipUi.setContentSize(200, 44);
                    const skipLbl = skipBtn.addComponent(Label);
                    skipLbl.string = "直接结算";
                    skipLbl.fontSize = 20;
                    skipLbl.color = new Color(200, 200, 200, 200);
                    skipLbl.outlineWidth = 0;
                    skipBtn.setPosition(0, -128, 0);
                    skipBtn.addComponent(Button);
                }
                skipBtn.active = true;
                skipBtn.targetOff(this);
                skipBtn.on(Button.EventType.CLICK, () => {
                    modal.active = false;
                    this.playEffect("btn_press");
                    this.gotoResultSceneWithReward(false, skippedReward);
                }, this);
            } else {
                const skipBtn = modal.getChildByPath("modal/skip_btn");
                if (skipBtn) skipBtn.active = false;
                btn?.on(Button.EventType.CLICK, () => {
                    modal.active = false;
                    this.playEffect("btn_press");
                    this.gotoResultSceneWithReward(false, skippedReward);
                }, this);
            }
            modal.active = true;
            // 移到 play 末尾，确保渲染层在所有球体上方
            if (modal.parent) modal.setSiblingIndex(modal.parent.children.length - 1);
        };

        // 璁剧疆鍏ㄥ眬鍙橀噺
        this.pole_node = this.node.getChildByPath("play/pole");
        this.white_ball_node = this.node.getChildByPath("play/balls/0/base_ball");
        const ballsRoot = this.node.getChildByPath("play/balls");
        if (!this.pole_node || !this.white_ball_node || !ballsRoot) {
            console.error("[main] Missing critical gameplay nodes under play/. Check scene hierarchy.");
            return;
        }
        this.all_ball_nodes = ballsRoot.children;
        this.all_ball_without_white = this.all_ball_nodes.filter(v => v.name !== "0");
        this.aid_path_node = this.node.getChildByPath("play/path_aid/light");
        this.aid_ball_node = this.node.getChildByPath("play/path_aid/aid_ball");
        this.free_ball_node = this.node.getChildByPath("play/balls/0/free_ball");
        this.power_btn_node = this.node.getChildByPath("play/power");
        this.applyModePreset();
        const profile = loadProfile();
        // 同步难度到 host，供 TurnEngine getAiConfig 读取
        this.selectedDifficulty = profile.selectedDifficulty || "normal";
        const nextMatchPowerBonusPct = consumeNextMatchPowerBonusPct();
        this.power = Math.round(760 * getCuePowerMultiplier(profile.cueName) * (1 + nextMatchPowerBonusPct / 100));
        this.applyCueVisualTheme(profile.cueName);
        // 球杆等级开赛提示
        if (profile.cueName !== "标准球杆") {
            const cueLevel = getCueUpgradeLevelImpl(profile.cueName);
            const powerMul = getCuePowerMultiplier(profile.cueName);
            const bonusPct = Math.round((powerMul - 1) * 100);
            this.scheduleOnce(() => {
                this.showTips(`${profile.cueName} Lv.${cueLevel}，力量加成 +${bonusPct}%`);
            }, 0.8);
        }
        if (nextMatchPowerBonusPct > 0) {
            this.scheduleOnce(() => {
                this.showTips(`连胜激励生效：本局首杆力度 +${nextMatchPowerBonusPct}%`);
            }, 2.0);
        }
        // 闃舵1锛氭柊鎵嬫ā寮?- 浠庢湰鍦板瓨鍌ㄨ鍙?
        const stored = sys.localStorage.getItem("beginner_mode");
        this.beginnerMode = stored === "1" || stored === "true";
        // 闃舵1锛氭柊鎵嬫ā寮?- 璁剧疆鍏ュ彛锛堣嫢鍦烘櫙涓湁 play/settings/beginner_btn 鍙粦瀹氾級
        const beginnerBtn = this.node.getChildByPath("play/settings/beginner_btn");
        if (beginnerBtn && beginnerBtn.getComponent(Button)) {
            const label = beginnerBtn.getChildByPath("Label")?.getComponent(Label);
            if (label) label.string = this.beginnerMode ? "\u65b0\u624b\u6a21\u5f0f\uff1a\u5f00" : "\u65b0\u624b\u6a21\u5f0f\uff1a\u5173";
            beginnerBtn.on(Button.EventType.CLICK, () => {
                this.beginnerMode = !this.beginnerMode;
                sys.localStorage.setItem("beginner_mode", this.beginnerMode ? "1" : "0");
                if (label) label.string = this.beginnerMode ? "\u65b0\u624b\u6a21\u5f0f\uff1a\u5f00" : "\u65b0\u624b\u6a21\u5f0f\uff1a\u5173";
                this.playEffect("btn_press");
            });
        }
        bindShotInputImpl(this, BEGINNER_POWER_THRESHOLD, BEGINNER_POWER_MIN, TIPS_BEGINNER_BOOST);

        // 翻倍押注 + 连胜保险 → 开球倒计时（技巧挑战/排位赛直接开始，无需押注）
        this.matchBetAmount = 0;
        this.matchStreakInsured = false;
        const startCountdown = () => {
            if (this.currentMode === "trickShot") {
                // 技巧挑战无倒计时，直接埋点
                trackMatchStart(this.currentMode);
                trackModeEnter(this.currentMode);
                this.matchStartTime = Date.now();
                return;
            }
            this.scheduleOnce(() => {
                this.showBreakCountdown(() => {
                    if (this.currentMode === "ranked") {
                        startShotClockImpl(this);
                    }
                    if (this.currentMode === "timeRush") {
                        startModeTimerImpl(this);
                    }
                    // 埋点：倒计时结束 = 对局真正开始
                    trackMatchStart(this.currentMode);
                    trackModeEnter(this.currentMode);
                    this.matchStartTime = Date.now();
                });
            }, 0.3);
        };
        if (this.currentMode === "ranked") {
            // 排位赛：锁定当局段位参数（AI难度、限时等）
            this.scheduleOnce(() => {
                const rs = loadProfile().rankedScore || 1000;
                const tierDef = getRankedTierDefImpl(rs);
                this.rankedAiDifficulty = tierDef.aiDifficulty;
                this.showTips(`排位赛 · ${tierDef.name}段 · AI:${tierDef.aiDifficulty === "master" ? "大师" : tierDef.aiDifficulty === "hard" ? "困难" : tierDef.aiDifficulty === "easy" ? "简单" : "普通"} · 限时${tierDef.shotClockSec}秒`);
                startCountdown();
            }, 0.15);
        } else if (this.currentMode === "trickShot" || this.currentMode === "classic8") {
            // 技巧挑战/经典8球无押注机制，直接开始
            this.scheduleOnce(() => { startCountdown(); }, 0.15);
        } else {
            // 新手前5局跳过押注对话框，降低认知负担
            const profile = loadProfile();
            const isNewbie = (profile.totalMatches || 0) < 5;
            if (isNewbie) {
                this.scheduleOnce(() => { startCountdown(); }, 0.15);
            } else {
                this.scheduleOnce(() => { this.showBetDialog(startCountdown); }, 0.15);
            }
        }

        // 閬嶅巻鎵€鏈夋鐞?
        this.all_ball_nodes.forEach((ball_node: Node) => {
            // 鐩戝惉纰版挒浜嬩欢
            ball_node.getChildByPath("base_ball").getComponent(CircleCollider2D).on(Contact2DType.BEGIN_CONTACT, (self_collider: Collider2D, other_collider: Collider2D) => {
                var collider_node = self_collider.node;
                // 鍙洃鍚笌鐞冭鐨勭鎾?
                if (other_collider.node.name === "bags") {
                    const rb = collider_node.getComponent(RigidBody2D);
                    if (rb) rb.linearVelocity = new Vec2(0, 0);
                    collider_node.parent.active = false;
                    this.in_bag_balls.push(collider_node.parent);
                }
                // 母球碰到障碍柱 → 标记本杆触碰障碍（用于障碍台弹射加分）
                if (collider_node.parent.name === "0" && other_collider.node.name.startsWith("runtime_obstacle")) {
                    this.obstacleHitThisTurn = true;
                }
            })
        })

        this.all_ball_nodes.forEach((ball_node: Node) => {
            ball_node.getChildByPath("base_ball").getComponent(CircleCollider2D).on(Contact2DType.END_CONTACT, (self_collider: Collider2D, other_collider: Collider2D) => {
                var collider_node = self_collider.node;
                // 鍙洃鍚笌鐞冭鐨勭鎾?
                if (other_collider.node.name === "base_ball") {
                    this.playEffect("ball_collide");
                    this.vibrateDevice('short');
                    // 母球碰撞目标球后执行一次击打点旋转修正
                    if (collider_node.parent.name === "0" && !this.spinCorrectionDone) {
                        this.spinCorrectionDone = true;
                        this.scheduleOnce(() => { applySpinCorrectionImpl(this); }, 0);
                        // P0：击打点视觉反馈（仅在有明显旋转时提示）
                        const hx: number = this.cueHitX || 0;
                        const hy: number = this.cueHitY || 0;
                        if (Math.abs(hy) >= 0.3 || Math.abs(hx) >= 0.3) {
                            const parts: string[] = [];
                            if (hy >= 0.3) parts.push("顶旋↑");
                            else if (hy <= -0.3) parts.push("底旋↓");
                            if (hx >= 0.3) parts.push("右旋→");
                            else if (hx <= -0.3) parts.push("←左旋");
                            this.showTips(parts.join(" "));
                        }
                    }
                }
            });
        })


        this.showGameInfo()
        // 娣诲姞鐧界悆鑷敱鐞冭Е鎽镐簨浠?
        const FREE_BALL_MARGIN = this.ball_radius + 5; // 球半径 + 安全缓冲，防止贴边弹出
        this.free_ball_node.on(NodeEventType.TOUCH_MOVE, (e) => {
            if (!this.is_putting_free_ball) {
                return false;
            }
            const now_pos = this.getSafeTouchPos(e);
            if (!now_pos) return false;
            var is_in_table = this.isInTable(now_pos, FREE_BALL_MARGIN);
            if (is_in_table) {
                this.free_ball_node.setWorldPosition(now_pos);
            }
            this.changePoleStatus(false);
        })
        this.free_ball_node.on(NodeEventType.TOUCH_END, (e) => {
            if (!this.is_putting_free_ball) {
                return false;
            }
            const now_pos = this.getSafeTouchPos(e);
            if (!now_pos) return false;
            var exists_ball = this.all_ball_without_white.filter(v => v.active).find((ball_node: Node) => {
                return ball_node.getChildByPath("base_ball").getWorldPosition().subtract(this.free_ball_node.getWorldPosition()).length() < this.ball_radius * 2
            })
            var is_in_table = this.isInTable(now_pos, FREE_BALL_MARGIN);
            if (!exists_ball && is_in_table) {
                this.white_ball_node.setWorldPosition(now_pos);
                this.white_ball_node.active = true;
                this.free_ball_node.active = false;
                this.is_putting_free_ball = false;
                this.setPolePos(new Vec3(1, 0, 0));
                this.changePoleStatus(true);
            }


        })

        // 初始化连击视觉反馈系统
        this.initStreakEffect();
    }

    private initWxCloud() {
        const g = globalThis as any;
        if (g.__DY_BILLIARDS_WX_CLOUD_INITED) return;
        const wxAny = g.wx;
        if (!wxAny?.cloud || typeof wxAny.cloud.init !== "function") return;
        try {
            const envId = (sys.localStorage.getItem("wx_cloud_env_id") || "").trim();
            const initOptions: any = { traceUser: true };
            if (envId) {
                initOptions.env = envId;
            }
            wxAny.cloud.init(initOptions);
            g.__DY_BILLIARDS_WX_CLOUD_INITED = true;
        } catch (err) {
            console.warn("[main] wx.cloud.init failed", err);
        }
    }

    // 连击视觉反馈系统初始化
    initStreakEffect() {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;

        // 兼容字段：不再使用旧放射线特效节点
        this.streakEffectNode = null;

        this.streakLabelNode = new Node("streak_label");
        this.streakLabelNode.setParent(playNode);
        this.streakLabelNode.setPosition(0, 36, 30);
        const labelTransform = this.streakLabelNode.addComponent(UITransform);
        labelTransform.setContentSize(420, 110);

        const bgNode = new Node("bg");
        bgNode.setParent(this.streakLabelNode);
        bgNode.addComponent(UITransform).setContentSize(420, 110);
        const labelGraphics = bgNode.addComponent(Graphics);
        labelGraphics.clear();
        labelGraphics.fillColor = new Color(18, 28, 48, 212);
        labelGraphics.roundRect(-210, -55, 420, 110, 24);
        labelGraphics.fill();
        labelGraphics.strokeColor = new Color(255, 227, 118, 240);
        labelGraphics.lineWidth = 4;
        labelGraphics.roundRect(-210, -55, 420, 110, 24);
        labelGraphics.stroke();

        const textNode = new Node("text");
        textNode.setParent(this.streakLabelNode);
        textNode.addComponent(UITransform).setContentSize(400, 90);
        const label = textNode.addComponent(Label);
        label.string = "";
        label.fontSize = 52;
        label.lineHeight = 60;
        label.color = new Color(255, 244, 184, 255);
        label.outlineColor = new Color(0, 0, 0, 220);
        label.outlineWidth = 3;
        label.shadowColor = new Color(0, 0, 0, 120);
        label.shadowOffset = new Vec2(0, -1);
        label.shadowBlur = 0;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        this.streakLabelNode.setScale(0.78, 0.78, 1);
        this.streakLabelNode.active = false;
    }

    // 播放连击特效（短时动画：弹出 -> 上浮 -> 消失）
    playStreakEffect(streak: number) {
        if (DISABLE_STREAK_FX) return;
        try {
            if (streak < 2) {
                this.hideStreakEffect();
                // 单球进袋：白色涟漪
                if (streak === 1) this.playPotRipple(new Color(255, 255, 255, 200));
                return;
            }
            // 连进 2 球：金色涟漪
            this.playPotRipple(new Color(255, 218, 60, 230));
            // 连进 3+ 球：边缘辉光
            if (streak >= 3) this.playEdgeGlow(streak);
            // 连进 5+ 球：火焰粒子
            if (streak >= 5) this.playFlameParticles();
            if (!this.streakLabelNode || !this.streakLabelNode.isValid) return;

            const labelNode = this.streakLabelNode;
            const label = labelNode.getChildByName("text")?.getComponent(Label);
            const bg = labelNode.getChildByName("bg")?.getComponent(Graphics);
            if (!label) return;

            const level = Math.max(2, streak);
            const colorSet = level >= 6
                ? { fill: new Color(73, 21, 18, 224), stroke: new Color(255, 135, 78, 245), text: new Color(255, 238, 192, 255) }
                : level >= 4
                    ? { fill: new Color(20, 40, 66, 220), stroke: new Color(123, 204, 255, 245), text: new Color(230, 246, 255, 255) }
                    : { fill: new Color(24, 44, 30, 216), stroke: new Color(138, 238, 164, 238), text: new Color(233, 255, 240, 255) };

            if (bg) {
                bg.clear();
                bg.fillColor = colorSet.fill;
                bg.roundRect(-210, -55, 420, 110, 24);
                bg.fill();
                bg.strokeColor = colorSet.stroke;
                bg.lineWidth = 4;
                bg.roundRect(-210, -55, 420, 110, 24);
                bg.stroke();
            }

            label.string = `连击 x${level}`;
            label.color = colorSet.text;

            this.streakFxVersion += 1;
            const currentFx = this.streakFxVersion;
            Tween.stopAllByTarget(labelNode);

            labelNode.active = true;
            labelNode.setPosition(0, 36, 30);
            labelNode.setScale(0.78, 0.78, 1);

            tween(labelNode)
                .to(0.13, { scale: new Vec3(1.08, 1.08, 1), position: new Vec3(0, 58, 30) })
                .to(0.16, { scale: new Vec3(0.98, 0.98, 1), position: new Vec3(0, 64, 30) })
                .to(0.44, { scale: new Vec3(0.92, 0.92, 1), position: new Vec3(0, 84, 30) })
                .call(() => {
                    if (currentFx !== this.streakFxVersion) return;
                    labelNode.active = false;
                })
                .start();

            if (level >= 4) {
                this.triggerScreenShake();
            }
        } catch (err) {
            console.error("[streak] playStreakEffect failed", err);
            this.hideStreakEffect();
        }
    }

    // 隐藏连击特效
    hideStreakEffect() {
        if (this.streakLabelNode && this.streakLabelNode.isValid) {
            this.streakFxVersion += 1;
            Tween.stopAllByTarget(this.streakLabelNode);
            this.streakLabelNode.active = false;
        }
    }

    // 触发屏幕震动
    triggerScreenShake() {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;

        if (this.screenShakeTween) {
            this.screenShakeTween.stop();
        }

        const shakeIntensity = 5;
        const shakeDuration = 0.3;
        const basePos = playNode.position.clone();

        this.screenShakeTween = tween(playNode)
            .to(shakeDuration / 4, { position: basePos.clone().add3f(shakeIntensity, shakeIntensity, 0) })
            .to(shakeDuration / 2, { position: basePos.clone().add3f(-shakeIntensity, -shakeIntensity, 0) })
            .to(shakeDuration / 4, { position: basePos.clone() })
            .call(() => {
                playNode.setPosition(basePos);
            })
            .start();
    }

    // 播放连击中断惋惜音效
    playStreakBreakEffect() {
        if (DISABLE_STREAK_FX) return;
        this.playEffect("ball_collide");
        this.vibrateDevice('short');
        this.hideStreakEffect();

        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;

        // 销毁上一个未消失的中断节点，避免堆积
        const oldBreak = playNode.getChildByName("streak_break_label");
        if (oldBreak && oldBreak.isValid) { Tween.stopAllByTarget(oldBreak); oldBreak.destroy(); }

        const breakLabelNode = new Node("streak_break_label");
        breakLabelNode.setParent(playNode);
        breakLabelNode.setPosition(0, 30, 50);
        const labelTransform = breakLabelNode.addComponent(UITransform);
        labelTransform.setContentSize(360, 80);

        const bgNode = new Node("bg");
        bgNode.setParent(breakLabelNode);
        bgNode.addComponent(UITransform).setContentSize(360, 80);
        const bg = bgNode.addComponent(Graphics);
        bg.fillColor = new Color(42, 42, 42, 196);
        bg.roundRect(-180, -40, 360, 80, 18);
        bg.fill();
        bg.strokeColor = new Color(210, 210, 210, 220);
        bg.lineWidth = 3;
        bg.roundRect(-180, -40, 360, 80, 18);
        bg.stroke();

        const textNode = new Node("text");
        textNode.setParent(breakLabelNode);
        textNode.addComponent(UITransform).setContentSize(340, 72);
        const label = textNode.addComponent(Label);
        label.string = "连击中断!";
        label.fontSize = 38;
        label.lineHeight = 42;
        label.color = new Color(242, 242, 242, 255);
        label.outlineColor = new Color(0, 0, 0, 210);
        label.outlineWidth = 2;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;

        tween(breakLabelNode)
            .to(0.14, { scale: new Vec3(1.06, 1.06, 1), position: new Vec3(0, 52, 50) })
            .to(0.32, { scale: new Vec3(0.94, 0.94, 1), position: new Vec3(0, 72, 50) })
            .call(() => {
                breakLabelNode.destroy();
            })
            .start();
    }
    // 进球涟漪：扩散圆环（单球白色，连进金色）
    private playPotRipple(color: Color) {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;
        // 清理上一个未消失的涟漪，避免节点堆积
        const oldRipple = playNode.getChildByName("pot_ripple");
        if (oldRipple && oldRipple.isValid) { Tween.stopAllByTarget(oldRipple); oldRipple.destroy(); }
        const ripple = new Node("pot_ripple");
        ripple.setParent(playNode);
        ripple.setPosition(0, 0, 0);
        ripple.addComponent(UITransform).setContentSize(80, 80);
        const g = ripple.addComponent(Graphics);
        g.strokeColor = color;
        g.lineWidth = 5;
        g.circle(0, 0, 40);
        g.stroke();
        const op = ripple.addComponent(UIOpacity);
        op.opacity = 220;
        tween(ripple).to(0.45, { scale: new Vec3(5, 5, 1) }).call(() => { if (ripple.isValid) ripple.destroy(); }).start();
        tween(op).delay(0.1).to(0.35, { opacity: 0 }).start();
    }

    // 全屏边缘辉光（连进3球起）
    private playEdgeGlow(streak: number) {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;
        const old = playNode.getChildByName("edge_glow");
        if (old && old.isValid) old.destroy();
        const glowNode = new Node("edge_glow");
        glowNode.setParent(playNode);
        glowNode.setPosition(0, 0, 0);
        glowNode.addComponent(UITransform).setContentSize(1280, 720);
        const g = glowNode.addComponent(Graphics);
        const alpha = streak >= 5 ? 160 : streak >= 4 ? 130 : 100;
        const r = streak >= 5 ? 255 : streak >= 4 ? 100 : 255;
        const gr = streak >= 5 ? 80  : streak >= 4 ? 180 : 210;
        const b  = streak >= 5 ? 20  : streak >= 4 ? 255 : 60;
        g.fillColor = new Color(r, gr, b, alpha);
        // 四边渐入光带
        g.rect(-640, 260,  1280, 100); g.fill();
        g.rect(-640, -360, 1280, 100); g.fill();
        g.rect(-640, -360, 100,  720); g.fill();
        g.rect( 540, -360, 100,  720); g.fill();
        const op = glowNode.addComponent(UIOpacity);
        op.opacity = 0;
        tween(op).to(0.12, { opacity: 255 }).to(0.5, { opacity: 0 }).call(() => { if (glowNode.isValid) glowNode.destroy(); }).start();
    }

    // 连进5球火焰粒子（从屏幕中心向四周爆散）
    private playFlameParticles() {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;
        // 清理上一批未消失的火焰粒子
        for (let c = playNode.children.length - 1; c >= 0; c--) {
            const child = playNode.children[c];
            if (child.name === "flame_spark" && child.isValid) { Tween.stopAllByTarget(child); child.destroy(); }
        }
        for (let i = 0; i < 10; i++) {
            const spark = new Node("flame_spark");
            spark.setParent(playNode);
            const angle = (i / 10) * Math.PI * 2;
            const jitter = (Math.random() - 0.5) * 0.6;
            const ex = Math.cos(angle + jitter) * (160 + Math.random() * 80);
            const ey = Math.sin(angle + jitter) * (120 + Math.random() * 60);
            spark.setPosition(0, 0, 0);
            spark.addComponent(UITransform).setContentSize(20, 20);
            const g = spark.addComponent(Graphics);
            g.fillColor = i % 2 === 0 ? new Color(255, 120, 20, 240) : new Color(255, 230, 60, 240);
            g.circle(0, 0, 8 + Math.random() * 5);
            g.fill();
            const op = spark.addComponent(UIOpacity);
            op.opacity = 240;
            tween(spark).to(0.55, { position: new Vec3(ex, ey, 0) }).call(() => { if (spark.isValid) spark.destroy(); }).start();
            tween(op).delay(0.2 + Math.random() * 0.1).to(0.35, { opacity: 0 }).start();
        }
    }

    // 播放音效
    playEffect(name) {
        if (this.is_playing_audio && this.is_playing_audio === name) {
            return false;
        }
        // 閬垮厤鍚屾椂鏈夊涓煶棰戜竴璧峰搷锛屽櫔闊冲お澶?
        this.is_playing_audio = name;
        const audioNode = this.node.getChildByPath("audios/" + name);
        if (!audioNode) return;
        const effect_audio_source = audioNode.getComponent(AudioSource);
        if (!effect_audio_source || !effect_audio_source.clip) return;
        effect_audio_source.playOneShot(effect_audio_source.clip)
        this.scheduleOnce(() => {
            this.is_playing_audio = "";
        }, 0.1)

    }

    private calcPower(e: any) {
        calcPowerImpl(this, e);
    }

    private isInTable(now_pos: any, margin = 0) {
        var aabb = this.node.getChildByPath("play/table").getComponent(UITransform).getComputeAABB();
        const m = margin || 0;
        var is_in_table = now_pos.x > (aabb.center.x - aabb.halfExtents.x + m)
            && now_pos.x < (aabb.center.x + aabb.halfExtents.x - m)
            && now_pos.y > (aabb.center.y - aabb.halfExtents.y + m)
            && now_pos.y < (aabb.center.y + aabb.halfExtents.y - m);
        return is_in_table;
    }

    private getSafeTouchPos(e: any): Vec3 | null {
        if (!e || typeof e.getUILocation !== "function") return null;
        try {
            const ui = e.getUILocation();
            if (!ui) return null;
            if (typeof ui.toVec3 === "function") return ui.toVec3();
            const x = Number.isFinite(ui.x) ? Number(ui.x) : 0;
            const y = Number.isFinite(ui.y) ? Number(ui.y) : 0;
            return new Vec3(x, y, 0);
        } catch {
            return null;
        }
    }

    private returnHome() {
        this.loadSceneSafe("Scene_Home");
        clearInterval(this.check_rolling_timer);
        this.stopModeTimer();
        stopShotClockImpl(this);
    }

    private poleHit() {
        // 击球时停止每杆计时
        stopShotClockImpl(this);
        // 强力击球震动：力度>70%触发
        if (this.power_percent >= 0.7) {
            this.vibrateDevice(this.power_percent >= 0.95 ? 'long' : 'short');
        }
        var dest_pos = this.white_ball_node.getWorldPosition().add(
            this.pole_node.getWorldPosition().subtract(this.white_ball_node.getWorldPosition()).normalize().multiplyScalar(this.ball_radius)
        );
        // Snapshot shot power to avoid UI-reset affecting real hit strength.
        this.shot_power_percent = Math.max(0, Math.min(1, this.power_percent));
        // 闃舵1锛氭瘡鏉嗗紑濮嬫椂閲嶇疆鏆村嚮鐘舵€?
        this.isCritHit = false;
        this.critScoreMultiplier = 1;
        this.critSpeedMultiplier = 1;
        // 闃舵1锛氭毚鍑诲垽瀹氾紙婊″姏 30% 鏆村嚮 閫熷害脳2 寰楀垎脳2锛涗换鎰忓姏搴?10% 灏忛鏆村嚮 寰楀垎脳1.5锛?
        if (this.power_percent >= CRIT_FULL_POWER_THRESHOLD && Math.random() < CRIT_FULL_CHANCE) {
            this.isCritHit = true;
            this.critSpeedMultiplier = 2;
            this.critScoreMultiplier = 2;
        } else if (Math.random() < CRIT_RANDOM_CHANCE) {
            this.isCritHit = true;
            this.critSpeedMultiplier = 1;
            this.critScoreMultiplier = 1.5;
        }
        // 缂撳姩绯荤粺璁╃悆鏉嗗姩璧锋潵
        tween(this.pole_node).to(0.5, {
            worldPosition: dest_pos
        }).call(() => {
            this.playEffect("pole_hit");
            if (this.isCritHit) {
                const critAudio = this.node.getChildByPath("audios/crit");
                if (critAudio && critAudio.getComponent(AudioSource)) {
                    this.playEffect("crit");
                }
                // 鑻ユ棤 crit 璧勬簮鍒欎笉棰濆鎾斁锛宲ole_hit 宸插搷
            }
            this.changePoleStatus(false);
            this.is_hitting = false;
            showModeHudAfterShotImpl(this);

            // 鐧界悆寰€鍓嶇Щ鍔?
            this.whiteBallHit();
        }).start();
    }

    // 璁剧疆鐞冩潌浣嶇疆涓庤搴?
    private setPolePos(direction: Vec3) {
        if (!direction || direction.length() < 1e-4) {
            direction = new Vec3(1, 0, 0);
        }
        this.pole_node.angle = Math.atan2(direction.y, direction.x) * macro.DEG;
        this.pole_node.setWorldPosition(this.white_ball_node.getWorldPosition().add(
            direction.clone().normalize().multiplyScalar(-100)
        ));
        // 确保球杆渲染在 UI 覆盖层（身份栏等）之下
        const idBar = this.pole_node.parent?.getChildByName("runtime_gp_identity_bar");
        if (idBar) idBar.setSiblingIndex(idBar.parent!.children.length - 1);
        this.aid_path_node.angle = this.pole_node.angle;
        this.aid_path_node.setWorldPosition(this.white_ball_node.getWorldPosition());

        var intersect_arr = [];
        this.all_ball_without_white.filter(v => v.active).forEach((ball_node: Node) => {
            var dis = Intersection2D.pointLineDistance(
                ball_node.getChildByPath("base_ball").getWorldPosition().toVec2(),
                this.white_ball_node.getWorldPosition().toVec2(),
                this.white_ball_node.getWorldPosition().add(
                    direction.clone().normalize().multiplyScalar(2000)
                ).toVec2(),
                true
            )
            if (dis < this.ball_radius * 2) {
                intersect_arr.push({
                    dis: dis,
                    base_ball_node: ball_node.getChildByPath("base_ball")
                })
            }
        })
        if (intersect_arr.length > 0) {
            intersect_arr.sort((a, b) => {
                var a_dis = a.base_ball_node.getWorldPosition().subtract(this.white_ball_node.getWorldPosition()).length();
                var b_dis = b.base_ball_node.getWorldPosition().subtract(this.white_ball_node.getWorldPosition()).length();
                return a_dis - b_dis;
            })
            var hypotenuse_len = intersect_arr[0].base_ball_node.getWorldPosition().subtract(this.white_ball_node.getWorldPosition()).length();
            var pedal_offset = Math.sqrt(Math.pow(hypotenuse_len, 2) - Math.pow(intersect_arr[0].dis, 2));
            var aid_offset = Math.sqrt(Math.pow(this.ball_radius * 2, 2) - Math.pow(intersect_arr[0].dis, 2));
            this.aid_ball_node.setWorldPosition(this.white_ball_node.getWorldPosition().add(direction.clone().normalize().multiplyScalar(pedal_offset - aid_offset)));
            this.aid_ball_node.active = true;
        } else {
            this.aid_ball_node.active = false;
        }
    }

    // 鐧界悆寮€濮嬭繍鍔ㄩ€昏緫
    private whiteBallHit() {
        // 玩家成功出杆，重置排位赛连续超时计数
        if (this.currentMode === "ranked" && !this.is_ai_turn) {
            this.rankedTimeoutCount = 0;
        }
        this.is_ball_running = true;
        const shotPercent = Math.max(0, Math.min(1, this.shot_power_percent));
        const powerCurve = applyPowerCurveImpl(shotPercent);
        const baseSpeed = this.power * powerCurve * this.critSpeedMultiplier;
        // 记录射击方向（用于击打点旋转修正）
        const shotDirVec = this.white_ball_node.getWorldPosition().subtract(this.pole_node.getWorldPosition()).normalize();
        this.cueHitShotDir = shotDirVec;
        this.spinCorrectionDone = false;
        // 每杆开始重置障碍弹射标记
        this.obstacleHitThisTurn = false;
        this.white_ball_node.getComponent(RigidBody2D).linearVelocity = shotDirVec.clone().multiplyScalar(baseSpeed).toVec2();
        // 闃舵1锛氭毚鍑昏交閲忚〃鐜?- 鐧界悆/鐞冩潌绠€鍗曢棯涓€涓?
        if (this.isCritHit) {
            const baseBall = this.white_ball_node;
            const origScale = baseBall.scale.clone();
            tween(baseBall).to(0.08, { scale: new Vec3(1.15, 1.15, 1) }).to(0.12, { scale: origScale }).start();
        }
        // 鍏堝欢鏃?.2绉掞紝纭繚鐧界悆寮€濮嬭繍鍔?
        this.scheduleOnce(() => {
            // 姣忛殧0.5绉?鍒ゆ柇鏄惁鏈夋鐞冨湪杩愬姩
            this.check_rolling_timer = setInterval(() => {
                if (!this.all_ball_nodes || !this.node || !this.node.isValid) {
                    clearInterval(this.check_rolling_timer);
                    return false;
                }
                // 先将低速球归零，再统一判断是否全部静止
                this.all_ball_nodes.forEach((ball_node: Node) => {
                    if (!ball_node.active) return;
                    const body = ball_node.getChildByPath("base_ball")?.getComponent(RigidBody2D);
                    if (body && body.linearVelocity.length() < 1) {
                        body.linearVelocity = new Vec2(0, 0);
                    }
                });
                const roll_balls = this.all_ball_nodes.filter(v => v.active).filter((ball_node: Node) => {
                    const body = ball_node.getChildByPath("base_ball")?.getComponent(RigidBody2D);
                    return body && body.linearVelocity.length() > 0;
                });
                if (roll_balls.length === 0) {
                    clearInterval(this.check_rolling_timer);
                    // Track real player pots for daily mission progress.
                    if (!this.is_ai_turn) {
                        const pottedNoCue = this.in_bag_balls.filter((v: Node) => v.name !== "0").length;
                        if (pottedNoCue > 0) this.playerPottedThisMatch += pottedNoCue;
                    }
                    // 闃舵1锛氱悆闈欐鍚庢竻闆舵毚鍑荤姸鎬?
                    this.isCritHit = false;
                    this.critScoreMultiplier = 1;
                    this.critSpeedMultiplier = 1;
                    const modeFinished = this.handleModeAfterShot();
                    if (!modeFinished && this.currentMode !== "trickShot" && this.in_bag_balls.find(v => v.name === "8")) {
                        var all_target_balls = this.getTargetBalls(this.all_ball_without_white.filter(v => v.active), this.is_ai_turn ? -this.player_target_type : this.player_target_type);
                        var is_normal_finished = all_target_balls.length === 0 && !this.in_bag_balls.find(v => v.name === "0")
                        const isWin = (is_normal_finished && !this.is_ai_turn) || (!is_normal_finished && this.is_ai_turn);
                        this.is_game_over = true;
                        // 8号球入袋：先播特效再弹结算框
                        this.playBlackBallPocketEffect(() => {
                        if (isWin) {
                            const succeedModal = this.node.getChildByPath("play/succeed_modal");
                            succeedModal.active = true;
                            // 移到 play 末尾，确保渲染层在所有球体上方
                            if (succeedModal.parent) succeedModal.setSiblingIndex(succeedModal.parent.children.length - 1);
                            const winTitle = succeedModal.getChildByPath("modal/Label")?.getComponent(Label);
                            const winLabel = succeedModal.getChildByPath("modal/Label-001")?.getComponent(Label);
                            const winBtn = succeedModal.getChildByPath("modal/common_btn/Label")?.getComponent(Label);
                            this.setReadableLabel(winTitle, "本局胜利");
                            this.setReadableLabel(winLabel, TIPS_WIN[Math.floor(Math.random() * TIPS_WIN.length)]);
                            this.setReadableLabel(winBtn, "进入结算");
                            this.playEffect("success");
                        } else {
                            const failedModal = this.node.getChildByPath("play/failed_modal");
                            failedModal.active = true;
                            // 移到 play 末尾，确保渲染层在所有球体上方
                            if (failedModal.parent) failedModal.setSiblingIndex(failedModal.parent.children.length - 1);
                            const failTitle = failedModal.getChildByPath("modal/Label")?.getComponent(Label);
                            const failLabel = failedModal.getChildByPath("modal/Label-001")?.getComponent(Label);
                            const failBtn = failedModal.getChildByPath("modal/common_btn/Label")?.getComponent(Label);
                            this.setReadableLabel(failTitle, "本局结束");
                            if (failLabel) {
                                const tips = is_normal_finished ? TIPS_LOSE : TIPS_BLACK8_EARLY;
                                this.setReadableLabel(failLabel, tips[Math.floor(Math.random() * tips.length)]);
                            }
                            this.setReadableLabel(failBtn, "进入结算");
                            this.playEffect("fail");
                        }
                        }); // end playBlackBallPocketEffect
                    } else if (!modeFinished) {
                        this.checkCanChangeTurn();
                    }

                    this.is_ball_running = false;
                    this.in_bag_balls = [];
                    this.changePoleStatus();
                    this.setPolePos(new Vec3(1, 0, 0));
                    if (!modeFinished && this.is_ai_turn) {
                        this.aiHit();
                    } else {
                        resetPowerAfterShotImpl(this, 0);
                        refreshAimGuideImpl(this);
                        startShotClockImpl(this);
                    }
                    this.showGameInfo()
                }
            }, 500);
        }, 0.2)
    }

    private changePoleStatus(flag = true) {
        if (this.is_game_over) {
            flag = false;
        }
        this.aid_ball_node.active = this.aid_path_node.active = this.pole_node.active = flag;
        if (!flag) {
            // 隐藏球杆时同步清除瞄准虚线和目标球选中环
            try { clearGuideImpl(this); } catch (_e) { /* ignore */ }
        } else {
            // 节点重新激活后 tween 已停，重建球杆特效
            // AI 回合使用固定的 AI 球杆外观，与玩家区分
            const cueName = this.is_ai_turn ? "战术球杆" : loadProfile().cueName;
            this.applyCueVisualTheme(cueName);
        }
    }

    private checkCanChangeTurn() {
        checkCanChangeTurnImpl(this);
    }

    /** 每杆计时超时回调：视为缺杆自动换手 */
    private onShotClockExpired() {
        if (this.is_game_over || this.is_ball_running || this.is_hitting || this.is_ai_turn) return;
        if (this.currentMode === "ranked") {
            this.rankedTimeoutCount = Math.max(0, Number(this.rankedTimeoutCount) || 0) + 1;
            if (this.rankedTimeoutCount >= RANKED_TIMEOUT_FORFEIT_LIMIT) {
                this.is_game_over = true;
                this.showTips(`连续超时${RANKED_TIMEOUT_FORFEIT_LIMIT}次，判负！`);
                this.gotoResultScene(false);
                return;
            }
            const remain = RANKED_TIMEOUT_FORFEIT_LIMIT - this.rankedTimeoutCount;
            this.showTips(`出杆超时，自动换手（${this.rankedTimeoutCount}/${RANKED_TIMEOUT_FORFEIT_LIMIT}，再超时${remain}次判负）`);
        } else {
            this.showTips("出杆超时，自动换手！");
        }
        this.in_bag_balls = [];
        this.checkCanChangeTurn();
        this.changePoleStatus();
        this.setPolePos(new Vec3(1, 0, 0));
        if (this.is_ai_turn) {
            this.aiHit();
        } else {
            resetPowerAfterShotImpl(this, 0);
            refreshAimGuideImpl(this);
            startShotClockImpl(this);
        }
        this.showGameInfo();
    }

    private aiHit() {
        return aiHitImpl(this);
    }

    private getBlockBall(all_active_balls: Node[], target_ball: Node, base_ball_node: Node, bag_node: Node) {
        return getBlockBallImpl(all_active_balls, target_ball, base_ball_node, bag_node, this.ball_radius);
    }

    private getTargetBalls(allactive_balls_without_white: Node[], target_type: number) {
        return getTargetBallsImpl(allactive_balls_without_white, target_type);
    }

    // 鏄剧ず鎻愮ず淇℃伅
    showTips(tips: string) {
        const text = (tips || "").replace(/\s*\n+\s*/g, " ");
        const playNode = this.node.getChildByPath("play");
        const tipsNode = playNode?.getChildByPath("tips");
        if (tipsNode && playNode && playNode.active) {
            const tipsUi = tipsNode.getComponent(UITransform);
            if (tipsUi) {
                // Larger orange tip area for readability after each shot.
                tipsUi.setContentSize(920, 112);
                tipsNode.setPosition(0, -210, 0);
            }
            const labelNode = tipsNode.getChildByPath("Label");
            if (labelNode) {
                const labelUi = labelNode.getComponent(UITransform);
                if (labelUi) labelUi.setContentSize(860, 90);
            }
            const label = labelNode?.getComponent(Label);
            if (label) {
                this.setReadableLabel(label, text);
                // Keep in-game tip banner highly readable on bright orange background.
                label.fontSize = 40;
                label.lineHeight = 46;
                label.enableWrapText = false;
                label.overflow = Label.Overflow.CLAMP;
                label.horizontalAlign = Label.HorizontalAlign.CENTER;
                label.verticalAlign = Label.VerticalAlign.CENTER;
                label.outlineWidth = 4;
                tipsNode.active = true;
                this.scheduleOnce(() => {
                    tipsNode.active = false;
                }, 2.5);
                return;
            }
        }

        // Fallback tip for Home/Result/ModeSelect scenes where play/tips does not exist.
        const toastParent = this.node.getChildByPath("index") || this.node;
        let toast = toastParent.getChildByName("runtime_global_toast");
        if (!toast) {
            toast = new Node("runtime_global_toast");
            toast.setParent(toastParent);
            toast.addComponent(UITransform).setContentSize(860, 84);
            const g = toast.addComponent(Graphics);
            g.fillColor = new Color(10, 24, 50, 220);
            g.roundRect(-430, -42, 860, 84, 16);
            g.fill();
            g.strokeColor = new Color(90, 156, 240, 170);
            g.lineWidth = 2;
            g.roundRect(-430, -42, 860, 84, 16);
            g.stroke();
            const labelNode = new Node("Label");
            labelNode.setParent(toast);
            labelNode.addComponent(UITransform).setContentSize(800, 66);
            const label = labelNode.addComponent(Label);
            label.fontSize = 30;
            label.lineHeight = 36;
            label.color = new Color(220, 238, 255, 255);
            label.outlineColor = new Color(0, 0, 0, 220);
            label.outlineWidth = 2;
            label.horizontalAlign = Label.HorizontalAlign.CENTER;
            label.verticalAlign = Label.VerticalAlign.CENTER;
        }
        toast.setPosition(0, 280, 120);
        const toastLabel = toast.getChildByName("Label")?.getComponent(Label);
        if (toastLabel) this.setReadableLabel(toastLabel, text);
        const op = toast.getComponent(UIOpacity) || toast.addComponent(UIOpacity);
        toast.active = true;
        Tween.stopAllByTarget(op);
        op.opacity = 0;
        tween(op).to(0.12, { opacity: 255 }).start();
        const token = ++this.runtimeTipsToastToken;
        this.scheduleOnce(() => {
            if (token !== this.runtimeTipsToastToken || !toast || !toast.isValid) return;
            tween(op).to(0.2, { opacity: 0 }).call(() => {
                if (toast && toast.isValid) toast.active = false;
            }).start();
        }, 1.8);
    }

    private applyModePreset() {
        applyModePresetImpl(this);
    }

    private setBallPosition(name: string, x: number, y: number) {
        setBallPositionImpl(this, name, x, y);
    }

    private startModeTimer() {
        startModeTimerImpl(this);
    }

    private stopModeTimer() {
        stopModeTimerImpl(this);
    }

    private handleModeAfterShot(): boolean {
        return handleModeAfterShotImpl(this);
    }

    private endModeBattle(win: boolean, reward: number) {
        endModeBattleImpl(this, win, reward);
    }

    private updateModeHud() {
        updateModeHudImpl(this);
    }

    // 鏄剧ず娓告垙淇℃伅
    showGameInfo() {
        const aiTurnLabel = this.node.getChildByPath("play/ai/Label");
        const playerTurnLabel = this.node.getChildByPath("play/player/Label");
        const runtimePlayerTurnMark = this.runtimePlayerTurnMark;
        const runtimeAiTurnMark = this.runtimeAiTurnMark;
        if (runtimePlayerTurnMark) {
            if (aiTurnLabel) aiTurnLabel.active = false;
            if (playerTurnLabel) playerTurnLabel.active = false;
            runtimePlayerTurnMark.active = !this.is_ai_turn;
            if (runtimeAiTurnMark) runtimeAiTurnMark.active = this.is_ai_turn;
        } else {
            if (aiTurnLabel) aiTurnLabel.active = this.is_ai_turn;
            if (playerTurnLabel) playerTurnLabel.active = !this.is_ai_turn;
        }
        const runtimePlayerSlots: Node[] = this.runtimePlayerTargetSlots || [];
        const runtimeAiSlots: Node[] = this.runtimeAiTargetSlots || [];
        const useRuntimeTray = runtimePlayerSlots.length > 0 && runtimeAiSlots.length > 0;
        const useRuntimeTrayPlayerOnly = runtimePlayerSlots.length > 0 && runtimeAiSlots.length === 0;
        const playerTargetsNode = this.node.getChildByPath("play/player/targets");
        const aiTargetsNode = this.node.getChildByPath("play/ai/targets");

        if (this.player_target_type === 0) {
            if (playerTargetsNode) playerTargetsNode.active = false;
            if (aiTargetsNode) aiTargetsNode.active = false;
            if (useRuntimeTray) {
                runtimePlayerSlots.forEach((v) => v.active = false);
                runtimeAiSlots.forEach((v) => v.active = false);
            } else if (useRuntimeTrayPlayerOnly) {
                // 单人模式（限时冲刺/技巧挑战）：在进球槽中展示本局所有已入袋彩球
                const allPotted = this.all_ball_without_white.filter((v) => !v.active);
                runtimePlayerSlots.forEach((slot, k) => {
                    slot.active = false;
                    const src = allPotted[k];
                    if (!src) return;
                    const sf = src.getChildByPath("base_ball")?.getComponent(Sprite)?.spriteFrame;
                    if (!sf) return;
                    const sp = slot.getComponent(Sprite);
                    if (sp) { sp.spriteFrame = sf; slot.active = true; }
                });
            }
        } else {
            if (playerTargetsNode) playerTargetsNode.active = !useRuntimeTray;
            if (aiTargetsNode) aiTargetsNode.active = !useRuntimeTray;

            // Show potted balls in tray: inactive means already pocketed.
            const aiPottedBalls = this.all_ball_without_white.filter((v) => {
                return Math.sign(parseInt(v.name) - 8) === -this.player_target_type && !v.active;
            });
            const playerPottedBalls = this.all_ball_without_white.filter((v) => {
                return Math.sign(parseInt(v.name) - 8) === this.player_target_type && !v.active;
            });

            if (useRuntimeTray) {
                runtimeAiSlots.forEach((slot, k) => {
                    slot.active = false;
                    const src = aiPottedBalls[k];
                    if (!src) return;
                    const sf = src.getChildByPath("base_ball").getComponent(Sprite).spriteFrame;
                    slot.getComponent(Sprite).spriteFrame = sf;
                    slot.active = true;
                });
                runtimePlayerSlots.forEach((slot, k) => {
                    slot.active = false;
                    const src = playerPottedBalls[k];
                    if (!src) return;
                    const sf = src.getChildByPath("base_ball").getComponent(Sprite).spriteFrame;
                    slot.getComponent(Sprite).spriteFrame = sf;
                    slot.active = true;
                });
            } else {
                // Legacy fallback.
                const aiBalls = aiTargetsNode?.children || [];
                aiBalls.forEach(v => v.active = false);
                aiPottedBalls.forEach((v, k) => {
                    if (!aiBalls[k]) return;
                    aiBalls[k].active = true;
                    aiBalls[k].getComponent(Sprite).spriteFrame = v.getChildByPath("base_ball").getComponent(Sprite).spriteFrame;
                });

                const playerBalls = playerTargetsNode?.children || [];
                playerBalls.forEach(v => v.active = false);
                playerPottedBalls.forEach((v, k) => {
                    if (!playerBalls[k]) return;
                    playerBalls[k].active = true;
                    playerBalls[k].getComponent(Sprite).spriteFrame = v.getChildByPath("base_ball").getComponent(Sprite).spriteFrame;
                });
            }
        }
        this.updateModeHud();

    }

    private setupGameplayScene() {
        setupGameplaySceneImpl(this);
    }

    private setupHomeScene() {
        setupHomeSceneImpl(this);
    }

    private setupModeSelectScene() {
        setupModeSelectSceneImpl(this);
    }

    private setupResultScene() {
        setupResultSceneImpl(this);
    }

    private setupShopScene() {
        setupShopSceneImpl(this);
    }

    private gotoResultScene(win: boolean) {
        if (this.currentMode === "obstacle") {
            // 基础奖励 + 弹射得分转化金币（每10分=15金币）
            const baseReward = win ? 220 : 60;
            const scoreBonus = Math.floor((this.modeScore || 0) / 10) * 15;
            const layoutHint = this.obstacleLayoutName ? `障碍台·${this.obstacleLayoutName}` : "障碍台";
            this.gotoResultSceneWithReward(win, baseReward + scoreBonus, layoutHint);
            return;
        }
        if (this.currentMode === "ranked") {
            // 奖励根据当局段位配置（入场费已在模式选择时扣除）
            const rs = loadProfile().rankedScore || 1000;
            const tierDef = getRankedTierDefImpl(rs);
            this.gotoResultSceneWithReward(win, win ? tierDef.winReward : tierDef.loseReward, `排位赛·${tierDef.name}`);
            return;
        }
        // 经典8球奖励按难度档位，其他模式不走此路
        const rewardData = getDifficultyRewardImpl(win);
        this.gotoResultSceneWithReward(win, rewardData.coin, rewardData.label);
    }

    private calcStreakBonusCoin(baseReward: number) {
        const streak = Math.max(0, this.best_streak || 0);
        if (streak < 2) return { streak, bonus: 0 };
        const ratio = streak >= 6 ? 0.45 : streak >= 4 ? 0.28 : 0.15;
        const bonus = Math.max(10, Math.floor(baseReward * ratio));
        return { streak, bonus };
    }

    private gotoResultSceneWithReward(win: boolean, reward: number, difficultyLabel = "") {
        // 检查上局短目标是否达成
        let goalAchievedBonus = 0;
        let previousGoalKind: "pots" | "combo" = "pots";
        try {
            const pgRaw = sys.localStorage.getItem("pending_goal_v1");
            if (pgRaw) {
                const pg = JSON.parse(pgRaw);
                if (pg) {
                    const goalKind = pg.kind === "combo" ? "combo" : "pots";
                    const targetValue = Number.isFinite(Number(pg.targetValue ?? pg.targetPots))
                        ? Math.max(1, Math.floor(Number(pg.targetValue ?? pg.targetPots)))
                        : 1;
                    const achieved = goalKind === "combo"
                        ? (this.best_streak || 0) >= targetValue
                        : (this.playerPottedThisMatch || 0) >= targetValue;
                    previousGoalKind = goalKind;
                    if (achieved) {
                        goalAchievedBonus = Math.max(0, Math.floor(Number(pg.bonusCoin) || 0));
                    }
                }
                if (goalAchievedBonus > 0) {
                    reward += goalAchievedBonus;
                }
                sys.localStorage.removeItem("pending_goal_v1");
            }
        } catch (_) {}

        // 埋点：对局结束
        const durationSec = this.matchStartTime
            ? Math.round((Date.now() - this.matchStartTime) / 1000) : 0;
        trackMatchEnd(this.currentMode, win, durationSec, this.modeScore || 0);

        // 失败差距计算（"差 N 球/分 就赢了"）
        let closenessHint: string | undefined;
        if (!win) {
            if (this.currentMode === "timeRush") {
                const goal = 10 + (this.timeRushRound || 0) * 3;
                const gap = Math.max(1, goal - (this.modeScore || 0));
                closenessHint = `差 ${gap} 分就达到本轮目标了`;
            } else if (this.currentMode === "classic8" || this.currentMode === "ranked" || this.currentMode === "obstacle") {
                const pt = this.player_target_type || 0;
                if (pt !== 0) {
                    const remaining = (this.all_ball_without_white as Node[]).filter(
                        v => v.active && v.name !== "8" && Math.sign(parseInt(v.name) - 8) === pt
                    ).length;
                    closenessHint = remaining > 0
                        ? `你还差 ${remaining} 球就能打黑8了`
                        : "黑8只差临门一脚！";
                }
            }
        }

        this.stopModeTimer();
        // 翻倍押注结算：胜利加倍回收，失败扣除押注额
        const bet = this.matchBetAmount || 0;
        this.matchBetAmount = 0;
        if (bet > 0) {
            if (win) {
                reward += bet; // 赢了：押注额已预扣，把押注额加回奖励池（净赚押注额）
            }
            // 输了：押注额已在开局确认时预扣（bet_lock），无需再次扣除
        }
        const insured = this.matchStreakInsured;
        this.matchStreakInsured = false;
        const profile = loadProfile();
        const streakRet = this.calcStreakBonusCoin(reward);
        const finalReward = reward + streakRet.bonus;
        const settle = settleMatchReward(win, profile.selectedMode || "classic8", finalReward, this.playerPottedThisMatch || 0, insured);
        const milestoneBonus = settle.milestoneBonusCoin || 0;
        // 排位赛：更新排位积分（积分变化根据段位配置动态计算）
        let rankedScoreDelta: number | undefined;
        let rankedScoreAfter: number | undefined;
        if ((profile.selectedMode || "classic8") === "ranked") {
            const scoreBefore = profile.rankedScore || 1000;
            const tierBefore = getRankedTierDefImpl(scoreBefore);
            rankedScoreAfter = updateRankedScoreImpl(win);
            rankedScoreDelta = rankedScoreAfter - scoreBefore;
            const tierAfter = getRankedTierDefImpl(rankedScoreAfter);
            // 升段/降段提示
            if (tierAfter.id !== tierBefore.id) {
                const isPromotion = rankedScoreAfter > scoreBefore;
                const tierChangeMsg = isPromotion
                    ? `恭喜晋升 ${tierAfter.name} 段！奖励提升，AI更强！`
                    : `降至 ${tierAfter.name} 段`;
                this.scheduleOnce(() => { this.showTips(tierChangeMsg); }, 0.5);
            }
        }
        // 成就检测（在 settleMatchReward 更新数据后执行）
        const achRet = checkAchievementsImpl();
        // 下一局动态短目标（基于本局进球数动态生成）
        const lastPots = this.playerPottedThisMatch || 0;
        const bestStreak = this.best_streak || 0;
        const nextPotTarget = Math.max(1, Math.min(lastPots <= 0 ? 1 : lastPots + 1, 7));
        const nextComboTarget = Math.max(2, Math.min(bestStreak >= 2 ? bestStreak + 1 : 2, 5));
        const useComboGoal = previousGoalKind !== "combo" && (lastPots >= 4 || bestStreak >= 2);
        const nextGoal = useComboGoal
            ? {
                kind: "combo" as const,
                targetValue: nextComboTarget,
                bonusCoin: nextComboTarget * 8 + 12,
                label: `连进 ${nextComboTarget} 球`,
            }
            : {
                kind: "pots" as const,
                targetValue: nextPotTarget,
                bonusCoin: nextPotTarget * 4 + 10,
                label: `进 ${nextPotTarget} 球`,
            };
        try { sys.localStorage.setItem("pending_goal_v1", JSON.stringify(nextGoal)); } catch (_) {}
        saveResult({
            win,
            mode: profile.selectedMode || "classic8",
            rewardCoin: finalReward + milestoneBonus,
            elapsedSec: 0,
            xpGain: settle.xpGain,
            level: settle.level,
            levelUp: settle.levelUp,
            bestStreak: streakRet.streak,
            streakBonusCoin: streakRet.bonus,
            winStreak: settle.winStreak || 0,
            bestWinStreak: settle.bestWinStreak || 0,
            nextMatchPowerBonusPct: settle.nextMatchPowerBonusPct || 0,
            streakMilestoneBonusCoin: milestoneBonus,
            difficultyLabel,
            newAchievements: achRet.newlyUnlocked.map(a => ({ id: a.id, title: a.title, rewardCoin: a.rewardCoin })),
            modeScore: this.modeScore || 0,
            betCoin: bet > 0 ? bet : undefined,
            betWin: bet > 0 ? win : undefined,
            streakInsured: insured || undefined,
            rankedScoreDelta,
            rankedScore: rankedScoreAfter,
            closenessHint,
            nextGoal,
            goalAchievedBonus: goalAchievedBonus > 0 ? goalAchievedBonus : undefined,
        });
        // 限时冲刺：更新历史最高分
        if ((profile.selectedMode || "classic8") === "timeRush") {
            const rushScore = this.modeScore || 0;
            updateTimeRushBestScoreImpl(rushScore);
        }
        // 更新今日单局最高连续进球（所有模式通用）
        updateDailyBestStreakImpl(this.best_streak || 0);
        // 上传最新榜单数据到云函数（全服排行）
        const latestProfile = loadProfile();
        uploadAllRankScoresImpl({
            wealth: latestProfile.coin || 0,
            ranked: latestProfile.rankedScore || 1000,
        });
        this.loadSceneSafe("Scene_Result");
    }

    private loadSceneSafe(sceneName: string) {
        setTimeout(() => {
            director.loadScene(sceneName);
        }, 0);
    }

    private ensureRuntimeLabel(name: string, parent: Node, x: number, y: number): Label {
        let node = parent.getChildByName(name);
        if (!node) {
            node = new Node(name);
            node.setParent(parent);
            node.addComponent(UITransform).setContentSize(520, 60);
            node.addComponent(Label);
        }
        node.setPosition(x, y);
        const label = node.getComponent(Label)!;
        label.fontSize = 30;
        label.lineHeight = 34;
        label.string = label.string || "";
        label.color = new Color(255, 255, 255, 255);
        label.useSystemFont = true;
        label.fontFamily = "";   // 空字符串 = 系统默认字体，避免微信小游戏中文乱码
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;

        label.outlineColor = new Color(0, 0, 0, 210);
        label.outlineWidth = 2;
        label.shadowColor = new Color(0, 0, 0, 90);
        label.shadowOffset = new Vec2(0, -1);
        label.shadowBlur = 0;
        return label;
    }

    private setReadableLabel(label: Label | null | undefined, text: string) {
        if (!label) return;
        label.string = text || "";
        // 不强制覆盖字体：编辑器节点已有中文字体；微信小游戏中指定 "Microsoft YaHei" 会导致中文乱码
        label.useSystemFont = true;
        label.fontFamily = "";  // 空字符串 = 使用系统默认字体（微信/iOS/Android 均支持中文）
        label.lineHeight = Math.max(label.fontSize + 6, label.lineHeight || 0);
        label.outlineWidth = 2;
        label.shadowOffset = new Vec2(0, -1);
        label.shadowBlur = 0;
        // 单行文本：禁止换行，用 SHRINK 自动缩字适配宽度（解决"本局胜利"在窄容器中换行问题）
        // 多行文本（含\n）：允许换行，用 RESIZE_HEIGHT 撑高容器而非裁剪
        const isMultiline = (text || "").indexOf("\n") >= 0;
        if (isMultiline) {
            label.enableWrapText = true;
            label.overflow = Label.Overflow.RESIZE_HEIGHT;
        } else {
            label.enableWrapText = false;
            label.overflow = Label.Overflow.SHRINK;
        }
    }

    // ---------- 震动反馈 ----------
    vibrateDevice(level: 'short' | 'long' = 'short') {
        try {
            const wxAny = (globalThis as any).wx;
            if (!wxAny) return;
            if (level === 'long' && typeof wxAny.vibrateLong === 'function') {
                wxAny.vibrateLong({ success: () => {}, fail: () => {} });
            } else if (typeof wxAny.vibrateShort === 'function') {
                wxAny.vibrateShort({ type: 'medium', success: () => {}, fail: () => {} });
            }
        } catch { /* 非微信环境静默忽略 */ }
    }

    // ---------- 开球3-2-1倒计时 ----------
    showBreakCountdown(onDone: () => void) {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) { onDone(); return; }

        // 倒计时期间禁止出杆
        this.is_counting_down = true;
        this.changePoleStatus(false);

        const nums = ["3", "2", "1", "开球！"];
        let idx = 0;

        const showNext = () => {
            if (idx >= nums.length) {
                this.is_counting_down = false;
                this.changePoleStatus(true);
                onDone();
                return;
            }
            const text = nums[idx++];
            const cdNode = new Node("countdown_num");
            cdNode.setParent(playNode);
            cdNode.setPosition(0, 0, 100);
            cdNode.addComponent(UITransform).setContentSize(320, 320);

            const bgG = cdNode.addComponent(Graphics);
            const isFinal = text === "开球！";
            bgG.fillColor = isFinal ? new Color(24, 80, 36, 210) : new Color(10, 18, 38, 210);
            bgG.circle(0, 0, isFinal ? 100 : 90);
            bgG.fill();
            bgG.strokeColor = isFinal ? new Color(120, 255, 160, 220) : new Color(255, 220, 100, 200);
            bgG.lineWidth = 4;
            bgG.circle(0, 0, isFinal ? 100 : 90);
            bgG.stroke();

            const textNode = new Node("t");
            textNode.setParent(cdNode);
            textNode.addComponent(UITransform).setContentSize(280, 140);
            const lbl = textNode.addComponent(Label);
            lbl.string = text;
            lbl.fontSize = isFinal ? 52 : 88;
            lbl.lineHeight = isFinal ? 58 : 96;
            lbl.color = isFinal ? new Color(170, 255, 200, 255) : new Color(255, 240, 150, 255);
            lbl.outlineColor = new Color(0, 0, 0, 220);
            lbl.outlineWidth = 3;
            lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            lbl.verticalAlign = Label.VerticalAlign.CENTER;
            lbl.useSystemFont = true;
            lbl.fontFamily = "";

            cdNode.setScale(0.4, 0.4, 1);
            const op = cdNode.addComponent(UIOpacity);
            op.opacity = 255;

            tween(cdNode)
                .to(0.18, { scale: new Vec3(1.1, 1.1, 1) })
                .to(0.1, { scale: new Vec3(0.96, 0.96, 1) })
                .delay(isFinal ? 0.35 : 0.52)
                .call(() => {
                    tween(op).to(0.22, { opacity: 0 }).call(() => cdNode.destroy()).start();
                    showNext();
                })
                .start();

            if (!isFinal) this.vibrateDevice('short');
        };

        showNext();
    }

    // ---------- 翻倍押注 + 连胜保险 对话框 ----------
    private showBetDialog(onDone: () => void) {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) { onDone(); return; }

        const balance = getCoinBalanceImpl();
        const streak  = getWinStreakImpl();
        const showInsurance = streak >= 3 && balance >= 80;
        const CARD_H = showInsurance ? 390 : 280;

        // 全屏遮罩
        const overlay = new Node("bet_dialog_overlay");
        overlay.setParent(playNode);
        overlay.setPosition(0, 0, 95);
        overlay.addComponent(UITransform).setContentSize(750, 1400);
        const overlayG = overlay.addComponent(Graphics);
        overlayG.fillColor = new Color(0, 0, 0, 160);
        overlayG.rect(-375, -700, 750, 1400);
        overlayG.fill();

        // 卡片
        const card = new Node("bet_dialog_card");
        card.setParent(overlay);
        card.setPosition(0, showInsurance ? 50 : 30, 0);
        card.addComponent(UITransform).setContentSize(560, CARD_H);
        const cardG = card.addComponent(Graphics);
        cardG.fillColor = new Color(12, 22, 44, 245);
        cardG.roundRect(-280, -CARD_H / 2, 560, CARD_H, 18);
        cardG.fill();
        cardG.strokeColor = new Color(200, 160, 60, 200);
        cardG.lineWidth = 2;
        cardG.roundRect(-280, -CARD_H / 2, 560, CARD_H, 18);
        cardG.stroke();

        const topY = CARD_H / 2 - 36;

        // ── 翻倍押注 标题 ──────────────────────────────────────────────
        const mkLbl = (name: string, parent: Node, text: string, y: number, size: number, col: Color, w = 500) => {
            const n = new Node(name); n.setParent(parent); n.setPosition(0, y, 0);
            n.addComponent(UITransform).setContentSize(w, size + 8);
            const lb = n.addComponent(Label);
            lb.string = text; lb.fontSize = size; lb.color = col;
            lb.horizontalAlign = Label.HorizontalAlign.CENTER;
            lb.verticalAlign   = Label.VerticalAlign.CENTER;
            return lb;
        };

        mkLbl("bet_title", card, "翻倍押注", topY, 26, new Color(255, 210, 80, 255));
        mkLbl("bet_sub", card, `赢局可额外获得押注额，输局扣除  （余额 ${balance}）`, topY - 38, 16, new Color(190, 190, 190, 200));

        // ── 押注选项 ──────────────────────────────────────────────────
        let selectedBet = 0;
        const BET_OPTIONS = [0, 50, 100, 200] as const;
        const BET_LABELS  = ["不押注", "押50", "押100", "押200"];
        const btnW = 116, btnH = 48, gap = 12;
        const totalW = btnW * 4 + gap * 3;
        const startX = -totalW / 2 + btnW / 2;
        const betRowY = topY - 92;

        const betBtnNodes: Node[] = [];
        const redrawBetBtns = () => {
            betBtnNodes.forEach((bn, i) => {
                const amount = BET_OPTIONS[i];
                const sufficient = amount === 0 || balance >= amount;
                const active = amount === selectedBet;
                const g = bn.getComponent(Graphics)!;
                g.clear();
                if (!sufficient) {
                    g.fillColor = new Color(30, 30, 40, 180); g.strokeColor = new Color(60, 60, 60, 120);
                } else if (active) {
                    g.fillColor = amount === 0 ? new Color(20, 100, 40, 240) : new Color(120, 80, 10, 240);
                    g.strokeColor = amount === 0 ? new Color(80, 220, 100, 255) : new Color(255, 200, 40, 255);
                } else {
                    g.fillColor = amount === 0 ? new Color(20, 50, 20, 180) : new Color(50, 35, 5, 180);
                    g.strokeColor = amount === 0 ? new Color(60, 140, 70, 160) : new Color(160, 120, 30, 160);
                }
                g.lineWidth = active ? 3 : 1.5;
                g.roundRect(-btnW / 2, -btnH / 2, btnW, btnH, 10); g.fill();
                g.roundRect(-btnW / 2, -btnH / 2, btnW, btnH, 10); g.stroke();
                const lbl = bn.getChildByName("lbl")?.getComponent(Label);
                if (lbl) lbl.color = sufficient ? (amount === 0 ? new Color(160, 230, 160, 255) : new Color(255, 210, 80, 255)) : new Color(80, 80, 80, 160);
            });
        };

        BET_OPTIONS.forEach((amount, i) => {
            const sufficient = amount === 0 || balance >= amount;
            const bx = startX + i * (btnW + gap);
            const bn = new Node(`bet_opt_${amount}`);
            bn.setParent(card); bn.setPosition(bx, betRowY, 0);
            bn.addComponent(UITransform).setContentSize(btnW, btnH);
            bn.addComponent(Graphics); // filled by redrawBetBtns
            const ln = new Node("lbl"); ln.setParent(bn);
            ln.addComponent(UITransform).setContentSize(btnW - 4, btnH - 4);
            const lbl = ln.addComponent(Label);
            lbl.string = BET_LABELS[i]; lbl.fontSize = 20;
            lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            lbl.verticalAlign   = Label.VerticalAlign.CENTER;
            betBtnNodes.push(bn);
            if (sufficient) {
                bn.addComponent(Button);
                bn.on(Button.EventType.CLICK, () => {
                    selectedBet = amount; redrawBetBtns(); this.playEffect("btn_press");
                }, this);
            }
        });
        redrawBetBtns();

        // ── 连胜保险（条件显示）────────────────────────────────────────
        let insureNode: Node | null = null;
        if (showInsurance) {
            const insureY = betRowY - 80;
            // 分隔线
            const sep = new Node("insure_sep"); sep.setParent(card); sep.setPosition(0, insureY + 30, 0);
            sep.addComponent(UITransform).setContentSize(480, 2);
            const sepG = sep.addComponent(Graphics);
            sepG.fillColor = new Color(80, 80, 80, 120);
            sepG.rect(-240, -1, 480, 2); sepG.fill();

            mkLbl("insure_title", card, "连胜保险", insureY + 12, 22, new Color(100, 200, 255, 255));
            mkLbl("insure_sub", card, `当前连胜 ${streak} 场  · 投保后本局失败不扣减连胜`, insureY - 20, 15, new Color(170, 200, 220, 190));

            insureNode = new Node("insure_btn");
            insureNode.setParent(card); insureNode.setPosition(0, insureY - 54, 0);
            insureNode.addComponent(UITransform).setContentSize(300, 48);
            insureNode.addComponent(Graphics);
            const iln = new Node("lbl"); iln.setParent(insureNode);
            iln.addComponent(UITransform).setContentSize(294, 44);
            const ilbl = iln.addComponent(Label);
            ilbl.string = "花80金币投保本局";
            ilbl.fontSize = 22; ilbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            ilbl.verticalAlign = Label.VerticalAlign.CENTER;
            insureNode.addComponent(Button);

            let insured = false;
            const redrawInsureBtn = () => {
                const ig = insureNode!.getComponent(Graphics)!;
                ig.clear();
                if (insured) {
                    ig.fillColor = new Color(10, 60, 100, 220); ig.strokeColor = new Color(80, 180, 255, 220);
                } else {
                    ig.fillColor = new Color(10, 40, 70, 200); ig.strokeColor = new Color(60, 140, 200, 200);
                }
                ig.lineWidth = insured ? 3 : 1.5;
                ig.roundRect(-150, -24, 300, 48, 10); ig.fill();
                ig.roundRect(-150, -24, 300, 48, 10); ig.stroke();
                ilbl.string = insured ? "已投保 ✓ 连胜受保护" : "花80金币投保本局";
                ilbl.color  = insured ? new Color(100, 220, 255, 255) : new Color(160, 210, 240, 220);
            };
            redrawInsureBtn();

            insureNode.on(Button.EventType.CLICK, () => {
                if (insured) return;
                const res = trySpendCoinImpl(80, "streak_insure");
                if (!res.ok) return;
                insured = true;
                this.matchStreakInsured = true;
                redrawInsureBtn();
                this.playEffect("btn_press");
            }, this);
        }

        // ── 确认开始 按钮 ──────────────────────────────────────────────
        const confirmY = -CARD_H / 2 + 40;
        const confirmNode = new Node("bet_confirm");
        confirmNode.setParent(card); confirmNode.setPosition(0, confirmY, 0);
        confirmNode.addComponent(UITransform).setContentSize(220, 50);
        const confG = confirmNode.addComponent(Graphics);
        confG.fillColor = new Color(20, 60, 20, 230); confG.strokeColor = new Color(80, 200, 80, 220);
        confG.lineWidth = 2;
        confG.roundRect(-110, -25, 220, 50, 12); confG.fill();
        confG.roundRect(-110, -25, 220, 50, 12); confG.stroke();
        const cln = new Node("lbl"); cln.setParent(confirmNode);
        cln.addComponent(UITransform).setContentSize(210, 44);
        const clbl = cln.addComponent(Label);
        clbl.string = "确认开始"; clbl.fontSize = 24;
        clbl.color = new Color(160, 240, 160, 255);
        clbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        clbl.verticalAlign   = Label.VerticalAlign.CENTER;
        confirmNode.addComponent(Button);
        confirmNode.on(Button.EventType.CLICK, () => {
            if (selectedBet > 0) {
                // 预扣押注：开局即锁定金币，防止局中消费后结算余额不足
                const res = trySpendCoinImpl(selectedBet, "bet_lock");
                if (!res.ok) {
                    selectedBet = 0;
                    redrawBetBtns();
                    this.showTips("金币不足，已切换为不押注");
                    return;
                }
            }
            this.matchBetAmount = selectedBet;
            overlay.destroy();
            this.playEffect("btn_press");
            onDone();
        }, this);
    }

    // ---------- 8号球进袋慢镜头特效 ----------
    playBlackBallPocketEffect(onDone: () => void) {
        const playNode = this.node.getChildByPath("play");
        if (!playNode) { onDone(); return; }

        // 全屏暗化 + "黑8落袋！" 文字
        const overlayNode = new Node("black8_overlay");
        overlayNode.setParent(playNode);
        overlayNode.setPosition(0, 0, 90);
        overlayNode.addComponent(UITransform).setContentSize(750, 1400);
        const g = overlayNode.addComponent(Graphics);
        g.fillColor = new Color(0, 0, 0, 0);
        g.rect(-375, -700, 750, 1400);
        g.fill();
        const overlayOp = overlayNode.addComponent(UIOpacity);
        overlayOp.opacity = 0;

        const textNode = new Node("t");
        textNode.setParent(overlayNode);
        textNode.setPosition(0, 60, 0);
        textNode.setScale(0.5, 0.5, 1);
        textNode.addComponent(UITransform).setContentSize(600, 140);
        const lbl = textNode.addComponent(Label);
        lbl.string = "黑8落袋！";
        lbl.fontSize = 72;
        lbl.lineHeight = 80;
        lbl.color = new Color(255, 220, 80, 255);
        lbl.outlineColor = new Color(0, 0, 0, 240);
        lbl.outlineWidth = 4;
        lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        lbl.verticalAlign = Label.VerticalAlign.CENTER;
        lbl.useSystemFont = true;
        lbl.fontFamily = "";

        this.vibrateDevice('long');

        tween(overlayOp).to(0.15, { opacity: 200 }).start();
        tween(textNode)
            .to(0.2, { scale: new Vec3(1.15, 1.15, 1) })
            .to(0.12, { scale: new Vec3(0.98, 0.98, 1) })
            .delay(0.55)
            .call(() => {
                tween(overlayOp).to(0.25, { opacity: 0 }).call(() => {
                    overlayNode.destroy();
                    onDone();
                }).start();
            })
            .start();
    }

    private applyCueVisualTheme(cueName: string) {
        if (!this.pole_node) return;
        const theme = CUE_VISUAL_THEME_MAP[cueName] || CUE_VISUAL_THEME_MAP["标准球杆"];

        // 1. 给球杆 Sprite 上色
        const allSprites = this.pole_node.getComponentsInChildren(Sprite) || [];
        allSprites.forEach((sp) => { sp.color = theme.shaft; });

        // 2. 销毁旧 FX，重建（确保每次切换球杆干净）
        const old = this.pole_node.getChildByName("runtime_cue_fx");
        if (old) old.destroy();

        // ─────────────────────────────────────────────────────────────────
        // 坐标说明：pole_node 的 anchorPoint = (1, 0.5)
        //   x =  0   → 球杆尖端（击球端，与母球接触侧）
        //   x = -700 → 球杆尾端
        //   shaft 区域约 x = -350 ~ 0，grip 约 x = -560 ~ -350
        // ─────────────────────────────────────────────────────────────────
        const fxRoot = new Node("runtime_cue_fx");
        fxRoot.setParent(this.pole_node);
        fxRoot.setPosition(0, 0, 0);
        fxRoot.addComponent(UITransform).setContentSize(720, 60);

        // 3. 轴体高光线（沿 shaft 居中）
        const glowLine = new Node("runtime_cue_fx_line");
        glowLine.setParent(fxRoot);
        glowLine.setPosition(-175, 0, 0);  // shaft 中心
        glowLine.addComponent(UITransform).setContentSize(350, 10);
        const glowG = glowLine.addComponent(Graphics);
        glowG.fillColor = new Color(theme.glow.r, theme.glow.g, theme.glow.b, theme.glow.a);
        glowG.roundRect(-175, -5, 350, 10, 5);
        glowG.fill();
        const glowOp = glowLine.addComponent(UIOpacity);
        glowOp.opacity = 130;
        tween(glowOp).to(0.7, { opacity: 220 }).to(0.7, { opacity: 110 }).union().repeatForever().start();

        // 4. 尖端光晕圆
        const tipNode = new Node("runtime_cue_fx_tip");
        tipNode.setParent(fxRoot);
        tipNode.setPosition(0, 0, 0);  // 正好在尖端 x=0
        tipNode.addComponent(UITransform).setContentSize(24, 24);
        const tipG = tipNode.addComponent(Graphics);
        tipG.fillColor = new Color(theme.tip.r, theme.tip.g, theme.tip.b, Math.round(theme.tip.a * 0.85));
        tipG.circle(0, 0, 9);
        tipG.fill();
        const tipOp = tipNode.addComponent(UIOpacity);
        tipOp.opacity = 150;
        tween(tipOp).to(0.55, { opacity: 255 }).to(0.55, { opacity: 110 }).union().repeatForever().start();

        // 5. 球杆专属特效
        if (cueName === "标准球杆") return;  // 标准杆无附加特效

        const special = new Node("runtime_cue_fx_special");
        special.setParent(fxRoot);
        special.setPosition(0, 0, 0);
        special.addComponent(UITransform).setContentSize(720, 60);

        if (cueName === "迅捷球杆") {
            // 3 条光速斜线从 shaft 扫向尖端
            const mkSlash = (startX: number, y: number, w: number, h: number, delay: number) => {
                const s = new Node("runtime_cue_speed_slash");
                s.setParent(special);
                s.setPosition(startX, y, 0);
                s.addComponent(UITransform).setContentSize(w, h);
                const sg = s.addComponent(Graphics);
                sg.fillColor = new Color(190, 235, 255, 245);
                sg.roundRect(-w / 2, -h / 2, w, h, h / 2);
                sg.fill();
                tween(s)
                    .delay(delay)
                    .to(0.44, { position: new Vec3(12, y, 0) })
                    .set({ position: new Vec3(startX, y, 0) })
                    .union()
                    .repeatForever()
                    .start();
            };
            mkSlash(-420, -6, 44, 5, 0);
            mkSlash(-360, 5, 36, 4, 0.15);
            mkSlash(-480, 0, 30, 3, 0.30);

        } else if (cueName === "泰坦球杆") {
            // 尖端脉冲扩散圆环
            const mkRing = (x: number, r: number, lw: number, color: Color, delay: number, dur: number) => {
                const ring = new Node("runtime_cue_titan_ring");
                ring.setParent(special);
                ring.setPosition(x, 0, 0);
                ring.addComponent(UITransform).setContentSize(r * 4, r * 4);
                const rg = ring.addComponent(Graphics);
                rg.lineWidth = lw;
                rg.strokeColor = color;
                rg.circle(0, 0, r);
                rg.stroke();
                const ro = ring.addComponent(UIOpacity);
                ro.opacity = 210;
                tween(ring)
                    .delay(delay)
                    .to(dur, { scale: new Vec3(1.9, 1.9, 1) })
                    .to(0.01, { scale: new Vec3(1, 1, 1) })
                    .union()
                    .repeatForever()
                    .start();
                tween(ro)
                    .delay(delay)
                    .to(dur, { opacity: 20 })
                    .to(0.01, { opacity: 210 })
                    .union()
                    .repeatForever()
                    .start();
            };
            mkRing(0, 11, 2.5, new Color(214, 184, 255, 250), 0, 0.85);
            mkRing(0, 11, 2.5, new Color(214, 184, 255, 250), 0.45, 0.85);
            mkRing(-210, 8, 1.8, new Color(190, 158, 255, 210), 0.22, 0.90);

        } else if (cueName === "凤凰球杆") {
            // 金火粒子从尖端散出（向右前方飞散）
            const mkSpark = (x: number, y: number, color: Color) => {
                const s = new Node("runtime_cue_fire_spark");
                s.setParent(special);
                s.setPosition(x, y, 0);
                s.addComponent(UITransform).setContentSize(10, 10);
                const g = s.addComponent(Graphics);
                g.fillColor = color;
                g.circle(0, 0, 4);
                g.fill();
                return s;
            };
            const fly = (n: Node, sx: number, sy: number, ex: number, ey: number, delay: number, dur: number) => {
                const op = n.getComponent(UIOpacity) || n.addComponent(UIOpacity);
                op.opacity = 235;
                tween(n)
                    .delay(delay)
                    .to(dur, { position: new Vec3(ex, ey, 0) })
                    .set({ position: new Vec3(sx, sy, 0) })
                    .union()
                    .repeatForever()
                    .start();
                tween(op)
                    .delay(delay)
                    .to(dur, { opacity: 15 })
                    .set({ opacity: 235 })
                    .union()
                    .repeatForever()
                    .start();
            };
            // 5 颗粒子：起点在尖端附近，飞向右上/右下散开
            fly(mkSpark(-50, -2, new Color(255, 228, 148, 235)), -50, -2, 22, 14, 0.00, 0.72);
            fly(mkSpark(-70, 3, new Color(255, 168, 72, 220)), -70, 3, 18, -12, 0.14, 0.80);
            fly(mkSpark(-40, -5, new Color(255, 248, 195, 180)), -40, -5, 26, 18, 0.28, 0.65);
            fly(mkSpark(-90, 0, new Color(255, 208, 96, 215)), -90, 0, 12, 16, 0.42, 0.88);
            fly(mkSpark(-35, 4, new Color(255, 130, 44, 195)), -35, 4, 20, -10, 0.08, 0.70);

            // 轴体金色光带（覆盖在普通高光上方）
            const goldBand = new Node("runtime_cue_fire_band");
            goldBand.setParent(special);
            goldBand.setPosition(-175, 0, 0);
            goldBand.addComponent(UITransform).setContentSize(350, 8);
            const bbG = goldBand.addComponent(Graphics);
            bbG.fillColor = new Color(255, 242, 140, 200);
            bbG.roundRect(-175, -4, 350, 8, 4);
            bbG.fill();
            const bbOp = goldBand.addComponent(UIOpacity);
            bbOp.opacity = 60;
            tween(bbOp).to(0.6, { opacity: 175 }).to(0.6, { opacity: 50 }).union().repeatForever().start();
        }
    }
}

function updateTimeRushBestScoreImpl(score: number) {
    updateTimeRushBestScore(score);
}
function updateDailyBestStreakImpl(streak: number) {
    updateDailyBestStreak(streak);
}



