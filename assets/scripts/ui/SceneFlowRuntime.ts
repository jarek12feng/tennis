import { assetManager, Button, CircleCollider2D, Color, director, Graphics, Label, Mask, Node, NodeEventType, PolygonCollider2D, resources, RigidBody2D, Sprite, SpriteFrame, sys, Texture2D, Tween, tween, UIOpacity, UITransform, Vec2, Vec3, view } from "cc";
import { addCoin, buyCue, buyTableTheme, checkAndUnlockAchievements, claimDailyLoginReward, claimDailyMission, claimRankedSeasonReward, equipCue, getAchievements, getAvatarUnlockCost, getCueCatalog, getCueUnlockStatus, getCueUpgradeCost, getCueUpgradeLevel, getDailyChallengeDef, getEquippedTableTheme, getGrowthSnapshot, getModeDisplayName, getRankedScore, getRankedSeasonInfo, getRankedSeasonSettlementInfo, getRankedTier, getRankedTierDef, getSignInCalendarData, getSpinInfo, getSpinPrizes, getWinStreakTitle, equipTableTheme, loadProfile, loadResult, savePlayerIdentity, saveProfile, saveSelectedDifficulty, spinWheel, trySpendCoin, unlockAvatarStyle, upgradeCue, TABLE_THEMES } from "../system/GameData";
import {
    fetchFriendRankByKey,
    FriendRankEntry,
    RANK_CATEGORIES,
    RANK_DISPLAY,
    RANK_KEY_MAP,
    RankCategory,
    syncCurrentPlayerRankScores,
} from "../system/FriendRank";
import { getActiveActivities, getActivityDaysLeft, ActivityDef } from "../system/ActivityRuntime";
import { generateFakeOpponent } from "../gameplay/FakeOpponent";
import {
    trackCuePurchase,
    trackCueUpgrade,
    trackDailyChallengeClaim,
    trackDailySigninClaim,
    trackModeStartBlocked,
    trackModeStartClick,
    trackPanelOpen,
    trackRematchClick,
    trackSeasonRewardClaim,
    trackShareClick,
    trackShareSuccess,
} from "../system/Analytics";

declare const wx: any;

type ModeDef = {
    key: string;
    title: string;
    subtitle: string;
    badge?: string;
    color: Color;
    rewardHint: string;
};

const SHOP_SCENE_FLAG_KEY = "open_shop_scene";
const FREE_COIN_LAST_CLAIM_KEY = "home_free_coin_last_claim_at";
const FREE_COIN_COOLDOWN_MS = 3 * 60 * 60 * 1000;
const FREE_COIN_CLAIM_AMOUNT = 60;
const TUTORIAL_DONE_KEY = "tut_v1_done";
const DAILY_ALL_MISSIONS_BONUS = 50;

const MODE_DEFS: ModeDef[] = [
    {
        key: "classic8",
        title: "经典8球",
        subtitle: "AI对战 · 先清球色再入8号",
        badge: "★ 推荐",
        color: new Color(36, 160, 110, 240),
        rewardHint: "轻松练手 · 稳定金币",
    },
    {
        key: "timeRush",
        title: "限时冲刺",
        subtitle: "75秒极速进球 · 难度递增",
        badge: "热门",
        color: new Color(44, 128, 214, 240),
        rewardHint: "爽局冲分 · 节奏最快",
    },
    {
        key: "trickShot",
        title: "技巧挑战",
        subtitle: "10关连续 · 按序击打目标球",
        badge: "进阶",
        color: new Color(178, 92, 52, 240),
        rewardHint: "关卡推进 · 高额奖励",
    },
    {
        key: "obstacle",
        title: "障碍台",
        subtitle: "3种关卡布局 · 弹射连锁 · 得分换金币",
        badge: "连锁",
        color: new Color(210, 140, 30, 240),
        rewardHint: "弹射倍率 · 爽感得分",
    },
    {
        key: "ranked",
        title: "排位赛",
        subtitle: "段位越高 · 奖励越多 · 对手更强",
        badge: "主线",
        color: new Color(100, 30, 160, 245),
        rewardHint: "积分晋升 · 金币入场",
    },
];

const BG_PATH = "imgs/Background";
const GAME_LOGO_PATH = "imgs/title";
const MODE_COVER_PATH: Record<string, string> = {
    classic8: "imgs/jdbq",
    timeRush: "imgs/xstz",
    trickShot: "imgs/jqtz",
    obstacle: "imgs/zat",
    ranked: "imgs/jdbq",   // 排位赛暂用经典8球封面
};
const CUE_THEME_MAP: Record<string, { base: Color; glow: Color; accent: string }> = {
    "标准球杆": { base: new Color(173, 146, 108, 255), glow: new Color(232, 202, 146, 170), accent: "经典" },
    "迅捷球杆": { base: new Color(96,  180, 245, 255), glow: new Color(126, 220, 255, 190), accent: "迅捷" },
    "泰坦球杆": { base: new Color(153, 120, 255, 255), glow: new Color(195, 156, 255, 190), accent: "强力" },
    "黑曜球杆": { base: new Color(180, 140, 60,  255), glow: new Color(220, 185, 90,  175), accent: "暗金" },
    "冰霜球杆": { base: new Color(140, 210, 255, 255), glow: new Color(200, 238, 255, 185), accent: "冰晶" },
    "凤凰球杆": { base: new Color(255, 165, 86,  255), glow: new Color(255, 210, 132, 210), accent: "传说" },
    "极光球杆": { base: new Color(60,  218, 178, 255), glow: new Color(120, 255, 200, 185), accent: "极光" },
    "烈焰球杆": { base: new Color(220, 58,  18,  255), glow: new Color(255, 128, 28,  200), accent: "烈焰" },
    "暗夜球杆": { base: new Color(118, 18,  178, 255), glow: new Color(178, 58,  255, 195), accent: "暗夜" },
};

// 稀有度配置：边框色、卡片背景、名字颜色、标签
type RarityDef = { border: Color; borderEquipped: Color; bg: Color; bgEquipped: Color; nameColor: Color; tag: string; tagColor: Color; powerFill: number };
const CUE_RARITY_MAP: Record<string, RarityDef> = {
    "标准球杆": {
        border:         new Color(150, 158, 168, 120),
        borderEquipped: new Color(180, 200, 180, 200),
        bg:             new Color(24,  47,  74,  240),
        bgEquipped:     new Color(30,  60,  44,  250),
        nameColor:      new Color(210, 218, 226, 255),
        tag: "普通", tagColor: new Color(160, 168, 178, 255),
        powerFill: 2,
    },
    "迅捷球杆": {
        border:         new Color(70,  155, 255, 200),
        borderEquipped: new Color(110, 200, 255, 255),
        bg:             new Color(16,  38,  68,  245),
        bgEquipped:     new Color(18,  50,  88,  252),
        nameColor:      new Color(155, 218, 255, 255),
        tag: "精良", tagColor: new Color(100, 190, 255, 255),
        powerFill: 3,
    },
    "泰坦球杆": {
        border:         new Color(160, 112, 255, 215),
        borderEquipped: new Color(200, 160, 255, 255),
        bg:             new Color(26,  18,  56,  248),
        bgEquipped:     new Color(40,  26,  80,  252),
        nameColor:      new Color(198, 160, 255, 255),
        tag: "史诗", tagColor: new Color(180, 130, 255, 255),
        powerFill: 4,
    },
    "凤凰球杆": {
        border:         new Color(255, 185, 48,  235),
        borderEquipped: new Color(255, 220, 100, 255),
        bg:             new Color(46,  24,  10,  248),
        bgEquipped:     new Color(64,  34,  12,  252),
        nameColor:      new Color(255, 218, 90,  255),
        tag: "传说", tagColor: new Color(255, 200, 60,  255),
        powerFill: 5,
    },
    "黑曜球杆": {
        border:         new Color(180, 148, 48,  200),
        borderEquipped: new Color(220, 185, 80,  255),
        bg:             new Color(32,  24,  8,   244),
        bgEquipped:     new Color(48,  36,  10,  252),
        nameColor:      new Color(220, 190, 110, 255),
        tag: "罕见", tagColor: new Color(210, 175, 90,  255),
        powerFill: 4,
    },
    "冰霜球杆": {
        border:         new Color(100, 200, 255, 210),
        borderEquipped: new Color(160, 230, 255, 255),
        bg:             new Color(10,  30,  56,  246),
        bgEquipped:     new Color(16,  44,  76,  252),
        nameColor:      new Color(180, 230, 255, 255),
        tag: "史诗", tagColor: new Color(140, 215, 255, 255),
        powerFill: 4,
    },
    "极光球杆": {
        border:         new Color(60,  210, 170, 210),
        borderEquipped: new Color(100, 255, 210, 255),
        bg:             new Color(8,   38,  32,  246),
        bgEquipped:     new Color(12,  54,  44,  252),
        nameColor:      new Color(100, 240, 200, 255),
        tag: "传说", tagColor: new Color(80,  230, 185, 255),
        powerFill: 5,
    },
    "烈焰球杆": {
        border:         new Color(220, 80,  30,  220),
        borderEquipped: new Color(255, 120, 50,  255),
        bg:             new Color(44,  12,  6,   248),
        bgEquipped:     new Color(64,  18,  8,   252),
        nameColor:      new Color(255, 130, 70,  255),
        tag: "传说", tagColor: new Color(255, 100, 50,  255),
        powerFill: 5,
    },
    "暗夜球杆": {
        border:         new Color(140, 40,  210, 220),
        borderEquipped: new Color(190, 80,  255, 255),
        bg:             new Color(18,  6,   38,  250),
        bgEquipped:     new Color(28,  10,  58,  252),
        nameColor:      new Color(190, 120, 255, 255),
        tag: "神话", tagColor: new Color(175, 95,  255, 255),
        powerFill: 5,
    },
};

function getPowerBlockStr(filled: number, total = 5): string {
    return "■".repeat(Math.min(filled, total)) + "□".repeat(Math.max(0, total - filled));
}

const spriteCache = new Map<string, SpriteFrame | null>();
const SPRITE_CACHE_MAX = 200;
const spriteLoadingQueue = new Map<string, Array<(sf: SpriteFrame | null) => void>>();
const SPRITE_BUNDLE_CANDIDATES = ["art", "resources", "main"];
const PROFILE_MODAL_MASK = "runtime_profile_mask";
const PROFILE_MODAL_PANEL = "runtime_profile_panel";
const DAILY_MISSION_MODAL_MASK = "runtime_daily_mission_mask";
const DAILY_MISSION_MODAL_PANEL = "runtime_daily_mission_panel";
const PROFILE_PROMPT_KEY = "runtime_profile_prompt_once_v1";
const WX_REWARDED_AD_UNIT_KEY = "wx_rewarded_ad_unit_id";
const AVATAR_STYLES = [
    "ocean", "sunset", "mint", "violet", "amber",
    "avatar_01", "avatar_02", "avatar_03", "avatar_04", "avatar_05", "avatar_06",
    "avatar_07", "avatar_08", "avatar_09", "avatar_10", "avatar_11", "avatar_12",
    "avatar_13", "avatar_14", "avatar_15", "avatar_16", "avatar_17", "avatar_18",
    "avatar_19", "avatar_20", "avatar_21", "avatar_22", "avatar_23", "avatar_24",
];
const AVATAR_STYLE_LABEL: Record<string, string> = {
    ocean: "海蓝",
    sunset: "落日",
    mint: "薄荷",
    violet: "绀紫",
    amber: "琥珀",
    avatar_01: "头像01",
    avatar_02: "头像02",
    avatar_03: "头像03",
    avatar_04: "头像04",
    avatar_05: "头像05",
    avatar_06: "头像06",
    avatar_07: "头像07",
    avatar_08: "头像08",
    avatar_09: "头像09",
    avatar_10: "头像10",
    avatar_11: "头像11",
    avatar_12: "头像12",
    avatar_13: "头像13",
    avatar_14: "头像14",
    avatar_15: "头像15",
    avatar_16: "头像16",
    avatar_17: "头像17",
    avatar_18: "头像18",
    avatar_19: "头像19",
    avatar_20: "头像20",
    avatar_21: "头像21",
    avatar_22: "头像22",
    avatar_23: "头像23",
    avatar_24: "头像24",
};
const AVATAR_THEME: Record<string, { ring: Color; fill: Color; text: Color }> = {
    ocean: { ring: new Color(74, 170, 245, 255), fill: new Color(32, 84, 160, 255), text: new Color(255, 255, 255, 255) },
    sunset: { ring: new Color(255, 165, 96, 255), fill: new Color(190, 92, 45, 255), text: new Color(255, 245, 228, 255) },
    mint: { ring: new Color(121, 232, 188, 255), fill: new Color(40, 140, 111, 255), text: new Color(235, 255, 245, 255) },
    violet: { ring: new Color(184, 162, 255, 255), fill: new Color(92, 72, 168, 255), text: new Color(245, 240, 255, 255) },
    amber: { ring: new Color(255, 214, 114, 255), fill: new Color(174, 124, 32, 255), text: new Color(255, 249, 228, 255) },
};

function safeLoadScene(host: any, sceneName: string) {
    if (host.runtimeSceneLoading) return;
    host.runtimeSceneLoading = true;
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    // Avoid switching scene in the same touch dispatch frame on native simulator.
    setTimeout(() => {
        director.loadScene(sceneName, () => {
            if (fallbackTimer !== null) { clearTimeout(fallbackTimer); fallbackTimer = null; }
            host.runtimeSceneLoading = false;
        });
    }, 0);
    fallbackTimer = setTimeout(() => {
        host.runtimeSceneLoading = false;
    }, 3000);
}

function beginModeMatch(host: any, modeKey: string, source = "unknown") {
    const selected = (modeKey || "classic8").trim() || "classic8";
    trackModeStartClick(selected, source);
    if (host.runtimeModeStartLock) {
        trackModeStartBlocked(selected, "start_lock");
        return false;
    }
    host.runtimeModeStartLock = true;

    const releaseLock = () => {
        host.runtimeModeStartLock = false;
    };

    try {
        if (selected === "ranked") {
            const profile = loadProfile();
            const rs = profile.rankedScore || 1000;
            const tierDef = getRankedTierDef(rs);
            const spend = trySpendCoin(tierDef.entryFee, "ranked_entry");
            if (!spend.ok) {
                trackModeStartBlocked(selected, "ranked_entry_coin_not_enough");
                host.showTips(`金币不足！${tierDef.name}段排位赛需要 ${tierDef.entryFee} 金币入场（当前 ${spend.balance ?? profile.coin} 金币）`);
                releaseLock();
                return false;
            }
        }

        const latestProfile = loadProfile();
        latestProfile.selectedMode = selected;
        saveProfile(latestProfile);
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Gameplay");
        setTimeout(releaseLock, 3200);
        return true;
    } catch (err) {
        console.error("[beginModeMatch] error:", err);
        trackModeStartBlocked(selected, "exception");
        releaseLock();
        host.showTips("进入模式失败，请重试");
        return false;
    }
}

function getRewardedAdUnitId() {
    return (sys.localStorage.getItem(WX_REWARDED_AD_UNIT_KEY) || "").trim();
}

function grantRewardAfterAd(host: any, rewardCoin: number, reason: string, onGranted?: () => void) {
    addCoin(rewardCoin, reason);
    if (typeof onGranted === "function") onGranted();
    host.showTips(`已发放 +${rewardCoin} 金币`);
}

function showRewardedVideo(host: any, rewardCoin: number, reason: string, onGranted?: () => void) {
    if (typeof wx === "undefined" || typeof wx?.createRewardedVideoAd !== "function") {
        host.showTips("当前环境不支持激励广告，请在微信小游戏内体验");
        return;
    }

    const adUnitId = getRewardedAdUnitId();
    if (!adUnitId) {
        host.showTips("未配置激励广告位，请先设置 adUnitId");
        return;
    }

    let rewarded = false;
    let settled = false;
    let ad: any = null;

    const grant = () => {
        if (rewarded) return;
        rewarded = true;
        grantRewardAfterAd(host, rewardCoin, reason, onGranted);
    };

    const cleanup = () => {
        try {
            if (ad?.offClose) ad.offClose(onClose);
            if (ad?.offError) ad.offError(onError);
        } catch {
            // Ignore listener cleanup errors on old runtime.
        }
    };

    const onClose = (res: any) => {
        if (settled) return;
        settled = true;
        // On low base library, close callback may pass no payload.
        const watched = !res || res.isEnded === true;
        if (watched) {
            grant();
        } else {
            host.showTips("完整观看后才能领取奖励");
        }
        cleanup();
    };

    const onError = (_err: any) => {
        if (settled) return;
        settled = true;
        host.showTips("激励广告加载失败，请稍后重试");
        cleanup();
    };

    try {
        ad = wx.createRewardedVideoAd({ adUnitId });
        ad.onClose(onClose);
        ad.onError(onError);
        Promise.resolve(ad.show())
            .catch(() => Promise.resolve(ad.load()).then(() => ad.show()))
            .catch(onError);
    } catch (err) {
        onError(err);
    }
}

/** 递归停止节点及子节点上所有 tween（含 UIOpacity 组件上的） */
function stopTweensRecursive(node: Node) {
    Tween.stopAllByTarget(node);
    const op = node.getComponent(UIOpacity);
    if (op) Tween.stopAllByTarget(op);
    for (let i = 0; i < node.children.length; i++) {
        stopTweensRecursive(node.children[i]);
    }
}

function clearRuntimeNodes(parent: Node, prefix: string) {
    parent.children
        .filter((c) => c.name.startsWith(prefix))
        .forEach((c) => {
            stopTweensRecursive(c);
            c.destroy();
        });
}

function drawRoundRect(node: Node, w: number, h: number, radius: number, fill: Color, stroke?: Color, strokeWidth = 2) {
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    g.fillColor = fill;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.fill();
    if (stroke) {
        g.lineWidth = strokeWidth;
        g.strokeColor = stroke;
        g.roundRect(-w / 2, -h / 2, w, h, radius);
        g.stroke();
    }
}

function createPanel(parent: Node, name: string, w: number, h: number, x: number, y: number, fill: Color, radius = 14, stroke?: Color): Node {
    const n = new Node(name);
    n.setParent(parent);
    n.setPosition(x, y, 0);
    n.addComponent(UITransform).setContentSize(w, h);
    drawRoundRect(n, w, h, radius, fill, stroke);
    return n;
}

function loadSpriteByResolver(
    loadSprite: (p: string, done: (err: Error | null, sf: SpriteFrame | null) => void) => void,
    loadTexture: (p: string, done: (err: Error | null, tex: Texture2D | null) => void) => void,
    path: string,
    done: (sf: SpriteFrame | null) => void,
) {
    loadSprite(path, (err1, sf1) => {
        if (!err1 && sf1) {
            done(sf1);
            return;
        }
        loadSprite(`${path}/spriteFrame`, (err2, sf2) => {
            if (!err2 && sf2) {
                done(sf2);
                return;
            }
            loadTexture(`${path}/texture`, (err3, tex3) => {
                if (!err3 && tex3) {
                    const sf = new SpriteFrame();
                    sf.texture = tex3;
                    done(sf);
                    return;
                }
                loadTexture(path, (err4, tex4) => {
                    if (!err4 && tex4) {
                        const sf = new SpriteFrame();
                        sf.texture = tex4;
                        done(sf);
                        return;
                    }
                    done(null);
                });
            });
        });
    });
}

function loadFromBundle(path: string, bundleName: string, done: (sf: SpriteFrame | null) => void) {
    const resolve = (bundle: any) => {
        loadSpriteByResolver(
            (p, cb) => bundle.load(p, SpriteFrame, cb),
            (p, cb) => bundle.load(p, Texture2D, cb),
            path,
            done,
        );
    };

    const bundle = assetManager.getBundle(bundleName);
    if (bundle) {
        resolve(bundle);
        return;
    }
    assetManager.loadBundle(bundleName, (err, loaded) => {
        if (err || !loaded) {
            done(null);
            return;
        }
        resolve(loaded);
    });
}

function loadSpriteFrame(path: string, cb: (sf: SpriteFrame | null) => void, opts?: { silent?: boolean }) {
    const silent = !!opts?.silent;
    const cached = spriteCache.get(path);
    if (cached) {
        cb(cached);
        return;
    }

    const waiting = spriteLoadingQueue.get(path);
    if (waiting) {
        waiting.push(cb);
        return;
    }
    spriteLoadingQueue.set(path, [cb]);

    const finish = (sf: SpriteFrame | null) => {
        const queue = spriteLoadingQueue.get(path) || [];
        spriteLoadingQueue.delete(path);
        if (sf) {
            if (spriteCache.size >= SPRITE_CACHE_MAX) {
                const firstKey = spriteCache.keys().next().value;
                if (firstKey !== undefined) spriteCache.delete(firstKey);
            }
            spriteCache.set(path, sf);
        }
        for (const handler of queue) {
            handler(sf);
        }
    };

    loadSpriteByResolver(
        (p, done) => resources.load(p, SpriteFrame, done),
        (p, done) => resources.load(p, Texture2D, done),
        path,
        (sfFromResources) => {
            if (sfFromResources) {
                finish(sfFromResources);
                return;
            }

            let idx = 0;
            const tryNext = () => {
                if (idx >= SPRITE_BUNDLE_CANDIDATES.length) {
                    if (!silent) console.warn(`[SceneFlowRuntime] load sprite failed: ${path}`);
                    finish(null);
                    return;
                }
                const bundleName = SPRITE_BUNDLE_CANDIDATES[idx++];
                loadFromBundle(path, bundleName, (sf) => {
                    if (sf) {
                        finish(sf);
                        return;
                    }
                    tryNext();
                });
            };
            tryNext();
        },
    );
}

function applySprite(node: Node, path: string) {
    loadSpriteFrame(path, (sf) => {
        if (!node.isValid || !sf) return;
        let sprite = node.getComponent(Sprite);
        if (!sprite) {
            sprite = node.addComponent(Sprite);
        }
        sprite.spriteFrame = sf;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.type = Sprite.Type.SIMPLE;
    });
}

function applySpriteCover(node: Node, path: string, targetW: number, targetH: number) {
    loadSpriteFrame(path, (sf) => {
        if (!node.isValid || !sf) return;
        let sprite = node.getComponent(Sprite);
        if (!sprite) {
            sprite = node.addComponent(Sprite);
        }
        sprite.spriteFrame = sf;
        sprite.sizeMode = Sprite.SizeMode.RAW;
        sprite.type = Sprite.Type.SIMPLE;

        const rect = sf.rect;
        const srcW = rect.width || targetW;
        const srcH = rect.height || targetH;
        const ui = node.getComponent(UITransform) || node.addComponent(UITransform);
        ui.setContentSize(srcW, srcH);

        const scale = Math.max(targetW / srcW, targetH / srcH);
        node.setScale(scale, scale, 1);
    });
}

function createBackground(indexNode: Node) {
    const bg = new Node("runtime_bg");
    bg.setParent(indexNode);
    bg.setPosition(0, 0, 0);
    bg.addComponent(UITransform).setContentSize(1280, 720);
    applySprite(bg, BG_PATH);
    bg.setSiblingIndex(0);
}

function createGameLogo(parent: Node, name: string, x: number, y: number, w: number, h: number) {
    const logoWrap = new Node(name);
    logoWrap.setParent(parent);
    logoWrap.setPosition(x, y, 0);
    logoWrap.addComponent(UITransform).setContentSize(w, h);
    applySpriteCover(logoWrap, GAME_LOGO_PATH, w, h);

    // Fallback text if logo sprite is missing.
    const fallback = new Node(`${name}_fallback`);
    fallback.setParent(logoWrap);
    fallback.setPosition(0, 0, 0);
    fallback.addComponent(UITransform).setContentSize(w, h);
    const fallbackLabel = fallback.addComponent(Label);
    fallbackLabel.string = "动感桌球";
    fallbackLabel.fontSize = Math.max(28, Math.round(h * 0.45));
    fallbackLabel.lineHeight = Math.round(fallbackLabel.fontSize * 1.2);
    fallbackLabel.useSystemFont = true;
    fallbackLabel.fontFamily = "";
    fallbackLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    fallbackLabel.verticalAlign = Label.VerticalAlign.CENTER;
    fallbackLabel.color = new Color(236, 247, 255, 235);
    fallbackLabel.outlineWidth = 2;
    fallbackLabel.outlineColor = new Color(0, 0, 0, 170);
    if (fallback) {
        const op = fallback.getComponent(UIOpacity) || fallback.addComponent(UIOpacity);
        op.opacity = 0;
        // Show fallback only if sprite still missing shortly after load.
        setTimeout(() => {
            if (!logoWrap.isValid || !fallback.isValid) return;
            const hasSprite = !!logoWrap.getComponent(Sprite)?.spriteFrame;
            op.opacity = hasSprite ? 0 : 255;
        }, 120);
    }
    logoWrap.setSiblingIndex(parent.children.length - 1);
    return logoWrap;
}

function createLabel(host: any, parent: Node, name: string, text: string, x: number, y: number, fontSize = 26, width = 420): Label {
    const label = host.ensureRuntimeLabel(name, parent, x, y);
    const node = label.node;
    const ui = node.getComponent(UITransform);
    if (ui) ui.setContentSize(width, Math.max(50, Math.round(fontSize * 1.6)));
    label.string = text;
    label.fontSize = fontSize;
    label.lineHeight = Math.round(fontSize * 1.2);
    label.useSystemFont = true;
    label.fontFamily = "";   // 空字符串 = 系统默认字体，避免微信小游戏中文乱码
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    return label;
}

function normalizeNicknameInput(value: any): string {
    const raw = String(value || "").trim().replace(/\s+/g, " ");
    if (!raw) return "";
    return raw.slice(0, 12);
}

function getAvatarTheme(style: string) {
    return AVATAR_THEME[style] || AVATAR_THEME.ocean;
}

function tryApplyAvatarSprite(badge: Node, name: string, avatarStyle: string, size: number, onApplied?: () => void) {
    const path = `avatars/${avatarStyle}`;
    loadSpriteFrame(path, (sf) => {
        if (!badge.isValid || !sf) return;
        let maskNode = badge.getChildByName(`${name}_portrait_mask`);
        if (!maskNode) {
            maskNode = new Node(`${name}_portrait_mask`);
            maskNode.setParent(badge);
            maskNode.setPosition(0, 0, 0);
            maskNode.addComponent(UITransform).setContentSize(size - 10, size - 10);
            const mask = maskNode.addComponent(Mask);
            mask.type = Mask.Type.GRAPHICS_ELLIPSE;
        }

        let portrait = maskNode.getChildByName(`${name}_portrait`);
        if (!portrait) {
            portrait = new Node(`${name}_portrait`);
            portrait.setParent(maskNode);
            portrait.setPosition(0, 0, 0);
        }
        let sp = portrait.getComponent(Sprite);
        if (!sp) sp = portrait.addComponent(Sprite);
        sp.spriteFrame = sf;
        sp.sizeMode = Sprite.SizeMode.RAW;
        sp.type = Sprite.Type.SIMPLE;

        const rect = sf.rect;
        const srcW = rect.width || (size - 10);
        const srcH = rect.height || (size - 10);
        const ui = portrait.getComponent(UITransform) || portrait.addComponent(UITransform);
        ui.setContentSize(srcW, srcH);
        const scale = Math.max((size - 10) / srcW, (size - 10) / srcH);
        portrait.setScale(scale, scale, 1);

        if (typeof onApplied === "function") onApplied();
    }, { silent: true });
}

function getDisplayNickname(profile: any) {
    const nick = normalizeNicknameInput(profile?.nickname || "");
    return nick || "点击设置昵称";
}

function getAvatarInitial(profile: any) {
    const nick = normalizeNicknameInput(profile?.nickname || "");
    const fallback = "玩";
    return nick ? nick.slice(0, 1).toUpperCase() : fallback;
}

function createAvatarBadge(host: any, parent: Node, name: string, profile: any, x: number, y: number, size = 64) {
    const badge = new Node(name);
    badge.setParent(parent);
    badge.setPosition(x, y, 0);
    badge.addComponent(UITransform).setContentSize(size, size);
    const theme = getAvatarTheme(profile?.avatarStyle || "ocean");

    const g = badge.addComponent(Graphics);
    g.clear();
    g.fillColor = new Color(theme.ring.r, theme.ring.g, theme.ring.b, 255);
    g.circle(0, 0, size / 2);
    g.fill();
    g.fillColor = new Color(theme.fill.r, theme.fill.g, theme.fill.b, 255);
    g.circle(0, 0, size / 2 - 5);
    g.fill();

    const char = createLabel(host, badge, `${name}_char`, getAvatarInitial(profile), 0, 0, Math.round(size * 0.46), size);
    char.color = theme.text;
    char.outlineWidth = 1;
    tryApplyAvatarSprite(badge, name, String(profile?.avatarStyle || "ocean"), size, () => {
        if (char?.node?.isValid) char.node.active = false;
    });
    return badge;
}

function tryInputNickname(current: string, done: (value: string) => void, onUnsupported?: () => void) {
    const wxAny = (globalThis as any).wx;
    if (wxAny && typeof wxAny.showKeyboard === "function" && typeof wxAny.onKeyboardConfirm === "function") {
        const finish = (val: string) => {
            if (typeof wxAny.offKeyboardConfirm === "function") wxAny.offKeyboardConfirm(onConfirm);
            if (typeof wxAny.offKeyboardComplete === "function") wxAny.offKeyboardComplete(onComplete);
            if (typeof wxAny.hideKeyboard === "function") wxAny.hideKeyboard({});
            done(normalizeNicknameInput(val));
        };
        const onConfirm = (res: any) => finish(res?.value || "");
        const onComplete = (res: any) => finish(res?.value || "");
        wxAny.onKeyboardConfirm(onConfirm);
        if (typeof wxAny.onKeyboardComplete === "function") wxAny.onKeyboardComplete(onComplete);
        wxAny.showKeyboard({
            defaultValue: current || "",
            maxLength: 12,
            confirmType: "done",
            multiple: false,
        });
        return;
    }

    const promptFn = (globalThis as any).prompt;
    if (typeof promptFn === "function") {
        const ret = promptFn("请输入昵称（最多12字）", current || "");
        done(normalizeNicknameInput(ret));
        return;
    }
    if (onUnsupported) onUnsupported();
    done(current || "");
}

function checkNicknameCloud(name: string): Promise<boolean> {
    const wxAny = (globalThis as any).wx;
    if (!wxAny?.cloud?.callFunction) return Promise.resolve(true); // 非微信环境跳过
    return wxAny.cloud.callFunction({
        name: "leaderboard",
        data: { action: "checkNickname", nickname: name },
    }).then((res: any) => {
        if (res?.result?.reason === "check_failed") throw new Error("check_failed");
        return res?.result?.ok === true;
    });
}

/** 安全销毁节点：先停止所有 tween 再 destroy */
function safeDestroyNode(node: Node | null) {
    if (!node || !node.isValid) return;
    stopTweensRecursive(node);
    node.targetOff(node);
    node.destroy();
}

function closeProfileEditor(indexNode: Node) {
    safeDestroyNode(indexNode.getChildByName(PROFILE_MODAL_PANEL));
    safeDestroyNode(indexNode.getChildByName(PROFILE_MODAL_MASK));
}

function closeDailyMissionPanel(indexNode: Node) {
    safeDestroyNode(indexNode.getChildByName(DAILY_MISSION_MODAL_PANEL));
    safeDestroyNode(indexNode.getChildByName(DAILY_MISSION_MODAL_MASK));
}

function claimMissionWithFeedback(host: any, missionId: string) {
    const ret = claimDailyMission(missionId);
    if (!ret.ok) {
        const reason = (ret as any).reason || "";
        if (reason === "already_claimed") host.showTips("该任务奖励已领取");
        else if (reason === "not_complete") host.showTips("任务未完成，继续加油！");
        else host.showTips("领取失败，请重试");
        return false;
    }
    trackDailyChallengeClaim(missionId, ret.rewardCoin || 0);
    const shardStyleName = AVATAR_STYLE_LABEL[ret.rewardAvatarStyle || "ocean"] || "海蓝";
    const shardTxt = ret.rewardAvatarShard > 0 ? ` +${ret.rewardAvatarShard}头像碎片(${shardStyleName})` : "";
    host.showTips(`任务奖励：+${ret.rewardCoin}金币${shardTxt}`);
    return true;
}

