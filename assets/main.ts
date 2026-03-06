import { _decorator, AudioSource, Button, CircleCollider2D, Collider2D, Color, Component, Contact2DType, director, Graphics, Intersection2D, Label, macro, Node, NodeEventType, RigidBody2D, Sprite, sys, tween, Tween, UITransform, Vec2, Vec3 } from 'cc';
import { consumeNextMatchPowerBonusPct, flushPendingCoinOps, getCuePowerMultiplier, loadProfile, saveResult, settleMatchReward } from './scripts/system/GameData';
import { applyModePreset as applyModePresetImpl, endModeBattle as endModeBattleImpl, handleModeAfterShot as handleModeAfterShotImpl, setBallPosition as setBallPositionImpl, startModeTimer as startModeTimerImpl, stopModeTimer as stopModeTimerImpl, updateModeHud as updateModeHudImpl } from './scripts/gameplay/ModeRuntime';
import { bindShotInput as bindShotInputImpl, calcPower as calcPowerImpl, refreshAimGuide as refreshAimGuideImpl, resetPowerAfterShot as resetPowerAfterShotImpl } from './scripts/gameplay/ShotInputRuntime';
import { aiHit as aiHitImpl, checkCanChangeTurn as checkCanChangeTurnImpl, getBlockBall as getBlockBallImpl, getTargetBalls as getTargetBallsImpl } from './scripts/gameplay/TurnEngine';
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
    bossHp = 8;
    playerHp = 5;
    player_streak = 0;
    best_streak = 0;
    
    // 连击视觉反馈系统
    streakEffectNode: Node | null = null;
    streakLabelNode: Node | null = null;
    screenShakeTween: any = null;
    streakFxVersion = 0;

    onLoad() {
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
        const succeedTitle = this.node.getChildByPath("play/succeed_modal/modal/title")?.getComponent(Label);
        const succeedBody = this.node.getChildByPath("play/succeed_modal/modal/Label")?.getComponent(Label);
        const succeedBtnLabel = this.node.getChildByPath("play/succeed_modal/modal/common_btn/Label")?.getComponent(Label);
        this.setReadableLabel(succeedTitle, "本局胜利");
        this.setReadableLabel(succeedBody, "漂亮，继续保持手感！");
        this.setReadableLabel(succeedBtnLabel, "进入结算");

        const failTitle = this.node.getChildByPath("play/failed_modal/modal/title")?.getComponent(Label);
        const failBody = this.node.getChildByPath("play/failed_modal/modal/Label")?.getComponent(Label);
        const failBtnLabel = this.node.getChildByPath("play/failed_modal/modal/common_btn/Label")?.getComponent(Label);
        this.setReadableLabel(failTitle, "本局结束");
        this.setReadableLabel(failBody, "差一点，再来一局。 ");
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
        const nextMatchPowerBonusPct = consumeNextMatchPowerBonusPct();
        this.power = Math.round(760 * getCuePowerMultiplier(profile.cueName) * (1 + nextMatchPowerBonusPct / 100));
        if (nextMatchPowerBonusPct > 0) {
            this.scheduleOnce(() => {
                this.showTips(`连胜激励生效：本局首杆力度 +${nextMatchPowerBonusPct}%`);
            }, 0.2);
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

        // 閬嶅巻鎵€鏈夋鐞?
        this.all_ball_nodes.forEach((ball_node: Node) => {
            // 鐩戝惉纰版挒浜嬩欢
            ball_node.getChildByPath("base_ball").getComponent(CircleCollider2D).on(Contact2DType.BEGIN_CONTACT, (self_collider: Collider2D, other_collider: Collider2D) => {
                var collider_node = self_collider.node;
                // 鍙洃鍚笌鐞冭鐨勭鎾?
                if (other_collider.node.name === "bags") {
                    collider_node.getComponent(RigidBody2D).linearVelocity = new Vec2(0, 0);
                    collider_node.parent.active = false;
                    this.in_bag_balls.push(collider_node.parent);
                }
            })
        })

        this.all_ball_nodes.forEach((ball_node: Node) => {
            ball_node.getChildByPath("base_ball").getComponent(CircleCollider2D).on(Contact2DType.END_CONTACT, (self_collider: Collider2D, other_collider: Collider2D) => {
                var collider_node = self_collider.node;
                // 鍙洃鍚笌鐞冭鐨勭鎾?
                if (other_collider.node.name === "base_ball") {
                    this.playEffect("ball_collide")
                }
            });
        })


        this.showGameInfo()
        // 娣诲姞鐧界悆鑷敱鐞冭Е鎽镐簨浠?
        this.free_ball_node.on(NodeEventType.TOUCH_MOVE, (e) => {
            if (!this.is_putting_free_ball) {
                return false;
            }
            const now_pos = this.getSafeTouchPos(e);
            if (!now_pos) return false;
            var is_in_table = this.isInTable(now_pos);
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
            var is_in_table = this.isInTable(now_pos);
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
                return;
            }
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
        this.hideStreakEffect();

        const playNode = this.node.getChildByPath("play");
        if (!playNode) return;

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
    // 播放音效
    playEffect(name) {
        if (this.is_playing_audio && this.is_playing_audio === name) {
            return false;
        }
        // 閬垮厤鍚屾椂鏈夊涓煶棰戜竴璧峰搷锛屽櫔闊冲お澶?
        this.is_playing_audio = name;
        var effect_audio_source = this.node.getChildByPath("audios/" + name).getComponent(AudioSource);
        effect_audio_source.playOneShot(effect_audio_source.clip)
        this.scheduleOnce(() => {
            this.is_playing_audio = "";
        }, 0.1)

    }

    private calcPower(e: any) {
        calcPowerImpl(this, e);
    }

    private isInTable(now_pos: any) {
        var aabb = this.node.getChildByPath("play/table").getComponent(UITransform).getComputeAABB();
        var is_in_table = now_pos.x > (aabb.center.x - aabb.halfExtents.x) && now_pos.x < (aabb.center.x + aabb.halfExtents.x) && now_pos.y > (aabb.center.y - aabb.halfExtents.y) && now_pos.y < (aabb.center.y + aabb.halfExtents.y);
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
    }

    private poleHit() {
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
        this.is_ball_running = true;
        const shotPercent = Math.max(0, Math.min(1, this.shot_power_percent));
        const normalized = shotPercent <= 0.02 ? 0 : (shotPercent - 0.02) / 0.98;
        const powerCurve = Math.pow(Math.max(0, normalized), 1.9);
        const baseSpeed = this.power * powerCurve * this.critSpeedMultiplier;
        this.white_ball_node.getComponent(RigidBody2D).linearVelocity = this.white_ball_node.getWorldPosition().subtract(this.pole_node.getWorldPosition()).normalize().multiplyScalar(baseSpeed).toVec2();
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
                if (!this.all_ball_nodes) {
                    clearInterval(this.check_rolling_timer);
                    return false;
                }
                var roll_balls = this.all_ball_nodes.filter(v => v.active).filter((ball_node: Node) => {
                    return !ball_node.getChildByPath("base_ball").getComponent(RigidBody2D).linearVelocity.equals(new Vec2(0, 0))
                });
                this.all_ball_nodes.forEach((ball_node: Node) => {
                    var body = ball_node.getChildByPath("base_ball").getComponent(RigidBody2D);
                    if (body.linearVelocity.length() < 1) {
                        body.linearVelocity = new Vec2(0, 0)
                    }
                })
                if (roll_balls.length === 0) {
                    clearInterval(this.check_rolling_timer);
                    // 闃舵1锛氱悆闈欐鍚庢竻闆舵毚鍑荤姸鎬?
                    this.isCritHit = false;
                    this.critScoreMultiplier = 1;
                    this.critSpeedMultiplier = 1;
                    const modeFinished = this.handleModeAfterShot();
                    if (!modeFinished && this.in_bag_balls.find(v => v.name === "8")) {
                        var all_target_balls = this.getTargetBalls(this.all_ball_without_white.filter(v => v.active), this.is_ai_turn ? -this.player_target_type : this.player_target_type);
                        var is_normal_finished = all_target_balls.length === 0 && !this.in_bag_balls.find(v => v.name === "0")
                        if (
                            (is_normal_finished && !this.is_ai_turn)
                            || (!is_normal_finished && this.is_ai_turn)
                        ) {
                            this.node.getChildByPath("play/succeed_modal").active = true;
                            const winTitle = this.node.getChildByPath("play/succeed_modal/modal/title")?.getComponent(Label);
                            const winLabel = this.node.getChildByPath("play/succeed_modal/modal/Label")?.getComponent(Label);
                            const winBtn = this.node.getChildByPath("play/succeed_modal/modal/common_btn/Label")?.getComponent(Label);
                            this.setReadableLabel(winTitle, "本局胜利");
                            this.setReadableLabel(winLabel, TIPS_WIN[Math.floor(Math.random() * TIPS_WIN.length)]);
                            this.setReadableLabel(winBtn, "进入结算");
                            this.playEffect("success")
                            this.is_game_over = true;
                        } else {
                            this.node.getChildByPath("play/failed_modal").active = true;
                            const failTitle = this.node.getChildByPath("play/failed_modal/modal/title")?.getComponent(Label);
                            const failLabel = this.node.getChildByPath("play/failed_modal/modal/Label")?.getComponent(Label);
                            const failBtn = this.node.getChildByPath("play/failed_modal/modal/common_btn/Label")?.getComponent(Label);
                            this.setReadableLabel(failTitle, "本局结束");
                            if (failLabel) {
                                const tips = is_normal_finished ? TIPS_LOSE : TIPS_BLACK8_EARLY;
                                this.setReadableLabel(failLabel, tips[Math.floor(Math.random() * tips.length)]);
                            }
                            this.setReadableLabel(failBtn, "进入结算");
                            this.playEffect("fail")
                            this.is_game_over = true;


                        }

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
    }

    private checkCanChangeTurn() {
        checkCanChangeTurnImpl(this);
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
        const tipsNode = this.node.getChildByPath("play/tips");
        if (!tipsNode) return;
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
        if (!label) return;
        this.setReadableLabel(label, (tips || "").replace(/\s*\n+\s*/g, " "));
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
        }, 1)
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
        const runtimePlayerTurnMark = (this as any).runtimePlayerTurnMark as Node | undefined;
        const runtimeAiTurnMark = (this as any).runtimeAiTurnMark as Node | undefined;
        if (runtimePlayerTurnMark && runtimeAiTurnMark) {
            if (aiTurnLabel) aiTurnLabel.active = false;
            if (playerTurnLabel) playerTurnLabel.active = false;
            runtimeAiTurnMark.active = this.is_ai_turn;
            runtimePlayerTurnMark.active = !this.is_ai_turn;
        } else {
            if (aiTurnLabel) aiTurnLabel.active = this.is_ai_turn;
            if (playerTurnLabel) playerTurnLabel.active = !this.is_ai_turn;
        }
        const runtimePlayerSlots: Node[] = (this as any).runtimePlayerTargetSlots || [];
        const runtimeAiSlots: Node[] = (this as any).runtimeAiTargetSlots || [];
        const useRuntimeTray = runtimePlayerSlots.length > 0 && runtimeAiSlots.length > 0;
        const playerTargetsNode = this.node.getChildByPath("play/player/targets");
        const aiTargetsNode = this.node.getChildByPath("play/ai/targets");

        if (this.player_target_type === 0) {
            if (playerTargetsNode) playerTargetsNode.active = false;
            if (aiTargetsNode) aiTargetsNode.active = false;
            if (useRuntimeTray) {
                runtimePlayerSlots.forEach((v) => v.active = false);
                runtimeAiSlots.forEach((v) => v.active = false);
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
        this.gotoResultSceneWithReward(win, win ? 120 : 40);
    }

    private calcStreakBonusCoin(baseReward: number) {
        const streak = Math.max(0, this.best_streak || 0);
        if (streak < 2) return { streak, bonus: 0 };
        const ratio = streak >= 6 ? 0.45 : streak >= 4 ? 0.28 : 0.15;
        const bonus = Math.max(10, Math.floor(baseReward * ratio));
        return { streak, bonus };
    }

    private gotoResultSceneWithReward(win: boolean, reward: number) {
        this.stopModeTimer();
        const profile = loadProfile();
        const streakRet = this.calcStreakBonusCoin(reward);
        const finalReward = reward + streakRet.bonus;
        const settle = settleMatchReward(win, profile.selectedMode || "classic8", finalReward);
        const milestoneBonus = settle.milestoneBonusCoin || 0;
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
        label.fontFamily = "Microsoft YaHei";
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
        label.useSystemFont = true;
        label.fontFamily = "Microsoft YaHei";
        label.lineHeight = Math.max(label.fontSize + 6, label.lineHeight || 0);
        label.enableWrapText = true;
        label.overflow = Label.Overflow.CLAMP;
        label.outlineWidth = 2;
        label.shadowOffset = new Vec2(0, -1);
        label.shadowBlur = 0;
    }

}