function showDailyMissionPanel(host: any, indexNode: Node, source = "unknown") {
    trackPanelOpen("daily_mission_panel", source);
    closeDailyMissionPanel(indexNode);
    const growth = getGrowthSnapshot();

    // ── 遮罩 ──────────────────────────────────────────────────────────
    const mask = new Node(DAILY_MISSION_MODAL_MASK);
    mask.setParent(indexNode);
    mask.addComponent(UITransform).setContentSize(1280, 720);
    const mg = mask.addComponent(Graphics);
    mg.fillColor = new Color(0, 0, 0, 200);
    mg.rect(-640, -360, 1280, 720);
    mg.fill();
    mask.on(NodeEventType.TOUCH_START, () => true);

    // ── 主面板 860×560 ────────────────────────────────────────────────
    const panel = createPanel(indexNode, DAILY_MISSION_MODAL_PANEL, 860, 560, 0, 0, new Color(10, 22, 40, 255), 22, new Color(255, 255, 255, 60));

    // 顶部金色强调线（带呼吸动画）
    const topAccent = new Node("runtime_mc_top_accent");
    topAccent.setParent(panel);
    topAccent.setPosition(0, 274, 0);
    topAccent.addComponent(UITransform).setContentSize(860, 5);
    const taG = topAccent.addComponent(Graphics);
    taG.fillColor = new Color(248, 180, 52, 220);
    taG.roundRect(-430, -2.5, 860, 5, 2.5);
    taG.fill();
    const taOp = topAccent.addComponent(UIOpacity);
    taOp.opacity = 175;
    tween(taOp).to(1.4, { opacity: 255 }).to(1.4, { opacity: 150 }).union().repeatForever().start();

    // ── 标题区 ────────────────────────────────────────────────────────
    const titleLbl = createLabel(host, panel, "runtime_mc_title", "任务中心", -200, 224, 42, 380);
    titleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    titleLbl.color = new Color(248, 228, 168, 255);
    titleLbl.outlineWidth = 0;
    titleLbl.shadowOffset = new Vec2(0, 0);

    const subtitleLbl = createLabel(host, panel, "runtime_mc_subtitle", "每日任务 · 完成即可领取奖励", -200, 185, 18, 380);
    subtitleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    subtitleLbl.color = new Color(168, 198, 228, 255);
    subtitleLbl.outlineWidth = 0;
    subtitleLbl.shadowOffset = new Vec2(0, 0);

    // 右侧完成数徽章（bg + text 分开，避免 renderable 冲突）
    const totalMissions = growth.missions.length;
    const completedCount = growth.missions.filter((m) => m.claimed).length;
    const allDone = completedCount === totalMissions;

    const completeBadgeBg = new Node("runtime_mc_complete_bg");
    completeBadgeBg.setParent(panel);
    completeBadgeBg.setPosition(296, 210, 0);
    completeBadgeBg.addComponent(UITransform).setContentSize(138, 38);
    const cbG = completeBadgeBg.addComponent(Graphics);
    cbG.fillColor = allDone ? new Color(24, 84, 50, 245) : new Color(18, 52, 96, 238);
    cbG.roundRect(-69, -19, 138, 38, 10);
    cbG.fill();
    cbG.strokeColor = allDone ? new Color(72, 210, 128, 210) : new Color(72, 154, 248, 180);
    cbG.lineWidth = 1.5;
    cbG.roundRect(-69, -19, 138, 38, 10);
    cbG.stroke();

    const completeBadgeText = new Node("runtime_mc_complete_text");
    completeBadgeText.setParent(panel);
    completeBadgeText.setPosition(296, 210, 0);
    completeBadgeText.addComponent(UITransform).setContentSize(138, 38);
    const cbtLbl = completeBadgeText.addComponent(Label);
    cbtLbl.string = `${completedCount} / ${totalMissions} 已完成`;
    cbtLbl.fontSize = 17;
    cbtLbl.lineHeight = 22;
    cbtLbl.color = allDone ? new Color(98, 228, 158, 255) : new Color(138, 192, 255, 255);
    cbtLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    cbtLbl.verticalAlign = Label.VerticalAlign.CENTER;
    cbtLbl.useSystemFont = true;
    cbtLbl.fontFamily = "";

    // ── 任务行 ────────────────────────────────────────────────────────
    // 4 行，每行高 78px，间距 12px；row 0 中心 y=106，往下递减 90px
    growth.missions.forEach((m, i) => {
        const rowY = 106 - i * 90;
        const isChallenge = m.tier === "challenge";
        const tierAccentColor = isChallenge ? new Color(228, 148, 36, 255) : new Color(68, 158, 240, 255);

        // 行背景
        const row = new Node(`runtime_mc_row_${i}`);
        row.setParent(panel);
        row.setPosition(0, rowY, 0);
        row.addComponent(UITransform).setContentSize(808, 78);
        const rowG = row.addComponent(Graphics);
        rowG.fillColor = new Color(14, 36, 64, 248);
        rowG.roundRect(-404, -39, 808, 78, 14);
        rowG.fill();
        rowG.strokeColor = new Color(255, 255, 255, 28);
        rowG.lineWidth = 1;
        rowG.roundRect(-404, -39, 808, 78, 14);
        rowG.stroke();

        // 左侧颜色竖条
        const leftBar = new Node(`runtime_mc_lbar_${i}`);
        leftBar.setParent(row);
        leftBar.setPosition(-396, 0, 0);
        leftBar.addComponent(UITransform).setContentSize(5, 52);
        const lbG = leftBar.addComponent(Graphics);
        lbG.fillColor = tierAccentColor;
        lbG.roundRect(-2.5, -26, 5, 52, 2.5);
        lbG.fill();

        // 任务类型标签 bg（Graphics）
        const tierBgNode = new Node(`runtime_mc_tier_bg_${i}`);
        tierBgNode.setParent(row);
        tierBgNode.setPosition(-328, 18, 0);
        tierBgNode.addComponent(UITransform).setContentSize(52, 22);
        const tbG = tierBgNode.addComponent(Graphics);
        tbG.fillColor = isChallenge ? new Color(76, 38, 6, 248) : new Color(12, 42, 84, 248);
        tbG.roundRect(-26, -11, 52, 22, 6);
        tbG.fill();
        tbG.strokeColor = tierAccentColor;
        tbG.lineWidth = 1;
        tbG.roundRect(-26, -11, 52, 22, 6);
        tbG.stroke();

        // 任务类型标签 text（Label）
        const tierTextNode = new Node(`runtime_mc_tier_text_${i}`);
        tierTextNode.setParent(row);
        tierTextNode.setPosition(-328, 18, 0);
        tierTextNode.addComponent(UITransform).setContentSize(52, 22);
        const ttLbl = tierTextNode.addComponent(Label);
        ttLbl.string = isChallenge ? "挑战" : "普通";
        ttLbl.fontSize = 13;
        ttLbl.lineHeight = 18;
        ttLbl.color = tierAccentColor;
        ttLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        ttLbl.verticalAlign = Label.VerticalAlign.CENTER;
        ttLbl.useSystemFont = true;
        ttLbl.fontFamily = "";

        // 任务标题
        const mTitle = createLabel(host, row, `runtime_mc_title_${i}`, m.title, -100, 18, 21, 340);
        mTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
        mTitle.color = new Color(234, 244, 255, 255);
        mTitle.outlineWidth = 0;
        mTitle.shadowOffset = new Vec2(0, 0);

        // 进度条背景
        const pBarBg = new Node(`runtime_mc_pbarbg_${i}`);
        pBarBg.setParent(row);
        pBarBg.setPosition(-100, -10, 0);
        pBarBg.addComponent(UITransform).setContentSize(340, 7);
        const pbBgG = pBarBg.addComponent(Graphics);
        pbBgG.fillColor = new Color(255, 255, 255, 32);
        pbBgG.roundRect(-170, -3.5, 340, 7, 3.5);
        pbBgG.fill();

        // 进度条填充
        const ratio = m.target > 0 ? Math.min(1, m.progress / m.target) : 0;
        const fillW = Math.max(7, Math.round(340 * ratio));
        const pBarFill = new Node(`runtime_mc_pbarfill_${i}`);
        pBarFill.setParent(row);
        pBarFill.setPosition(-100 + (fillW - 340) / 2, -10, 0);
        pBarFill.addComponent(UITransform).setContentSize(fillW, 7);
        const pbFillG = pBarFill.addComponent(Graphics);
        pbFillG.fillColor = m.claimed
            ? new Color(68, 178, 118, 200)
            : (m.canClaim ? new Color(68, 216, 120, 255) : tierAccentColor);
        pbFillG.roundRect(-fillW / 2, -3.5, fillW, 7, 3.5);
        pbFillG.fill();

        // 进度文字
        const progTxt = createLabel(host, row, `runtime_mc_prog_${i}`, `${m.progress}/${m.target}`, -286, -26, 15, 120);
        progTxt.horizontalAlign = Label.HorizontalAlign.LEFT;
        progTxt.color = new Color(138, 184, 228, 255);
        progTxt.outlineWidth = 0;
        progTxt.shadowOffset = new Vec2(0, 0);

        // 奖励文字
        const rewardTxt = createLabel(host, row, `runtime_mc_reward_${i}`,
            `+${m.rewardCoin}金币  +${m.rewardAvatarShard}碎片`, -110, -26, 15, 220);
        rewardTxt.horizontalAlign = Label.HorizontalAlign.LEFT;
        rewardTxt.color = new Color(218, 182, 92, 255);
        rewardTxt.outlineWidth = 0;
        rewardTxt.shadowOffset = new Vec2(0, 0);

        // 右侧状态区
        if (m.claimed) {
            // 已领取（灰绿色徽章）
            const dBg = new Node(`runtime_mc_done_bg_${i}`);
            dBg.setParent(row);
            dBg.setPosition(324, 0, 0);
            dBg.addComponent(UITransform).setContentSize(112, 48);
            const dG = dBg.addComponent(Graphics);
            dG.fillColor = new Color(18, 62, 42, 238);
            dG.roundRect(-56, -24, 112, 48, 12);
            dG.fill();
            dG.strokeColor = new Color(52, 158, 96, 155);
            dG.lineWidth = 1;
            dG.roundRect(-56, -24, 112, 48, 12);
            dG.stroke();

            const dText = new Node(`runtime_mc_done_text_${i}`);
            dText.setParent(row);
            dText.setPosition(324, 0, 0);
            dText.addComponent(UITransform).setContentSize(112, 48);
            const dLbl = dText.addComponent(Label);
            dLbl.string = "✓ 已领取";
            dLbl.fontSize = 17;
            dLbl.lineHeight = 22;
            dLbl.color = new Color(82, 210, 138, 255);
            dLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            dLbl.verticalAlign = Label.VerticalAlign.CENTER;
            dLbl.useSystemFont = true;
            dLbl.fontFamily = "";
        } else if (m.canClaim) {
            // 可领取（金色按钮 + 呼吸动画）
            const claimBtn = createButton(row, `runtime_mc_claim_${i}`, "领取奖励", 132, 50, 322, 0, () => {
                host.playEffect("btn_press");
                if (claimMissionWithFeedback(host, m.id)) {
                    closeDailyMissionPanel(indexNode);
                    showDailyMissionPanel(host, indexNode, "daily_mission_claim_single");
                }
            });
            drawRoundRect(claimBtn, 132, 50, 14, new Color(90, 52, 8, 252), new Color(252, 192, 52, 255));
            const clLbl = claimBtn.getChildByName(`runtime_mc_claim_${i}_label`)?.getComponent(Label);
            if (clLbl) {
                clLbl.color = new Color(255, 248, 210, 255);
                clLbl.outlineWidth = 0;
                clLbl.shadowOffset = new Vec2(0, 0);
            }
            const clOp = claimBtn.addComponent(UIOpacity);
            clOp.opacity = 220;
            tween(clOp).to(0.85, { opacity: 255 }).to(0.85, { opacity: 190 }).union().repeatForever().start();
        } else {
            // 进行中
            const ipBg = new Node(`runtime_mc_ip_bg_${i}`);
            ipBg.setParent(row);
            ipBg.setPosition(324, 0, 0);
            ipBg.addComponent(UITransform).setContentSize(112, 48);
            const ipG = ipBg.addComponent(Graphics);
            ipG.fillColor = new Color(16, 44, 78, 232);
            ipG.roundRect(-56, -24, 112, 48, 12);
            ipG.fill();
            ipG.strokeColor = new Color(72, 128, 192, 120);
            ipG.lineWidth = 1;
            ipG.roundRect(-56, -24, 112, 48, 12);
            ipG.stroke();

            const ipText = new Node(`runtime_mc_ip_text_${i}`);
            ipText.setParent(row);
            ipText.setPosition(324, 0, 0);
            ipText.addComponent(UITransform).setContentSize(112, 48);
            const ipLbl = ipText.addComponent(Label);
            ipLbl.string = "进行中";
            ipLbl.fontSize = 17;
            ipLbl.lineHeight = 22;
            ipLbl.color = new Color(118, 172, 228, 255);
            ipLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            ipLbl.verticalAlign = Label.VerticalAlign.CENTER;
            ipLbl.useSystemFont = true;
            ipLbl.fontFamily = "";
        }
    });

    // ── 底部按钮 ──────────────────────────────────────────────────────
    const claimable = growth.missions.filter((m) => m.canClaim).length;

    const closeBtn = createButton(panel, "runtime_mission_center_close", "关闭", 196, 56, -218, -244, () => {
        host.playEffect("btn_press");
        closeDailyMissionPanel(indexNode);
        setupHomeScene(host);
    });
    drawRoundRect(closeBtn, 196, 56, 16, new Color(24, 56, 96, 244), new Color(104, 158, 220, 200));

    const claimAllBtn = createButton(panel, "runtime_mission_center_claim_all",
        claimable > 0 ? `一键领取 (${claimable})` : "暂无可领", 264, 56, 138, -244, () => {
        host.playEffect("btn_press");
        const latest = getGrowthSnapshot();
        const claimables = latest.missions.filter((m) => m.canClaim);
        if (claimables.length <= 0) {
            host.showTips("当前没有可领取任务");
            return;
        }
        let totalCoin = 0;
        let totalShard = 0;
        claimables.forEach((m) => {
            const ret = claimDailyMission(m.id);
            if (!ret.ok) return;
            totalCoin += ret.rewardCoin || 0;
            totalShard += ret.rewardAvatarShard || 0;
        });
        // 全部任务同时领取：额外奖励（已下调，避免经济膨胀）
        const allMissionCount = latest.missions.length;
        if (claimables.length >= allMissionCount) {
            addCoin(DAILY_ALL_MISSIONS_BONUS, "daily_all_missions_bonus");
            totalCoin += DAILY_ALL_MISSIONS_BONUS;
            host.showTips(`全部任务完成！额外奖励 +${DAILY_ALL_MISSIONS_BONUS}金币，共 +${totalCoin}金币`);
        } else {
            host.showTips(`已领取：+${totalCoin}金币 +${totalShard}头像碎片`);
        }
        closeDailyMissionPanel(indexNode);
        setupHomeScene(host);
    });
    drawRoundRect(claimAllBtn, 264, 56, 16,
        claimable > 0 ? new Color(94, 54, 8, 252) : new Color(22, 54, 92, 230),
        claimable > 0 ? new Color(252, 196, 52, 255) : new Color(92, 144, 200, 150));
    const caLbl = claimAllBtn.getChildByName("runtime_mission_center_claim_all_label")?.getComponent(Label);
    if (caLbl) {
        caLbl.color = claimable > 0 ? new Color(255, 248, 210, 255) : new Color(120, 165, 210, 255);
        caLbl.outlineWidth = 0;
        caLbl.shadowOffset = new Vec2(0, 0);
    }
    if (claimable > 0) {
        const caOp = claimAllBtn.addComponent(UIOpacity);
        caOp.opacity = 220;
        tween(caOp).to(1.1, { opacity: 255 }).to(1.1, { opacity: 190 }).union().repeatForever().start();
    }
}

function showProfileEditor(host: any, indexNode: Node) {
    closeProfileEditor(indexNode);
    const profile = loadProfile();
    let draftName = normalizeNicknameInput(profile.nickname || "");
    let styleIndex = Math.max(0, AVATAR_STYLES.indexOf(profile.avatarStyle || "ocean"));
    let ownedStyles = Array.isArray(profile.avatarOwnedStyles) ? [...profile.avatarOwnedStyles] : ["ocean", "sunset", "mint", "violet", "amber"];
    const shardMap = profile.avatarShards || {};

    // ── 遮罩 ──────────────────────────────────────────────────────────
    const mask = new Node(PROFILE_MODAL_MASK);
    mask.setParent(indexNode);
    mask.addComponent(UITransform).setContentSize(1280, 720);
    const mg = mask.addComponent(Graphics);
    mg.fillColor = new Color(0, 0, 0, 210);
    mg.rect(-640, -360, 1280, 720);
    mg.fill();
    mask.on(NodeEventType.TOUCH_START, () => true);

    // ── 主面板 ────────────────────────────────────────────────────────
    const panel = createPanel(indexNode, PROFILE_MODAL_PANEL, 700, 600, 0, 10, new Color(10, 20, 36, 255), 22, new Color(255, 255, 255, 65));

    // 顶部彩色强调线
    const topAccentNode = new Node("runtime_pe_top_accent");
    topAccentNode.setParent(panel);
    topAccentNode.setPosition(0, 279, 0);
    topAccentNode.addComponent(UITransform).setContentSize(700, 5);
    const acG = topAccentNode.addComponent(Graphics);
    acG.fillColor = new Color(72, 148, 255, 220);
    acG.roundRect(-350, -2.5, 700, 5, 2.5);
    acG.fill();
    // 顶部线动画
    const acOp = topAccentNode.addComponent(UIOpacity);
    acOp.opacity = 180;
    tween(acOp).to(1.2, { opacity: 255 }).to(1.2, { opacity: 160 }).union().repeatForever().start();

    // ── 标题区 ────────────────────────────────────────────────────────
    const title = createLabel(host, panel, "runtime_pe_title", "个人资料", 0, 238, 46, 420);
    title.color = new Color(240, 248, 255, 255);
    title.outlineWidth = 0;
    title.shadowOffset = new Vec2(0, 0);

    const subtitle = createLabel(host, panel, "runtime_pe_subtitle", "昵称显示在排行榜，可随时修改", 0, 198, 18, 500);
    subtitle.color = new Color(148, 188, 228, 255);
    subtitle.outlineWidth = 0;
    subtitle.shadowOffset = new Vec2(0, 0);

    // ── 头像卡片 ──────────────────────────────────────────────────────
    const avatarCard = createPanel(panel, "runtime_pe_avatar_card", 644, 192, 0, 56, new Color(14, 32, 55, 250), 16, new Color(255, 255, 255, 46));

    // 头像大圆（左侧）
    let avatarPreview: Node | null = null;
    const drawPreview = () => {
        safeDestroyNode(avatarPreview);
        avatarPreview = createAvatarBadge(
            host, avatarCard, "runtime_pe_avatar",
            { nickname: draftName, avatarStyle: AVATAR_STYLES[styleIndex] },
            -232, 0, 118
        );
    };
    drawPreview();

    // 右侧：风格名称
    const styleNameLabel = createLabel(host, avatarCard, "runtime_pe_style_name",
        AVATAR_STYLE_LABEL[AVATAR_STYLES[styleIndex]] || AVATAR_STYLES[styleIndex],
        86, 66, 34, 320);
    styleNameLabel.color = new Color(238, 246, 255, 255);
    styleNameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    styleNameLabel.outlineWidth = 0;
    styleNameLabel.shadowOffset = new Vec2(0, 0);

    // 状态徽章（已解锁/未解锁）—— 背景和文字各自独立节点
    const statusBadge = new Node("runtime_pe_status_badge");
    statusBadge.setParent(avatarCard);
    statusBadge.setPosition(82, 26, 0);
    statusBadge.addComponent(UITransform).setContentSize(120, 30);
    const statusBadgeBgNode = new Node("runtime_pe_status_badge_bg");
    statusBadgeBgNode.setParent(statusBadge);
    statusBadgeBgNode.addComponent(UITransform).setContentSize(120, 30);
    const statusBg = statusBadgeBgNode.addComponent(Graphics);
    const statusTextNode = new Node("runtime_pe_status_badge_text");
    statusTextNode.setParent(statusBadge);
    statusTextNode.addComponent(UITransform).setContentSize(120, 30);
    const statusLbl = statusTextNode.addComponent(Label);
    statusLbl.fontSize = 16;
    statusLbl.lineHeight = 20;
    statusLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    statusLbl.verticalAlign = Label.VerticalAlign.CENTER;
    statusLbl.useSystemFont = true;
    statusLbl.fontFamily = "";

    // 碎片信息
    const shardLabel = createLabel(host, avatarCard, "runtime_pe_shard", "", 86, -4, 18, 320);
    shardLabel.color = new Color(158, 198, 236, 255);
    shardLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    shardLabel.outlineWidth = 0;
    shardLabel.shadowOffset = new Vec2(0, 0);

    // 页码指示
    const pageLbl = createLabel(host, avatarCard, "runtime_pe_page",
        `${styleIndex + 1} / ${AVATAR_STYLES.length}`, 50, -44, 18, 80);
    pageLbl.color = new Color(148, 188, 226, 255);
    pageLbl.outlineWidth = 0;
    pageLbl.shadowOffset = new Vec2(0, 0);

    // 解锁按钮（先声明 let，后面赋值，refreshStyleUI 里要引用它）
    let unlockBtnNode: Node | null = null;

    // ── 刷新风格 UI（名称/徽章/碎片/解锁按钮文字/页码）────────────────
    const refreshStyleUI = () => {
        const style = AVATAR_STYLES[styleIndex];
        const isOwned = ownedStyles.indexOf(style) >= 0;
        const shard = Math.max(0, Number(shardMap[style] || 0));
        const cost = getAvatarUnlockCost(style);

        styleNameLabel.string = AVATAR_STYLE_LABEL[style] || style;
        pageLbl.string = `${styleIndex + 1} / ${AVATAR_STYLES.length}`;
        shardLabel.string = isOwned ? `碎片 ${shard}` : `碎片 ${shard} / ${cost}`;

        statusBg.clear();
        if (isOwned) {
            statusBg.fillColor = new Color(28, 96, 58, 225);
            statusBg.roundRect(-60, -15, 120, 30, 8);
            statusBg.fill();
            statusBg.strokeColor = new Color(72, 196, 118, 200);
            statusBg.lineWidth = 1;
            statusBg.roundRect(-60, -15, 120, 30, 8);
            statusBg.stroke();
            statusLbl.string = "✓  已解锁";
            statusLbl.color = new Color(118, 228, 158, 255);
        } else {
            statusBg.fillColor = new Color(80, 46, 10, 220);
            statusBg.roundRect(-60, -15, 120, 30, 8);
            statusBg.fill();
            statusBg.strokeColor = new Color(210, 148, 44, 195);
            statusBg.lineWidth = 1;
            statusBg.roundRect(-60, -15, 120, 30, 8);
            statusBg.stroke();
            statusLbl.string = "锁  未解锁";
            statusLbl.color = new Color(245, 175, 68, 255);
        }

        if (unlockBtnNode && unlockBtnNode.isValid) {
            const uLbl = unlockBtnNode.getChildByName("runtime_pe_unlock_btn_label")?.getComponent(Label);
            if (uLbl) {
                uLbl.string = isOwned ? "已解锁" : "解锁";
                uLbl.color = isOwned ? new Color(148, 196, 148, 255) : new Color(255, 246, 210, 255);
            }
            drawRoundRect(unlockBtnNode, 120, 44, 14,
                isOwned ? new Color(28, 68, 42, 230) : new Color(110, 62, 10, 240),
                isOwned ? new Color(72, 168, 96, 180) : new Color(248, 176, 52, 228));
        }
    };

    // ◀ 上一个
    const prevBtn = createButton(avatarCard, "runtime_pe_prev_btn", "◀", 56, 48, -28, -44, () => {
        host.playEffect("btn_press");
        styleIndex = (styleIndex - 1 + AVATAR_STYLES.length) % AVATAR_STYLES.length;
        drawPreview();
        refreshStyleUI();
    });
    drawRoundRect(prevBtn, 56, 48, 14, new Color(20, 52, 96, 244), new Color(118, 174, 238, 180));

    // ▶ 下一个
    const nextBtn = createButton(avatarCard, "runtime_pe_next_btn", "▶", 56, 48, 114, -44, () => {
        host.playEffect("btn_press");
        styleIndex = (styleIndex + 1) % AVATAR_STYLES.length;
        drawPreview();
        refreshStyleUI();
    });
    drawRoundRect(nextBtn, 56, 48, 14, new Color(20, 52, 96, 244), new Color(118, 174, 238, 180));

    // 解锁按钮
    unlockBtnNode = createButton(avatarCard, "runtime_pe_unlock_btn", "解锁", 120, 44, 248, -44, () => {
        host.playEffect("btn_press");
        const style = AVATAR_STYLES[styleIndex];
        if (ownedStyles.indexOf(style) >= 0) { host.showTips("该头像已解锁"); return; }
        const ret = unlockAvatarStyle(style);
        if (!ret.ok) {
            host.showTips(ret.reason === "shard_not_enough"
                ? `碎片不足 ${ret.remainShard}/${ret.cost}` : "解锁失败，请稍后重试");
            return;
        }
        if (ownedStyles.indexOf(style) < 0) ownedStyles.push(style);
        shardMap[style] = ret.remainShard || 0;
        host.showTips(`已解锁：${AVATAR_STYLE_LABEL[style] || style}`);
        refreshStyleUI();
    });

    // 初始化风格 UI
    refreshStyleUI();

    // ── 分隔线 ────────────────────────────────────────────────────────
    const mkDivider = (name: string, y: number) => {
        const d = new Node(name);
        d.setParent(panel);
        d.setPosition(0, y, 0);
        d.addComponent(UITransform).setContentSize(644, 1);
        const dg = d.addComponent(Graphics);
        dg.fillColor = new Color(255, 255, 255, 38);
        dg.rect(-322, -0.5, 644, 1);
        dg.fill();
    };
    mkDivider("runtime_pe_div1", -76);
    mkDivider("runtime_pe_div2", -228);

    // ── 昵称区 ────────────────────────────────────────────────────────
    const nameSectionLbl = createLabel(host, panel, "runtime_pe_name_section", "昵 称", -286, -100, 20, 100);
    nameSectionLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    nameSectionLbl.color = new Color(148, 188, 228, 255);
    nameSectionLbl.outlineWidth = 0;
    nameSectionLbl.shadowOffset = new Vec2(0, 0);

    // 输入框
    const inputBg = createPanel(panel, "runtime_pe_input_bg", 644, 66, 0, -148, new Color(8, 22, 42, 254), 14, new Color(92, 148, 210, 145));
    // 输入框左侧蓝色竖线装饰
    const inputAccent = new Node("runtime_pe_input_accent");
    inputAccent.setParent(inputBg);
    inputAccent.setPosition(-318, 0, 0);
    inputAccent.addComponent(UITransform).setContentSize(4, 44);
    const iaG = inputAccent.addComponent(Graphics);
    iaG.fillColor = new Color(80, 164, 255, 230);
    iaG.roundRect(-2, -22, 4, 44, 2);
    iaG.fill();

    const inputText = createLabel(host, inputBg, "runtime_pe_input_text", "", -10, 0, 28, 580);
    inputText.horizontalAlign = Label.HorizontalAlign.LEFT;
    inputText.overflow = Label.Overflow.CLAMP;
    inputText.outlineWidth = 0;
    inputText.shadowOffset = new Vec2(0, 0);

    const refreshNameField = () => {
        if (draftName) {
            inputText.string = draftName;
            inputText.color = new Color(242, 248, 255, 255);
        } else {
            inputText.string = "点击输入昵称…";
            inputText.color = new Color(110, 158, 208, 255);
        }
    };
    refreshNameField();

    inputBg.on(NodeEventType.TOUCH_END, () => {
        host.playEffect("btn_press");
        drawRoundRect(inputBg, 644, 66, 14, new Color(8, 22, 42, 254), new Color(72, 178, 255, 240));
        tryInputNickname(
            draftName,
            (next) => {
                draftName = normalizeNicknameInput(next);
                refreshNameField();
                drawPreview();
                drawRoundRect(inputBg, 644, 66, 14, new Color(8, 22, 42, 254), new Color(92, 148, 210, 145));
            },
            () => {
                drawRoundRect(inputBg, 644, 66, 14, new Color(8, 22, 42, 254), new Color(92, 148, 210, 145));
                host.showTips("请在微信小游戏端填写昵称");
            }
        );
    });

    // 提示文字
    const hint = createLabel(host, panel, "runtime_pe_hint", "最多12个字符 · 微信小游戏端输入", 0, -198, 16, 580);
    hint.color = new Color(100, 148, 196, 255);
    hint.outlineWidth = 0;
    hint.shadowOffset = new Vec2(0, 0);

    // ── 底部按钮 ──────────────────────────────────────────────────────
    const cancelBtn = createButton(panel, "runtime_pe_cancel_btn", "取消", 204, 60, -180, -264, () => {
        host.playEffect("btn_press");
        closeProfileEditor(indexNode);
    });
    drawRoundRect(cancelBtn, 204, 60, 16, new Color(28, 62, 106, 244), new Color(110, 162, 220, 200));

    const saveBtn = createButton(panel, "runtime_pe_save_btn", "保存资料", 268, 60, 166, -264, () => {
        host.playEffect("btn_press");
        const finalName = normalizeNicknameInput(draftName);
        if (!finalName) { host.showTips("请先输入昵称"); return; }
        const finalStyle = AVATAR_STYLES[styleIndex];
        if (ownedStyles.indexOf(finalStyle) < 0) { host.showTips("该头像尚未解锁，请先解锁"); return; }
        const btnComp = saveBtn.getComponent(Button);
        if (btnComp) btnComp.interactable = false;
        host.showTips("正在验证…");
        checkNicknameCloud(finalName).then((ok) => {
            if (ok) {
                savePlayerIdentity(finalName, finalStyle);
                closeProfileEditor(indexNode);
                host.showTips("资料已更新");
                setupHomeScene(host);
            } else {
                if (saveBtn.isValid && btnComp) btnComp.interactable = true;
                host.showTips("昵称包含违规内容，请修改");
            }
        }).catch(() => {
            if (saveBtn.isValid && btnComp) btnComp.interactable = true;
            host.showTips("网络异常，请重试");
        });
    });
    drawRoundRect(saveBtn, 268, 60, 16, new Color(156, 106, 18, 250), new Color(255, 222, 118, 255));
    const saveLabel = saveBtn.getChildByName("runtime_pe_save_btn_label")?.getComponent(Label);
    if (saveLabel) {
        saveLabel.color = new Color(255, 250, 228, 255);
        saveLabel.outlineWidth = 0;
        saveLabel.shadowOffset = new Vec2(0, 0);
    }
}

function createButton(parent: Node, name: string, text: string, w: number, h: number, x: number, y: number, onClick: () => void): Node {
    const btnNode = createPanel(parent, name, w, h, x, y, new Color(27, 83, 142, 240), 16, new Color(255, 255, 255, 220));
    const basePos = new Vec3(x, y, 0);
    const btn = btnNode.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    btn.duration = 0.08;
    const labelNode = new Node(`${name}_label`);
    labelNode.setParent(btnNode);
    labelNode.setPosition(0, 0, 0);
    labelNode.addComponent(UITransform).setContentSize(w - 24, h - 16);
    const label = labelNode.addComponent(Label);
    label.string = text;
    label.fontSize = Math.max(24, Math.round(h * 0.36));
    label.lineHeight = Math.round(label.fontSize * 1.2);
    label.color = new Color(255, 255, 255, 255);
    label.useSystemFont = true;
    label.fontFamily = "";
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;

    label.outlineColor = new Color(0, 0, 0, 215);
    label.outlineWidth = 2;
    label.shadowColor = new Color(0, 0, 0, 90);
    label.shadowOffset = new Vec2(0, -1);
    label.shadowBlur = 0;

    const pressScale = new Vec3(0.965, 0.965, 1);
    const normalScale = new Vec3(1, 1, 1);
    btnNode.on(NodeEventType.TOUCH_START, () => {
        Tween.stopAllByTarget(btnNode);
        tween(btnNode).to(0.08, { scale: pressScale, position: new Vec3(basePos.x, basePos.y - 2, 0) }).start();
    });
    const backNormal = () => {
        Tween.stopAllByTarget(btnNode);
        tween(btnNode).to(0.12, { scale: normalScale, position: basePos.clone() }).start();
    };
    btnNode.on(NodeEventType.TOUCH_END, backNormal);
    btnNode.on(NodeEventType.TOUCH_CANCEL, backNormal);
    btnNode.on(Button.EventType.CLICK, onClick);
    return btnNode;
}

function ensureDimOverlay(parent: Node, name: string, alpha = 110): Node {
    let n = parent.getChildByName(name);
    if (!n) {
        n = new Node(name);
        n.setParent(parent);
        n.addComponent(UITransform).setContentSize(1280, 720);
        const g = n.addComponent(Graphics);
        g.clear();
        g.fillColor = new Color(0, 0, 0, alpha);
        g.rect(-640, -360, 1280, 720);
        g.fill();
    }
    n.setPosition(0, 0, 0);
    n.setSiblingIndex(0);
    return n;
}

function closeCueShop(indexNode: Node) {
    safeDestroyNode(indexNode.getChildByName("runtime_shop_modal"));
    safeDestroyNode(indexNode.getChildByName("runtime_shop_mask"));
}

function showCueShop(host: any, indexNode: Node, onClose?: () => void, source = "unknown") {
    if (source !== "cue_shop_refresh") {
        trackPanelOpen("cue_shop_panel", source);
    }
    closeCueShop(indexNode);
    const profile = loadProfile();
    const owned = new Set(profile.ownedCues || ["标准球杆"]);
    const cues = getCueCatalog();
    const refresh = () => showCueShop(host, indexNode, onClose, "cue_shop_refresh");

    const mask = new Node("runtime_shop_mask");
    mask.setParent(indexNode);
    mask.addComponent(UITransform).setContentSize(1280, 720);
    const mg = mask.addComponent(Graphics);
    mg.clear();
    mg.fillColor = new Color(0, 0, 0, 145);
    mg.rect(-640, -360, 1280, 720);
    mg.fill();
    mask.on(NodeEventType.TOUCH_START, () => true);

    const panel = createPanel(indexNode, "runtime_shop_modal", 980, 700, 0, 0, new Color(14, 29, 48, 245), 20, new Color(255, 255, 255, 80));
    panel.setSiblingIndex(indexNode.children.length - 1);
    createLabel(host, panel, "runtime_shop_title", "球杆商城", 0, 298, 44, 320);
    createLabel(host, panel, "runtime_shop_coin", `当前金币 ${profile.coin}`, 0, 258, 25, 320);
    createButton(panel, "runtime_shop_close_btn", onClose ? "返回" : "关闭", 128, 48, 396, 298, () => {
        host.playEffect("btn_press");
        if (onClose) {
            onClose();
            return;
        }
        closeCueShop(indexNode);
    });

    // ── 可滚动卡片区域 ──────────────────────────────────────────────────
    const cardStride = 144;   // 128 height + 16 gap
    const topPad = 12;
    const contentH = cues.length * cardStride + topPad;
    const maskH = 534;
    const maskY = -52;   // top≈235, bottom≈−319 (within panel ±350)

    const scrollMask = new Node("runtime_shop_scroll_mask");
    scrollMask.setParent(panel);
    scrollMask.setPosition(0, maskY, 0);
    scrollMask.addComponent(UITransform).setContentSize(940, maskH);
    const mk = scrollMask.addComponent(Mask);
    mk.type = Mask.Type.GRAPHICS_RECT;

    const content = new Node("runtime_shop_scroll_content");
    content.setParent(scrollMask);
    content.addComponent(UITransform).setContentSize(940, contentH);

    const minContentY = -Math.max(0, (contentH - maskH) / 2);  // top-aligned start
    const maxContentY = Math.max(0, (contentH - maskH) / 2);
    let contentY = minContentY;
    content.setPosition(0, contentY, 0);

    scrollMask.on(NodeEventType.TOUCH_START, (e: any) => {
        e.propagationStopped = true;
    }, scrollMask);
    scrollMask.on(NodeEventType.TOUCH_MOVE, (e: any) => {
        const delta = e.getDelta().y;
        contentY = Math.min(maxContentY, Math.max(minContentY, contentY + delta));
        content.setPosition(0, contentY, 0);
        e.propagationStopped = true;
    }, scrollMask);

    // 滚动提示（仅在内容超出时显示）
    if (contentH > maskH) {
        const hintLbl = createLabel(host, panel, "runtime_shop_scroll_hint", "▲ 上滑查看更多 ▲", 0, maskY - maskH / 2 - 18, 18, 400);
        hintLbl.color = new Color(160, 200, 255, 160);
    }

    cues.forEach((cue, i) => {
        // 在 content 本地坐标系中，顶部对齐排列
        const y = contentH / 2 - topPad - 64 - i * cardStride;
        const theme = CUE_THEME_MAP[cue.name] || CUE_THEME_MAP["标准球杆"];
        const rarity = CUE_RARITY_MAP[cue.name] || CUE_RARITY_MAP["标准球杆"];
        const isEquipped = profile.cueName === cue.name;
        const hasOwned = owned.has(cue.name);
        const cueLevel = hasOwned ? getCueUpgradeLevel(cue.name) : 1;
        const upgradeCost = hasOwned ? getCueUpgradeCost(cue.name) : 0;
        const canUpgrade = hasOwned && cueLevel < 10;

        // ── 1. 稀有度边框 + 装备高亮背景 ──────────────────────────────
        const cardBg     = isEquipped ? rarity.bgEquipped     : rarity.bg;
        const cardBorder = isEquipped ? rarity.borderEquipped  : rarity.border;
        const row = createPanel(content, `runtime_shop_row_${cue.id}`, 900, 128, 0, y, cardBg, 14, cardBorder);

        // ── 2. 装备中：左侧绿色指示条 ──────────────────────────────────
        if (isEquipped) {
            const greenBar = new Node(`runtime_shop_equip_bar_${cue.id}`);
            greenBar.setParent(row);
            greenBar.setPosition(-447, 0, 0);
            greenBar.addComponent(UITransform).setContentSize(6, 108);
            const bg = greenBar.addComponent(Graphics);
            bg.fillColor = new Color(80, 220, 130, 255);
            bg.roundRect(-3, -54, 6, 108, 3);
            bg.fill();
            // 绿条呼吸动画
            const barOp = greenBar.addComponent(UIOpacity);
            barOp.opacity = 200;
            tween(barOp).to(1.0, { opacity: 255 }).to(1.0, { opacity: 150 }).union().repeatForever().start();
        }

        // ── 球杆图形预览区 ──────────────────────────────────────────────
        const previewBorder = hasOwned ? cardBorder : new Color(80, 90, 100, 100);
        const previewFill = cue.name === "凤凰球杆" ? new Color(44, 14, 4, 240) : new Color(15, 31, 50, 225);
        const preview = createPanel(row, `runtime_shop_preview_${cue.id}`, 258, 78, -286, 0, previewFill, 12, previewBorder);
        const cueRig = new Node(`runtime_shop_cue_rig_${cue.id}`);
        cueRig.setParent(preview);
        cueRig.setPosition(-4, 0, 0);
        cueRig.angle = -6;
        cueRig.addComponent(UITransform).setContentSize(238, 56);

        createPanel(cueRig, `runtime_shop_cue_butt_${cue.id}`, 56, 12, -84, 0, new Color(52, 36, 24, 235), 6);
        createPanel(cueRig, `runtime_shop_cue_grip_${cue.id}`, 64, 10, -38, 0, new Color(theme.base.r, theme.base.g, theme.base.b, 240), 5);
        const cueShaft = createPanel(cueRig, `runtime_shop_cue_shaft_${cue.id}`, 136, 8, 52, 0, new Color(
            Math.min(255, theme.base.r + 18),
            Math.min(255, theme.base.g + 18),
            Math.min(255, theme.base.b + 18),
            242
        ), 4);
        createPanel(cueRig, `runtime_shop_cue_ferrule_${cue.id}`, 11, 7, 124, 0, new Color(232, 236, 244, 230), 3);
        createPanel(cueRig, `runtime_shop_cue_tip_${cue.id}`, 5, 7, 132, 0, new Color(64, 152, 226, 245), 2);
        createPanel(cueRig, `runtime_shop_cue_cap_${cue.id}`, 7, 12, -111, 0, new Color(18, 18, 18, 230), 3);
        const cueGlow = cueShaft.getComponent(UIOpacity) || cueShaft.addComponent(UIOpacity);
        cueGlow.opacity = 110;
        tween(cueGlow).to(0.8, { opacity: 210 }).to(0.8, { opacity: 100 }).union().repeatForever().start();

        if (cue.name === "迅捷球杆") {
            const speedFx = createPanel(cueRig, `runtime_shop_fx_speed_${cue.id}`, 26, 4, -34, 0, new Color(205, 244, 255, 235), 2);
            const speedFx2 = createPanel(cueRig, `runtime_shop_fx_speed2_${cue.id}`, 18, 3, -56, -7, new Color(162, 220, 255, 210), 2);
            tween(speedFx).to(0.55, { position: new Vec3(112, 0, 0) }).set({ position: new Vec3(-34, 0, 0) }).union().repeatForever().start();
            tween(speedFx2).delay(0.12).to(0.55, { position: new Vec3(102, -7, 0) }).set({ position: new Vec3(-56, -7, 0) }).union().repeatForever().start();
        } else if (cue.name === "泰坦球杆") {
            const titanPulse = new Node(`runtime_shop_fx_titan_${cue.id}`);
            titanPulse.setParent(cueRig);
            titanPulse.setPosition(120, 0, 0);
            titanPulse.addComponent(UITransform).setContentSize(26, 26);
            const titanG = titanPulse.addComponent(Graphics);
            titanG.clear();
            titanG.lineWidth = 3;
            titanG.strokeColor = new Color(206, 178, 255, 240);
            titanG.circle(0, 0, 10);
            titanG.stroke();
            const titanOpacity = titanPulse.addComponent(UIOpacity);
            titanOpacity.opacity = 180;
            tween(titanPulse).to(0.9, { scale: new Vec3(1.45, 1.45, 1) }).to(0.01, { scale: new Vec3(1, 1, 1) }).union().repeatForever().start();
            tween(titanOpacity).to(0.9, { opacity: 40 }).to(0.01, { opacity: 180 }).union().repeatForever().start();
        } else if (cue.name === "凤凰球杆") {
            // ── 球杆本体强化：深红色butt + 黑红cap ──────────────────────
            drawRoundRect(cueRig.getChildByName(`runtime_shop_cue_butt_${cue.id}`)!, 56, 12, 6,
                new Color(88, 20, 8, 240));
            drawRoundRect(cueRig.getChildByName(`runtime_shop_cue_cap_${cue.id}`)!, 7, 12, 3,
                new Color(60, 10, 4, 245));

            // ── 轴体金色高光条（静态呼吸） ──────────────────────────────
            const goldBar = createPanel(cueRig, `runtime_shop_fx_goldbar_${cue.id}`, 114, 2, 46, -2, new Color(255, 248, 180, 255), 1);
            const goldBarOp = goldBar.getComponent(UIOpacity) || goldBar.addComponent(UIOpacity);
            goldBarOp.opacity = 55;
            tween(goldBarOp).to(0.7, { opacity: 200 }).to(0.7, { opacity: 55 }).union().repeatForever().start();

            // ── 彗星扫尾（白金长条横扫轴体） ───────────────────────────
            const comet = createPanel(cueRig, `runtime_shop_fx_comet_${cue.id}`, 52, 4, -108, 0, new Color(255, 252, 224, 255), 2);
            const cometOp = comet.getComponent(UIOpacity) || comet.addComponent(UIOpacity);
            cometOp.opacity = 0;
            tween(comet)
                .set({ position: new Vec3(-108, 0, 0) })
                .to(0.0, { position: new Vec3(-108, 0, 0) })
                .call(() => { cometOp.opacity = 220; })
                .to(0.65, { position: new Vec3(140, 0, 0) })
                .call(() => { cometOp.opacity = 0; })
                .delay(1.0)
                .union()
                .repeatForever()
                .start();

            // ── 尖端金色脉冲圆环 ────────────────────────────────────────
            const tipRing = new Node(`runtime_shop_fx_tipring_${cue.id}`);
            tipRing.setParent(cueRig);
            tipRing.setPosition(122, 0, 0);
            tipRing.addComponent(UITransform).setContentSize(32, 32);
            const ringG = tipRing.addComponent(Graphics);
            ringG.lineWidth = 2;
            ringG.strokeColor = new Color(255, 215, 60, 245);
            ringG.circle(0, 0, 11);
            ringG.stroke();
            const ringOp = tipRing.addComponent(UIOpacity);
            ringOp.opacity = 210;
            tween(tipRing).to(0.75, { scale: new Vec3(1.7, 1.7, 1) }).to(0.01, { scale: new Vec3(1, 1, 1) }).union().repeatForever().start();
            tween(ringOp).to(0.75, { opacity: 0 }).to(0.01, { opacity: 210 }).union().repeatForever().start();

            // ── 羽翼装饰（握把区两条斜线） ──────────────────────────────
            const makeFeather = (name: string, angle: number) => {
                const fn = new Node(name);
                fn.setParent(cueRig);
                fn.setPosition(-26, 0, 0);
                fn.angle = angle;
                fn.addComponent(UITransform).setContentSize(20, 2);
                const fg = fn.addComponent(Graphics);
                fg.fillColor = new Color(255, 195, 90, 185);
                fg.roundRect(-10, -1, 20, 2, 1);
                fg.fill();
                const fop = fn.addComponent(UIOpacity);
                fop.opacity = 160;
                tween(fop).to(0.9, { opacity: 240 }).to(0.9, { opacity: 120 }).union().repeatForever().start();
            };
            makeFeather(`runtime_shop_fx_feather1_${cue.id}`, 32);
            makeFeather(`runtime_shop_fx_feather2_${cue.id}`, -32);

            // ── 6粒火星（白热/橙/金/深红，分散在轴体） ─────────────────
            const fly = (n: Node, sx: number, sy: number, ex: number, ey: number, delay: number, dur: number) => {
                const op = n.getComponent(UIOpacity) || n.addComponent(UIOpacity);
                op.opacity = 215;
                tween(n).delay(delay).to(dur, { position: new Vec3(ex, ey, 0) }).set({ position: new Vec3(sx, sy, 0) }).union().repeatForever().start();
                tween(op).delay(delay).to(dur, { opacity: 15 }).set({ opacity: 215 }).union().repeatForever().start();
            };
            fly(createPanel(cueRig, `runtime_shop_fx_e1_${cue.id}`, 9, 9,  102,  4,  new Color(255, 250, 200, 235), 4), 102,  4,  134, 16, 0,    0.70);
            fly(createPanel(cueRig, `runtime_shop_fx_e2_${cue.id}`, 7, 7,   90, -5,  new Color(255, 165, 70,  220), 3),  90, -5,  126,  2, 0.13, 0.82);
            fly(createPanel(cueRig, `runtime_shop_fx_e3_${cue.id}`, 5, 5,   80,  5,  new Color(255,  92, 30,  200), 2),  80,  5,  116, 20, 0.27, 0.95);
            fly(createPanel(cueRig, `runtime_shop_fx_e4_${cue.id}`, 6, 6,   70, -3,  new Color(255, 220, 120, 215), 3),  70, -3,  108,  8, 0.42, 0.78);
            fly(createPanel(cueRig, `runtime_shop_fx_e5_${cue.id}`, 4, 4,  112,  2,  new Color(255, 255, 235, 190), 2), 112,  2,  140, 12, 0.06, 0.62);
            fly(createPanel(cueRig, `runtime_shop_fx_e6_${cue.id}`, 5, 5,   60,  3,  new Color(255, 135, 50,  205), 2),  60,  3,  100, 18, 0.55, 0.88);

            // ── 卡片整体金边脉冲光晕 ────────────────────────────────────
            const cardGlow = new Node(`runtime_shop_phx_cardglow_${cue.id}`);
            cardGlow.setParent(row);
            cardGlow.addComponent(UITransform).setContentSize(906, 132);
            const cgG = cardGlow.addComponent(Graphics);
            cgG.lineWidth = 4;
            cgG.strokeColor = new Color(255, 200, 55, 200);
            cgG.roundRect(-453, -66, 906, 132, 14);
            cgG.stroke();
            const cgOp = cardGlow.addComponent(UIOpacity);
            cgOp.opacity = 80;
            tween(cgOp).to(1.1, { opacity: 220 }).to(1.1, { opacity: 60 }).union().repeatForever().start();
        }

        // ── 4. 未解锁蒙层：半透明深色遮罩 + 锁图标 ──────────────────────
        if (!hasOwned) {
            // 遮罩层（Graphics）
            const lockOverlay = new Node(`runtime_shop_lock_overlay_${cue.id}`);
            lockOverlay.setParent(preview);
            lockOverlay.setPosition(0, 0, 0);
            lockOverlay.addComponent(UITransform).setContentSize(258, 78);
            const overlayG = lockOverlay.addComponent(Graphics);
            overlayG.fillColor = new Color(8, 14, 26, 175);
            overlayG.roundRect(-129, -39, 258, 78, 12);
            overlayG.fill();

            // 锁图标（单独 Graphics 节点，Graphics 和 Label 不能共存于同一节点）
            const lockIcon = new Node(`runtime_shop_lock_icon_${cue.id}`);
            lockIcon.setParent(preview);
            lockIcon.setPosition(0, 0, 0);
            lockIcon.addComponent(UITransform).setContentSize(36, 36);
            const lockG = lockIcon.addComponent(Graphics);
            lockG.lineWidth = 3;
            lockG.strokeColor = new Color(200, 200, 210, 220);
            lockG.arc(0, 2, 8, Math.PI, 0, false);
            lockG.stroke();
            lockG.fillColor = new Color(200, 200, 210, 210);
            lockG.roundRect(-9, -10, 18, 14, 3);
            lockG.fill();
        }

        // ── 稀有度角标（背景和文字分离为两个节点）────────────────────────
        const tagNode = new Node(`runtime_shop_tag_${cue.id}`);
        tagNode.setParent(row);
        tagNode.setPosition(-395, 50, 0);
        tagNode.addComponent(UITransform).setContentSize(56, 22);
        // 背景子节点（Graphics）
        const tagBgNode = new Node(`runtime_shop_tag_bg_${cue.id}`);
        tagBgNode.setParent(tagNode);
        tagBgNode.addComponent(UITransform).setContentSize(56, 22);
        const tagBg = tagBgNode.addComponent(Graphics);
        tagBg.fillColor = new Color(rarity.tagColor.r, rarity.tagColor.g, rarity.tagColor.b, 38);
        tagBg.roundRect(-28, -11, 56, 22, 5);
        tagBg.fill();
        tagBg.strokeColor = new Color(rarity.tagColor.r, rarity.tagColor.g, rarity.tagColor.b, 160);
        tagBg.lineWidth = 1;
        tagBg.roundRect(-28, -11, 56, 22, 5);
        tagBg.stroke();
        // 文字子节点（Label）
        const tagTextNode = new Node(`runtime_shop_tag_text_${cue.id}`);
        tagTextNode.setParent(tagNode);
        tagTextNode.addComponent(UITransform).setContentSize(56, 22);
        const tagLabel = tagTextNode.addComponent(Label);
        tagLabel.string = rarity.tag;
        tagLabel.fontSize = 14;
        tagLabel.lineHeight = 18;
        tagLabel.color = rarity.tagColor;
        tagLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
        tagLabel.verticalAlign = Label.VerticalAlign.CENTER;
        tagLabel.useSystemFont = true;
        tagLabel.fontFamily = "";

        // ── 球杆名称（稀有度着色）─────────────────────────────────────────
        const infoTextX = 26;
        const infoTextW = 224;
        const nameLabel = createLabel(host, row, `runtime_shop_name_${cue.id}`, cue.name, infoTextX, 24, 30, infoTextW);
        nameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        nameLabel.verticalAlign = Label.VerticalAlign.CENTER;
        nameLabel.enableWrapText = false;
        nameLabel.overflow = Label.Overflow.CLAMP;
        nameLabel.outlineWidth = 0;
        nameLabel.shadowColor = new Color(0, 0, 0, 0);
        nameLabel.color = rarity.nameColor;

        // ── 3. 力量方块可视化 ─────────────────────────────────────────────
        const blockStr = getPowerBlockStr(rarity.powerFill);
        const powerText = hasOwned
            ? `力量 ${blockStr}  ${theme.accent} · Lv.${cueLevel}`
            : `力量 ${blockStr}  ${theme.accent}`;
        const powerLabel = createLabel(host, row, `runtime_shop_power_${cue.id}`, powerText, infoTextX, -4, 20, infoTextW);
        powerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        powerLabel.verticalAlign = Label.VerticalAlign.CENTER;
        powerLabel.enableWrapText = false;
        powerLabel.overflow = Label.Overflow.CLAMP;
        powerLabel.lineHeight = 24;
        powerLabel.outlineWidth = 0;
        powerLabel.shadowColor = new Color(0, 0, 0, 0);
        powerLabel.color = rarity.nameColor;

        // ── 解锁条件检查 ──────────────────────────────────────────────────
        const unlockStatus = hasOwned ? { locked: false, reason: "" } : getCueUnlockStatus(cue.name);
        const isLocked = unlockStatus.locked;

        // ── 价格 / 条件标签 ───────────────────────────────────────────────
        let priceText: string;
        let priceColor: Color;
        if (hasOwned) {
            if (canUpgrade) {
                priceText = `Lv.${cueLevel} → Lv.${cueLevel + 1}  升级${upgradeCost}金币`;
                priceColor = new Color(224, 192, 110, 255);
            } else {
                priceText = `Lv.${cueLevel} 已满级`;
                priceColor = new Color(120, 214, 162, 255);
            }
        } else if (isLocked) {
            priceText = unlockStatus.reason;
            priceColor = new Color(180, 140, 80, 200);
        } else {
            priceText = cue.price > 0 ? `${cue.price} 金币` : "免费";
            priceColor = new Color(255, 210, 80, 255);
        }
        const priceFontSize = hasOwned ? 17 : (isLocked ? 18 : 28);
        const priceLabel = createLabel(host, row, `runtime_shop_price_${cue.id}`, priceText, 120, -28, priceFontSize, 220);
        priceLabel.enableWrapText = false;
        priceLabel.overflow = Label.Overflow.CLAMP;
        priceLabel.outlineWidth = 0;
        priceLabel.shadowColor = new Color(0, 0, 0, 0);
        priceLabel.color = priceColor;

        // ── 操作按钮 ──────────────────────────────────────────────────────
        const actionText = isEquipped ? "使用中" : (hasOwned ? "装备" : (isLocked ? "条件未达" : "购买"));
        const actionBtnWidth = hasOwned ? 110 : 156;
        const actionBtnX = hasOwned ? 386 : 342;
        const actionBtn = createButton(row, `runtime_shop_action_${cue.id}`, actionText, actionBtnWidth, 58, actionBtnX, 0, () => {
            host.playEffect("btn_press");
            if (isEquipped) {
                host.showTips(`${cue.name} 已在使用`);
                return;
            }
            if (hasOwned) {
                equipCue(cue.name);
                host.showTips(`已装备 ${cue.name}`);
                refresh();
                return;
            }
            if (isLocked) {
                trackCuePurchase(cue.id, false, "locked", cue.price);
                host.showTips(`解锁条件：${unlockStatus.reason}`);
                return;
            }
            const ret = buyCue(cue.name);
            if (!ret.ok) {
                trackCuePurchase(cue.id, false, ret.reason || "failed", cue.price);
                if (ret.reason === "coin_not_enough") {
                    host.showTips(`金币不足（当前 ${ret.balance}）`);
                } else if (ret.reason === "achievement_required") {
                    host.showTips(`需先解锁成就：${(ret as any).requiredName}`);
                } else {
                    host.showTips("购买失败，请重试");
                }
                return;
            }
            trackCuePurchase(cue.id, true, ret.reason || "bought", cue.price);
            host.showTips(`购买成功并已装备：${cue.name}（消耗 ${ret.cost} 金币，余额 ${ret.balance}）`);
            refresh();
        });
        if (hasOwned) {
            const upgradeBtn = createButton(row, `runtime_shop_upgrade_${cue.id}`, canUpgrade ? "升级" : "满级", 96, 52, 270, 0, () => {
                host.playEffect("btn_press");
                if (!canUpgrade) {
                    trackCueUpgrade(cue.id, false, "max_level", cueLevel, cueLevel, 0);
                    host.showTips(`${cue.name} 已满级`);
                    return;
                }
                const ret = upgradeCue(cue.name);
                if (!ret.ok) {
                    trackCueUpgrade(cue.id, false, "coin_not_enough", cueLevel, cueLevel, upgradeCost);
                    host.showTips(`金币不足，升级需要 ${upgradeCost} 金币`);
                    return;
                }
                trackCueUpgrade(cue.id, true, "upgraded", cueLevel, ret.newLevel, ret.cost);
                host.showTips(`${cue.name} 升级至 Lv.${ret.newLevel}（消耗 ${ret.cost} 金币，余额 ${ret.balance}）`);
                refresh();
            });
            if (canUpgrade) {
                drawRoundRect(upgradeBtn, 96, 52, 15, new Color(36, 72, 130, 245), new Color(108, 176, 255, 220), 2);
            } else {
                drawRoundRect(upgradeBtn, 96, 52, 15, new Color(32, 44, 54, 240), new Color(110, 128, 145, 160), 2);
                const maxLbl = upgradeBtn.getChildByName(`runtime_shop_upgrade_${cue.id}_label`)?.getComponent(Label);
                if (maxLbl) maxLbl.color = new Color(152, 168, 188, 220);
            }
        }
        // 装备中按钮绿色；条件未达按钮灰色
        if (isEquipped) {
            drawRoundRect(actionBtn, actionBtnWidth, 58, 16, new Color(28, 100, 60, 240), new Color(80, 220, 130, 200), 2);
        } else if (isLocked) {
            drawRoundRect(actionBtn, actionBtnWidth, 58, 16, new Color(30, 30, 40, 240), new Color(100, 100, 120, 150), 2);
            const lockLbl = actionBtn.getChildByName(`runtime_shop_action_${cue.id}_label`)?.getComponent(Label);
            if (lockLbl) lockLbl.color = new Color(140, 140, 160, 200);
        }

        // ── 新球杆专属特效预览 ────────────────────────────────────────
        if (cue.name === "黑曜球杆") {
            // 暗金高光脉冲
            const darkBar = createPanel(cueRig, `runtime_shop_fx_dark_${cue.id}`, 110, 2, 46, -3, new Color(220, 185, 80, 255), 1);
            const darkOp = darkBar.getComponent(UIOpacity) || darkBar.addComponent(UIOpacity);
            darkOp.opacity = 40;
            tween(darkOp).to(1.2, { opacity: 180 }).to(1.2, { opacity: 30 }).union().repeatForever().start();
        } else if (cue.name === "冰霜球杆") {
            // 冰蓝闪光粒子
            const iceGem = new Node(`runtime_shop_fx_ice_${cue.id}`);
            iceGem.setParent(cueRig);
            iceGem.setPosition(120, 0, 0);
            iceGem.addComponent(UITransform).setContentSize(20, 20);
            const iceG = iceGem.addComponent(Graphics);
            iceG.lineWidth = 2;
            iceG.strokeColor = new Color(180, 240, 255, 250);
            iceG.moveTo(-6, 0); iceG.lineTo(6, 0);
            iceG.moveTo(0, -6); iceG.lineTo(0, 6);
            iceG.moveTo(-4, -4); iceG.lineTo(4, 4);
            iceG.moveTo(4, -4); iceG.lineTo(-4, 4);
            iceG.stroke();
            const iceOp = iceGem.addComponent(UIOpacity);
            iceOp.opacity = 200;
            tween(iceGem).to(1.0, { scale: new Vec3(1.5, 1.5, 1) }).to(0.01, { scale: new Vec3(1, 1, 1) }).union().repeatForever().start();
            tween(iceOp).to(1.0, { opacity: 40 }).to(0.01, { opacity: 200 }).union().repeatForever().start();
        } else if (cue.name === "极光球杆") {
            // 极光绿波纹扫过
            const auroraFx = createPanel(cueRig, `runtime_shop_fx_aurora_${cue.id}`, 32, 5, -108, 0, new Color(80, 255, 200, 240), 2);
            const auroraOp = auroraFx.getComponent(UIOpacity) || auroraFx.addComponent(UIOpacity);
            auroraOp.opacity = 0;
            tween(auroraFx)
                .set({ position: new Vec3(-108, 0, 0) })
                .call(() => { auroraOp.opacity = 200; })
                .to(0.7, { position: new Vec3(130, 0, 0) })
                .call(() => { auroraOp.opacity = 0; })
                .delay(0.8)
                .union().repeatForever().start();
        } else if (cue.name === "烈焰球杆") {
            // 红色火星
            const flyFlame = (n: Node, sx: number, sy: number, ex: number, ey: number, delay: number, dur: number) => {
                const op = n.getComponent(UIOpacity) || n.addComponent(UIOpacity);
                op.opacity = 210;
                tween(n).delay(delay).to(dur, { position: new Vec3(ex, ey, 0) }).set({ position: new Vec3(sx, sy, 0) }).union().repeatForever().start();
                tween(op).delay(delay).to(dur, { opacity: 15 }).set({ opacity: 210 }).union().repeatForever().start();
            };
            flyFlame(createPanel(cueRig, `runtime_shop_fx_f1_${cue.id}`, 7, 7, 100, 4,  new Color(255, 80,  20, 230), 3), 100, 4,  130, 16, 0,    0.60);
            flyFlame(createPanel(cueRig, `runtime_shop_fx_f2_${cue.id}`, 5, 5,  88, -4, new Color(255, 160, 40, 210), 2),  88, -4, 120,  8, 0.18, 0.72);
            flyFlame(createPanel(cueRig, `runtime_shop_fx_f3_${cue.id}`, 6, 6, 112, 2,  new Color(255, 240, 80, 200), 2), 112, 2,  140, 14, 0.35, 0.55);
        } else if (cue.name === "暗夜球杆") {
            // 紫色脉冲光环
            const nightRing = new Node(`runtime_shop_fx_night_${cue.id}`);
            nightRing.setParent(cueRig);
            nightRing.setPosition(120, 0, 0);
            nightRing.addComponent(UITransform).setContentSize(30, 30);
            const nrG = nightRing.addComponent(Graphics);
            nrG.lineWidth = 2;
            nrG.strokeColor = new Color(180, 60, 255, 240);
            nrG.circle(0, 0, 11);
            nrG.stroke();
            const nrOp = nightRing.addComponent(UIOpacity);
            nrOp.opacity = 220;
            tween(nightRing).to(0.8, { scale: new Vec3(1.8, 1.8, 1) }).to(0.01, { scale: new Vec3(1, 1, 1) }).union().repeatForever().start();
            tween(nrOp).to(0.8, { opacity: 20 }).to(0.01, { opacity: 220 }).union().repeatForever().start();
            // 暗夜卡片深紫边框光晕
            const nightGlow = new Node(`runtime_shop_nightglow_${cue.id}`);
            nightGlow.setParent(row);
            nightGlow.addComponent(UITransform).setContentSize(906, 132);
            const ngG = nightGlow.addComponent(Graphics);
            ngG.lineWidth = 3;
            ngG.strokeColor = new Color(160, 50, 240, 190);
            ngG.roundRect(-453, -66, 906, 132, 14);
            ngG.stroke();
            const ngOp = nightGlow.addComponent(UIOpacity);
            ngOp.opacity = 60;
            tween(ngOp).to(1.0, { opacity: 200 }).to(1.0, { opacity: 50 }).union().repeatForever().start();
        }
    });
}

function createTopBar(host: any, indexNode: Node) {
    const profile = loadProfile();
    // 极简全宽顶栏：不放个人信息（移入右侧面板），只保留标题、金币、功能按钮
    const bar = createPanel(indexNode, "runtime_top_bar", 1280, 72, 0, 324, new Color(8, 18, 34, 236), 0, new Color(255, 255, 255, 0));

    // 底部分割线
    const borderNode = new Node("runtime_topbar_border");
    borderNode.setParent(bar);
    borderNode.setPosition(0, -36, 0);
    borderNode.addComponent(UITransform).setContentSize(1280, 2);
    const borderG = borderNode.addComponent(Graphics);
    borderG.fillColor = new Color(255, 255, 255, 30);
    borderG.rect(-640, -1, 1280, 2);
    borderG.fill();

    // 左：游戏 Logo（阴影层 + 亮色主体 + 金色下划线 + 呼吸动效）
    const logoRoot = new Node("runtime_topbar_logo_root");
    logoRoot.setParent(bar);
    logoRoot.setPosition(-530, 2, 0);
    logoRoot.addComponent(UITransform).setContentSize(240, 56);

    // 阴影层（偏移 2,-2，深蓝）
    const logoShadowNode = new Node("runtime_topbar_logo_shadow");
    logoShadowNode.setParent(logoRoot);
    logoShadowNode.setPosition(2, -2, 0);
    logoShadowNode.addComponent(UITransform).setContentSize(240, 46);
    const logoShadowL = logoShadowNode.addComponent(Label);
    logoShadowL.string = "动感桌球";
    logoShadowL.fontSize = 32;
    logoShadowL.useSystemFont = true;
    logoShadowL.horizontalAlign = Label.HorizontalAlign.CENTER;
    logoShadowL.color = new Color(0, 20, 60, 200);

    // 主体文字（电光蓝白）
    const logoMainNode = new Node("runtime_topbar_logo_main");
    logoMainNode.setParent(logoRoot);
    logoMainNode.setPosition(0, 0, 0);
    logoMainNode.addComponent(UITransform).setContentSize(240, 46);
    const logoMainL = logoMainNode.addComponent(Label);
    logoMainL.string = "动感桌球";
    logoMainL.fontSize = 32;
    logoMainL.useSystemFont = true;
    logoMainL.horizontalAlign = Label.HorizontalAlign.CENTER;
    logoMainL.color = new Color(160, 232, 255, 255);

    // 金色装饰下划线
    const logoLineNode = new Node("runtime_topbar_logo_line");
    logoLineNode.setParent(logoRoot);
    logoLineNode.setPosition(0, -22, 0);
    logoLineNode.addComponent(UITransform).setContentSize(176, 3);
    const logoLineG = logoLineNode.addComponent(Graphics);
    logoLineG.fillColor = new Color(255, 196, 52, 230);
    logoLineG.rect(-88, -1.5, 176, 3);
    logoLineG.fill();

    // 呼吸光感
    const logoOp = logoMainNode.getComponent(UIOpacity) || logoMainNode.addComponent(UIOpacity);
    tween(logoOp).to(1.6, { opacity: 210 }).to(1.6, { opacity: 255 }).union().repeatForever().start();

    // ── 右侧功能区统一布局（从右往左，间距12px）──────────────────
    // 赛季入口 / 排行榜 / 商城 / 金币
    const COIN_W = 220, BTN_W = 116, GAP = 12;
    const seasonX = 510;
    const rankX   = seasonX - BTN_W - GAP;
    const shopX   = rankX - BTN_W - GAP;
    const coinX   = shopX - BTN_W / 2 - GAP - COIN_W / 2;

    // 金币面板（含倒计时/领取行）
    const now = Date.now();
    const lastClaimAt = Number(sys.localStorage.getItem(FREE_COIN_LAST_CLAIM_KEY) || 0);
    const remainMs = Math.max(0, FREE_COIN_COOLDOWN_MS - (now - lastClaimAt));
    const remainMin = Math.ceil(remainMs / 60000);
    const canClaim = remainMs <= 0;

    const coinPanel = createPanel(bar, "runtime_coin_bg", COIN_W, 46, coinX, 2,
        new Color(26, 58, 18, 224), 12, new Color(90, 200, 50, 70));
    // 金币数量（上移4px给副行腾空间）
    const coinLabel = createLabel(host, bar, "runtime_coin_label", `💰 ${profile.coin}`, coinX, 10, 20, COIN_W - 10);
    coinLabel.color = new Color(220, 255, 170, 255);
    // 副行：冷却倒计时 或 "可领 +N"
    const subText = canClaim ? `可领 +${FREE_COIN_CLAIM_AMOUNT}` : `⏱ ${remainMin}m 后可领`;
    const subLbl = createLabel(host, bar, "runtime_coin_sub_label", subText, coinX, -10, 13, COIN_W - 10);
    subLbl.color = canClaim ? new Color(255, 220, 80, 230) : new Color(160, 190, 160, 170);
    // 整个面板可点击
    coinPanel.addComponent(Button);
    coinPanel.on(Button.EventType.CLICK, () => {
        host.playEffect("btn_press");
        const nowTick = Date.now();
        const last = Number(sys.localStorage.getItem(FREE_COIN_LAST_CLAIM_KEY) || 0);
        const remain = Math.max(0, FREE_COIN_COOLDOWN_MS - (nowTick - last));
        if (remain > 0) {
            const mins = Math.ceil(remain / 60000);
            host.showTips(`冷却中，请 ${mins} 分钟后再领`);
            return;
        }
        addCoin(FREE_COIN_CLAIM_AMOUNT, "home_free_ad_reward");
        sys.localStorage.setItem(FREE_COIN_LAST_CLAIM_KEY, `${nowTick}`);
        setupHomeScene(host);
    }, host);
    if (canClaim) {
        // 可领时金币面板加金色边框+闪烁提示
        drawRoundRect(coinPanel, COIN_W, 46, 12, new Color(26, 58, 18, 224), new Color(255, 196, 52, 200));
        const panelOp = coinPanel.getComponent(UIOpacity) || coinPanel.addComponent(UIOpacity);
        tween(panelOp).to(1.0, { opacity: 200 }).to(1.0, { opacity: 255 }).union().repeatForever().start();
    }

    // 商城按钮
    createButton(bar, "runtime_shop_btn", "商城", BTN_W, 46, shopX, 2, () => {
        host.playEffect("btn_press");
        sys.localStorage.setItem(SHOP_SCENE_FLAG_KEY, "1");
        safeLoadScene(host, "Scene_ModeSelect");
    });

    createButton(bar, "runtime_season_btn", "赛季", BTN_W, 46, seasonX, 2, () => {
        host.playEffect("btn_press");
        showRankedSeasonPanel(host, indexNode, "topbar");
    });

    // 排行榜按钮
    createButton(bar, "runtime_rank_btn", "排行榜", BTN_W, 46, rankX, 2, () => {
        host.playEffect("btn_press");
        showLeaderboardModal(host, indexNode, "topbar");
    });

    // 新手引导入口（移至标题旁，方便新手快速找到）
    const tutTopBtn = createButton(bar, "runtime_topbar_tut_btn", "新手引导", 110, 34, -358, 2, () => {
        host.playEffect("btn_press");
        sys.localStorage.removeItem(TUTORIAL_DONE_KEY);
        showTutorialOverlay(host, indexNode);
    });
    drawRoundRect(tutTopBtn, 110, 34, 10, new Color(14, 26, 52, 200), new Color(80, 120, 200, 140));
    const tutTopLbl = tutTopBtn.getChildByName("runtime_topbar_tut_btn_label")?.getComponent(Label);
    if (tutTopLbl) { tutTopLbl.fontSize = 15; tutTopLbl.color = new Color(160, 200, 255, 210); }
}

function showRankedSeasonPanel(host: any, indexNode: Node, source = "unknown") {
    const existing = indexNode.getChildByName("runtime_ranked_season_root");
    if (existing) {
        safeDestroyNode(existing);
        return;
    }
    trackPanelOpen("ranked_season_panel", source);

    const season = getRankedSeasonInfo();
    const root = new Node("runtime_ranked_season_root");
    root.setParent(indexNode);
    root.setPosition(0, 0, 160);
    root.addComponent(UITransform).setContentSize(1280, 720);

    const mask = createPanel(root, "runtime_ranked_season_mask", 1280, 720, 0, 0, new Color(0, 0, 0, 180), 0);
    mask.addComponent(Button);
    mask.on(Button.EventType.CLICK, () => { safeDestroyNode(root); });

    const panel = createPanel(root, "runtime_ranked_season_panel", 660, 520, 0, 8, new Color(12, 24, 48, 248), 20, new Color(110, 150, 255, 120));
    createLabel(host, panel, "runtime_ranked_season_title", `${season.title} 排位赛季`, 0, 220, 30, 520).color = new Color(255, 220, 90, 255);
    const subLbl = createLabel(host, panel, "runtime_ranked_season_sub",
        `剩余 ${season.daysLeft} 天 · 赛季按当前最高段位发放奖励`, 0, 188, 18, 540);
    subLbl.color = new Color(166, 200, 230, 220);

    const hero = createPanel(panel, "runtime_ranked_season_hero", 590, 120, 0, 104, new Color(24, 42, 82, 228), 16, new Color(120, 170, 255, 140));
    createLabel(host, hero, "runtime_ranked_season_tier", `当前段位：${season.currentTierName}`, -150, 28, 24, 220).horizontalAlign = Label.HorizontalAlign.LEFT;
    const curRewardLbl = createLabel(host, hero, "runtime_ranked_season_reward", `赛季奖励：${season.currentReward}`, -150, -4, 18, 320);
    curRewardLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    curRewardLbl.color = new Color(255, 220, 100, 255);
    const nextText = season.nextTierName
        ? `再得 ${season.pointsToNext} 分可升 ${season.nextTierName}\n下档奖励：${season.nextReward}`
        : "已达本赛季最高段位\n继续冲榜守住白金身份";
    const nextLbl = createLabel(host, hero, "runtime_ranked_season_next", nextText, 136, 8, 16, 230);
    nextLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    nextLbl.lineHeight = 22;
    nextLbl.color = new Color(188, 214, 245, 215);

    const barBg = createPanel(hero, "runtime_ranked_season_bar_bg", 540, 12, 0, -42, new Color(8, 16, 32, 220), 6, new Color(255, 255, 255, 20));
    const fillW = Math.max(12, Math.round(534 * season.progressRatio));
    createPanel(barBg, "runtime_ranked_season_bar_fill", fillW, 8, -(534 - fillW) / 2, 0, new Color(130, 164, 255, 235), 4);

    createLabel(host, panel, "runtime_ranked_season_reward_title", "段位奖励预览", 0, 34, 21, 300).color = new Color(226, 236, 248, 235);
    const listArea = createPanel(panel, "runtime_ranked_season_list_area", 590, 248, 0, -88, new Color(10, 20, 38, 180), 14, new Color(96, 138, 220, 60));
    const rowH = 34;
    const rowGap = 6;
    const topY = 248 / 2 - 22;

    season.rewards.forEach((reward, index) => {
        const y = topY - index * (rowH + rowGap);
        const isCurrent = reward.tierId === season.currentTierId;
        const row = createPanel(listArea, `runtime_ranked_season_row_${reward.tierId}`, 576, rowH, 0, y,
            isCurrent ? new Color(56, 72, 120, 236) : new Color(20, 34, 62, 220),
            12,
            isCurrent ? new Color(255, 210, 90, 180) : new Color(110, 150, 210, 70));
        const tierLbl = createLabel(host, row, `runtime_ranked_season_row_tier_${reward.tierId}`, reward.tierName, -220, 0, 16, 110);
        tierLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        tierLbl.color = isCurrent ? new Color(255, 224, 120, 255) : new Color(200, 216, 236, 220);
        const rewardLbl = createLabel(host, row, `runtime_ranked_season_row_reward_${reward.tierId}`,
            `${reward.rewardTitle}  +${reward.rewardCoin}金币`, -10, 0, 15, 310);
        rewardLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        rewardLbl.color = new Color(180, 206, 232, 220);
        const tagLbl = createLabel(host, row, `runtime_ranked_season_row_tag_${reward.tierId}`,
            isCurrent ? "当前奖励" : season.nextTierName === reward.tierName ? "下一档" : "", 208, 0, 14, 96);
        tagLbl.color = isCurrent ? new Color(255, 220, 90, 255) : new Color(140, 190, 255, 220);
    });

    createButton(panel, "runtime_ranked_season_settle", "结算页", 150, 44, -90, -222, () => {
        host.playEffect("btn_press");
        showRankedSeasonSettlementPanel(host, indexNode, "ranked_season_panel");
    });
    createButton(panel, "runtime_ranked_season_close", "关闭", 150, 44, 90, -222, () => {
        host.playEffect("btn_press");
        safeDestroyNode(root);
    });
}

function showRankedSeasonSettlementPanel(host: any, indexNode: Node, source = "unknown") {
    const existing = indexNode.getChildByName("runtime_ranked_settlement_root");
    if (existing) {
        safeDestroyNode(existing);
        return;
    }
    trackPanelOpen("ranked_settlement_panel", source);

    const settlement = getRankedSeasonSettlementInfo();
    const root = new Node("runtime_ranked_settlement_root");
    root.setParent(indexNode);
    root.setPosition(0, 0, 180);
    root.addComponent(UITransform).setContentSize(1280, 720);

    const mask = createPanel(root, "runtime_ranked_settlement_mask", 1280, 720, 0, 0, new Color(0, 0, 0, 180), 0);
    mask.addComponent(Button);
    mask.on(Button.EventType.CLICK, () => { safeDestroyNode(root); });

    const panel = createPanel(root, "runtime_ranked_settlement_panel", 620, 460, 0, 4, new Color(12, 20, 42, 248), 20, new Color(255, 214, 80, 90));
    createLabel(host, panel, "runtime_ranked_settlement_title", `${settlement.title} 结算页`, 0, 178, 30, 520).color = new Color(255, 220, 90, 255);
    const subText = settlement.claimed
        ? "本赛季结算奖励已领取"
        : settlement.canClaim
            ? "赛季已结束 · 可领取一次结算奖励"
            : `剩余 ${settlement.daysLeft} 天 · 赛季结束后可领取`;
    const subLbl = createLabel(host, panel, "runtime_ranked_settlement_sub", subText, 0, 146, 17, 520);
    subLbl.color = settlement.claimed
        ? new Color(150, 204, 170, 220)
        : settlement.canClaim
            ? new Color(255, 220, 120, 230)
            : new Color(166, 196, 228, 220);

    const hero = createPanel(panel, "runtime_ranked_settlement_hero", 540, 126, 0, 56, new Color(24, 38, 74, 230), 16, new Color(120, 164, 255, 120));
    const peakLbl = createLabel(host, hero, "runtime_ranked_settlement_peak", `本赛季最高：${settlement.peakTierName} · ${settlement.peakScore}分`, 0, 28, 23, 460);
    peakLbl.color = new Color(226, 236, 248, 245);
    const rewardLbl = createLabel(host, hero, "runtime_ranked_settlement_reward", `结算奖励：${settlement.rewardTitle} +${settlement.rewardCoin}金币`, 0, -8, 20, 480);
    rewardLbl.color = new Color(255, 220, 100, 255);
    const stateLbl = createLabel(host, hero, "runtime_ranked_settlement_state",
        settlement.claimed ? "状态：已领取" : settlement.canClaim ? "状态：可领取" : "状态：未到领取时间", 0, -40, 16, 260);
    stateLbl.color = settlement.claimed
        ? new Color(140, 230, 160, 230)
        : settlement.canClaim
            ? new Color(255, 220, 120, 230)
            : new Color(160, 204, 255, 220);

    const noteLines = [
        "1. 结算按本赛季最高积分段位计算",
        "2. 仅支持领取最近一个已结束赛季的奖励",
        "3. 领取后金币立即到账",
    ];
    noteLines.forEach((text, index) => {
        const noteLbl = createLabel(host, panel, `runtime_ranked_settlement_note_${index}`, text, 0, -42 - index * 28, 16, 460);
        noteLbl.color = new Color(154, 182, 210, 205);
    });

    // Top-right close button (X), doesn't overlap content
    createButton(panel, "runtime_ranked_settlement_close", "✕", 44, 44, 276, 194, () => {
        host.playEffect("btn_press");
        safeDestroyNode(root);
    });

    const claimText = settlement.claimed ? "已领取" : settlement.canClaim ? `领取 +${settlement.rewardCoin}` : "未到领取时间";
    createButton(panel, "runtime_ranked_settlement_claim", claimText, 220, 48, 0, -176, () => {
        host.playEffect("btn_press");
        const ret = claimRankedSeasonReward();
        if (!ret.ok) {
            if (ret.reason === "already_claimed") host.showTips("本赛季奖励已领取");
            else if (ret.reason === "season_not_finished") host.showTips("赛季未结束，暂不可领取");
            else host.showTips("领取失败，请稍后重试");
            trackSeasonRewardClaim(false, ret.reason || "failed", ret.settlement?.seasonId || settlement.seasonId, ret.settlement?.rewardCoin || settlement.rewardCoin);
            safeDestroyNode(root);
            showRankedSeasonSettlementPanel(host, indexNode, "claim_failed_refresh");
            return;
        }
        trackSeasonRewardClaim(true, "claimed", ret.settlement.seasonId, ret.settlement.rewardCoin);
        host.showTips(`赛季奖励到账：${ret.settlement.rewardTitle} +${ret.settlement.rewardCoin}金币`);
        safeDestroyNode(root);
        setupHomeScene(host);
        showRankedSeasonSettlementPanel(host, indexNode, "claim_success_refresh");
    });
}

function createDashboardPanel(host: any, indexNode: Node) {
    const profile = loadProfile();
    const growth = getGrowthSnapshot();
    // 右栏：玩家面板 460×580，紧贴顶栏下方居右
    const panel = createPanel(indexNode, "runtime_growth_panel", 460, 580, 330, -28, new Color(14, 32, 58, 228), 18, new Color(255, 255, 255, 44));

    // ── 个人资料区 ──────────────────────────────────────────────────
    // 头像 x=-165 radius=26 → 右边缘=-139；文字左边缘留6px → 从-133开始，width=220 → 中心=-23
    createAvatarBadge(host, panel, "runtime_profile_avatar", profile, -165, 252, 52);

    const hasNickname = !!normalizeNicknameInput(profile.nickname || "");
    const displayName = hasNickname ? getDisplayNickname(profile) : "点击设置昵称";
    const nameLabel = createLabel(host, panel, "runtime_profile_name", displayName, -23, 265, hasNickname ? 22 : 19, 220);
    nameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    nameLabel.color = hasNickname ? new Color(246, 252, 255, 255) : new Color(255, 214, 100, 255);

    const winStreak = profile.winStreak || 0;
    const streakText = winStreak >= 3 ? ` 🔥连胜${winStreak}` : winStreak > 0 ? ` 连胜${winStreak}` : "";
    const subLabel = createLabel(host, panel, "runtime_profile_sub",
        `${profile.cueName}${streakText}`, -23, 241, 15, 220);
    subLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    subLabel.color = winStreak >= 3 ? new Color(255, 214, 80, 255) : new Color(182, 212, 238, 255);

    const editBtnText = hasNickname ? "编辑" : "去设置";
    const editBtn = createButton(panel, "runtime_profile_edit", editBtnText, 92, 30, 170, 257, () => {
        host.playEffect("btn_press");
        showProfileEditor(host, indexNode);
    });
    if (!hasNickname) {
        drawRoundRect(editBtn, 92, 30, 12, new Color(120, 72, 8, 240), new Color(255, 200, 60, 255));
        const editLbl = editBtn.getChildByName("runtime_profile_edit_label")?.getComponent(Label);
        if (editLbl) editLbl.color = new Color(255, 248, 210, 255);
        const editOp = editBtn.getComponent(UIOpacity) || editBtn.addComponent(UIOpacity);
        tween(editOp).to(0.9, { opacity: 180 }).to(0.9, { opacity: 255 }).union().repeatForever().start();
    }

    // ── 段位与积分 ──────────────────────────────────────────────────
    const rankedScore = getRankedScore();
    const rankedTier = getRankedTierDef(rankedScore);
    const hx = rankedTier.color.replace("#", "");
    const rankedInfoLbl = createLabel(host, panel, "runtime_profile_ranked",
        `${rankedTier.name}  ·  ${rankedScore}分`, -23, 218, 16, 220);
    rankedInfoLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    rankedInfoLbl.color = new Color(
        parseInt(hx.substring(0, 2), 16),
        parseInt(hx.substring(2, 4), 16),
        parseInt(hx.substring(4, 6), 16),
        255,
    );

    // ── 统计行 ─────────────────────────────────────────────────────
    const statsLabel = createLabel(host, panel, "runtime_growth_stats_text",
        `连签${growth.loginStreak}天  胜率${growth.winRate}%  ${winStreak >= 3 ? `🔥连胜${winStreak}` : `连胜${winStreak}`}`,
        0, 175, 16, 400);
    statsLabel.horizontalAlign = Label.HorizontalAlign.CENTER;
    statsLabel.color = winStreak >= 3 ? new Color(255, 214, 80, 255) : new Color(160, 194, 222, 200);

    // 分隔线helper
    const mkDiv = (name: string, y: number, w2 = 400) => {
        const div = new Node(name);
        div.setParent(panel);
        div.setPosition(0, y, 0);
        div.addComponent(UITransform).setContentSize(w2, 1);
        const g = div.addComponent(Graphics);
        g.fillColor = new Color(255, 255, 255, 30);
        g.rect(-w2 / 2, -0.5, w2, 1);
        g.fill();
    };
    mkDiv("runtime_dash_div1", 155);

    // ── 签到标题 + 按钮 ───────────────────────────────────────────
    const calData = getSignInCalendarData();
    const calTitleLbl = createLabel(host, panel, "runtime_growth_cal_title", "今日奖励", -168, 137, 17, 86);
    calTitleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    calTitleLbl.color = new Color(160, 194, 222, 200);

    const signBtnText = calData.dailySigned ? "✓ 已签" : "签到";
    const signBtn = createButton(panel, "runtime_growth_sign_btn", signBtnText, 100, 28, 165, 134, () => {
        host.playEffect("btn_press");
        const ret = claimDailyLoginReward();
        if (!ret.ok) { host.showTips("今日已签到"); return; }
        const dayNum = (ret as any).dayNum || 1;
        trackDailySigninClaim(dayNum, ret.rewardCoin || 0, 0);
        host.showTips(dayNum === 7
            ? `🎁 连签7天大奖：+${ret.rewardCoin}金币！`
            : `签到 Day${dayNum}：+${ret.rewardCoin}金币`);
        setupHomeScene(host);
    });
    if (!calData.dailySigned) {
        drawRoundRect(signBtn, 100, 28, 10, new Color(28, 100, 48, 240), new Color(72, 220, 120, 255));
        const sLbl = signBtn.getChildByName("runtime_growth_sign_btn_label")?.getComponent(Label);
        if (sLbl) sLbl.color = new Color(220, 255, 220, 255);
        const sOp = signBtn.getComponent(UIOpacity) || signBtn.addComponent(UIOpacity);
        tween(sOp).to(0.85, { opacity: 200 }).to(0.85, { opacity: 255 }).union().repeatForever().start();
    } else {
        drawRoundRect(signBtn, 100, 28, 10, new Color(22, 50, 30, 220), new Color(60, 120, 70, 150));
        const sLbl = signBtn.getChildByName("runtime_growth_sign_btn_label")?.getComponent(Label);
        if (sLbl) sLbl.color = new Color(140, 180, 140, 255);
    }

    const rewardHint = createLabel(host, panel, "runtime_growth_cal_hint",
        calData.dailySigned ? "奖励已领取，继续推进今日目标" : "先领奖励，再开始今天第一局",
        10, 137, 13, 210);
    rewardHint.horizontalAlign = Label.HorizontalAlign.LEFT;
    rewardHint.color = calData.dailySigned
        ? new Color(118, 154, 182, 192)
        : new Color(255, 214, 90, 230);

    // ── 7天签到格（紧凑型）──────────────────────────────────────────
    const boxW = 54, boxH = 48, boxGap = 5;
    const totalBoxW = boxW * 7 + boxGap * 6;
    const calStartX = -totalBoxW / 2 + boxW / 2;
    calData.days.forEach((day, i) => {
        const bx = calStartX + i * (boxW + boxGap);
        const boxNode = new Node(`runtime_cal_box_${i}`);
        boxNode.setParent(panel);
        boxNode.setPosition(bx, 83, 0);
        boxNode.addComponent(UITransform).setContentSize(boxW, boxH);
        const bg = boxNode.addComponent(Graphics);
        const bgColor = day.claimed ? new Color(28, 68, 38, 220) : day.isToday ? new Color(56, 36, 8, 232) : new Color(12, 28, 50, 200);
        const borderColor = day.claimed ? new Color(58, 180, 88, 200) : day.isToday ? new Color(255, 200, 60, 255) : new Color(68, 98, 138, 120);
        bg.fillColor = bgColor;
        bg.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 8);
        bg.fill();
        bg.lineWidth = day.isToday ? 2 : 1;
        bg.strokeColor = borderColor;
        bg.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 8);
        bg.stroke();
        if (day.isToday && !calData.dailySigned) {
            const op = boxNode.getComponent(UIOpacity) || boxNode.addComponent(UIOpacity);
            tween(op).to(0.8, { opacity: 200 }).to(0.8, { opacity: 255 }).union().repeatForever().start();
        }
        const dayLbl = new Node(`runtime_cal_day_lbl_${i}`);
        dayLbl.setParent(boxNode);
        dayLbl.setPosition(0, 13, 0);
        dayLbl.addComponent(UITransform).setContentSize(boxW - 4, 15);
        const dl = dayLbl.addComponent(Label);
        dl.string = i === 6 ? "Day7🎁" : `Day${day.dayNum}`;
        dl.fontSize = 11;
        dl.lineHeight = 14;
        dl.color = day.isToday ? new Color(255, 220, 80, 255) : day.claimed ? new Color(120, 210, 140, 255) : new Color(148, 184, 214, 200);
        dl.useSystemFont = true;
        dl.horizontalAlign = Label.HorizontalAlign.CENTER;
        dl.verticalAlign = Label.VerticalAlign.CENTER;
        const coinLbl = new Node(`runtime_cal_coin_lbl_${i}`);
        coinLbl.setParent(boxNode);
        coinLbl.setPosition(0, -7, 0);
        coinLbl.addComponent(UITransform).setContentSize(boxW - 4, 18);
        const cl = coinLbl.addComponent(Label);
        cl.string = day.claimed ? "✓" : `+${day.coin}`;
        cl.fontSize = day.claimed ? 16 : 13;
        cl.lineHeight = 18;
        cl.color = day.claimed ? new Color(80, 200, 110, 230) : day.isToday ? new Color(255, 236, 120, 255) : new Color(198, 222, 244, 200);
        cl.useSystemFont = true;
        cl.horizontalAlign = Label.HorizontalAlign.CENTER;
        cl.verticalAlign = Label.VerticalAlign.CENTER;
    });

    mkDiv("runtime_dash_div2", 46);

    // ── 今日任务行（普通3个点）────────────────────────────────────
    const normalMissions = growth.missions.filter((m) => m.tier !== "challenge");
    const challengeMission = growth.missions.find((m) => m.tier === "challenge") || null;
    const claimableMission = growth.missions.find((m) => m.canClaim) || null;
    const doneCount = growth.missions.filter((m) => m.claimed).length;
    const mRowLabel = createLabel(host, panel, "runtime_growth_mission_prefix", `今日目标 ${doneCount}/${growth.missions.length}`, -158, 26, 18, 140);
    mRowLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    mRowLabel.color = new Color(160, 194, 222, 200);

    normalMissions.forEach((m, i) => {
        const dotNode = new Node(`runtime_growth_dot_${i}`);
        dotNode.setParent(panel);
        dotNode.setPosition(-52 + i * 52, 26, 0);
        dotNode.addComponent(UITransform).setContentSize(44, 22);
        const dotG = dotNode.addComponent(Graphics);
        const dotColor = m.claimed
            ? new Color(72, 200, 110, 240)
            : m.canClaim
                ? new Color(255, 192, 48, 255)
                : m.progress > 0
                    ? new Color(80, 160, 255, 220)
                    : new Color(50, 70, 100, 200);
        dotG.fillColor = dotColor;
        dotG.roundRect(-20, -9, 40, 18, 9);
        dotG.fill();
        if (m.canClaim) {
            const dotOp = dotNode.getComponent(UIOpacity) || dotNode.addComponent(UIOpacity);
            tween(dotOp).to(0.7, { opacity: 160 }).to(0.7, { opacity: 255 }).union().repeatForever().start();
        }
        const dotLbl = new Node(`runtime_growth_dot_lbl_${i}`);
        dotLbl.setParent(dotNode);
        dotLbl.addComponent(UITransform).setContentSize(40, 20);
        const dl = dotLbl.addComponent(Label);
        dl.string = m.claimed ? "✓" : `${m.progress}/${m.target}`;
        dl.fontSize = 12;
        dl.lineHeight = 16;
        dl.color = new Color(255, 255, 255, 230);
        dl.useSystemFont = true;
        dl.horizontalAlign = Label.HorizontalAlign.CENTER;
        dl.verticalAlign = Label.VerticalAlign.CENTER;
    });

    // ── 今日挑战卡 ────────────────────────────────────────────────
    if (challengeMission) {
        const cm = challengeMission;
        const isClaimable = cm.canClaim;
        const isClaimed = cm.claimed;
        const cardBg = isClaimed
            ? new Color(18, 56, 30, 240)
            : isClaimable
                ? new Color(72, 42, 8, 248)
                : new Color(28, 18, 52, 240);
        const cardBorder = isClaimed
            ? new Color(58, 190, 90, 200)
            : isClaimable
                ? new Color(255, 198, 52, 255)
                : new Color(140, 80, 255, 180);
        const challengeCard = createPanel(panel, "runtime_growth_challenge_card", 400, 52, 0, -30, cardBg, 12, cardBorder);
        if (isClaimable) {
            const co = challengeCard.getComponent(UIOpacity) || challengeCard.addComponent(UIOpacity);
            tween(co).to(0.9, { opacity: 200 }).to(0.9, { opacity: 255 }).union().repeatForever().start();
        }

        // 左侧"挑战"标签
        const badgeNode = new Node("runtime_growth_challenge_badge_bg");
        badgeNode.setParent(challengeCard);
        badgeNode.setPosition(-172, 0, 0);
        badgeNode.addComponent(UITransform).setContentSize(52, 28);
        const badgeG = badgeNode.addComponent(Graphics);
        badgeG.fillColor = isClaimed ? new Color(38, 130, 60, 220) : new Color(140, 60, 200, 230);
        badgeG.roundRect(-24, -12, 48, 24, 8);
        badgeG.fill();
        const badgeLblNode = new Node("runtime_growth_challenge_badge_lbl");
        badgeLblNode.setParent(badgeNode);
        badgeLblNode.addComponent(UITransform).setContentSize(48, 24);
        const bl = badgeLblNode.addComponent(Label);
        bl.string = isClaimed ? "✓完成" : "冲刺";
        bl.fontSize = 13;
        bl.lineHeight = 16;
        bl.color = new Color(255, 255, 255, 255);
        bl.useSystemFont = true;
        bl.horizontalAlign = Label.HorizontalAlign.CENTER;
        bl.verticalAlign = Label.VerticalAlign.CENTER;

        // 任务标题
        const titleNode = new Node("runtime_growth_challenge_title");
        titleNode.setParent(challengeCard);
        titleNode.setPosition(-58, 8, 0);
        titleNode.addComponent(UITransform).setContentSize(230, 22);
        const tl = titleNode.addComponent(Label);
        tl.string = cm.title;
        tl.fontSize = 18;
        tl.lineHeight = 22;
        tl.color = isClaimed ? new Color(140, 230, 160, 255) : isClaimable ? new Color(255, 240, 180, 255) : new Color(210, 190, 255, 255);
        tl.useSystemFont = true;
        tl.horizontalAlign = Label.HorizontalAlign.LEFT;

        // 进度文字
        const progNode = new Node("runtime_growth_challenge_prog");
        progNode.setParent(challengeCard);
        progNode.setPosition(-58, -10, 0);
        progNode.addComponent(UITransform).setContentSize(230, 18);
        const pl = progNode.addComponent(Label);
        pl.string = isClaimed ? "已领取" : `${cm.progress} / ${cm.target}`;
        pl.fontSize = 15;
        pl.lineHeight = 18;
        pl.color = new Color(160, 190, 230, 220);
        pl.useSystemFont = true;
        pl.horizontalAlign = Label.HorizontalAlign.LEFT;

        // 奖励文字（右侧）
        const rwdNode = new Node("runtime_growth_challenge_rwd");
        rwdNode.setParent(challengeCard);
        rwdNode.setPosition(148, 0, 0);
        rwdNode.addComponent(UITransform).setContentSize(90, 44);
        const rl = rwdNode.addComponent(Label);
        rl.string = `+${cm.rewardCoin}\n碎片x${cm.rewardAvatarShard}`;
        rl.fontSize = 15;
        rl.lineHeight = 19;
        rl.color = isClaimed ? new Color(120, 200, 140, 200) : new Color(255, 220, 80, 255);
        rl.useSystemFont = true;
        rl.horizontalAlign = Label.HorizontalAlign.CENTER;
        rl.verticalAlign = Label.VerticalAlign.CENTER;
    }

    // ── 任务 + 成就 按钮 ──────────────────────────────────────────
    const missionBtnText = claimableMission ? `任务(${growth.claimableMissionCount})` : "任务中心";
    const missionBtn = createButton(panel, "runtime_growth_mission_btn", missionBtnText, 178, 36, -103, -90, () => {
        host.playEffect("btn_press");
        showDailyMissionPanel(host, indexNode, "growth_panel");
    });
    if (claimableMission) {
        drawRoundRect(missionBtn, 178, 36, 12, new Color(80, 46, 8, 240), new Color(248, 168, 40, 255));
        const mLbl = missionBtn.getChildByName("runtime_growth_mission_btn_label")?.getComponent(Label);
        if (mLbl) mLbl.color = new Color(255, 246, 210, 255);
    }

    const achBtn = createButton(panel, "runtime_growth_ach_btn", "成就", 178, 36, 103, -90, () => {
        host.playEffect("btn_press");
        showAchievementPanel(host, indexNode);
    });
    drawRoundRect(achBtn, 178, 36, 12, new Color(60, 34, 8, 230), new Color(210, 148, 40, 200));
    const achLbl = achBtn.getChildByName("runtime_growth_ach_btn_label")?.getComponent(Label);
    if (achLbl) achLbl.color = new Color(255, 234, 160, 255);

    // ── 活动 + 补给 同排 ──────────────────────────────────────────
    const activeEvents = getActiveActivities();
    const hasEvents = activeEvents.length > 0;
    const actBtnText = hasEvents ? `活动(${activeEvents.length})` : "活动";
    const actBtn = createButton(panel, "runtime_growth_act_btn", actBtnText, 178, 36, -103, -150, () => {
        host.playEffect("btn_press");
        showActivityPanel(host, indexNode, "growth_panel");
    });
    drawRoundRect(actBtn, 178, 36, 12, new Color(20, 52, 30, 240), new Color(60, 180, 80, 200));
    const actBtnLbl = actBtn.getChildByName("runtime_growth_act_btn_label")?.getComponent(Label);
    if (actBtnLbl) actBtnLbl.color = hasEvents ? new Color(160, 255, 140, 255) : new Color(160, 220, 160, 200);

    if (hasEvents) {
        const dotNode = new Node("runtime_act_red_dot");
        dotNode.setParent(actBtn);
        dotNode.setPosition(78, 14, 0);
        dotNode.addComponent(UITransform).setContentSize(16, 16);
        const dotG = dotNode.addComponent(Graphics);
        dotG.fillColor = new Color(255, 60, 60, 255);
        dotG.circle(0, 0, 8);
        dotG.fill();
    }

    const spinInfo = getSpinInfo();
    const spinBtnText = spinInfo.remaining > 0 ? `补给(${spinInfo.remaining})` : "补给";
    const spinBtn = createButton(panel, "runtime_dash_spin_btn", spinBtnText, 178, 36, 103, -150, () => {
        host.playEffect("btn_press");
        showSpinWheelPanel(host, indexNode);
    });
    drawRoundRect(spinBtn, 178, 36, 12, new Color(42, 28, 54, 228), new Color(144, 110, 170, 168));
    const spinBtnLbl = spinBtn.getChildByName("runtime_dash_spin_btn_label")?.getComponent(Label);
    if (spinBtnLbl) spinBtnLbl.color = new Color(214, 198, 232, 220);

    // ── 战绩小结 ──────────────────────────────────────────────────
    const dailyFocus = !calData.dailySigned
        ? "先签到"
        : claimableMission
            ? "先领奖励"
            : "先开一局";
    const matchSummary = `今日节奏：${dailyFocus}  ·  总局 ${profile.totalMatches || 0}  ·  最高${profile.bestWinStreak || 0}连胜`;
    const summaryLbl = createLabel(host, panel, "runtime_dash_summary", matchSummary, 0, -208, 16, 380);
    summaryLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    summaryLbl.color = new Color(132, 166, 198, 172);

    // 注：新手引导入口已移至顶栏"动感桌球"标题旁
}


// ─────────────────────────────────────────────────────────────────────────────
// 台面主题商店
// ─────────────────────────────────────────────────────────────────────────────

function showTableThemePanel(host: any, indexNode: Node) {
    const old = indexNode.getChildByName("runtime_theme_root");
    safeDestroyNode(old);

    const root = new Node("runtime_theme_root");
    root.setParent(indexNode);
    root.setPosition(0, 0, 0);
    root.addComponent(UITransform).setContentSize(1280, 720);

    // mask
    const mask = createPanel(root, "runtime_theme_mask", 1280, 720, 0, 0, new Color(0, 0, 0, 180), 0);
    mask.addComponent(Button);
    mask.on(Button.EventType.CLICK, () => { safeDestroyNode(root); });

    const panel = createPanel(root, "runtime_theme_panel", 860, 520, 0, 0, new Color(14, 29, 48, 245), 20, new Color(255, 255, 255, 80));
    createLabel(host, panel, "runtime_theme_title", "台面主题", 0, 218, 36, 300);

    const profile = loadProfile();
    const equipped = profile.tableTheme || "classic";
    const themes = TABLE_THEMES;
    const cols = 3;
    const cardW = 240, cardH = 130, gapX = 18, gapY = 14;
    const startX = -(cols - 1) * (cardW + gapX) / 2;
    const startY = 120;

    themes.forEach((theme, i) => {
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = startX + col * (cardW + gapX);
        const cy = startY - row * (cardH + gapY);
        const owned = profile.ownedTableThemes.indexOf(theme.id) >= 0;
        const isEquipped = theme.id === equipped;
        const levelLocked = false;

        const border = isEquipped ? new Color(100, 255, 160, 255)
            : owned ? new Color(100, 180, 255, 120)
            : new Color(255, 255, 255, 50);
        const card = createPanel(panel, `runtime_theme_card_${theme.id}`, cardW, cardH, cx, cy,
            new Color(20, 40, 60, 220), 12, border);

        // 台面颜色预览
        const preview = createPanel(card, `runtime_theme_preview_${theme.id}`, 200, 50, 0, 16,
            new Color(theme.feltColor.r, theme.feltColor.g, theme.feltColor.b, 255), 8);
        // 6个小球散布在预览上
        const ballColors = [
            new Color(255, 255, 255, 255), new Color(255, 200, 40, 255),
            new Color(40, 80, 200, 255), new Color(220, 40, 40, 255),
            new Color(50, 150, 50, 255), new Color(20, 20, 20, 255),
        ];
        ballColors.forEach((bc, bi) => {
            const bx = -75 + bi * 30;
            const bn = new Node(`runtime_theme_ball_${theme.id}_${bi}`);
            bn.setParent(preview);
            bn.setPosition(bx, 0, 0);
            bn.addComponent(UITransform).setContentSize(14, 14);
            const bg = bn.addComponent(Graphics);
            bg.fillColor = bc;
            bg.circle(0, 0, 7);
            bg.fill();
        });

        // 名称
        const nameLbl = createLabel(host, card, `runtime_theme_name_${theme.id}`, theme.name, -40, -30, 18, 120);
        nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;

        // 状态/价格
        let statusText = "";
        let statusColor = new Color(200, 200, 200, 200);
        if (isEquipped) {
            statusText = "使用中";
            statusColor = new Color(100, 255, 160, 255);
        } else if (owned) {
            statusText = "已拥有";
            statusColor = new Color(100, 200, 255, 220);
        } else if (levelLocked) {
            statusText = `Lv.${theme.unlockLevel}解锁`;
            statusColor = new Color(200, 120, 120, 200);
        } else {
            statusText = "可使用";
            statusColor = new Color(160, 255, 160, 230);
        }
        const priceLbl = createLabel(host, card, `runtime_theme_price_${theme.id}`, statusText, 70, -30, 16, 100);
        priceLbl.color = statusColor;

        // 点击
        card.addComponent(Button);
        card.on(Button.EventType.CLICK, () => {
            host.playEffect("btn_press");
            if (isEquipped) { host.showTips("当前已装备"); return; }
            if (owned) {
                equipTableTheme(theme.id);
                host.showTips(`已装备：${theme.name}`);
                safeDestroyNode(root);
                setupHomeScene(host);
                return;
            }
            if (levelLocked) { host.showTips(`需要 Lv.${theme.unlockLevel} 才能解锁`); return; }
            // 免费主题，直接解锁并装备
            buyTableTheme(theme.id);
            equipTableTheme(theme.id);
            host.showTips(`已装备：${theme.name}`);
            safeDestroyNode(root);
            setupHomeScene(host);
        });
    });

    // 关闭按钮
    createButton(panel, "runtime_theme_close", "关闭", 120, 40, 0, -220, () => {
        safeDestroyNode(root);
    });
}

// ─────────────────────────────────────────────────────────────────────────────
// 幸运转盘
// ─────────────────────────────────────────────────────────────────────────────

function showSpinWheelPanel(host: any, indexNode: Node) {
    const old = indexNode.getChildByName("runtime_spin_root");
    safeDestroyNode(old);

    const root = new Node("runtime_spin_root");
    root.setParent(indexNode);
    root.setPosition(0, 0, 0);
    root.addComponent(UITransform).setContentSize(1280, 720);

    let spinning = false;
    const mask = createPanel(root, "runtime_spin_mask", 1280, 720, 0, 0, new Color(0, 0, 0, 180), 0);
    mask.addComponent(Button);
    mask.on(Button.EventType.CLICK, () => {
        if (spinning) return;
        safeDestroyNode(root);
    });

    const panel = createPanel(root, "runtime_spin_panel", 560, 520, 0, 0, new Color(32, 14, 48, 245), 20, new Color(200, 80, 200, 100));
    panel.on(NodeEventType.TOUCH_START, (e: any) => { e.propagationStopped = true; }, panel);
    createLabel(host, panel, "runtime_spin_title", "幸运转盘", 0, 218, 36, 300);

    const prizes = getSpinPrizes();
    const info = getSpinInfo();
    const profile = loadProfile();

    // 奖品列表展示
    const sliceH = 44;
    const sliceColors = [
        new Color(180, 60, 60, 200),
        new Color(60, 120, 180, 200),
        new Color(60, 160, 60, 200),
        new Color(180, 140, 40, 200),
        new Color(140, 60, 180, 200),
        new Color(80, 80, 80, 200),
    ];
    const rowNodes: Node[] = [];
    prizes.forEach((prize, i) => {
        const py = 150 - i * sliceH;
        const sliceBg = sliceColors[i % sliceColors.length];
        const row = createPanel(panel, `runtime_spin_prize_${i}`, 440, 36, 0, py, sliceBg, 8);
        const lbl = createLabel(host, row, `runtime_spin_prize_lbl_${i}`,
            `${prize.label}  +${prize.coin}金币`, 0, 0, 17, 400);
        lbl.color = new Color(255, 255, 255, 230);
        rowNodes.push(row);
    });

    const setActiveRow = (idx: number) => {
        rowNodes.forEach((row, i) => {
            const g = row.getComponent(Graphics);
            if (!g) return;
            const base = sliceColors[i % sliceColors.length];
            const active = i === idx;
            g.clear();
            g.fillColor = active
                ? new Color(
                    Math.min(255, base.r + 45),
                    Math.min(255, base.g + 45),
                    Math.min(255, base.b + 45),
                    245,
                )
                : base;
            g.roundRect(-220, -18, 440, 36, 8);
            g.fill();
            g.lineWidth = active ? 2 : 0;
            if (active) {
                g.strokeColor = new Color(255, 235, 130, 240);
                g.roundRect(-220, -18, 440, 36, 8);
                g.stroke();
            }
            row.setScale(active ? new Vec3(1.03, 1.03, 1) : new Vec3(1, 1, 1));
        });
    };

    // 费用和剩余次数
    const costLbl = createLabel(host, panel, "runtime_spin_cost",
        `费用：${info.cost} 金币  |  剩余 ${info.remaining} 次`, 0, -130, 20, 400);
    costLbl.color = new Color(220, 200, 255, 230);

    const balanceLbl = createLabel(host, panel, "runtime_spin_balance",
        `当前金币：${profile.coin}`, 0, -160, 16, 300);
    balanceLbl.color = new Color(180, 180, 220, 180);

    // 转盘按钮
    const canSpin = info.remaining > 0 && info.canSpin;
    const spinBtnText = info.remaining <= 0 ? "今日已用完" : canSpin ? "转一次" : `金币不足(${info.cost})`;
    const spinBtn = createButton(panel, "runtime_spin_go_btn", spinBtnText, 200, 52, 0, -210, () => {
        if (spinning) return;
        host.playEffect("btn_press");
        if (info.remaining <= 0) {
            host.showTips("今日次数已用完");
            return;
        }
        if (!canSpin) {
            host.showTips(`金币不足，需 ${info.cost} 金币`);
            return;
        }
        const ret = spinWheel();
        if (!ret.ok) {
            if (ret.reason === "coin_not_enough") host.showTips("金币不足");
            else if (ret.reason === "max_daily") host.showTips("今日次数已用完");
            else host.showTips("转盘暂不可用，请稍后重试");
            return;
        }
        const p = ret.prize!;
        spinning = true;
        const btnLbl = spinBtn.getChildByName("runtime_spin_go_btn_label")?.getComponent(Label);
        if (btnLbl) btnLbl.string = "转盘中...";

        const len = prizes.length;
        const targetIdxRaw = prizes.findIndex((x) => x.label === p.label && x.coin === p.coin);
        const targetIdx = targetIdxRaw >= 0 ? targetIdxRaw : 0;
        const rounds = 2 + Math.floor(Math.random() * 2); // 2~3 圈
        const totalSteps = rounds * len + targetIdx;
        let step = 0;

        const animateStep = () => {
            if (!root.isValid) return;
            const idx = step % len;
            setActiveRow(idx);
            if (step >= totalSteps) {
                setActiveRow(targetIdx);
                host.showTips(`${p.label}：+${p.coin}金币`);
                spinning = false;
                setTimeout(() => {
                    if (!root.isValid) return;
                    safeDestroyNode(root);
                    showSpinWheelPanel(host, indexNode); // 结算后刷新数据
                }, 260);
                return;
            }
            step += 1;
            const progress = step / Math.max(1, totalSteps);
            const delay = Math.round(48 + progress * 105); // 先快后慢
            setTimeout(animateStep, delay);
        };

        animateStep();
    });
    if (canSpin) {
        drawRoundRect(spinBtn, 200, 52, 14, new Color(140, 40, 160, 240), new Color(255, 180, 255, 255));
        const btnLbl = spinBtn.getChildByName("runtime_spin_go_btn_label")?.getComponent(Label);
        if (btnLbl) btnLbl.color = new Color(255, 255, 255, 255);
    }
}

// ─────────────────────────────────────────────────────────────────────────────
// 成就面板
// ─────────────────────────────────────────────────────────────────────────────

function closeAchievementPanel(indexNode: Node) {
    safeDestroyNode(indexNode.getChildByName("runtime_ach_panel_root"));
}

function showAchievementPanel(host: any, indexNode: Node) {
    closeAchievementPanel(indexNode);
    const achievements = getAchievements();
    const unlockedCount = achievements.filter(a => a.unlocked).length;

    const root = new Node("runtime_ach_panel_root");
    root.setParent(indexNode);
    root.setPosition(0, 0, 0);
    root.addComponent(UITransform).setContentSize(1280, 720);

    // 暗色遮罩
    const maskNode = new Node("runtime_ach_mask");
    maskNode.setParent(root);
    maskNode.setPosition(0, 0, 0);
    maskNode.addComponent(UITransform).setContentSize(1280, 720);
    const maskG = maskNode.addComponent(Graphics);
    maskG.fillColor = new Color(0, 0, 0, 168);
    maskG.rect(-640, -360, 1280, 720);
    maskG.fill();
    maskNode.on(NodeEventType.TOUCH_END, () => closeAchievementPanel(indexNode));

    const panel = createPanel(root, "runtime_ach_panel", 860, 560, 0, 20, new Color(14, 28, 52, 252), 20, new Color(200, 160, 60, 200));

    // 顶部金色装饰线
    const topLine = new Node("runtime_ach_topline");
    topLine.setParent(panel);
    topLine.setPosition(0, 260, 0);
    topLine.addComponent(UITransform).setContentSize(860, 4);
    const tlG = topLine.addComponent(Graphics);
    tlG.fillColor = new Color(255, 200, 60, 220);
    tlG.roundRect(-430, -2, 860, 4, 2);
    tlG.fill();

    createLabel(host, panel, "runtime_ach_title", "成就系统", 0, 234, 34, 500);
    const subLbl = createLabel(host, panel, "runtime_ach_sub", `已解锁 ${unlockedCount} / ${achievements.length}`, 0, 200, 20, 400);
    subLbl.color = new Color(180, 210, 240, 220);

    // 成就列表
    achievements.forEach((ach, i) => {
        const row = new Node(`runtime_ach_row_${i}`);
        row.setParent(panel);
        const rowY = 154 - i * 72;
        row.setPosition(0, rowY, 0);
        row.addComponent(UITransform).setContentSize(800, 62);

        const rowBg = row.addComponent(Graphics);
        const rowBgColor = ach.unlocked ? new Color(30, 70, 42, 200) : new Color(16, 32, 52, 180);
        rowBg.fillColor = rowBgColor;
        rowBg.roundRect(-400, -30, 800, 60, 10);
        rowBg.fill();
        if (ach.unlocked) {
            rowBg.strokeColor = new Color(60, 180, 90, 160);
            rowBg.lineWidth = 1;
            rowBg.roundRect(-400, -30, 800, 60, 10);
            rowBg.stroke();
        }

        // 图标圆形
        const iconNode = new Node(`runtime_ach_icon_${i}`);
        iconNode.setParent(row);
        iconNode.setPosition(-360, 0, 0);
        iconNode.addComponent(UITransform).setContentSize(44, 44);
        const iconG = iconNode.addComponent(Graphics);
        iconG.fillColor = ach.unlocked ? new Color(60, 180, 90, 220) : new Color(40, 60, 90, 200);
        iconG.circle(0, 0, 20);
        iconG.fill();
        const iconLbl = new Node(`runtime_ach_icon_lbl_${i}`);
        iconLbl.setParent(iconNode);
        iconLbl.addComponent(UITransform).setContentSize(40, 40);
        const il = iconLbl.addComponent(Label);
        il.string = ach.unlocked ? "✓" : `${i + 1}`;
        il.fontSize = 18;
        il.color = new Color(255, 255, 255, 255);
        il.useSystemFont = true;
        il.horizontalAlign = Label.HorizontalAlign.CENTER;
        il.verticalAlign = Label.VerticalAlign.CENTER;

        // 标题 + 描述
        const titleLbl = createLabel(host, row, `runtime_ach_row_title_${i}`, ach.title, -270, 12, 22, 340);
        titleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        titleLbl.color = ach.unlocked ? new Color(130, 230, 160, 255) : new Color(200, 215, 230, 255);

        const descLbl = createLabel(host, row, `runtime_ach_row_desc_${i}`, ach.desc, -270, -12, 16, 380);
        descLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        descLbl.color = new Color(140, 170, 200, 200);

        // 奖励
        const rewardLbl = createLabel(host, row, `runtime_ach_row_reward_${i}`, `+${ach.rewardCoin}金币`, 320, 0, 20, 140);
        rewardLbl.horizontalAlign = Label.HorizontalAlign.RIGHT;
        rewardLbl.color = ach.unlocked ? new Color(160, 230, 160, 200) : new Color(255, 210, 80, 220);
    });

    // 关闭按钮
    const closeBtn = createButton(panel, "runtime_ach_close", "关闭", 180, 52, 0, -244, () => {
        host.playEffect("btn_press");
        closeAchievementPanel(indexNode);
    });
    drawRoundRect(closeBtn, 180, 52, 14, new Color(24, 56, 96, 244), new Color(104, 158, 220, 200));

    // 淡入
    const rootOp = root.getComponent(UIOpacity) || root.addComponent(UIOpacity);
    rootOp.opacity = 0;
    tween(rootOp).to(0.18, { opacity: 255 }).start();
}

function createModeCard(host: any, parent: Node, mode: ModeDef, x: number, y: number, w: number, h: number, _isSelected = false) {
    const shadow = createPanel(parent, `runtime_mode_card_shadow_${mode.key}`, w + 14, h + 14, x, y - 6, new Color(4, 10, 18, 92), 22);
    const shadowOpacity = shadow.getComponent(UIOpacity) || shadow.addComponent(UIOpacity);
    shadowOpacity.opacity = 88;
    tween(shadowOpacity).to(1.6, { opacity: 120 }).to(1.6, { opacity: 80 }).union().repeatForever().start();

    const card = createPanel(parent, `runtime_mode_card_${mode.key}`, w, h, x, y, mode.color, 20, new Color(255, 255, 255, 200));

    const introOpacity = card.getComponent(UIOpacity) || card.addComponent(UIOpacity);
    introOpacity.opacity = 0;
    card.setPosition(x, y - 18, 0);
    tween(introOpacity).to(0.28, { opacity: 255 }).start();
    tween(card).to(0.28, { position: new Vec3(x, y, 0) }).start();

    const isNarrow = w < 800;
    const thumbW = isNarrow ? 160 : 232;
    const thumbCenterX = -w / 2 + thumbW / 2 + 10;
    const thumbH = h - 20;
    const thumb = createPanel(card, `runtime_mode_thumb_wrap_${mode.key}`, thumbW, thumbH, thumbCenterX, 0, new Color(8, 18, 30, 180), 14);
    const thumbMask = thumb.getComponent(Mask) || thumb.addComponent(Mask);
    thumbMask.type = Mask.Type.GRAPHICS_RECT;

    const cover = new Node(`runtime_mode_cover_${mode.key}`);
    cover.setParent(thumb);
    cover.setPosition(0, 0, 0);
    applySpriteCover(cover, MODE_COVER_PATH[mode.key], thumbW - 6, thumbH - 6);

    // 文字区：thumb右边缘 + 14px gap 开始
    const thumbRight = thumbCenterX + thumbW / 2;
    const textAreaLeft = thumbRight + 14;
    const textAreaRight = w / 2 - 20;
    const textAreaW = textAreaRight - textAreaLeft;
    const textNodeX = textAreaLeft + textAreaW / 2;

    const titleFontSize = isNarrow ? 34 : 40;
    const titleY = isNarrow ? Math.round(h * 0.24) : 18;
    const subY = isNarrow ? Math.round(h * 0.06) - 10 : -22;
    const rewardY = isNarrow ? -h / 2 + 16 : -34;
    const title = createLabel(host, card, `runtime_mode_title_${mode.key}`, mode.title, textNodeX, titleY, titleFontSize, textAreaW);
    title.horizontalAlign = Label.HorizontalAlign.LEFT;

    const sub = createLabel(host, card, `runtime_mode_sub_${mode.key}`, mode.subtitle, textNodeX, subY, isNarrow ? 16 : 20, textAreaW);
    sub.horizontalAlign = Label.HorizontalAlign.LEFT;
    sub.color = new Color(210, 235, 255, 200);

    // 标签：入门/热门/进阶（窄卡缩小）
    const badgeW = isNarrow ? 80 : 100;
    const badgeH = isNarrow ? 30 : 38;
    const badgeFontSize = isNarrow ? 18 : 22;
    const badgeBg = mode.key === "classic8"
        ? new Color(30, 170, 80, 255)
        : new Color(238, 180, 47, 240);
    const badge = createPanel(card, `runtime_mode_badge_${mode.key}`, badgeW, badgeH, w / 2 - badgeW / 2 - 8, h / 2 - badgeH / 2 - 8, badgeBg, 15, new Color(255, 255, 255, 210));
    createLabel(host, badge, `runtime_mode_badge_text_${mode.key}`, mode.badge || "模式", 0, 0, badgeFontSize, badgeW);

    // 奖励文字（窄卡放在subtitle下方，宽卡右对齐右侧）
    const rewardText = isNarrow
        ? createLabel(host, card, `runtime_mode_reward_text_${mode.key}`, mode.rewardHint, textNodeX, rewardY, 15, textAreaW)
        : createLabel(host, card, `runtime_mode_reward_text_${mode.key}`, mode.rewardHint, 316, -34, 19, 190);
    rewardText.color = new Color(210, 235, 250, 210);
    rewardText.horizontalAlign = isNarrow ? Label.HorizontalAlign.LEFT : Label.HorizontalAlign.RIGHT;

    const cardBtn = card.addComponent(Button);
    cardBtn.transition = Button.Transition.SCALE;
    cardBtn.duration = 0.1;

    const pressScale = new Vec3(0.985, 0.985, 1);
    const normalScale = new Vec3(1, 1, 1);
    card.on(NodeEventType.TOUCH_START, () => {
        Tween.stopAllByTarget(card);
        tween(card).to(0.08, { scale: pressScale }).start();
    });
    const restoreCardScale = () => {
        Tween.stopAllByTarget(card);
        tween(card).to(0.1, { scale: normalScale }).start();
    };
    card.on(NodeEventType.TOUCH_END, restoreCardScale);
    card.on(NodeEventType.TOUCH_CANCEL, restoreCardScale);

    card.on(Button.EventType.CLICK, () => {
        beginModeMatch(host, mode.key, "home_mode_card");
    });

    // 排位赛专属：底部显示段位+积分+入场费（替代通用rewardHint）
    if (mode.key === "ranked") {
        rewardText.node.active = false; // 隐藏通用奖励文字，用专属信息替代
        const rs = getRankedScore();
        const tierDef = getRankedTierDef(rs);
        const rankedInfoLbl = createLabel(host, card, `runtime_mode_ranked_info_${mode.key}`,
            `${tierDef.name} · ${rs}分 · 入场${tierDef.entryFee}金币 · 胜+${tierDef.winReward}`,
            textNodeX, rewardY, 15, textAreaW);
        rankedInfoLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        rankedInfoLbl.color = new Color(200, 180, 255, 230);
    }

    // 经典8球专属：底部难度选择器
    if (mode.key === "classic8") {
        const diffDefs: { key: "easy" | "normal" | "hard"; label: string; fill: Color; stroke: Color }[] = [
            { key: "easy",   label: "简单",  fill: new Color(20, 80, 36, 220),  stroke: new Color(60, 200, 90, 220) },
            { key: "normal", label: "普通",  fill: new Color(16, 52, 100, 220), stroke: new Color(80, 160, 255, 220) },
            { key: "hard",   label: "困难",  fill: new Color(80, 20, 16, 220),  stroke: new Color(240, 80, 60, 220) },
        ];
        const curDiff = loadProfile().selectedDifficulty || "normal";
        const pillW = isNarrow ? 112 : 128, pillH = 30, pillGap = isNarrow ? 12 : 16;
        const pillGroupW = pillW * 3 + pillGap * 2;
        // 窄卡：pill组左对齐贴thumb右边；宽卡：水平居中偏右
        const pillGroupCenterX = isNarrow ? textAreaLeft + pillGroupW / 2 - 8 : 60;
        const pillStartX = pillGroupCenterX - pillGroupW / 2 + pillW / 2;

        const pillNodeMap = new Map<string, Node>();
        diffDefs.forEach((d, i) => {
            const pillX = pillStartX + i * (pillW + pillGap);
            const pillNode = new Node(`runtime_diff_pill_${d.key}`);
            pillNode.setParent(card);
            pillNode.setPosition(pillX, -h / 2 + 20, 0);
            pillNode.addComponent(UITransform).setContentSize(pillW, pillH);

            const g = pillNode.addComponent(Graphics);
            const isActive = d.key === curDiff;
            g.fillColor = isActive ? d.fill : new Color(10, 20, 36, 180);
            g.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 14);
            g.fill();
            g.lineWidth = isActive ? 2 : 1;
            g.strokeColor = isActive ? d.stroke : new Color(80, 110, 150, 100);
            g.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 14);
            g.stroke();

            const lbl = new Node(`runtime_diff_lbl_${d.key}`);
            lbl.setParent(pillNode);
            lbl.addComponent(UITransform).setContentSize(pillW - 8, pillH - 4);
            const l = lbl.addComponent(Label);
            l.string = isActive ? `● ${d.label}` : d.label;
            l.fontSize = 16;
            l.lineHeight = 20;
            l.color = isActive ? new Color(255, 255, 255, 255) : new Color(160, 185, 210, 200);
            l.useSystemFont = true;
            l.horizontalAlign = Label.HorizontalAlign.CENTER;
            l.verticalAlign = Label.VerticalAlign.CENTER;

            const btn = pillNode.addComponent(Button);
            btn.transition = Button.Transition.SCALE;
            btn.duration = 0.08;
            pillNodeMap.set(d.key, pillNode);
            pillNode.on(Button.EventType.CLICK, (evt: any) => {
                evt.propagationStopped = true;
                saveSelectedDifficulty(d.key);
                // 更新所有 pill 视觉状态（active/inactive），不进入游戏
                diffDefs.forEach((pd) => {
                    const pNode = pillNodeMap.get(pd.key);
                    if (!pNode) return;
                    const isNow = pd.key === d.key;
                    const pLbl = pNode.getChildByName(`runtime_diff_lbl_${pd.key}`)?.getComponent(Label);
                    if (pLbl) {
                        pLbl.string = isNow ? `● ${pd.label}` : pd.label;
                        pLbl.color = isNow ? new Color(255, 255, 255, 255) : new Color(160, 185, 210, 200);
                    }
                    const pg = pNode.getComponent(Graphics);
                    if (pg) {
                        pg.clear();
                        pg.fillColor = isNow ? pd.fill : new Color(10, 20, 36, 180);
                        pg.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 14);
                        pg.fill();
                        pg.lineWidth = isNow ? 2 : 1;
                        pg.strokeColor = isNow ? pd.stroke : new Color(80, 110, 150, 100);
                        pg.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, 14);
                        pg.stroke();
                    }
                });
            });
        });
    }
}


function disableLegacyBackground(host: any) {
    const legacyBg = host.node.getChildByPath("Background");
    if (legacyBg) legacyBg.active = false;
}

function hideLegacyIndexChildren(indexNode: Node) {
    indexNode.children.forEach((child) => {
        if (!child.name.startsWith("runtime_")) {
            child.active = false;
        }
    });
}

function ensureGameplayControls(host: any, playNode: Node) {
    // Clean previous runtime gameplay controls.
    playNode.children
        .filter((c) => c.name.startsWith("runtime_gp_"))
        .forEach((c) => { stopTweensRecursive(c); c.destroy(); });
    ["left_power_hint", "right_dir_hint", "runtime_power_panel", "runtime_aim_panel"].forEach((name) => {
        safeDestroyNode(playNode.getChildByName(name));
    });

    const powerNode = host.node.getChildByPath("play/power");
    if (powerNode) {
        powerNode.active = false;
        const rail = createPanel(playNode, "runtime_gp_power_rail", 52, 470, -586, -40, new Color(22, 38, 58, 225), 22, new Color(255, 255, 255, 110));
        rail.setSiblingIndex(playNode.children.length - 1);
        host.runtimePowerInputNode = rail;

        const fill = createPanel(rail, "runtime_gp_power_fill", 34, 220, 0, -110, new Color(226, 192, 86, 230), 14);
        host.runtimePowerFill = fill;
    }
    host.runtimePowerCue = null;
    host.runtimeAimDir = null;

    const angleBg = createPanel(playNode, "runtime_gp_angle_bg", 86, 510, 652, -40, new Color(10, 20, 34, 205), 22, new Color(255, 255, 255, 95));
    const angleSlider = createPanel(angleBg, "runtime_gp_angle_slider", 58, 470, 0, 0, new Color(22, 38, 58, 225), 20, new Color(255, 255, 255, 130));

    // 刻度放在子节点，避免与 createPanel 已有的 Graphics 冲突
    const ticksNode = new Node("runtime_gp_angle_ticks");
    ticksNode.setParent(angleSlider);
    ticksNode.setPosition(0, 0, 0);
    ticksNode.addComponent(UITransform).setContentSize(58, 470);
    const ticks = ticksNode.addComponent(Graphics);
    ticks.lineWidth = 2;
    ticks.strokeColor = new Color(200, 224, 255, 200);
    for (let i = -9; i <= 9; i += 1) {
        const tickY = i * 24;
        const isMajor = i % 3 === 0;
        const tickW = i === 0 ? 22 : isMajor ? 16 : 10;  // 中心刻度最长，大刻度次之
        ticks.moveTo(-tickW, tickY);
        ticks.lineTo(tickW, tickY);
    }
    ticks.stroke();

    const knob = createPanel(angleSlider, "knob", 38, 38, 0, 0, new Color(244, 250, 255, 245), 19, new Color(27, 83, 142, 245));
    host.runtimeAngleKnob = knob;

    // ── 控件说明标签（帮助新手理解操作）───────────────────────────
    // 左侧力度条说明
    const powerHintTitle = new Node("runtime_gp_power_hint_title");
    powerHintTitle.setParent(playNode);
    powerHintTitle.setPosition(-586, 226, 0);
    powerHintTitle.addComponent(UITransform).setContentSize(80, 28);
    const phtLbl = powerHintTitle.addComponent(Label);
    phtLbl.string = "力度";
    phtLbl.fontSize = 20;
    phtLbl.lineHeight = 24;
    phtLbl.color = new Color(220, 235, 255, 200);
    phtLbl.useSystemFont = true;
    phtLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    phtLbl.verticalAlign = Label.VerticalAlign.CENTER;

    const powerHintSub = new Node("runtime_gp_power_hint_sub");
    powerHintSub.setParent(playNode);
    powerHintSub.setPosition(-586, 202, 0);
    powerHintSub.addComponent(UITransform).setContentSize(80, 22);
    const phsLbl = powerHintSub.addComponent(Label);
    phsLbl.string = "↕拖动";
    phsLbl.fontSize = 15;
    phsLbl.lineHeight = 18;
    phsLbl.color = new Color(180, 210, 255, 160);
    phsLbl.useSystemFont = true;
    phsLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    phsLbl.verticalAlign = Label.VerticalAlign.CENTER;

    // 右侧方向尺说明
    const dirHintTitle = new Node("runtime_gp_dir_hint_title");
    dirHintTitle.setParent(playNode);
    dirHintTitle.setPosition(652, 244, 0);
    dirHintTitle.addComponent(UITransform).setContentSize(86, 28);
    const dhtLbl = dirHintTitle.addComponent(Label);
    dhtLbl.string = "方向";
    dhtLbl.fontSize = 20;
    dhtLbl.lineHeight = 24;
    dhtLbl.color = new Color(220, 235, 255, 200);
    dhtLbl.useSystemFont = true;
    dhtLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    dhtLbl.verticalAlign = Label.VerticalAlign.CENTER;

    const dirHintSub = new Node("runtime_gp_dir_hint_sub");
    dirHintSub.setParent(playNode);
    dirHintSub.setPosition(652, 220, 0);
    dirHintSub.addComponent(UITransform).setContentSize(86, 22);
    const dhsLbl = dirHintSub.addComponent(Label);
    dhsLbl.string = "↕拖动";
    dhsLbl.fontSize = 15;
    dhsLbl.lineHeight = 18;
    dhsLbl.color = new Color(180, 210, 255, 160);
    dhsLbl.useSystemFont = true;
    dhsLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    dhsLbl.verticalAlign = Label.VerticalAlign.CENTER;

    const suggestLine = new Node("runtime_gp_suggest_line");
    suggestLine.setParent(playNode);
    suggestLine.addComponent(UITransform).setContentSize(1280, 720);
    suggestLine.addComponent(Graphics);
    host.runtimeSuggestLine = suggestLine;

    const targetRing = new Node("runtime_gp_target_ring");
    targetRing.setParent(playNode);
    targetRing.addComponent(UITransform).setContentSize(66, 66);
    const ringG = targetRing.addComponent(Graphics);
    ringG.clear();
    ringG.lineWidth = 5;
    ringG.strokeColor = new Color(255, 255, 255, 250);
    ringG.circle(0, 0, 28);
    ringG.stroke();
    targetRing.active = false;
    host.runtimeTargetRing = targetRing;
}

function createPottedBallSlots(parent: Node, prefix: string, count: number) {
    const slots: Node[] = [];
    const gap = 42;
    const startX = -((count - 1) * gap) / 2;
    for (let i = 0; i < count; i += 1) {
        const slot = createPanel(
            parent,
            `${prefix}_slot_${i}`,
            38,
            38,
            startX + i * gap,
            0,
            new Color(11, 22, 36, 205),
            10,
            new Color(255, 255, 255, 75)
        );
        const ball = new Node(`${prefix}_ball_${i}`);
        ball.setParent(slot);
        ball.setPosition(0, 0, 0);
        ball.addComponent(UITransform).setContentSize(32, 32);
        const sprite = ball.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        ball.active = false;
        slots.push(ball);
    }
    return slots;
}

function ensurePottedTray(host: any, playNode: Node) {
    const oldTray = playNode.getChildByName("runtime_gp_potted_tray");
    safeDestroyNode(oldTray);

    const oldPlayerTargets = host.node.getChildByPath("play/player/targets");
    const oldAiTargets = host.node.getChildByPath("play/ai/targets");
    if (oldPlayerTargets) oldPlayerTargets.active = false;
    if (oldAiTargets) oldAiTargets.active = false;

    const _selectedMode = loadProfile().selectedMode || "classic8";
    // 双人对战模式（经典8球/障碍台/排位赛）使用双列；单人模式（限时冲刺/技巧挑战）使用单列
    const isTwoPlayer = _selectedMode === "classic8" || _selectedMode === "obstacle" || _selectedMode === "ranked";

    const tray = createPanel(playNode, "runtime_gp_potted_tray", 900, 86, 0, -328, new Color(12, 24, 40, 210), 14, new Color(255, 255, 255, 65));

    if (isTwoPlayer) {
        // 双人对战：我方落袋 + 对手落袋 双列
        const playerLabel = createLabel(host, tray, "runtime_gp_potted_player_label", "我方落袋", -390, 0, 20, 120);
        playerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        playerLabel.color = new Color(219, 239, 255, 255);
        const aiLabel = createLabel(host, tray, "runtime_gp_potted_ai_label", "对手落袋", 150, 0, 20, 120);
        aiLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        aiLabel.color = new Color(219, 239, 255, 255);

        const playerSlotsRoot = new Node("runtime_gp_potted_player_slots");
        playerSlotsRoot.setParent(tray);
        playerSlotsRoot.setPosition(-165, 0, 0);
        playerSlotsRoot.addComponent(UITransform).setContentSize(320, 46);

        const aiSlotsRoot = new Node("runtime_gp_potted_ai_slots");
        aiSlotsRoot.setParent(tray);
        aiSlotsRoot.setPosition(375, 0, 0);
        aiSlotsRoot.addComponent(UITransform).setContentSize(320, 46);

        host.runtimePlayerTargetSlots = createPottedBallSlots(playerSlotsRoot, "runtime_gp_player", 7);
        host.runtimeAiTargetSlots = createPottedBallSlots(aiSlotsRoot, "runtime_gp_ai", 7);
    } else {
        // 单人模式（限时冲刺 / 技巧挑战）：单列「本局进球」居中
        const centerLabel = createLabel(host, tray, "runtime_gp_potted_center_label", "本局进球", -390, 0, 20, 120);
        centerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
        centerLabel.color = new Color(219, 239, 255, 255);

        const slotsRoot = new Node("runtime_gp_potted_player_slots");
        slotsRoot.setParent(tray);
        slotsRoot.setPosition(-100, 0, 0);
        slotsRoot.addComponent(UITransform).setContentSize(600, 46);

        host.runtimePlayerTargetSlots = createPottedBallSlots(slotsRoot, "runtime_gp_player", 14);
        host.runtimeAiTargetSlots = [];
    }
}

// ─── 击打点小部件 ──────────────────────────────────────────────────────────────
const HIT_R = 32; // 视觉半径（px）

function ensureCueHitWidget(host: any, playNode: Node) {
    const old = playNode.getChildByName("runtime_gp_hit_widget");
    safeDestroyNode(old);

    host.cueHitX = 0;
    host.cueHitY = 0;

    const widget = new Node("runtime_gp_hit_widget");
    widget.setParent(playNode);
    widget.addComponent(UITransform).setContentSize(HIT_R * 2 + 16, HIT_R * 2 + 32);
    // 放在力量杆正下方（力量杆 x=-586, 底部 y≈-275，下移 35px）
    widget.setPosition(-586, -314, 0);

    // 标题
    const lblNode = new Node("lbl");
    lblNode.setParent(widget);
    lblNode.addComponent(UITransform).setContentSize(80, 20);
    const lbl = lblNode.addComponent(Label);
    lbl.string = "击打点";
    lbl.fontSize = 13;
    lbl.color = new Color(200, 220, 255, 180);
    lblNode.setPosition(0, HIT_R + 13, 0);

    // 背景圆（母球面）
    const bgNode = new Node("bg");
    bgNode.setParent(widget);
    bgNode.addComponent(UITransform).setContentSize(HIT_R * 2, HIT_R * 2);
    const bgGfx = bgNode.addComponent(Graphics);
    // 填充
    bgGfx.fillColor = new Color(40, 50, 70, 210);
    bgGfx.circle(0, 0, HIT_R);
    bgGfx.fill();
    // 边框
    bgGfx.lineWidth = 2;
    bgGfx.strokeColor = new Color(255, 255, 255, 130);
    bgGfx.circle(0, 0, HIT_R);
    bgGfx.stroke();
    // 十字准线
    bgGfx.lineWidth = 1;
    bgGfx.strokeColor = new Color(255, 255, 255, 55);
    bgGfx.moveTo(-(HIT_R - 5), 0); bgGfx.lineTo(HIT_R - 5, 0); bgGfx.stroke();
    bgGfx.moveTo(0, -(HIT_R - 5)); bgGfx.lineTo(0, HIT_R - 5); bgGfx.stroke();

    // 击打点（黄色小圆点）
    const dotNode = new Node("dot");
    dotNode.setParent(widget);
    dotNode.addComponent(UITransform).setContentSize(18, 18);
    const dotGfx = dotNode.addComponent(Graphics);
    dotGfx.fillColor = new Color(255, 215, 50, 235);
    dotGfx.circle(0, 0, 8);
    dotGfx.fill();

    const MAX_INNER = HIT_R - 9; // 点中心最大偏移，防止溢出圆边

    const moveDot = (e: any) => {
        if (!e || typeof e.getUILocation !== 'function') return;
        const ui2 = e.getUILocation();
        if (!ui2) return;
        const world = new Vec3(ui2.x, ui2.y, 0);
        const bgUI = bgNode.getComponent(UITransform);
        if (!bgUI) return;
        const local = bgUI.convertToNodeSpaceAR(world);
        const len = Math.sqrt(local.x * local.x + local.y * local.y);
        const cx = len > MAX_INNER ? local.x / len * MAX_INNER : local.x;
        const cy = len > MAX_INNER ? local.y / len * MAX_INNER : local.y;
        dotNode.setPosition(cx, cy, 0);
        host.cueHitX = cx / MAX_INNER;  // -1 ~ +1
        host.cueHitY = cy / MAX_INNER;  // -1(底旋) ~ +1(顶旋)
    };

    bgNode.on(NodeEventType.TOUCH_START, moveDot);
    bgNode.on(NodeEventType.TOUCH_MOVE, moveDot);
}

function ensureGameplayIdentityBar(host: any, playNode: Node) {
    const old = playNode.getChildByName("runtime_gp_identity_bar");
    safeDestroyNode(old);

    const bar = new Node("runtime_gp_identity_bar");
    bar.setParent(playNode);
    bar.setPosition(0, 0, 0);
    bar.addComponent(UITransform).setContentSize(1280, 720);
    bar.setSiblingIndex(playNode.children.length - 1);

    const profile = loadProfile();
    const playerNickname = normalizeNicknameInput(profile.nickname || "") || "玩家";
    const playerInfo = {
        nickname: playerNickname,
        avatarStyle: profile.avatarStyle || "ocean",
        cueName: profile.cueName || "标准球杆",
    };

    // setupGameplayScene 在 applyModePreset 之前调用，所以 host.currentMode 还未赋值
    // 直接从 profile 读取 selectedMode 作为权威来源
    const selectedMode = (["classic8", "timeRush", "trickShot", "obstacle", "ranked"].indexOf(profile.selectedMode || "") >= 0
        ? profile.selectedMode : "classic8") as string;

    // 玩家卡（左侧，所有模式通用）
    // x=-295 使左边缘在 -425，恰好在退出按钮（-549~-461）右侧，不遮挡
    const CARD_W = 260, CARD_H = 74, CARD_Y = 300;
    const playerCard = createPanel(bar, "runtime_gp_player_card", CARD_W, CARD_H, -295, CARD_Y, new Color(15, 34, 58, 228), 14, new Color(255, 255, 255, 72));
    // 头像 x=-98 radius=25 → 右边缘=-73；文字左边缘留 6px 间距从 -67 开始，宽148 → 中心 x=7
    const GP_TEXT_X = 7, GP_TEXT_W = 148;
    createAvatarBadge(host, playerCard, "runtime_gp_player_avatar", playerInfo, -98, 0, 50);
    const pName = createLabel(host, playerCard, "runtime_gp_player_name", playerInfo.nickname, GP_TEXT_X, 13, 21, GP_TEXT_W);
    pName.horizontalAlign = Label.HorizontalAlign.LEFT;
    pName.color = new Color(242, 250, 255, 255);
    // 第二行：经典8球显示胜率，其余模式显示最高记录
    let pMetaText = playerInfo.cueName;
    if (selectedMode === "classic8") {
        const totalMatches = Number(profile.totalMatches || 0);
        const totalWins = Number(profile.totalWins || 0);
        const winRateStr = totalMatches > 0 ? Math.round((totalWins / totalMatches) * 100) + "%" : "--";
        pMetaText = `胜率 ${winRateStr}｜${totalWins}胜${totalMatches - totalWins}负`;
    } else if (selectedMode === "timeRush") {
        const best = profile.timeRushBestScore || 0;
        pMetaText = `最高 ${best > 0 ? best + "分" : "--"}`;
    } else {
        const bestLevel = profile.trickBestLevel || 0;
        pMetaText = `最高通关 ${bestLevel > 0 ? "第" + bestLevel + "关" : "--"}`;
    }
    const pMeta = createLabel(host, playerCard, "runtime_gp_player_meta", pMetaText, GP_TEXT_X, -13, 15, GP_TEXT_W);
    pMeta.horizontalAlign = Label.HorizontalAlign.LEFT;
    pMeta.color = new Color(187, 220, 255, 255);
    host.runtimePlayerTurnMark = createPanel(playerCard, "runtime_gp_player_turn", 12, 12, 112, 0, new Color(89, 229, 129, 245), 6);

    if (selectedMode === "classic8" || selectedMode === "obstacle" || selectedMode === "ranked") {
        // 经典8球 / 障碍台：右侧 AI 卡 + 中间 VS 徽标
        let aiInfo: { nickname: string; avatarStyle: string; cueName: string; score?: number };
        if (selectedMode === "ranked") {
            const rs = loadProfile().rankedScore || 1000;
            const tier = getRankedTierDef(rs);
            const fakeOpp = generateFakeOpponent(tier);
            aiInfo = { nickname: fakeOpp.nickname, avatarStyle: fakeOpp.avatarStyle, cueName: fakeOpp.cueName, score: fakeOpp.score };
        } else {
            aiInfo = { nickname: "AI陪练", avatarStyle: "violet", cueName: "战术球杆" };
        }
        host.runtimeOpponentName = aiInfo.nickname;
        host.runtimeOpponentCueName = aiInfo.cueName;
        const aiCard = createPanel(bar, "runtime_gp_ai_card", CARD_W, CARD_H, 295, CARD_Y, new Color(15, 34, 58, 228), 14, new Color(255, 255, 255, 72));
        createAvatarBadge(host, aiCard, "runtime_gp_ai_avatar", aiInfo, -98, 0, 50);
        const aiName = createLabel(host, aiCard, "runtime_gp_ai_name", aiInfo.nickname, GP_TEXT_X, 13, 21, GP_TEXT_W);
        aiName.horizontalAlign = Label.HorizontalAlign.LEFT;
        aiName.color = new Color(242, 250, 255, 255);
        const aiMetaText = selectedMode === "ranked" && aiInfo.score != null ? `${aiInfo.score}分` : aiInfo.cueName;
        const aiMeta = createLabel(host, aiCard, "runtime_gp_ai_meta", aiMetaText, GP_TEXT_X, -13, 15, GP_TEXT_W);
        aiMeta.horizontalAlign = Label.HorizontalAlign.LEFT;
        aiMeta.color = new Color(187, 220, 255, 255);
        host.runtimeAiTurnMark = createPanel(aiCard, "runtime_gp_ai_turn", 12, 12, 112, 0, new Color(89, 229, 129, 245), 6);

        const centerVs = createPanel(bar, "runtime_gp_vs_badge", 70, 40, 0, CARD_Y, new Color(11, 24, 42, 230), 10, new Color(255, 255, 255, 120));
        const vsLabel = createLabel(host, centerVs, "runtime_gp_vs_text", "VS", 0, 0, 22, 70);
        vsLabel.color = new Color(240, 249, 255, 255);
    } else {
        // 限时冲刺 / 技巧挑战：右侧改为本模式个人战绩卡
        host.runtimeAiTurnMark = null;
        host.runtimeOpponentName = "";
        host.runtimeOpponentCueName = "";

        let statTitle = "个人战绩";
        let statLine1 = "";
        let statLine2 = `累计进球：${profile.totalPots || 0} 个`;
        let statLine3 = "";
        if (selectedMode === "timeRush") {
            const best = profile.timeRushBestScore || 0;
            statLine1 = `历史最高：${best > 0 ? best + " 分" : "暂无记录"}`;
            statLine3 = `胜率：${profile.totalMatches > 0 ? Math.round((profile.totalWins / profile.totalMatches) * 100) + "%" : "--"}`;
        } else {
            // trickShot
            const bestLevel = profile.trickBestLevel || 0;
            statLine1 = `最高通关：${bestLevel > 0 ? "第 " + bestLevel + " 关" : "暂无记录"}`;
            statLine3 = "";
        }

        const statsCard = createPanel(bar, "runtime_gp_stats_card", CARD_W, CARD_H, 295, CARD_Y, new Color(15, 34, 58, 228), 14, new Color(255, 255, 255, 72));

        // 左侧图标区
        const iconBg = createPanel(statsCard, "runtime_gp_stats_icon_bg", 48, 48, -98, 0, new Color(20, 50, 90, 200), 24, new Color(255, 210, 60, 160));
        const iconLabel = createLabel(host, iconBg, "runtime_gp_stats_icon", "记", 0, 0, 20, 44);
        iconLabel.color = new Color(255, 220, 80, 255);

        // 右侧文字区（三行紧凑排列）
        const statTextX = 42;
        const statTextW = 168;
        const titleLbl = createLabel(host, statsCard, "runtime_gp_stats_title", statTitle, statTextX, 20, 16, statTextW);
        titleLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        titleLbl.color = new Color(255, 215, 60, 255);
        titleLbl.enableWrapText = false;
        titleLbl.overflow = Label.Overflow.CLAMP;
        const titleUi = titleLbl.node.getComponent(UITransform);
        if (titleUi) titleUi.setContentSize(statTextW, 22);

        const line1Lbl = createLabel(host, statsCard, "runtime_gp_stats_l1", statLine1, statTextX, 2, 13, statTextW);
        line1Lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        line1Lbl.color = new Color(210, 235, 255, 255);
        line1Lbl.enableWrapText = false;
        line1Lbl.overflow = Label.Overflow.CLAMP;
        line1Lbl.lineHeight = 16;
        const line1Ui = line1Lbl.node.getComponent(UITransform);
        if (line1Ui) line1Ui.setContentSize(statTextW, 20);

        const line2Lbl = createLabel(host, statsCard, "runtime_gp_stats_l2", statLine2, statTextX, -14, 12, statTextW);
        line2Lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        line2Lbl.color = new Color(170, 205, 240, 200);
        line2Lbl.enableWrapText = false;
        line2Lbl.overflow = Label.Overflow.CLAMP;
        line2Lbl.lineHeight = 15;
        const line2Ui = line2Lbl.node.getComponent(UITransform);
        if (line2Ui) line2Ui.setContentSize(statTextW, 20);

        const line3Lbl = createLabel(host, statsCard, "runtime_gp_stats_l3", statLine3, statTextX, -30, 12, statTextW);
        line3Lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        line3Lbl.color = new Color(140, 180, 220, 170);
        line3Lbl.enableWrapText = false;
        line3Lbl.overflow = Label.Overflow.CLAMP;
        line3Lbl.lineHeight = 15;
        const line3Ui = line3Lbl.node.getComponent(UITransform);
        if (line3Ui) line3Ui.setContentSize(statTextW, 20);
    }

    createGameLogo(bar, "runtime_gp_logo", 0, 332, 268, 62);
}

// 各模式台面覆盖色 [R, G, B, A]
const MODE_FELT_OVERLAY: Record<string, [number, number, number, number]> = {
    timeRush:  [15,  55,  160, 108],   // 蓝色竞速
    trickShot: [70,  15,  140, 102],   // 紫色技巧
    obstacle:  [130, 88,  15,  105],   // 障碍台琥珀
    ranked:    [80,  10,  130, 110],   // 排位赛深紫
    classic8:  [0,   0,   0,   0],     // 经典绿台（无覆盖）
};

// 各模式全屏氛围色（极低透明度，渲染在 play 层）
const MODE_AMBIENT_OVERLAY: Record<string, [number, number, number, number]> = {
    timeRush:  [20,  60,  200, 32],
    trickShot: [100, 20,  180, 30],
    obstacle:  [160, 110, 20,  30],
    ranked:    [100, 20,  180, 34],
    classic8:  [0,   0,   0,   0],
};

function applyModeTableTheme(host: any) {
    const table = host.node.getChildByPath("play/table");
    if (!table) return;

    const old = table.getChildByName("runtime_felt_overlay");
    safeDestroyNode(old);

    const mode = (loadProfile().selectedMode || "classic8") as string;
    const [modeR, modeG, modeB, modeA] = MODE_FELT_OVERLAY[mode] ?? [0, 0, 0, 0];
    const themeDef = getEquippedTableTheme();
    const hasCustomTheme = themeDef.id !== "classic";
    const clamp255 = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
    const liftThemeForReadability = (rr: number, gg: number, bb: number) => {
        // 台面底图偏绿，直接乘色会让红/紫/黑主题严重发暗；这里先提亮再做覆盖。
        let r0 = clamp255(rr * 0.78 + 44);
        let g0 = clamp255(gg * 0.78 + 44);
        let b0 = clamp255(bb * 0.78 + 44);
        const luma = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
        if (luma < 96) {
            const d = 96 - luma;
            r0 = clamp255(r0 + d);
            g0 = clamp255(g0 + d);
            b0 = clamp255(b0 + d);
        }
        return [r0, g0, b0] as [number, number, number];
    };

    const feltNode = table.getChildByPath("table") || table;
    // 台面主 Sprite 做轻量偏色兜底：即便覆盖层失效，也要能看见主题变化。
    const feltSprite =
        feltNode.getComponent(Sprite)
        || table.getComponent(Sprite)
        || null;
    if (feltSprite) {
        if (hasCustomTheme) {
            const [tr, tg, tb] = liftThemeForReadability(themeDef.feltColor.r, themeDef.feltColor.g, themeDef.feltColor.b);
            const tintMix = 0.38; // 保持底图亮度，同时体现主题色
            feltSprite.color = new Color(
                clamp255(255 * (1 - tintMix) + tr * tintMix),
                clamp255(255 * (1 - tintMix) + tg * tintMix),
                clamp255(255 * (1 - tintMix) + tb * tintMix),
                255,
            );
        } else {
            feltSprite.color = new Color(255, 255, 255, 255);
        }
    }

    // 叠加覆盖层：自定义主题优先，模式色作为轻量混合，不再压暗台面。
    let r = modeR;
    let g = modeG;
    let b = modeB;
    let a = modeA;
    if (hasCustomTheme) {
        const [tr, tg, tb] = liftThemeForReadability(themeDef.feltColor.r, themeDef.feltColor.g, themeDef.feltColor.b);
        if (modeA > 0) {
            // 主题色优先，模式色只做轻微氛围叠加，避免“看起来都一个颜色”。
            r = clamp255(tr * 0.88 + modeR * 0.12);
            g = clamp255(tg * 0.88 + modeG * 0.12);
            b = clamp255(tb * 0.88 + modeB * 0.12);
            a = Math.max(108, Math.round(modeA * 0.55 + 72));
        } else {
            r = tr;
            g = tg;
            b = tb;
            a = 116;
        }
    }
    if (a === 0) return;

    const tableUI = feltNode.getComponent(UITransform) || table.getComponent(UITransform);
    const w = tableUI?.width ?? 800;
    const h = tableUI?.height ?? 640;

    const overlay = new Node("runtime_felt_overlay");
    overlay.setParent(feltNode);
    overlay.setPosition(0, 0, 0);
    overlay.addComponent(UITransform).setContentSize(w, h);
    overlay.setSiblingIndex(feltNode.children.length - 1);
    const gfx = overlay.addComponent(Graphics);
    gfx.fillColor = new Color(r, g, b, a);
    gfx.rect(-w / 2, -h / 2, w, h);
    gfx.fill();
}

function applyModeAmbientGlow(host: any, playNode: Node) {
    const old = playNode.getChildByName("runtime_mode_ambient");
    safeDestroyNode(old);

    const mode = (loadProfile().selectedMode || "classic8") as string;
    const [r, gb, b, a] = MODE_AMBIENT_OVERLAY[mode] ?? [0, 0, 0, 0];
    if (a === 0) return;

    const glow = new Node("runtime_mode_ambient");
    glow.setParent(playNode);
    glow.setPosition(0, 0, 0);
    glow.addComponent(UITransform).setContentSize(1280, 720);
    const gfx = glow.addComponent(Graphics);
    gfx.fillColor = new Color(r, gb, b, a);
    gfx.rect(-640, -360, 1280, 720);
    gfx.fill();
}

function ensureGameplayTableLogo(host: any) {
    const table = host.node.getChildByPath("play/table");
    if (!table) return;
    const old = table.getChildByName("runtime_gp_table_logo");
    safeDestroyNode(old);

    const logo = new Node("runtime_gp_table_logo");
    logo.setParent(table);
    logo.setPosition(0, 4, 0);
    logo.addComponent(UITransform).setContentSize(360, 96);
    applySpriteCover(logo, GAME_LOGO_PATH, 360, 96);

    const op = logo.getComponent(UIOpacity) || logo.addComponent(UIOpacity);
    op.opacity = 52;

    const fallback = new Node("runtime_gp_table_logo_fallback");
    fallback.setParent(table);
    fallback.setPosition(0, 4, 0);
    fallback.addComponent(UITransform).setContentSize(360, 96);
    const label = fallback.addComponent(Label);
    label.string = "动感桌球";
    label.fontSize = 54;
    label.lineHeight = 60;
    label.useSystemFont = true;
    label.fontFamily = "";
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    label.color = new Color(238, 248, 255, 95);
    label.outlineWidth = 1;
    label.outlineColor = new Color(0, 0, 0, 70);
    const fallbackOp = fallback.getComponent(UIOpacity) || fallback.addComponent(UIOpacity);
    fallbackOp.opacity = 36;
    setTimeout(() => {
        if (!fallback.isValid || !logo.isValid) return;
        const hasSprite = !!logo.getComponent(Sprite)?.spriteFrame;
        fallbackOp.opacity = hasSprite ? 0 : 36;
    }, 120);
}

function showActivityPanel(host: any, indexNode: Node, source = "unknown") {
    const existingRoot = indexNode.getChildByName("runtime_act_panel_root");
    if (existingRoot) { safeDestroyNode(existingRoot); return; }
    trackPanelOpen("activity_panel", source);

    const activities = getActiveActivities();

    const root = new Node("runtime_act_panel_root");
    root.setParent(indexNode);
    root.setPosition(0, 0, 0);
    root.addComponent(UITransform).setContentSize(1280, 720);

    // 暗色遮罩
    const maskNode = new Node("runtime_act_mask");
    maskNode.setParent(root);
    maskNode.setPosition(0, 0, 0);
    maskNode.addComponent(UITransform).setContentSize(1280, 720);
    const maskG = maskNode.addComponent(Graphics);
    maskG.fillColor = new Color(0, 0, 0, 168);
    maskG.rect(-640, -360, 1280, 720);
    maskG.fill();
    maskNode.on(NodeEventType.TOUCH_END, () => safeDestroyNode(root));

    const panelH = activities.length > 0 ? Math.min(400 + activities.length * 100, 560) : 260;
    const panel = createPanel(root, "runtime_act_panel", 860, panelH, 0, 0, new Color(12, 30, 20, 252), 20, new Color(60, 180, 80, 200));

    // 顶部绿色装饰线
    const topLine = new Node("runtime_act_topline");
    topLine.setParent(panel);
    topLine.setPosition(0, panelH / 2 - 4, 0);
    topLine.addComponent(UITransform).setContentSize(860, 4);
    const tlG = topLine.addComponent(Graphics);
    tlG.fillColor = new Color(80, 220, 100, 220);
    tlG.roundRect(-430, -2, 860, 4, 2);
    tlG.fill();

    createLabel(host, panel, "runtime_act_title", "活动中心", 0, panelH / 2 - 36, 34, 500);

    if (activities.length === 0) {
        const emptyLbl = createLabel(host, panel, "runtime_act_empty", "暂无进行中的活动\n敬请期待新活动上线！", 0, 10, 22, 600);
        emptyLbl.color = new Color(160, 200, 160, 200);
    } else {
        activities.forEach((act: ActivityDef, i: number) => {
            const cardY = panelH / 2 - 100 - i * 100;
            const cardNode = createPanel(panel, `runtime_act_card_${i}`, 780, 84, 0, cardY, new Color(20, 50, 28, 240), 14, new Color(60, 180, 80, 160));

            const daysLeft = getActivityDaysLeft(act);
            const timeStr = daysLeft <= 0 ? "今日结束" : `剩余 ${daysLeft} 天`;
            createLabel(host, cardNode, `runtime_act_card_title_${i}`, act.title, -160, 22, 22, 400).horizontalAlign = Label.HorizontalAlign.LEFT;
            const timeLbl = createLabel(host, cardNode, `runtime_act_card_time_${i}`, timeStr, 260, 22, 16, 160);
            timeLbl.color = daysLeft <= 1 ? new Color(255, 100, 100, 255) : new Color(160, 255, 160, 200);
            timeLbl.horizontalAlign = Label.HorizontalAlign.RIGHT;
            const descLbl = createLabel(host, cardNode, `runtime_act_card_desc_${i}`, act.desc, -20, -8, 16, 700);
            descLbl.color = new Color(180, 220, 180, 210);
            descLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
            const rewardLbl = createLabel(host, cardNode, `runtime_act_card_reward_${i}`, `奖励：${act.rewardHint}`, -160, -28, 14, 500);
            rewardLbl.color = new Color(255, 200, 80, 220);
            rewardLbl.horizontalAlign = Label.HorizontalAlign.LEFT;

            // 入场动画
            cardNode.setScale(0.92, 0.92, 1);
            tween(cardNode).delay(0.06 * i).to(0.18, { scale: new Vec3(1, 1, 1) }).start();
        });
    }

    createButton(panel, "runtime_act_close", "关闭", 160, 46, 0, -panelH / 2 + 36, () => {
        host.playEffect("btn_press");
        safeDestroyNode(root);
    });
}

// ── 障碍台：关卡布局系统 ─────────────────────────────────────────────────────
// 3种预设布局 + 矩形墙壁障碍 + 难度缩放（整体调弱版）

type ObstaclePiece = {
    type: "pillar" | "bouncer" | "wall";
    // 相对台面中心的比例坐标 (-1~1)
    rx: number; ry: number;
    // wall 专用：宽高(相对台面半宽/半高)
    rw?: number; rh?: number;
};

type ObstacleLayout = {
    name: string;
    themeColor: [number, number, number];  // 布局主题色
    pieces: ObstaclePiece[];
};

const OBSTACLE_LAYOUTS: ObstacleLayout[] = [
    {
        name: "开放原野",
        themeColor: [130, 88, 15],
        pieces: [
            { type: "bouncer", rx: -0.10, ry: 0.15 },
            { type: "pillar",  rx: -0.40, ry: -0.10 },
            { type: "pillar",  rx:  0.15, ry: -0.25 },
            { type: "pillar",  rx:  0.30, ry:  0.30 },
            { type: "pillar",  rx: -0.25, ry:  0.35 },
            { type: "wall",    rx:  0.05, ry:  0.00, rw: 0.03, rh: 0.30 },
            // hard-only extras
            { type: "pillar",  rx: -0.50, ry:  0.22 },
            { type: "pillar",  rx:  0.20, ry:  0.12 },
        ],
    },
    {
        name: "中路封锁",
        themeColor: [40, 80, 140],
        pieces: [
            { type: "wall",    rx:  0.00, ry:  0.22, rw: 0.35, rh: 0.03 },
            { type: "wall",    rx:  0.00, ry: -0.22, rw: 0.35, rh: 0.03 },
            { type: "bouncer", rx:  0.00, ry:  0.00 },
            { type: "pillar",  rx: -0.30, ry:  0.00 },
            { type: "pillar",  rx:  0.25, ry:  0.15 },
            { type: "pillar",  rx:  0.25, ry: -0.15 },
            // hard-only extras
            { type: "wall",    rx: -0.20, ry:  0.00, rw: 0.03, rh: 0.18 },
            { type: "pillar",  rx: -0.45, ry:  0.30 },
        ],
    },
    {
        name: "密集迷宫",
        themeColor: [100, 30, 100],
        pieces: [
            { type: "wall",    rx: -0.22, ry:  0.18, rw: 0.20, rh: 0.03 },
            { type: "wall",    rx:  0.18, ry: -0.15, rw: 0.03, rh: 0.25 },
            { type: "bouncer", rx: -0.05, ry: -0.08 },
            { type: "pillar",  rx:  0.10, ry:  0.30 },
            { type: "pillar",  rx: -0.38, ry: -0.20 },
            { type: "pillar",  rx:  0.32, ry:  0.10 },
            { type: "pillar",  rx: -0.15, ry: -0.35 },
            // hard-only extras
            { type: "wall",    rx:  0.12, ry:  0.10, rw: 0.15, rh: 0.03 },
            { type: "pillar",  rx: -0.42, ry:  0.28 },
        ],
    },
];

const OBSTACLE_R = 20;
const OBSTACLE_SAFE_RADIUS = 58;
const OBSTACLE_WALL_LENGTH_SCALE = 0.72;
const OBSTACLE_WALL_THICKNESS_SCALE = 0.82;

function spawnObstacles(host: any, playNode: Node) {
    const old = playNode.getChildByName("runtime_obstacle_root");
    safeDestroyNode(old);

    const table = playNode.getChildByPath("table");
    if (!table) return;
    const tableUI = table.getComponent(UITransform);
    if (!tableUI) return;

    const aabb = tableUI.getComputeAABB();
    const cx = aabb.center.x;
    const cy = aabb.center.y;
    const hw = aabb.halfExtents.x;
    const hh = aabb.halfExtents.y;

    const diffRaw = loadProfile().selectedDifficulty || "normal";
    const diff = (diffRaw === "easy" || diffRaw === "hard") ? diffRaw : "normal";

    // 低难度不出最复杂布局，降低“开局被堵死”概率
    const layoutPool = diff === "easy"
        ? OBSTACLE_LAYOUTS.slice(0, 1)
        : diff === "normal"
            ? OBSTACLE_LAYOUTS.slice(0, 2)
            : OBSTACLE_LAYOUTS;
    const layoutIdx = Math.floor(Math.random() * layoutPool.length);
    const layout = layoutPool[layoutIdx];
    host.obstacleLayoutName = layout.name;

    // 边缘优先：优先取远离中心的障碍；普通难度不刷墙，困难仅少量刷墙
    const edgeScore = (piece: ObstaclePiece) => Math.abs(piece.rx) * 1.0 + Math.abs(piece.ry) * 0.7;
    const nonWallPieces = layout.pieces
        .filter((p) => p.type !== "wall")
        .slice()
        .sort((a, b) => edgeScore(b) - edgeScore(a));
    const wallPieces = layout.pieces
        .filter((p) => p.type === "wall")
        .slice()
        .sort((a, b) => edgeScore(b) - edgeScore(a));
    const targetNonWall = diff === "easy" ? 2 : diff === "normal" ? 3 : 4;
    const targetWall = diff === "hard" ? 1 : 0;
    const pieces = [...nonWallPieces.slice(0, targetNonWall), ...wallPieces.slice(0, targetWall)];

    const root = new Node("runtime_obstacle_root");
    root.setParent(playNode);
    root.addComponent(UITransform).setContentSize(10, 10);

    const safePoints: Vec2[] = [
        // 中路两端预留，避免首杆被完全封死
        new Vec2(cx - hw * 0.45, cy),
        new Vec2(cx + hw * 0.25, cy),
    ];
    const whiteBase = playNode.getChildByPath("balls/0/base_ball");
    if (whiteBase) {
        const wp = whiteBase.getWorldPosition();
        safePoints.push(new Vec2(wp.x, wp.y));
    }

    pieces.forEach((piece, i) => {
        const wx = cx + piece.rx * hw;
        const wy = cy + piece.ry * hh;
        const tooCloseToSafePoint = safePoints.some((sp) => Math.hypot(wx - sp.x, wy - sp.y) < OBSTACLE_SAFE_RADIUS);
        const inCenterLane = Math.abs(wy - cy) < hh * 0.10 && Math.abs(wx - cx) < hw * 0.45;
        if (tooCloseToSafePoint || (diff !== "hard" && inCenterLane)) return;

        if (piece.type === "wall") {
            // 矩形墙壁障碍
            let wallW = (piece.rw || 0.10) * hw * 2;
            let wallH = (piece.rh || 0.03) * hh * 2;
            if (wallW >= wallH) {
                wallW *= OBSTACLE_WALL_LENGTH_SCALE;
                wallH *= OBSTACLE_WALL_THICKNESS_SCALE;
            } else {
                wallW *= OBSTACLE_WALL_THICKNESS_SCALE;
                wallH *= OBSTACLE_WALL_LENGTH_SCALE;
            }
            const name = `runtime_obstacle_wall_${i}`;
            const wall = new Node(name);
            wall.setParent(root);
            wall.addComponent(UITransform).setContentSize(wallW, wallH);
            wall.setWorldPosition(wx, wy, 0);

            const rb = wall.addComponent(RigidBody2D);
            (rb as any).type = 0; // Static

            const col = wall.addComponent(PolygonCollider2D);
            const hw2 = wallW / 2, hh2 = wallH / 2;
            col.points = [
                new Vec2(-hw2, -hh2),
                new Vec2( hw2, -hh2),
                new Vec2( hw2,  hh2),
                new Vec2(-hw2,  hh2),
            ];
            col.group = 8;
            (col as any).restitution = 0.25;

            const g = wall.addComponent(Graphics);
            const tc = layout.themeColor;
            g.fillColor = new Color(tc[0], tc[1], tc[2], 210);
            g.roundRect(-wallW / 2, -wallH / 2, wallW, wallH, 4);
            g.fill();
            g.lineWidth = 2;
            g.strokeColor = new Color(
                Math.min(255, tc[0] + 60),
                Math.min(255, tc[1] + 60),
                Math.min(255, tc[2] + 60), 200);
            g.roundRect(-wallW / 2, -wallH / 2, wallW, wallH, 4);
            g.stroke();
        } else {
            // 圆形障碍（pillar / bouncer）
            const isBouncer = piece.type === "bouncer";
            const name = isBouncer ? "runtime_obstacle_bouncer" : `runtime_obstacle_${i}`;
            const ob = new Node(name);
            ob.setParent(root);
            ob.addComponent(UITransform).setContentSize(OBSTACLE_R * 2, OBSTACLE_R * 2);
            ob.setWorldPosition(wx, wy, 0);

            const rb = ob.addComponent(RigidBody2D);
            (rb as any).type = 0;

            const col = ob.addComponent(CircleCollider2D);
            col.radius = OBSTACLE_R;
            col.group = 8;
            (col as any).restitution = isBouncer ? 0.65 : 0.3;

            const g = ob.addComponent(Graphics);
            if (isBouncer) {
                g.fillColor = new Color(210, 165, 30, 240);
                g.circle(0, 0, OBSTACLE_R);
                g.fill();
                g.lineWidth = 3;
                g.strokeColor = new Color(255, 230, 100, 255);
                g.circle(0, 0, OBSTACLE_R);
                g.stroke();
                g.lineWidth = 2;
                g.strokeColor = new Color(255, 255, 180, 200);
                g.circle(0, 0, OBSTACLE_R * 0.55);
                g.stroke();
            } else {
                const tc = layout.themeColor;
                g.fillColor = new Color(tc[0], tc[1], tc[2], 220);
                g.circle(0, 0, OBSTACLE_R);
                g.fill();
                g.lineWidth = 3;
                g.strokeColor = new Color(
                    Math.min(255, tc[0] + 50),
                    Math.min(255, tc[1] + 50),
                    Math.min(255, tc[2] + 50), 255);
                g.circle(0, 0, OBSTACLE_R);
                g.stroke();
                g.lineWidth = 1;
                g.strokeColor = new Color(
                    Math.min(255, tc[0] + 30),
                    Math.min(255, tc[1] + 30),
                    Math.min(255, tc[2] + 30), 160);
                g.circle(0, 0, OBSTACLE_R * 0.55);
                g.stroke();
            }
        }
    });

    // 在台面左上角显示布局名称
    const layoutLabel = createLabel(host, root, "runtime_obstacle_layout_name",
        `📍 ${layout.name}`, cx - hw * 0.85, cy + hh * 0.85, 16, 180);
    layoutLabel.color = new Color(255, 255, 255, 140);
    layoutLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
}

export function setupGameplayScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = false;
    if (playNode) playNode.active = true;
    if (!playNode) return;
    disableLegacyBackground(host);

    // 隐藏场景内置的 ai.png / player.png / vs.png 老图片节点 Sprite
    for (const legacyName of ["ai", "player", "vs"]) {
        const legacyNode = playNode.getChildByName(legacyName);
        if (legacyNode) {
            const sp = legacyNode.getComponent(Sprite);
            if (sp) sp.enabled = false;
        }
    }

    ensureDimOverlay(playNode, "play_dim_overlay", 58);
    applyModeAmbientGlow(host, playNode);
    ensureGameplayTableLogo(host);
    applyModeTableTheme(host);
    if (loadProfile().selectedMode === "obstacle") spawnObstacles(host, playNode);
    // Controls/Tray 先执行（它们会清除所有 runtime_gp_* 子节点）
    ensureGameplayControls(host, playNode);
    ensureCueHitWidget(host, playNode);
    ensurePottedTray(host, playNode);
    // Identity bar 必须最后创建，否则会被 ensureGameplayControls 的清理逻辑删掉
    ensureGameplayIdentityBar(host, playNode);
}

// ─────────────────────────────────────────────────────────────────────────────
// 新手引导
// ─────────────────────────────────────────────────────────────────────────────

function showTutorialOverlay(host: any, indexNode: Node) {
    if (sys.localStorage.getItem(TUTORIAL_DONE_KEY) === "1") return;
    _renderTutorialStep(host, indexNode, 0);
}

function _renderTutorialStep(host: any, indexNode: Node, step: number) {
    const prev = indexNode.getChildByName("runtime_tutorial_root");
    safeDestroyNode(prev);

    type TStep = { title: string; lines: string[]; hl: "modes" | "dash" | null; cardX: number };
    const STEPS: TStep[] = [
        {
            title: "🎱 欢迎来到动感桌球！",
            lines: ["这是一款轻松好玩的台球小游戏", "五种模式：经典对战、限时冲刺、技巧挑战", "障碍台、排位赛，任你挑选", "", "花 1 分钟快速了解基本玩法"],
            hl: null, cardX: 0,
        },
        {
            title: "🎮 五种游戏模式",
            lines: ["【经典 8 球】与 AI 对战，清完己方球后打黑 8", "【限时冲刺】75 秒内进球越多分越高", "【技巧挑战】完成固定摆球关卡", "【障碍台】3 种关卡布局，弹射连锁换金币", "【排位赛】6 个段位晋级，越高奖励越丰厚"],
            hl: "modes", cardX: 250,
        },
        {
            title: "🎯 如何击球",
            lines: ["① 左侧力度条上下拖拽控制力度", "② 右侧方向滑块调整瞄准角度（±45°）", "③ 白色虚线可预判母球与目标球路径", "④ 在力度条上松手即可出杆", "⑤ 无目标球时可自由调整方向避障", "", "排位赛每杆限时，注意计时！"],
            hl: null, cardX: 0,
        },
        {
            title: "🏆 段位 & 金币系统",
            lines: ["每日签到：连续 7 天奖励逐日递增", "每日任务 + 挑战任务：完成领取金币", "成就系统：解锁 10 个永久里程碑", "幸运转盘：消耗金币抽取丰厚奖励", "台面主题：自定义台面颜色风格", "商城：购买和升级球杆提升力量"],
            hl: "dash", cardX: -250,
        },
        {
            title: "✅ 准备出发！",
            lines: ["推荐先从「经典 8 球 · 简单」", "开始你的第一局游戏", "", "日后可点击左上角标题旁的", "「新手引导」按钮重新查看"],
            hl: null, cardX: 0,
        },
    ];

    const TOTAL = STEPS.length;
    if (step >= TOTAL) {
        sys.localStorage.setItem(TUTORIAL_DONE_KEY, "1");
        return;
    }
    const s = STEPS[step];
    const isLast = step === TOTAL - 1;

    const dismiss = () => {
        sys.localStorage.setItem(TUTORIAL_DONE_KEY, "1");
        const r = indexNode.getChildByName("runtime_tutorial_root");
        safeDestroyNode(r);
    };

    const root = new Node("runtime_tutorial_root");
    root.setParent(indexNode);
    root.setSiblingIndex(indexNode.children.length - 1);

    // ── 全屏暗色遮罩（拦截所有触摸） ──────────────────────────────────
    const dimNode = new Node("runtime_tut_dim");
    dimNode.setParent(root);
    dimNode.addComponent(UITransform).setContentSize(1280, 720);
    const dimG = dimNode.addComponent(Graphics);
    dimG.fillColor = new Color(0, 8, 24, 185);
    dimG.rect(-640, -360, 1280, 720);
    dimG.fill();
    dimNode.on(NodeEventType.TOUCH_START, (e: any) => { e.propagationStopped = true; }, dimNode);

    // ── 高亮边框（指向相关 UI 区域） ──────────────────────────────────
    if (s.hl === "modes") {
        // 五个模式卡覆盖范围 x≈-580~0, y≈-275~+237
        const hlN = new Node("runtime_tut_hl");
        hlN.setParent(root);
        hlN.setPosition(-290, -4, 0);
        hlN.addComponent(UITransform).setContentSize(590, 520);
        const hlG = hlN.addComponent(Graphics);
        hlG.lineWidth = 3;
        hlG.strokeColor = new Color(80, 200, 255, 210);
        hlG.roundRect(-295, -260, 590, 520, 16);
        hlG.stroke();
        const hlOp = hlN.addComponent(UIOpacity);
        hlOp.opacity = 60;
        tween(hlOp).to(0.75, { opacity: 220 }).to(0.75, { opacity: 55 }).union().repeatForever().start();
    } else if (s.hl === "dash") {
        // 右侧面板 460×580 @ (330, -8)
        const hlN = new Node("runtime_tut_hl");
        hlN.setParent(root);
        hlN.setPosition(330, -8, 0);
        hlN.addComponent(UITransform).setContentSize(474, 594);
        const hlG = hlN.addComponent(Graphics);
        hlG.lineWidth = 3;
        hlG.strokeColor = new Color(255, 200, 60, 210);
        hlG.roundRect(-237, -297, 474, 594, 18);
        hlG.stroke();
        const hlOp = hlN.addComponent(UIOpacity);
        hlOp.opacity = 60;
        tween(hlOp).to(0.75, { opacity: 220 }).to(0.75, { opacity: 55 }).union().repeatForever().start();
    }

    // ── 步骤卡片 ──────────────────────────────────────────────────────
    const card = createPanel(root, "runtime_tut_card", 700, 420, s.cardX, 10,
        new Color(10, 22, 52, 254), 20, new Color(100, 180, 255, 160));

    // 步骤指示点
    const dotSpacing = 24;
    const dotOffX = -((TOTAL - 1) * dotSpacing) / 2;
    for (let i = 0; i < TOTAL; i++) {
        const dotN = new Node(`runtime_tut_dot_${i}`);
        dotN.setParent(card);
        dotN.setPosition(dotOffX + i * dotSpacing, 178, 0);
        dotN.addComponent(UITransform).setContentSize(16, 16);
        const dg = dotN.addComponent(Graphics);
        if (i === step) {
            dg.fillColor = new Color(80, 200, 255, 255);
            dg.circle(0, 0, 7);
        } else {
            dg.fillColor = i < step ? new Color(60, 140, 200, 200) : new Color(55, 75, 125, 180);
            dg.circle(0, 0, 4);
        }
        dg.fill();
    }

    // 跳过按钮（右上角，始终可见）
    const skipBtn = createButton(card, "runtime_tut_skip", "跳过引导", 128, 32, 268, 178, () => {
        host.playEffect("btn_press");
        dismiss();
    });
    drawRoundRect(skipBtn, 128, 32, 10, new Color(16, 26, 58, 220), new Color(90, 120, 190, 140));
    const skipLbl = skipBtn.getChildByName("runtime_tut_skip_label")?.getComponent(Label);
    if (skipLbl) { skipLbl.fontSize = 15; skipLbl.color = new Color(150, 170, 220, 200); }

    // 标题
    const titleLbl = createLabel(host, card, "runtime_tut_title", s.title, 0, 138, 26, 640);
    titleLbl.color = new Color(255, 232, 100, 255);

    // 分隔线
    const sepN = new Node("runtime_tut_sep");
    sepN.setParent(card);
    sepN.setPosition(0, 114, 0);
    sepN.addComponent(UITransform).setContentSize(640, 2);
    const sepG = sepN.addComponent(Graphics);
    sepG.fillColor = new Color(100, 160, 255, 50);
    sepG.rect(-320, -1, 640, 2);
    sepG.fill();

    // 正文行（跳过空行）
    s.lines.forEach((line, i) => {
        if (!line) return;
        const lbl = createLabel(host, card, `runtime_tut_ln_${i}`, line, -10, 84 - i * 30, 19, 640);
        lbl.color = new Color(190, 218, 255, 215);
        lbl.horizontalAlign = Label.HorizontalAlign.LEFT;
    });

    // ── 底部按钮 ──────────────────────────────────────────────────────
    if (isLast) {
        createButton(card, "runtime_tut_done", "我知道了", 210, 54, -115, -162, () => {
            host.playEffect("btn_press");
            dismiss();
        });
        const startBtn = createButton(card, "runtime_tut_start", "马上开始  ▶", 210, 54, 115, -162, () => {
            host.playEffect("btn_press");
            dismiss();
            safeLoadScene(host, "Scene_ModeSelect");
        });
        drawRoundRect(startBtn, 210, 54, 15, new Color(18, 72, 28, 245), new Color(55, 200, 90, 225));
    } else {
        if (step > 0) {
            const prevBtn = createButton(card, "runtime_tut_prev", "◀ 上一步", 155, 50, -195, -162, () => {
                host.playEffect("btn_press");
                _renderTutorialStep(host, indexNode, step - 1);
            });
            drawRoundRect(prevBtn, 155, 50, 14, new Color(18, 28, 62, 230), new Color(75, 108, 188, 160));
            const prevLbl = prevBtn.getChildByName("runtime_tut_prev_label")?.getComponent(Label);
            if (prevLbl) prevLbl.color = new Color(160, 190, 240, 215);
            const nextBtn = createButton(card, "runtime_tut_next", "下一步  ▶", 200, 54, 65, -162, () => {
                host.playEffect("btn_press");
                _renderTutorialStep(host, indexNode, step + 1);
            });
            drawRoundRect(nextBtn, 200, 54, 15, new Color(18, 58, 108, 245), new Color(55, 158, 255, 225));
        } else {
            const nextBtn = createButton(card, "runtime_tut_next", "下一步  ▶", 240, 56, 0, -162, () => {
                host.playEffect("btn_press");
                _renderTutorialStep(host, indexNode, step + 1);
            });
            drawRoundRect(nextBtn, 240, 56, 15, new Color(18, 58, 108, 245), new Color(55, 158, 255, 225));
        }
    }

    // ── 入场缩放动画 ──────────────────────────────────────────────────
    card.setScale(0.88, 0.88, 1);
    tween(card)
        .to(0.15, { scale: new Vec3(1.03, 1.03, 1) })
        .to(0.08, { scale: new Vec3(1, 1, 1) })
        .start();
}

export function setupHomeScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    createBackground(indexNode);

    // ── 两栏布局：排位主线 + 日常面板 ────────────────────────────────
    createTopBar(host, indexNode);
    createDashboardPanel(host, indexNode);

    const profile = loadProfile();
    const selectedMode = profile.selectedMode || "classic8";
    const leftCardsYOffset = 10;
    const mainHeaderYOffset = -16;
    const relaxHeaderYOffset = -12;

    const relaxTitle = createLabel(host, indexNode, "runtime_mode_relax_title", "轻松来一局", -290, 270 + relaxHeaderYOffset, 22, 320);
    relaxTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
    relaxTitle.color = new Color(228, 242, 255, 220);

    createModeCard(host, indexNode, MODE_DEFS[0], -290, 182 + leftCardsYOffset, 580, 92, selectedMode === "classic8");
    createModeCard(host, indexNode, MODE_DEFS[1], -290, 82 + leftCardsYOffset, 580, 86, selectedMode === "timeRush");
    createModeCard(host, indexNode, MODE_DEFS[3], -290, -18 + leftCardsYOffset, 580, 86, selectedMode === "obstacle");
    createModeCard(host, indexNode, MODE_DEFS[2], -290, -118 + leftCardsYOffset, 580, 86, selectedMode === "trickShot");

    const mainTitle = createLabel(host, indexNode, "runtime_mode_section_title", "排位主线", -290, -179 + mainHeaderYOffset, 26, 360);
    mainTitle.horizontalAlign = Label.HorizontalAlign.LEFT;
    mainTitle.fontSize = 26;
    mainTitle.color = new Color(246, 250, 255, 235);

    createModeCard(host, indexNode, MODE_DEFS[4], -290, -281 + leftCardsYOffset, 580, 98, selectedMode === "ranked");

    if (!profile.nickname && sys.localStorage.getItem(PROFILE_PROMPT_KEY) !== "1") {
        sys.localStorage.setItem(PROFILE_PROMPT_KEY, "1");
        setTimeout(() => showProfileEditor(host, indexNode), 80);
    }

    // 首次进入自动弹出新手引导
    if (sys.localStorage.getItem(TUTORIAL_DONE_KEY) !== "1") {
        setTimeout(() => showTutorialOverlay(host, indexNode), 300);
    }
    hideLegacyIndexChildren(indexNode);
    disableLegacyBackground(host);
}

export function setupModeSelectScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    createBackground(indexNode);

    createLabel(host, indexNode, "runtime_mode_title", "\u9009\u62e9\u684c\u7403\u6a21\u5f0f", 0, 270, 52, 560);
    createLabel(host, indexNode, "runtime_mode_sub", "5\u79cd\u73a9\u6cd5\uff0c\u5f3a\u5dee\u5f02\u4f53\u9a8c", 0, 226, 26, 460);

    MODE_DEFS.slice(0, 3).forEach((mode, idx) => {
        const y = 88 - idx * 152;
        const cardW = 920;
        const card = createPanel(indexNode, `runtime_mode_pick_${mode.key}`, cardW, 132, 0, y, mode.color, 18, new Color(255, 255, 255, 225));
        const buttonW = 150;
        const buttonX = 340;
        const thumb = new Node(`runtime_mode_pick_thumb_${mode.key}`);
        thumb.setParent(card);
        thumb.setPosition(-344, 0, 0);
        const thumbW = 190;
        thumb.addComponent(UITransform).setContentSize(thumbW, 116);
        const mask = thumb.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;
        const cover = new Node(`runtime_mode_pick_thumb_cover_${mode.key}`);
        cover.setParent(thumb);
        cover.setPosition(0, 0, 0);
        applySpriteCover(cover, MODE_COVER_PATH[mode.key], 184, 110);

        // Text area: center between thumbnail right and button left, with generous margins.
        const thumbRight = -344 + thumbW / 2;  // -249
        const btnLeft = buttonX - buttonW / 2;  // 265
        const textX = Math.round((thumbRight + 60 + btnLeft - 30) / 2);  // ≈ 23
        const textW = Math.min(460, (btnLeft - 30) - (thumbRight + 60));  // ≈ 394

        createLabel(host, card, `runtime_mode_pick_title_${mode.key}`, mode.title, textX, 18, 38, textW);
        createLabel(host, card, `runtime_mode_pick_sub_${mode.key}`, mode.subtitle, textX, -24, 22, textW);
        createButton(card, `runtime_mode_pick_btn_${mode.key}`, "开始", buttonW, 64, buttonX, 0, () => {
            beginModeMatch(host, mode.key, "mode_select_start");
        });
    });

    createButton(indexNode, "runtime_mode_back", "返回大厅", 200, 62, 0, -322, () => {
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Home");
    });
    hideLegacyIndexChildren(indexNode);
    disableLegacyBackground(host);
}

export function setupShopScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    createBackground(indexNode);
    showCueShop(host, indexNode, () => {
        safeLoadScene(host, "Scene_Home");
    }, "shop_scene");
    hideLegacyIndexChildren(indexNode);
    disableLegacyBackground(host);
}

export function setupResultScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    createBackground(indexNode);

    const result = loadResult();
    const growth = getGrowthSnapshot();
    const streakTitleStr = getWinStreakTitle(result.winStreak || 0);

    // ── 主结算卡片（所有内容放在同一容器，统一管理间距）────────────────
    const card = createPanel(indexNode, "runtime_result_card", 840, 640, 0, 10,
        new Color(12, 26, 52, 252), 20, new Color(255, 255, 255, 55));

    // 辅助：在 card 内画分隔线
    const addSep = (name: string, y: number) => {
        const n = new Node(name);
        n.setParent(card);
        n.setPosition(0, y, 0);
        n.addComponent(UITransform).setContentSize(780, 2);
        const g = n.addComponent(Graphics);
        g.fillColor = new Color(255, 255, 255, 30);
        g.rect(-390, -1, 780, 2);
        g.fill();
    };

    // curY 从卡片顶部向下动态排列，保证无重叠
    let curY = 284;

    // ── 标题 ─────────────────────────────────────────────────────────
    const resultHeading = result.win
        ? (streakTitleStr ? `本局胜利 · ${streakTitleStr}` : "本局胜利")
        : "本局失利";
    const titleLbl = createLabel(host, card, "runtime_result_title", resultHeading, 0, curY, 48, 740);
    titleLbl.color = result.win ? new Color(255, 238, 128, 255) : new Color(220, 220, 220, 255);
    titleLbl.outlineColor = new Color(0, 0, 0, 220);
    titleLbl.outlineWidth = 3;
    curY -= 56;

    // ── 模式 · 难度/得分 ──────────────────────────────────────────────
    let modeExtra = "";
    if (result.difficultyLabel && result.mode === "classic8") modeExtra = `  ·  难度：${result.difficultyLabel}`;
    else if (result.mode === "timeRush") modeExtra = `  ·  本局得分：${result.modeScore || 0} 分`;
    const modeLbl = createLabel(host, card, "runtime_result_mode",
        `${getModeDisplayName(result.mode)}${modeExtra}`, 0, curY, 22, 720);
    modeLbl.color = new Color(160, 200, 250, 210);
    curY -= 32;

    addSep("runtime_result_sep1", curY + 4);
    curY -= 22;

    // ── 奖励金币 ──────────────────────────────────────────────────────
    const rewardRowY = curY;
    const rewardLbl = createLabel(host, card, "runtime_result_reward",
        `奖励金币  +${result.rewardCoin}`, 0, rewardRowY, 28, 580);
    rewardLbl.color = new Color(255, 228, 80, 255);
    curY -= 38;


    // ── 失败差距提示（鼓励性文案）— 核心信息 ────────────────────────────
    if (!result.win && result.closenessHint) {
        const hintLbl = createLabel(host, card, "runtime_result_closeness",
            `${result.closenessHint}`, 0, curY, 20, 720);
        hintLbl.color = new Color(130, 220, 255, 230);
        hintLbl.outlineWidth = 1;
        hintLbl.outlineColor = new Color(0, 0, 0, 160);
        curY -= 28;
    }

    // ── 里程碑（醒目动画，属于核心反馈）────────────────────────────────
    if ((result.streakMilestoneBonusCoin || 0) > 0) {
        const msLbl = createLabel(host, card, "runtime_result_milestone_bonus",
            `连胜里程碑  +${result.streakMilestoneBonusCoin} 金币！`, 0, curY, 22, 660);
        msLbl.color = new Color(255, 220, 80, 255);
        msLbl.outlineColor = new Color(100, 50, 0, 200);
        msLbl.outlineWidth = 2;
        msLbl.node.setScale(0.6, 0.6, 1);
        tween(msLbl.node).to(0.2, { scale: new Vec3(1.12, 1.12, 1) }).to(0.1, { scale: new Vec3(0.96, 0.96, 1) }).to(0.08, { scale: new Vec3(1, 1, 1) }).start();
        curY -= 32;
    }

    // ── 成就解锁（醒目，属于核心反馈）──────────────────────────────────
    const newAch = result.newAchievements || [];
    if (newAch.length > 0) {
        curY -= 4;
        const achH = 24 + newAch.length * 30;
        const achPanel = createPanel(card, "runtime_result_ach_panel", 780, achH, 0,
            curY - achH / 2 + 12, new Color(22, 50, 18, 225), 12, new Color(55, 190, 80, 155));
        createLabel(host, achPanel, "runtime_result_ach_title", "成就解锁！",
            0, achH / 2 - 16, 17, 500);
        newAch.forEach((a, i) => {
            const rowLbl = createLabel(host, achPanel, `runtime_result_ach_row_${i}`,
                `${a.title}  +${a.rewardCoin}金币`, 0, achH / 2 - 28 - i * 30, 16, 720);
            rowLbl.color = new Color(140, 230, 160, 255);
            rowLbl.node.setScale(0.5, 0.5, 1);
            tween(rowLbl.node).delay(0.12 * i).to(0.18, { scale: new Vec3(1.08, 1.08, 1) }).to(0.1, { scale: new Vec3(1, 1, 1) }).start();
        });
        curY -= achH + 4;
    }

    // ── 次要信息区（可折叠）— 押注/保险/连击/连胜/排位/目标/任务 ─────────
    // 收集所有次要信息行
    const detailLines: { text: string; color: Color }[] = [];

    if (result.rankedScoreDelta !== undefined && result.rankedScore !== undefined) {
        const delta = result.rankedScoreDelta;
        const tier = getRankedTier(result.rankedScore);
        const season = getRankedSeasonInfo(result.rankedScore);
        const deltaStr = delta >= 0 ? `+${delta}` : `${delta}`;
        detailLines.push({
            text: `排位积分 ${deltaStr}  →  ${tier}（${result.rankedScore}分）`,
            color: delta >= 0 ? new Color(180, 140, 255, 240) : new Color(160, 100, 220, 200),
        });
        detailLines.push({
            text: `${season.title} · 当前奖励：${season.currentReward}`,
            color: new Color(255, 214, 92, 235),
        });
        if (season.nextTierName && season.pointsToNext > 0 && season.nextReward) {
            detailLines.push({
                text: `距 ${season.nextTierName} 还差 ${season.pointsToNext} 分 · 下档奖励：${season.nextReward}`,
                color: new Color(150, 204, 255, 220),
            });
        }
    }
    if ((result.betCoin || 0) > 0) {
        detailLines.push({
            text: result.betWin ? `押注赢：+${result.betCoin} 金币` : `押注输：-${result.betCoin} 金币`,
            color: result.betWin ? new Color(120, 255, 140, 230) : new Color(255, 100, 80, 230),
        });
    }
    if (result.streakInsured) {
        detailLines.push({
            text: result.win ? "连胜保险：未使用" : "连胜保险生效：连胜未扣减",
            color: result.win ? new Color(160, 200, 160, 200) : new Color(100, 200, 255, 230),
        });
    }
    if ((result.streakBonusCoin || 0) > 0) {
        detailLines.push({
            text: `连击奖励 +${result.streakBonusCoin}（最高 x${result.bestStreak || 0}）`,
            color: new Color(255, 190, 60, 230),
        });
    }
    if ((result.winStreak || 0) > 0) {
        const titlePart = streakTitleStr ? `【${streakTitleStr}】` : "";
        const bonusTxt = (result.nextMatchPowerBonusPct || 0) > 0
            ? `下一局 +${result.nextMatchPowerBonusPct}%`
            : "";
        detailLines.push({
            text: `${titlePart}连胜 ${result.winStreak} 场${bonusTxt ? "  ·  " + bonusTxt : ""}`,
            color: new Color(100, 210, 255, 230),
        });
    }
    if ((result.goalAchievedBonus || 0) > 0) {
        detailLines.push({
            text: `目标达成！+${result.goalAchievedBonus} 金币`,
            color: new Color(255, 210, 60, 255),
        });
    }
    if (growth.claimableMissionCount > 0) {
        detailLines.push({
            text: `今日可领取任务：${growth.claimableMissionCount} 个`,
            color: new Color(160, 200, 240, 170),
        });
    }

    // 如果有次要信息，点击按钮弹浮层（避免 z-order 被遮 & 与下方内容重叠）
    if (detailLines.length > 0) {
        // 与“奖励金币”同一行展示详情入口，减少视觉跳跃
        rewardLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
        const rewardUi = rewardLbl.node.getComponent(UITransform);
        if (rewardUi) rewardUi.setContentSize(420, rewardUi.height);
        rewardLbl.node.setPosition(-160, rewardRowY, 0);

        const DETAIL_OVERLAY = "runtime_result_detail_overlay";
        const toggleBtn = createButton(card, "runtime_result_detail_toggle",
            `查看详情 (${detailLines.length})`, 182, 36, 250, rewardRowY - 1, () => {
            host.playEffect("btn_press");
            // 已存在则关闭
            const existing = indexNode.getChildByName(DETAIL_OVERLAY);
            if (existing) { safeDestroyNode(existing); return; }

            // 浮层挂在 indexNode 上，永远在 card 之上
            const overlayH = detailLines.length * 32 + 132;
            const overlay = new Node(DETAIL_OVERLAY);
            overlay.setParent(indexNode);
            overlay.setPosition(0, 0, 0);
            overlay.addComponent(UITransform).setContentSize(900, 720);

            // 半透明遮罩，点击遮罩关闭
            const mask = new Node("runtime_result_detail_mask");
            mask.setParent(overlay);
            mask.setPosition(0, 0, 0);
            mask.addComponent(UITransform).setContentSize(900, 720);
            const mg = mask.addComponent(Graphics);
            mg.fillColor = new Color(0, 0, 0, 150);
            mg.rect(-450, -360, 900, 720);
            mg.fill();
            mask.on(NodeEventType.TOUCH_END, () => safeDestroyNode(overlay));

            // 详情面板，阻止触摸穿透到遮罩
            const panel = createPanel(overlay, "runtime_result_detail_panel",
                780, overlayH, 0, 36, new Color(10, 25, 52, 252), 16, new Color(80, 140, 220, 200));
            panel.on(NodeEventType.TOUCH_END, (evt: any) => { evt.propagationStopped = true; });

            createLabel(host, panel, "runtime_result_detail_title",
                "本局详情", 0, overlayH / 2 - 34, 22, 600)
                .color = new Color(200, 220, 255, 255);

            let lineY = overlayH / 2 - 78;
            detailLines.forEach((line, i) => {
                const lbl = createLabel(host, panel, `runtime_result_detail_line_${i}`,
                    line.text, 0, lineY - i * 30, 17, 720);
                lbl.color = line.color;
                lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            });

            createButton(panel, "runtime_result_detail_close", "关闭", 120, 38, 0, -overlayH / 2 + 14, () => {
                host.playEffect("btn_press");
                safeDestroyNode(overlay);
            });
        });
        const toggleLbl = toggleBtn.getChildByName("Label")?.getComponent(Label);
        if (toggleLbl) {
            toggleLbl.fontSize = 16;
            toggleLbl.color = new Color(150, 190, 230, 200);
        }
    }

    // ── 下一局短目标卡 ────────────────────────────────────────────────
    if (result.nextGoal) {
        const goalText = formatNextGoalText(result.nextGoal);
        const bonusCoin = result.nextGoal.bonusCoin || 0;
        const goalPanel = createPanel(card, "runtime_result_goal_card", 780, 46, 0, curY - 23,
            new Color(18, 52, 28, 225), 10, new Color(60, 190, 90, 140));
        const goalLbl = createLabel(host, goalPanel, "runtime_result_goal_lbl",
            `下一局目标：${goalText}  额外 +${bonusCoin} 金币`, 0, 0, 18, 740);
        goalLbl.color = new Color(140, 240, 160, 255);
        goalLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        curY -= 56;
    }

    curY -= 8;
    addSep("runtime_result_sep2", curY + 4);
    curY -= 18;

    // ── 广告区（暂未对接广告，隐藏）────────────────────────────────────
    // const adRow = createPanel(card, "runtime_result_ad", 780, 52, 0, curY - 26, ...);
    // curY -= 64;

    curY -= 8;
    addSep("runtime_result_sep3", curY + 4);
    curY -= 18;

    // ── 按钮重排：第一排主操作（大）/ 第二排次操作（小）──────────────────
    const btnY = curY - 24;
    const againText = (result.nextMatchPowerBonusPct || 0) > 0
        ? `再来一局  +${result.nextMatchPowerBonusPct}%`
        : "再来一局";
    createButton(card, "runtime_btn_result_again", againText, 270, 64, -145, btnY, () => {
        trackRematchClick(result.mode);
        beginModeMatch(host, result.mode || (loadProfile().selectedMode || "classic8"), "result_rematch");
    });
    createButton(card, "runtime_btn_result_home", "返回大厅", 270, 64, 145, btnY, () => {
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Home");
    });
    const subBtnY = btnY - 84;

    // ── 次操作：排位三按钮一排；其他模式双按钮居中 ───────────────────────
    if (result.rankedScore !== undefined) {
        createButton(card, "runtime_btn_result_share", "分享战绩卡", 170, 46, -190, subBtnY, () => {
            host.playEffect("btn_press");
            trackShareClick("result_card");
            shareResult(result);
        });
        createButton(card, "runtime_btn_result_rank", "排行榜", 170, 46, 0, subBtnY, () => {
            host.playEffect("btn_press");
            showLeaderboardModal(host, indexNode, "result_panel");
        });
        createButton(card, "runtime_btn_result_season", "赛季结算", 170, 46, 190, subBtnY, () => {
            host.playEffect("btn_press");
            showRankedSeasonSettlementPanel(host, indexNode, "result_panel");
        });
    } else {
        // 只有两个次按钮时采用左对齐，避免视觉居中显拥挤
        createButton(card, "runtime_btn_result_share", "分享战绩卡", 190, 46, -185, subBtnY, () => {
            host.playEffect("btn_press");
            trackShareClick("result_card");
            shareResult(result);
        });
        createButton(card, "runtime_btn_result_rank", "排行榜", 190, 46, 25, subBtnY, () => {
            host.playEffect("btn_press");
            showLeaderboardModal(host, indexNode, "result_panel");
        });
    }
    hideLegacyIndexChildren(indexNode);
    disableLegacyBackground(host);
}

function getModeAccentHex(mode: string): string {
    if (mode === "classic8") return "#28A06E";
    if (mode === "timeRush") return "#2C80D6";
    if (mode === "trickShot") return "#B25C34";
    return "#2C80D6";
}

function formatNextGoalText(goal: any): string {
    if (!goal) return "";
    const targetValue = Number.isFinite(Number(goal.targetValue ?? goal.targetPots))
        ? Math.max(1, Math.floor(Number(goal.targetValue ?? goal.targetPots)))
        : 1;
    if (typeof goal.label === "string" && goal.label.trim()) {
        return goal.label.trim();
    }
    if (goal.kind === "combo") {
        return `连进 ${targetValue} 球`;
    }
    return `进 ${targetValue} 球`;
}

function canvasRoundRect(ctx: any, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}

function generateShareCardPath(result: ReturnType<typeof loadResult>, cb: (path: string) => void) {
    try {
        const wxAny = (globalThis as any).wx;
        if (!wxAny || typeof wxAny.createOffscreenCanvas !== "function") { cb(""); return; }
        const W = 720, H = 400;
        const canvas = wxAny.createOffscreenCanvas({ type: "2d", width: W, height: H });
        if (!canvas) { cb(""); return; }
        const ctx = canvas.getContext("2d");
        if (!ctx) { cb(""); return; }

        const accent = getModeAccentHex(result.mode);
        const isWin = result.win;

        // 背景
        ctx.fillStyle = "#0B1C36";
        ctx.fillRect(0, 0, W, H);

        // 顶部模式色条
        ctx.fillStyle = accent;
        ctx.fillRect(0, 0, W, 6);

        // 底部色条
        ctx.globalAlpha = 0.4;
        ctx.fillStyle = accent;
        ctx.fillRect(0, H - 4, W, 4);
        ctx.globalAlpha = 1;

        // 边框
        ctx.strokeStyle = "rgba(255,255,255,0.10)";
        ctx.lineWidth = 1;
        ctx.strokeRect(0.5, 0.5, W - 1, H - 1);

        // Logo
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        ctx.fillStyle = "#E8F4FF";
        ctx.font = "bold 26px sans-serif";
        ctx.fillText("动感桌球", 28, 38);

        // 模式角标
        const modeName = getModeDisplayName(result.mode);
        ctx.fillStyle = accent;
        canvasRoundRect(ctx, W - 118, 16, 100, 28, 8);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 15px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(modeName, W - 68, 30);

        // 顶部分隔线
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(20, 66);
        ctx.lineTo(W - 20, 66);
        ctx.stroke();

        // 胜负徽章
        ctx.fillStyle = isWin ? "rgba(30,150,70,0.22)" : "rgba(180,40,40,0.22)";
        canvasRoundRect(ctx, W / 2 - 130, 80, 260, 60, 14);
        ctx.fill();
        ctx.strokeStyle = isWin ? "rgba(60,210,100,0.7)" : "rgba(210,60,60,0.7)";
        ctx.lineWidth = 1.5;
        canvasRoundRect(ctx, W / 2 - 130, 80, 260, 60, 14);
        ctx.stroke();
        ctx.fillStyle = isWin ? "#5CE882" : "#F06060";
        ctx.font = "bold 38px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(isWin ? "本局胜利" : "本局失利", W / 2, 112);

        // 连胜称号行
        const streakTitle = getWinStreakTitle(result.winStreak || 0);
        const winStreak = result.winStreak || 0;
        if (streakTitle) {
            ctx.fillStyle = "#FFD84E";
            ctx.font = "bold 20px sans-serif";
            ctx.fillText(`【${streakTitle}】 连胜 ${winStreak} 场`, W / 2, 158);
        } else if (winStreak > 0) {
            ctx.fillStyle = "#A0C8FF";
            ctx.font = "20px sans-serif";
            ctx.fillText(`连胜 ${winStreak} 场`, W / 2, 158);
        } else {
            ctx.fillStyle = "#607890";
            ctx.font = "18px sans-serif";
            ctx.fillText("继续努力！", W / 2, 158);
        }

        // 分隔线
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(60, 178);
        ctx.lineTo(W - 60, 178);
        ctx.stroke();

        // 数据行1：模式 + 得分/难度
        let statLine1 = `模式：${modeName}`;
        if (result.mode === "classic8" && result.difficultyLabel) {
            statLine1 += `  ·  难度：${result.difficultyLabel}`;
        } else if (result.mode === "timeRush" && (result.modeScore || 0) > 0) {
            statLine1 += `  ·  得分：${result.modeScore}分`;
        }
        ctx.fillStyle = "#A8C8E8";
        ctx.font = "19px sans-serif";
        ctx.fillText(statLine1, W / 2, 210);

        // 数据行2：奖励 + 最高连击
        const bestStreak = result.bestStreak || 0;
        let statLine2 = `奖励 +${result.rewardCoin} 金币`;
        if (bestStreak >= 3) statLine2 += `  ·  最高连击 ${bestStreak}x`;
        ctx.fillStyle = "#FFE060";
        ctx.font = "bold 19px sans-serif";
        ctx.fillText(statLine2, W / 2, 241);

        // 分隔线
        ctx.strokeStyle = "rgba(255,255,255,0.12)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(60, 262);
        ctx.lineTo(W - 60, 262);
        ctx.stroke();

        // 挑战号召
        ctx.fillStyle = "#FFFFFF";
        ctx.font = "bold 24px sans-serif";
        ctx.fillText("来动感桌球挑战我！", W / 2, 308);

        // 玩家昵称
        const profile = loadProfile();
        const nickname = profile.nickname || "台球高手";
        ctx.fillStyle = "#607080";
        ctx.font = "17px sans-serif";
        ctx.fillText(`— ${nickname} 邀你来挑战 —`, W / 2, 346);

        // 点击提示
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = accent;
        ctx.font = "bold 14px sans-serif";
        ctx.fillText("▼  点击进入游戏  ▼", W / 2, 376);
        ctx.globalAlpha = 1;

        wxAny.canvasToTempFilePath({
            canvas,
            success(res: any) { cb(res.tempFilePath || ""); },
            fail() { cb(""); },
        });
    } catch { cb(""); }
}

function shareResult(result: ReturnType<typeof loadResult>) {
    try {
        const wxAny = (globalThis as any).wx;
        if (!wxAny || typeof wxAny.shareAppMessage !== "function") return;
        const streakTitle = getWinStreakTitle(result.winStreak || 0);
        const titlePart = streakTitle ? `【${streakTitle}】` : "";
        const modeText = getModeDisplayName(result.mode);
        const winText = result.win ? "胜利" : "失利";
        const title = `${titlePart}我在动感桌球${modeText}中${winText}，获得 +${result.rewardCoin} 金币！${result.winStreak ? `连胜${result.winStreak}场` : ""}`;
        generateShareCardPath(result, (imageUrl) => {
            wxAny.shareAppMessage({
                title, imageUrl,
                success: () => trackShareSuccess("result_card"),
            });
        });
    } catch { /* 非微信环境忽略 */ }
}

function showLeaderboardModal(host: any, indexNode: Node, source = "unknown") {
    // 防止重复打开
    const existing = indexNode.getChildByName("runtime_leaderboard_overlay");
    if (existing) { safeDestroyNode(existing); return; }
    trackPanelOpen("leaderboard_panel", source);

    setTimeout(() => syncCurrentPlayerRankScores(), 0);

    // ── 全屏遮罩 ────────────────────────────────────────────────────
    const overlay = new Node("runtime_leaderboard_overlay");
    overlay.setParent(indexNode);
    overlay.setPosition(0, 0, 200);
    overlay.addComponent(UITransform).setContentSize(1500, 1500);
    const overlayG = overlay.addComponent(Graphics);
    overlayG.fillColor = new Color(0, 0, 0, 180);
    overlayG.rect(-750, -750, 1500, 1500);
    overlayG.fill();
    const bindOverlayClose = () => {
        overlay.on(NodeEventType.TOUCH_START, (e: any) => {
            e.propagationStopped = true;
            if (overlay.isValid) safeDestroyNode(overlay);
        }, overlay);
    };
    if (typeof host.scheduleOnce === "function") {
        host.scheduleOnce(bindOverlayClose, 0);
    } else {
        setTimeout(bindOverlayClose, 0);
    }

    // ── 主面板 ──────────────────────────────────────────────────────
    const PANEL_W = 680, PANEL_H = 620;
    const panel = new Node("runtime_lb_panel");
    panel.setParent(overlay);
    panel.setPosition(0, 8, 0);
    panel.addComponent(UITransform).setContentSize(PANEL_W, PANEL_H);
    const panelG = panel.addComponent(Graphics);
    panelG.fillColor = new Color(8, 20, 44, 252);
    panelG.roundRect(-PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H, 20);
    panelG.fill();
    panelG.strokeColor = new Color(80, 160, 255, 180);
    panelG.lineWidth = 2;
    panelG.roundRect(-PANEL_W / 2, -PANEL_H / 2, PANEL_W, PANEL_H, 20);
    panelG.stroke();
    panel.on(NodeEventType.TOUCH_START, (e: any) => { e.propagationStopped = true; }, panel);

    const titleLbl = createLabel(host, panel, "lb_title", "排行榜", 0, PANEL_H / 2 - 36, 30, 560);
    titleLbl.color = new Color(255, 218, 80, 255);
    titleLbl.horizontalAlign = Label.HorizontalAlign.CENTER;

    const subtitleLbl = createLabel(host, panel, "lb_subtitle", "全服 TOP10", 0, PANEL_H / 2 - 68, 16, 420);
    subtitleLbl.color = new Color(132, 170, 214, 220);
    subtitleLbl.horizontalAlign = Label.HorizontalAlign.CENTER;

    const closeNode = new Node("lb_close");
    closeNode.setParent(panel);
    closeNode.setPosition(PANEL_W / 2 - 32, PANEL_H / 2 - 32, 0);
    closeNode.addComponent(UITransform).setContentSize(48, 48);
    const closeG = closeNode.addComponent(Graphics);
    closeG.fillColor = new Color(60, 60, 80, 200);
    closeG.circle(0, 0, 22);
    closeG.fill();
    const closeLn = new Node("lbl");
    closeLn.setParent(closeNode);
    closeLn.addComponent(UITransform).setContentSize(44, 44);
    const closeLbl = closeLn.addComponent(Label);
    closeLbl.string = "✕";
    closeLbl.fontSize = 22;
    closeLbl.color = new Color(200, 200, 210, 220);
    closeLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    closeLbl.verticalAlign = Label.VerticalAlign.CENTER;
    closeNode.addComponent(Button);
    closeNode.on(Button.EventType.CLICK, () => {
        host.playEffect("btn_press");
        safeDestroyNode(overlay);
    }, closeNode);

    // ── 分类标签栏（仅保留榜单类型）──────────────────────────────────
    const CATEGORY_TAB_Y = PANEL_H / 2 - 112;
    const TAB_W = 136, TAB_H = 38, TAB_GAP = 12;
    const catGroupW = TAB_W * RANK_CATEGORIES.length + TAB_GAP * (RANK_CATEGORIES.length - 1);
    const catStartX = -catGroupW / 2 + TAB_W / 2;

    let activeCategory: RankCategory = RANK_CATEGORIES[0];
    const categoryTabNodes: Node[] = [];
    let requestSeq = 0;

    const redrawCategoryTabs = () => {
        categoryTabNodes.forEach((tn, i) => {
            const cat = RANK_CATEGORIES[i];
            const isActive = cat === activeCategory;
            const tg = tn.getComponent(Graphics)!;
            tg.clear();
            tg.fillColor = isActive ? new Color(30, 100, 200, 240) : new Color(16, 38, 72, 200);
            tg.strokeColor = isActive ? new Color(100, 180, 255, 255) : new Color(50, 90, 150, 160);
            tg.lineWidth = isActive ? 2 : 1;
            tg.roundRect(-TAB_W / 2, -TAB_H / 2, TAB_W, TAB_H, 10);
            tg.fill();
            tg.roundRect(-TAB_W / 2, -TAB_H / 2, TAB_W, TAB_H, 10);
            tg.stroke();
            const lbl = tn.getChildByName("lbl")?.getComponent(Label);
            if (lbl) lbl.color = isActive ? new Color(220, 240, 255, 255) : new Color(140, 170, 210, 200);
        });
    };

    // 表头
    const headerY = CATEGORY_TAB_Y - 48;
    const header = new Node("lb_header");
    header.setParent(panel);
    header.setPosition(0, headerY, 0);
    header.addComponent(UITransform).setContentSize(PANEL_W - 54, 26);
    const headerG = header.addComponent(Graphics);
    headerG.fillColor = new Color(20, 46, 78, 190);
    headerG.roundRect(-(PANEL_W - 54) / 2, -13, PANEL_W - 54, 26, 8);
    headerG.fill();

    const headerRank = createLabel(host, header, "lb_header_rank", "名次", -(PANEL_W - 54) / 2 + 44, 0, 14, 80);
    headerRank.horizontalAlign = Label.HorizontalAlign.CENTER;
    headerRank.color = new Color(150, 190, 230, 220);

    const headerName = createLabel(host, header, "lb_header_name", "玩家", -(PANEL_W - 54) / 2 + 162, 0, 14, 220);
    headerName.horizontalAlign = Label.HorizontalAlign.LEFT;
    headerName.color = new Color(150, 190, 230, 220);

    const headerScore = createLabel(host, header, "lb_header_score", "成绩", (PANEL_W - 54) / 2 - 78, 0, 14, 130);
    headerScore.horizontalAlign = Label.HorizontalAlign.RIGHT;
    headerScore.color = new Color(150, 190, 230, 220);

    // 内容区
    const contentArea = new Node("lb_content");
    contentArea.setParent(panel);
    contentArea.setPosition(0, -44, 0);
    contentArea.addComponent(UITransform).setContentSize(PANEL_W - 42, 376);

    // 我的成绩
    const myScoreNode = new Node("lb_my_score");
    myScoreNode.setParent(panel);
    myScoreNode.setPosition(0, -PANEL_H / 2 + 42, 0);
    myScoreNode.addComponent(UITransform).setContentSize(PANEL_W - 64, 40);
    const myScoreBg = myScoreNode.addComponent(Graphics);
    myScoreBg.fillColor = new Color(20, 50, 90, 215);
    myScoreBg.roundRect(-(PANEL_W - 64) / 2, -20, PANEL_W - 64, 40, 10);
    myScoreBg.fill();
    const myScoreLblNode = new Node("lbl");
    myScoreLblNode.setParent(myScoreNode);
    myScoreLblNode.setPosition(0, 0, 0);
    myScoreLblNode.addComponent(UITransform).setContentSize(PANEL_W - 64, 40);
    const myScoreLbl = myScoreLblNode.addComponent(Label);
    myScoreLbl.fontSize = 18;
    myScoreLbl.color = new Color(140, 210, 255, 230);
    myScoreLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    myScoreLbl.verticalAlign = Label.VerticalAlign.CENTER;

    const loadTabContent = (cat: RankCategory) => {
        const reqId = ++requestSeq;
        const meta = RANK_DISPLAY[cat];
        const latestProfile = loadProfile();
        const myVal = cat === "wealth"
            ? (latestProfile.coin || 0)
            : (latestProfile.rankedScore || 1000);
        myScoreLbl.string = `${meta.myScoreLabel}：${meta.formatScore(myVal)}`;

        const renderEntries = (entries: FriendRankEntry[], loading = false) => {
            contentArea.destroyAllChildren();

            if (entries.length === 0) {
                const emptyNode = new Node("lb_empty");
                emptyNode.setParent(contentArea);
                emptyNode.setPosition(0, 70, 0);
                emptyNode.addComponent(UITransform).setContentSize(500, 80);
                const emptyLbl = emptyNode.addComponent(Label);
                emptyLbl.string = "全服榜暂无数据\n完成一局游戏后即可上榜";
                emptyLbl.fontSize = 19;
                emptyLbl.lineHeight = 30;
                emptyLbl.color = new Color(140, 160, 190, 180);
                emptyLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
                return;
            }

            if (loading) {
                const loadingNode = new Node("lb_loading");
                loadingNode.setParent(contentArea);
                loadingNode.setPosition(0, 176, 0);
                loadingNode.addComponent(UITransform).setContentSize(500, 28);
                const loadingLbl = loadingNode.addComponent(Label);
                loadingLbl.string = "同步全服榜...";
                loadingLbl.fontSize = 16;
                loadingLbl.color = new Color(140, 170, 200, 180);
                loadingLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
            }

            const visibleCount = Math.min(entries.length, 10);
            const ROW_H = 38;
            const ROW_W = PANEL_W - 54;
            const contentH = contentArea.getComponent(UITransform)?.height ?? 392;
            const topY = contentH / 2 - ROW_H / 2 - 8;

            for (let i = 0; i < visibleCount; i++) {
                const entry = entries[i];
                const ry = topY - i * ROW_H;
                const isTop3 = i < 3;

                const rowBg = new Node(`lb_row_bg_${i}`);
                rowBg.setParent(contentArea);
                rowBg.setPosition(0, ry, 0);
                rowBg.addComponent(UITransform).setContentSize(ROW_W, ROW_H - 4);
                const rbg = rowBg.addComponent(Graphics);
                rbg.fillColor = i % 2 === 0
                    ? new Color(20, 40, 72, 140)
                    : new Color(14, 30, 56, 100);
                rbg.roundRect(-ROW_W / 2, -(ROW_H - 4) / 2, ROW_W, ROW_H - 4, 8);
                rbg.fill();
                if (isTop3) {
                    rbg.strokeColor = i === 0 ? new Color(255, 210, 40, 120)
                        : i === 1 ? new Color(200, 200, 200, 100)
                            : new Color(200, 130, 50, 100);
                    rbg.lineWidth = 1.5;
                    rbg.roundRect(-ROW_W / 2, -(ROW_H - 4) / 2, ROW_W, ROW_H - 4, 8);
                    rbg.stroke();
                }

                const rankNode = new Node(`lb_rank_${i}`);
                rankNode.setParent(contentArea);
                rankNode.setPosition(-ROW_W / 2 + 44, ry, 0);
                rankNode.addComponent(UITransform).setContentSize(64, ROW_H);
                const rankLbl = rankNode.addComponent(Label);
                rankLbl.string = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : `${i + 1}`;
                rankLbl.fontSize = isTop3 ? 20 : 17;
                rankLbl.horizontalAlign = Label.HorizontalAlign.CENTER;
                rankLbl.verticalAlign = Label.VerticalAlign.CENTER;
                if (!isTop3) {
                    rankLbl.color = new Color(160, 180, 210, 200);
                }

                const nameNode = new Node(`lb_name_${i}`);
                nameNode.setParent(contentArea);
                nameNode.setPosition(-ROW_W / 2 + 162, ry, 0);
                nameNode.addComponent(UITransform).setContentSize(260, ROW_H);
                const nameLbl = nameNode.addComponent(Label);
                const shownName = entry.nickname.slice(0, entry.isSelf ? 10 : 12);
                nameLbl.string = entry.isSelf ? `${shownName}(我)` : shownName;
                nameLbl.fontSize = 18;
                nameLbl.horizontalAlign = Label.HorizontalAlign.LEFT;
                nameLbl.verticalAlign = Label.VerticalAlign.CENTER;
                nameLbl.color = isTop3
                    ? (i === 0 ? new Color(255, 228, 100, 255) : new Color(220, 230, 240, 240))
                    : new Color(180, 200, 220, 210);

                const scoreNode = new Node(`lb_score_${i}`);
                scoreNode.setParent(contentArea);
                scoreNode.setPosition(ROW_W / 2 - 78, ry, 0);
                scoreNode.addComponent(UITransform).setContentSize(140, ROW_H);
                const scoreLbl = scoreNode.addComponent(Label);
                scoreLbl.string = RANK_DISPLAY[cat].formatScore(entry.score);
                scoreLbl.fontSize = 18;
                scoreLbl.horizontalAlign = Label.HorizontalAlign.RIGHT;
                scoreLbl.verticalAlign = Label.VerticalAlign.CENTER;
                scoreLbl.color = isTop3
                    ? new Color(255, 220, 100, 255)
                    : new Color(180, 210, 240, 220);
            }
        };

        // 先秒开本地“我”这一行，降低首屏等待感，再异步刷新全服榜。
        const myNickRaw = String(latestProfile.nickname || "").trim();
        const optimisticNick = (myNickRaw || "我").slice(0, 12);
        renderEntries([{ nickname: optimisticNick, avatarUrl: "", score: Math.max(0, Math.floor(myVal)), isSelf: true }], true);

        const key = RANK_KEY_MAP[cat];
        fetchFriendRankByKey(key, (entries: FriendRankEntry[]) => {
            if (!contentArea.isValid) return;
            if (reqId !== requestSeq) return;
            if (cat !== activeCategory) return;
            renderEntries(entries, false);
        }, "global");
    };

    // 分类按钮（财富榜 / 段位榜）
    RANK_CATEGORIES.forEach((cat, i) => {
        const tx = catStartX + i * (TAB_W + TAB_GAP);
        const tabNode = new Node(`lb_tab_${cat}`);
        tabNode.setParent(panel);
        tabNode.setPosition(tx, CATEGORY_TAB_Y, 0);
        tabNode.addComponent(UITransform).setContentSize(TAB_W, TAB_H);
        tabNode.addComponent(Graphics);
        const ln = new Node("lbl");
        ln.setParent(tabNode);
        ln.addComponent(UITransform).setContentSize(TAB_W - 4, TAB_H - 4);
        const lbl = ln.addComponent(Label);
        lbl.string = RANK_DISPLAY[cat].label;
        lbl.fontSize = 18;
        lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
        lbl.verticalAlign = Label.VerticalAlign.CENTER;
        tabNode.addComponent(Button);
        tabNode.on(Button.EventType.CLICK, () => {
            if (activeCategory === cat) return;
            activeCategory = cat;
            host.playEffect("btn_press");
            redrawCategoryTabs();
            loadTabContent(cat);
        }, tabNode);
        categoryTabNodes.push(tabNode);
    });

    const sepBottom = new Node("lb_sep_bottom");
    sepBottom.setParent(panel);
    sepBottom.setPosition(0, CATEGORY_TAB_Y - TAB_H / 2 - 12, 0);
    sepBottom.addComponent(UITransform).setContentSize(PANEL_W - 40, 1);
    const sepBottomG = sepBottom.addComponent(Graphics);
    sepBottomG.fillColor = new Color(60, 100, 160, 120);
    sepBottomG.rect(-(PANEL_W - 40) / 2, 0, PANEL_W - 40, 1);
    sepBottomG.fill();

    redrawCategoryTabs();
    loadTabContent(activeCategory);
}

// 向后兼容（结算页仍然可调用）
function showFriendRankPanel(host: any, indexNode: Node) {
    showLeaderboardModal(host, indexNode, "shortcut");
}
