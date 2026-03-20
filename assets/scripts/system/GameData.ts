import { sys } from "cc";

declare const wx: any;

export type DailyModeMap = Record<string, number>;
export type AvatarShardMap = Record<string, number>;

export type PlayerProfile = {
    coin: number;
    cueName: string;
    ownedCues: string[];
    selectedMode: string;
    selectedDifficulty: "easy" | "normal" | "hard";
    nickname: string;
    avatarStyle: string;
    level: number;
    xp: number;
    totalMatches: number;
    totalWins: number;
    totalPots: number;
    winStreak: number;
    bestWinStreak: number;
    nextMatchPowerBonusPct: number;
    loginStreak: number;
    lastLoginDate: string;
    dailyDate: string;
    dailySigned: boolean;
    dailyPlayCount: number;
    dailyWinCount: number;
    dailyPotCount: number;
    dailyModePlay: DailyModeMap;
    dailyClaimedMissionIds: string[];
    avatarShards: AvatarShardMap;
    avatarOwnedStyles: string[];
    cueUpgrades: Record<string, CueUpgradeState>;
    achievements: Record<string, boolean>;  // achievementId → true（已解锁）
    trickBestLevel: number;  // 技巧挑战最高通过关数（1-10）
    timeRushBestScore: number;  // 限时冲刺历史最高分
    dailyBestStreak: number;  // 今日单局最高连续进球数
    rankedScore: number;  // 排位赛积分（初始1000）
    // 台面主题系统
    tableTheme: string;           // 当前装备的台面主题
    ownedTableThemes: string[];   // 已购买的台面主题 ID
    // 每日幸运转盘
    dailySpinDate: string;        // 上次转盘日期
    dailySpinCount: number;       // 今日已转次数
    rankedSeasonPeakScore: number;     // 当前赛季最高积分
    rankedSeasonPeakSeasonId: string;  // 当前赛季峰值所属赛季
    rankedSeasonClaimedIds: string[];  // 已领取结算奖励的赛季ID
};

export type GameResult = {
    win: boolean;
    mode: string;
    rewardCoin: number;
    elapsedSec: number;
    xpGain?: number;
    level?: number;
    levelUp?: number;
    bestStreak?: number;
    streakBonusCoin?: number;
    winStreak?: number;
    bestWinStreak?: number;
    nextMatchPowerBonusPct?: number;
    streakMilestoneBonusCoin?: number;
    difficultyLabel?: string;
    newAchievements?: { id: string; title: string; rewardCoin: number }[];
    modeScore?: number;  // 限时冲刺本局得分
    betCoin?: number;        // 翻倍押注额（>0 表示有押注）
    betWin?: boolean;        // 押注是否命中
    streakInsured?: boolean; // 是否购买了连胜保险
    rankedScoreDelta?: number; // 排位积分变化（+25 or -10）
    rankedScore?: number;      // 结算后排位积分
    closenessHint?: string;    // 失败时的差距提示（"差3球就能赢了"）
    nextGoal?: NextGoalDef;    // 下一局动态短目标卡
    goalAchievedBonus?: number;  // 本局完成上局目标的奖励金币
};

export type NextGoalKind = "pots" | "combo";

export type NextGoalDef = {
    kind: NextGoalKind;
    targetValue: number;
    bonusCoin: number;
    label?: string;
};

export type CoinTxnType = "add" | "spend";
export type CoinSyncSource = "local" | "wxcloud";

export type CoinTxn = {
    id: string;
    type: CoinTxnType;
    amount: number;
    balanceAfter: number;
    reason: string;
    source: CoinSyncSource;
    at: number;
};

export type CueDef = {
    id: string;
    name: string;
    price: number;
    powerMul: number;
    /** 购买前需解锁的成就 ID */
    unlockAchievementId?: string;
    /** 购买前需达到的等级 */
    unlockLevel?: number;
};

export type CueUpgradeState = {
    cueId: string;
    level: number;  // 1-10
    xp: number;
};

export type DailyMissionDef = {
    id: string;
    title: string;
    target: number;
    rewardCoin: number;
    rewardXp: number;
    rewardAvatarShard: number;
    rewardAvatarStyle?: string;
    tier: "normal" | "challenge";
    kind: "play" | "win" | "mode" | "pot" | "streak";
    mode?: string;
};

export type DailyMissionState = DailyMissionDef & {
    progress: number;
    claimed: boolean;
    canClaim: boolean;
};

export type GrowthSnapshot = {
    level: number;
    xp: number;
    xpNeed: number;
    xpRatio: number;
    totalMatches: number;
    totalWins: number;
    winRate: number;
    loginStreak: number;
    dailySigned: boolean;
    claimableMissionCount: number;
    missions: DailyMissionState[];
};

export type AchievementDef = {
    id: string;
    title: string;
    desc: string;
    rewardCoin: number;
    check: (p: PlayerProfile) => boolean;
};

export type AchievementState = AchievementDef & {
    unlocked: boolean;
};

export type SignInDay = {
    dayNum: number;   // 1-7
    coin: number;
    claimed: boolean;
    isToday: boolean;
};

const PROFILE_KEY = "dynamic_billiards_profile_v1";
const RESULT_KEY = "dynamic_billiards_result_v1";
const COIN_TX_KEY = "dynamic_billiards_coin_tx_v1";
const COIN_PENDING_KEY = "dynamic_billiards_coin_pending_v1";
const WX_COIN_SYNC_FN_KEY = "wx_coin_sync_fn";

const CUE_CATALOG: CueDef[] = [
    { id: "std",      name: "标准球杆", price: 0,    powerMul: 1.00 },
    { id: "swift",    name: "迅捷球杆", price: 600,   powerMul: 1.04 },
    { id: "titan",    name: "泰坦球杆", price: 1800,  powerMul: 1.10 },
    { id: "obsidian", name: "黑曜球杆", price: 2000,  powerMul: 1.14 },
    { id: "frost",    name: "冰霜球杆", price: 2800,  powerMul: 1.16, unlockLevel: 15 },
    { id: "phoenix",  name: "凤凰球杆", price: 4200,  powerMul: 1.18 },
    { id: "aurora",   name: "极光球杆", price: 1200,  powerMul: 1.20, unlockAchievementId: "ach_signin_7" },
    { id: "flame",    name: "烈焰球杆", price: 1600,  powerMul: 1.22, unlockAchievementId: "ach_streak_10" },
    { id: "night",    name: "暗夜球杆", price: 3500,  powerMul: 1.28 },
];

// ── 台面主题系统 ──────────────────────────────────────────────────
export type TableThemeDef = {
    id: string;
    name: string;
    price: number;
    feltColor: { r: number; g: number; b: number };
    unlockLevel?: number;
};

export const TABLE_THEMES: TableThemeDef[] = [
    { id: "classic",  name: "经典绿",   price: 0, feltColor: { r: 34, g: 120, b: 60  } },
    { id: "ocean",    name: "深海蓝",   price: 0, feltColor: { r: 20, g: 60,  b: 130 }, unlockLevel: 3 },
    { id: "crimson",  name: "赤焰红",   price: 0, feltColor: { r: 120, g: 28, b: 28  }, unlockLevel: 6 },
    { id: "royal",    name: "皇家紫",   price: 0, feltColor: { r: 60, g: 20,  b: 100 }, unlockLevel: 10 },
    { id: "midnight", name: "午夜黑",   price: 0, feltColor: { r: 18, g: 18,  b: 28  }, unlockLevel: 15 },
    { id: "gold",     name: "黄金台",   price: 0, feltColor: { r: 100, g: 75, b: 20  }, unlockLevel: 20 },
    { id: "aurora",   name: "极光台",   price: 0, feltColor: { r: 15, g: 80,  b: 80  }, unlockLevel: 25 },
];

// ── 每日幸运转盘 ──────────────────────────────────────────────────
export type SpinPrizeDef = {
    label: string;
    coin: number;
    xp: number;
    weight: number;  // 权重（越高越常见）
};

const SPIN_PRIZES: SpinPrizeDef[] = [
    { label: "小奖",   coin: 20,  xp: 10,  weight: 35 },
    { label: "中奖",   coin: 60,  xp: 25,  weight: 25 },
    { label: "幸运奖", coin: 120, xp: 50,  weight: 18 },
    { label: "大奖",   coin: 250, xp: 80,  weight: 10 },
    { label: "特等奖", coin: 500, xp: 150, weight: 5  },
    { label: "安慰奖", coin: 5,   xp: 5,   weight: 7  },
];

const SPIN_COST_BASE = 150;       // 第1次转盘费用
const SPIN_COST_INCREMENT = 100;  // 每次递增
const SPIN_MAX_DAILY = 5;         // 每日最多转数

const DAILY_MISSION_DEFS: DailyMissionDef[] = [
    { id: "daily_play_2", title: "完成2局对战", target: 2, rewardCoin: 60,  rewardXp: 45, rewardAvatarShard: 2, rewardAvatarStyle: "avatar_01", tier: "normal", kind: "play" },
    { id: "daily_pot_10", title: "进球10次", target: 10, rewardCoin: 90,  rewardXp: 60, rewardAvatarShard: 2, rewardAvatarStyle: "avatar_02", tier: "normal", kind: "pot" },
    { id: "daily_win_1", title: "赢得1局比赛", target: 1, rewardCoin: 120, rewardXp: 80, rewardAvatarShard: 3, rewardAvatarStyle: "avatar_03", tier: "normal", kind: "win" },
];

const DAILY_CHALLENGE_POOL: DailyMissionDef[] = [
    { id: "dc_streak_3",    title: "单局连续进3球",   target: 3,  rewardCoin: 140, rewardXp: 100, rewardAvatarShard: 8,  rewardAvatarStyle: "avatar_05", tier: "challenge", kind: "streak" },
    { id: "dc_pot_20",      title: "今日累计进球20个", target: 20, rewardCoin: 160, rewardXp: 115, rewardAvatarShard: 9,  rewardAvatarStyle: "avatar_06", tier: "challenge", kind: "pot" },
    { id: "dc_win_3",       title: "今日赢得3场",     target: 3,  rewardCoin: 170, rewardXp: 125, rewardAvatarShard: 10, rewardAvatarStyle: "avatar_07", tier: "challenge", kind: "win" },
    { id: "dc_streak_5",    title: "单局连续进5球",   target: 5,  rewardCoin: 190, rewardXp: 140, rewardAvatarShard: 12, rewardAvatarStyle: "avatar_08", tier: "challenge", kind: "streak" },
];

const CUE_NAME_ALIAS: Record<string, string> = {
    "Standard Cue": "标准球杆",
};

const AVATAR_STYLES = [
    "ocean", "sunset", "mint", "violet", "amber",
    "avatar_01", "avatar_02", "avatar_03", "avatar_04", "avatar_05", "avatar_06",
    "avatar_07", "avatar_08", "avatar_09", "avatar_10", "avatar_11", "avatar_12",
    "avatar_13", "avatar_14", "avatar_15", "avatar_16", "avatar_17", "avatar_18",
    "avatar_19", "avatar_20", "avatar_21", "avatar_22", "avatar_23", "avatar_24",
];
const STARTER_AVATAR_STYLES = ["ocean", "sunset", "mint", "violet", "amber"];
const AVATAR_UNLOCK_SHARD_COST = 20;
const MAX_TX_HISTORY = 120;
const MAX_LEVEL = 99;
const STREAK_MILESTONE_REWARD: Record<number, number> = {
    3: 60,
    5: 120,
    8: 240,
};

/** 7天签到奖励表（循环使用） */
const SIGNIN_REWARDS: { coin: number; xp: number }[] = [
    { coin: 30,  xp: 30  },  // Day 1
    { coin: 40,  xp: 40  },  // Day 2
    { coin: 50,  xp: 50  },  // Day 3
    { coin: 60,  xp: 60  },  // Day 4
    { coin: 80,  xp: 70  },  // Day 5
    { coin: 100, xp: 80  },  // Day 6
    { coin: 180, xp: 120 },  // Day 7 大奖
];

/** 成就定义（永久里程碑） */
const ACHIEVEMENT_DEFS: AchievementDef[] = [
    { id: "ach_play_10",   title: "入门台球手", desc: "累计完成 10 局对战",  rewardCoin: 200, check: p => p.totalMatches >= 10 },
    { id: "ach_play_100",  title: "台球老手",   desc: "累计完成 100 局对战", rewardCoin: 500, check: p => p.totalMatches >= 100 },
    { id: "ach_win_10",    title: "初级胜者",   desc: "累计赢得 10 场比赛",  rewardCoin: 300, check: p => p.totalWins >= 10 },
    { id: "ach_streak_5",  title: "连胜冲击",   desc: "达成 5 连胜",        rewardCoin: 400, check: p => (p.bestWinStreak || 0) >= 5 },
    { id: "ach_streak_10", title: "连胜王者",   desc: "达成 10 连胜",       rewardCoin: 800, check: p => (p.bestWinStreak || 0) >= 10 },
    { id: "ach_level_10",  title: "成长之路",   desc: "达到 10 级",         rewardCoin: 600, check: p => p.level >= 10 },
    { id: "ach_signin_7",  title: "签到达人",   desc: "连续签到 7 天",      rewardCoin: 500, check: p => (p.loginStreak || 0) >= 7 },
    { id: "ach_trick_clear",   title: "技巧大师", desc: "技巧挑战通关第10关",      rewardCoin: 600, check: p => (p.trickBestLevel || 0) >= 10 },
    { id: "ach_pot_100",       title: "神射手",   desc: "累计进球 100 个",          rewardCoin: 300, check: p => (p.totalPots || 0) >= 100 },
    { id: "ach_timerush_25",   title: "极速冲击", desc: "限时冲刺单局得分 ≥ 25 分", rewardCoin: 500, check: p => (p.timeRushBestScore || 0) >= 25 },
];

/** 经典8球 AI 难度对应基础奖励 */
const DIFFICULTY_REWARD: Record<string, { win: number; lose: number; label: string }> = {
    easy:   { win: 80,  lose: 15, label: "简单" },
    normal: { win: 130, lose: 20, label: "普通" },
    hard:   { win: 200, lose: 30, label: "困难" },
};
let isCoinSyncing = false;

function getTodayDateKey(date = new Date()) {
    const y = date.getFullYear();
    const mRaw = `${date.getMonth() + 1}`;
    const dRaw = `${date.getDate()}`;
    const m = mRaw.length >= 2 ? mRaw : `0${mRaw}`;
    const d = dRaw.length >= 2 ? dRaw : `0${dRaw}`;
    return `${y}-${m}-${d}`;
}

function getPrevDateKey(dateKey: string) {
    const d = new Date(`${dateKey}T00:00:00`);
    d.setDate(d.getDate() - 1);
    return getTodayDateKey(d);
}

function normalizeMode(mode: string): string {
    if (mode === "classic8" || mode === "timeRush" || mode === "trickShot" || mode === "obstacle" || mode === "ranked") return mode;
    if (mode === "boss") return "trickShot";
    return "classic8";
}

function normalizeCoin(value: any, fallback = 0) {
    const num = Number(value);
    if (!Number.isFinite(num)) return fallback;
    return Math.max(0, Math.floor(num));
}

function normalizeCueName(cueName: any): string {
    const raw = String(cueName || "").trim();
    if (!raw) return "标准球杆";
    const mapped = CUE_NAME_ALIAS[raw] || raw;
    const exists = CUE_CATALOG.find((v) => v.name === mapped);
    return exists ? exists.name : "标准球杆";
}

function normalizeNickname(name: any): string {
    const raw = String(name || "").trim();
    if (!raw) return "";
    return raw.slice(0, 12);
}

function normalizeAvatarStyle(style: any): string {
    const raw = String(style || "").trim();
    return AVATAR_STYLES.indexOf(raw) >= 0 ? raw : "ocean";
}

function normalizeAvatarOwnedStyles(raw: any, currentStyle: string): string[] {
    const list = Array.isArray(raw) ? raw : [];
    const out = list
        .map((v) => normalizeAvatarStyle(v))
        .filter((v, i, arr) => !!v && arr.indexOf(v) === i);
    STARTER_AVATAR_STYLES.forEach((style) => {
        if (out.indexOf(style) < 0) out.push(style);
    });
    if (out.indexOf(currentStyle) < 0) out.push(currentStyle);
    return out;
}

function normalizeOwnedCues(ownedRaw: any, equippedCueName: string) {
    const list = Array.isArray(ownedRaw) ? ownedRaw : [];
    const merged = list
        .map((v) => normalizeCueName(v))
        .filter((v, i, arr) => !!v && arr.indexOf(v) === i);
    if (merged.indexOf("标准球杆") < 0) merged.unshift("标准球杆");
    if (merged.indexOf(equippedCueName) < 0) merged.push(equippedCueName);
    return merged;
}

function normalizeDailyModePlay(raw: any): DailyModeMap {
    const src = raw && typeof raw === "object" ? raw : {};
    const out: DailyModeMap = {};
    Object.keys(src).forEach((k) => {
        out[normalizeMode(k)] = normalizeCoin(src[k], 0);
    });
    return out;
}

function normalizeAvatarShards(raw: any): AvatarShardMap {
    const src = raw && typeof raw === "object" ? raw : {};
    const out: AvatarShardMap = {};
    AVATAR_STYLES.forEach((style) => {
        out[style] = normalizeCoin(src[style], 0);
    });
    return out;
}

function normalizeMissionIds(raw: any) {
    const list = Array.isArray(raw) ? raw : [];
    return list.map((v) => String(v)).filter((v, i, arr) => !!v && arr.indexOf(v) === i);
}

function normalizeSeasonIds(raw: any) {
    const list = Array.isArray(raw) ? raw : [];
    return list.map((v) => String(v)).filter((v, i, arr) => !!v && arr.indexOf(v) === i);
}

function resetDailyState(profile: PlayerProfile, todayKey: string) {
    profile.dailyDate = todayKey;
    profile.dailySigned = false;
    profile.dailyPlayCount = 0;
    profile.dailyWinCount = 0;
    profile.dailyPotCount = 0;
    profile.dailyModePlay = {};
    profile.dailyClaimedMissionIds = [];
    profile.dailyBestStreak = 0;
}

function normalizeProfile(raw: any): PlayerProfile {
    const todayKey = getTodayDateKey();
    const cueName = normalizeCueName(raw?.cueName || "标准球杆");
    const seasonWindow = getSeasonWindow(new Date());
    const currentSeasonId = seasonWindow.seasonId;
    const rawPeakSeasonId = typeof raw?.rankedSeasonPeakSeasonId === "string" ? raw.rankedSeasonPeakSeasonId : currentSeasonId;
    const baseRankedScore = Math.max(0, normalizeCoin(raw?.rankedScore, 1000));
    const peakScore = rawPeakSeasonId === currentSeasonId
        ? Math.max(baseRankedScore, Math.max(0, normalizeCoin(raw?.rankedSeasonPeakScore, baseRankedScore)))
        : baseRankedScore;
    const profile: PlayerProfile = {
        coin: normalizeCoin(raw?.coin, 800),
        cueName,
        ownedCues: normalizeOwnedCues(raw?.ownedCues, cueName),
        selectedMode: normalizeMode(raw?.selectedMode || "classic8"),
        nickname: normalizeNickname(raw?.nickname),
        avatarStyle: normalizeAvatarStyle(raw?.avatarStyle),
        level: Math.max(1, normalizeCoin(raw?.level, 1)),
        xp: normalizeCoin(raw?.xp, 0),
        totalMatches: normalizeCoin(raw?.totalMatches, 0),
        totalWins: normalizeCoin(raw?.totalWins, 0),
        totalPots: normalizeCoin(raw?.totalPots, 0),
        winStreak: Math.max(0, normalizeCoin(raw?.winStreak, 0)),
        bestWinStreak: Math.max(0, normalizeCoin(raw?.bestWinStreak, 0)),
        nextMatchPowerBonusPct: Math.max(0, Math.min(20, normalizeCoin(raw?.nextMatchPowerBonusPct, 0))),
        loginStreak: Math.max(0, normalizeCoin(raw?.loginStreak, 0)),
        lastLoginDate: typeof raw?.lastLoginDate === "string" ? raw.lastLoginDate : "",
        dailyDate: typeof raw?.dailyDate === "string" ? raw.dailyDate : todayKey,
        dailySigned: !!raw?.dailySigned,
        dailyPlayCount: normalizeCoin(raw?.dailyPlayCount, 0),
        dailyWinCount: normalizeCoin(raw?.dailyWinCount, 0),
        dailyPotCount: normalizeCoin(raw?.dailyPotCount, 0),
        dailyModePlay: normalizeDailyModePlay(raw?.dailyModePlay),
        dailyClaimedMissionIds: normalizeMissionIds(raw?.dailyClaimedMissionIds),
        avatarShards: normalizeAvatarShards(raw?.avatarShards),
        avatarOwnedStyles: normalizeAvatarOwnedStyles(raw?.avatarOwnedStyles, normalizeAvatarStyle(raw?.avatarStyle)),
        cueUpgrades: raw?.cueUpgrades && typeof raw.cueUpgrades === "object" ? raw.cueUpgrades : {},
        selectedDifficulty: (["easy", "normal", "hard"].indexOf(raw?.selectedDifficulty) >= 0) ? raw.selectedDifficulty : "normal",
        achievements: raw?.achievements && typeof raw.achievements === "object" ? raw.achievements : {},
        trickBestLevel: Math.max(0, normalizeCoin(raw?.trickBestLevel, 0)),
        timeRushBestScore: Math.max(0, normalizeCoin(raw?.timeRushBestScore, 0)),
        dailyBestStreak: normalizeCoin(raw?.dailyBestStreak, 0),
        rankedScore: baseRankedScore,
        tableTheme: typeof raw?.tableTheme === "string" ? raw.tableTheme : "classic",
        ownedTableThemes: Array.isArray(raw?.ownedTableThemes) ? raw.ownedTableThemes : ["classic"],
        dailySpinDate: typeof raw?.dailySpinDate === "string" ? raw.dailySpinDate : "",
        dailySpinCount: normalizeCoin(raw?.dailySpinCount, 0),
        rankedSeasonPeakScore: peakScore,
        rankedSeasonPeakSeasonId: currentSeasonId,
        rankedSeasonClaimedIds: normalizeSeasonIds(raw?.rankedSeasonClaimedIds),
    };

    if (profile.dailyDate !== todayKey) {
        resetDailyState(profile, todayKey);
    }

    const xpNeed = getXpNeedForLevel(profile.level);
    profile.xp = Math.min(profile.xp, xpNeed);
    if (profile.totalWins > profile.totalMatches) {
        profile.totalWins = profile.totalMatches;
    }
    profile.bestWinStreak = Math.max(profile.bestWinStreak || 0, profile.winStreak || 0);
    if (profile.avatarOwnedStyles.indexOf(profile.avatarStyle) < 0) {
        profile.avatarStyle = "ocean";
    }
    return profile;
}

const DEFAULT_PROFILE: PlayerProfile = normalizeProfile({});

function safeParseArray<T = any>(raw: string | null): T[] {
    if (!raw) return [];
    try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function loadCoinTxHistory(): CoinTxn[] {
    return safeParseArray<CoinTxn>(sys.localStorage.getItem(COIN_TX_KEY));
}

function saveCoinTxHistory(list: CoinTxn[]) {
    sys.localStorage.setItem(COIN_TX_KEY, JSON.stringify(list.slice(-MAX_TX_HISTORY)));
}

function loadPendingCoinOps(): CoinTxn[] {
    return safeParseArray<CoinTxn>(sys.localStorage.getItem(COIN_PENDING_KEY));
}

function savePendingCoinOps(list: CoinTxn[]) {
    sys.localStorage.setItem(COIN_PENDING_KEY, JSON.stringify(list));
}

function newTxnId() {
    return `${Date.now()}_${Math.floor(Math.random() * 1000000)}`;
}

function getCoinSyncFnName() {
    return sys.localStorage.getItem(WX_COIN_SYNC_FN_KEY) || "coinSync";
}

function hasWxCloud() {
    return typeof wx !== "undefined" && !!wx?.cloud && typeof wx.cloud.callFunction === "function";
}

function appendCoinTxn(txn: CoinTxn) {
    const history = loadCoinTxHistory();
    history.push(txn);
    saveCoinTxHistory(history);

    const pending = loadPendingCoinOps();
    pending.push(txn);
    savePendingCoinOps(pending);
}

function applyAuthoritativeBalance(balance: any) {
    if (!Number.isFinite(balance)) return;
    const profile = loadProfile();
    profile.coin = normalizeCoin(balance, profile.coin);
    saveProfile(profile);
}

function isMissionClaimed(profile: PlayerProfile, missionId: string) {
    return profile.dailyClaimedMissionIds.indexOf(missionId) >= 0;
}

function getMissionProgress(profile: PlayerProfile, mission: DailyMissionDef) {
    if (mission.kind === "play") return profile.dailyPlayCount;
    if (mission.kind === "win") return profile.dailyWinCount;
    if (mission.kind === "pot") return profile.dailyPotCount;
    if (mission.kind === "streak") return profile.dailyBestStreak || 0;
    const key = normalizeMode(mission.mode || "classic8");
    return normalizeCoin(profile.dailyModePlay[key], 0);
}

export function getDailyChallengeDef(): DailyMissionDef {
    const todayKey = getTodayDateKey();
    const dateNum = parseInt(todayKey.replace(/-/g, ""), 10);
    return DAILY_CHALLENGE_POOL[dateNum % DAILY_CHALLENGE_POOL.length];
}

function getXpNeedForLevel(level: number) {
    const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
    return 100 + (l - 1) * 45;
}

function buildGrowthSnapshot(profile: PlayerProfile): GrowthSnapshot {
    const xpNeed = getXpNeedForLevel(profile.level);
    const allDefs = [...DAILY_MISSION_DEFS, getDailyChallengeDef()];
    const missions: DailyMissionState[] = allDefs.map((def) => {
        const progress = Math.min(def.target, getMissionProgress(profile, def));
        const claimed = isMissionClaimed(profile, def.id);
        return {
            ...def,
            progress,
            claimed,
            canClaim: !claimed && progress >= def.target,
        };
    });
    const claimableMissionCount = missions.filter((m) => m.canClaim).length;
    const winRate = profile.totalMatches > 0
        ? Math.round((profile.totalWins / profile.totalMatches) * 100)
        : 0;
    return {
        level: profile.level,
        xp: profile.xp,
        xpNeed,
        xpRatio: xpNeed > 0 ? Math.min(1, profile.xp / xpNeed) : 0,
        totalMatches: profile.totalMatches,
        totalWins: profile.totalWins,
        winRate,
        loginStreak: profile.loginStreak,
        dailySigned: profile.dailySigned,
        claimableMissionCount,
        missions,
    };
}

export function setCoinSyncFunctionName(functionName: string) {
    const name = (functionName || "").trim();
    if (!name) {
        sys.localStorage.removeItem(WX_COIN_SYNC_FN_KEY);
        return;
    }
    sys.localStorage.setItem(WX_COIN_SYNC_FN_KEY, name);
}

export function loadProfile(): PlayerProfile {
    const raw = sys.localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE, ownedCues: [...DEFAULT_PROFILE.ownedCues], dailyModePlay: {}, dailyClaimedMissionIds: [], avatarShards: { ...DEFAULT_PROFILE.avatarShards }, avatarOwnedStyles: [...DEFAULT_PROFILE.avatarOwnedStyles] };
    try {
        const data = JSON.parse(raw);
        return normalizeProfile(data);
    } catch {
        return { ...DEFAULT_PROFILE, ownedCues: [...DEFAULT_PROFILE.ownedCues], dailyModePlay: {}, dailyClaimedMissionIds: [], avatarShards: { ...DEFAULT_PROFILE.avatarShards }, avatarOwnedStyles: [...DEFAULT_PROFILE.avatarOwnedStyles] };
    }
}

export function saveProfile(profile: PlayerProfile) {
    const next = normalizeProfile(profile);
    sys.localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
}

export function savePlayerIdentity(nickname: string, avatarStyle: string) {
    const profile = loadProfile();
    profile.nickname = normalizeNickname(nickname);
    const nextStyle = normalizeAvatarStyle(avatarStyle);
    profile.avatarStyle = profile.avatarOwnedStyles.indexOf(nextStyle) >= 0 ? nextStyle : profile.avatarStyle;
    saveProfile(profile);
    return {
        nickname: profile.nickname,
        avatarStyle: profile.avatarStyle,
    };
}

export function getAvatarUnlockCost(style: string) {
    const normalized = normalizeAvatarStyle(style);
    return STARTER_AVATAR_STYLES.indexOf(normalized) >= 0 ? 0 : AVATAR_UNLOCK_SHARD_COST;
}

export function isAvatarStyleOwned(style: string) {
    const normalized = normalizeAvatarStyle(style);
    return loadProfile().avatarOwnedStyles.indexOf(normalized) >= 0;
}

export function unlockAvatarStyle(style: string) {
    const profile = loadProfile();
    const normalized = normalizeAvatarStyle(style);
    if (profile.avatarOwnedStyles.indexOf(normalized) >= 0) {
        return { ok: false, reason: "already_owned", cost: 0, remainShard: normalizeCoin(profile.avatarShards[normalized], 0) };
    }
    const cost = getAvatarUnlockCost(normalized);
    const remain = normalizeCoin(profile.avatarShards[normalized], 0);
    if (cost <= 0) {
        profile.avatarOwnedStyles.push(normalized);
        saveProfile(profile);
        return { ok: true, reason: "starter", cost, remainShard: remain };
    }
    if (remain < cost) {
        return { ok: false, reason: "shard_not_enough", cost, remainShard: remain };
    }
    profile.avatarShards[normalized] = remain - cost;
    profile.avatarOwnedStyles.push(normalized);
    saveProfile(profile);
    return {
        ok: true,
        reason: "unlocked",
        cost,
        remainShard: profile.avatarShards[normalized],
    };
}

export function getCoinBalance() {
    return loadProfile().coin;
}

export function getCueCatalog(): CueDef[] {
    return CUE_CATALOG.map((v) => ({ ...v }));
}

export function getCuePowerMultiplier(cueName: string) {
    const normalized = normalizeCueName(cueName);
    const cueDef = CUE_CATALOG.find((v) => v.name === normalized);
    if (!cueDef) return 1;
    
    // 获取升级等级加成
    const profile = loadProfile();
    const upgradeState = profile.cueUpgrades[cueDef.id];
    const upgradeLevel = upgradeState ? upgradeState.level : 1;
    
    // 基础倍率 + 每级 2% 加成
    return cueDef.powerMul + (upgradeLevel - 1) * 0.02;
}

export function getWinStreak() {
    return Math.max(0, loadProfile().winStreak || 0);
}

export function getNextMatchPowerBonusPct() {
    return Math.max(0, Math.min(20, loadProfile().nextMatchPowerBonusPct || 0));
}

export function consumeNextMatchPowerBonusPct() {
    const profile = loadProfile();
    const bonus = Math.max(0, Math.min(20, profile.nextMatchPowerBonusPct || 0));
    if (bonus > 0) {
        profile.nextMatchPowerBonusPct = 0;
        saveProfile(profile);
    }
    return bonus;
}

/** 获取球杆当前等级 */
export function getCueUpgradeLevel(cueName: string): number {
    const normalized = normalizeCueName(cueName);
    const cueDef = CUE_CATALOG.find((v) => v.name === normalized);
    if (!cueDef) return 1;
    
    const profile = loadProfile();
    const upgradeState = profile.cueUpgrades[cueDef.id];
    return upgradeState ? upgradeState.level : 1;
}

/** 计算升级消耗金币：前期平缓、后期陡峭（指数增长） */
export function getCueUpgradeCost(cueName: string): number {
    const currentLevel = getCueUpgradeLevel(cueName);
    if (currentLevel >= 10) return 0;  // 已满级

    const nextLevel = currentLevel + 1;
    // Lv2=250, Lv3=400, Lv4=650, Lv5=1050, Lv6=1700, Lv7=2800, Lv8=4600, Lv9=7500, Lv10=12200
    return Math.floor(150 * nextLevel + 30 * Math.pow(nextLevel, 2.6));
}

/** 升级球杆 */
export function upgradeCue(cueName: string): { ok: boolean; newLevel: number; cost: number } {
    const normalized = normalizeCueName(cueName);
    const cueDef = CUE_CATALOG.find((v) => v.name === normalized);
    if (!cueDef) return { ok: false, newLevel: 1, cost: 0 };
    
    const profile = loadProfile();
    const currentLevel = profile.cueUpgrades[cueDef.id]?.level || 1;
    
    if (currentLevel >= 10) {
        return { ok: false, newLevel: 10, cost: 0 };  // 已满级
    }
    
    const nextLevel = currentLevel + 1;
    const cost = Math.floor(150 * nextLevel + 30 * Math.pow(nextLevel, 2.6));
    
    // 检查金币是否足够
    if (profile.coin < cost) {
        return { ok: false, newLevel: currentLevel, cost };
    }
    
    // 扣除金币
    profile.coin -= cost;
    
    // 更新升级状态
    if (!profile.cueUpgrades[cueDef.id]) {
        profile.cueUpgrades[cueDef.id] = { cueId: cueDef.id, level: 1, xp: 0 };
    }
    profile.cueUpgrades[cueDef.id].level = nextLevel;
    
    saveProfile(profile);
    
    // 记录金币消耗
    const txn: CoinTxn = {
        id: newTxnId(),
        type: "spend",
        amount: cost,
        balanceAfter: profile.coin,
        reason: `球杆升级：${cueName} Lv.${nextLevel}`,
        source: "local",
        at: Date.now(),
    };
    appendCoinTxn(txn);
    
    return { ok: true, newLevel: nextLevel, cost };
}

export function isCueOwned(cueName: string) {
    const normalized = normalizeCueName(cueName);
    return loadProfile().ownedCues.indexOf(normalized) >= 0;
}

export function equipCue(cueName: string) {
    const normalized = normalizeCueName(cueName);
    const profile = loadProfile();
    if (profile.ownedCues.indexOf(normalized) < 0) return false;
    profile.cueName = normalized;
    saveProfile(profile);
    return true;
}

function updateCoin(
    type: CoinTxnType,
    amount: number,
    reason: string,
    source: CoinSyncSource = "local"
): { ok: boolean; balance: number; txn?: CoinTxn } {
    const normalizedAmount = normalizeCoin(amount, 0);
    const profile = loadProfile();
    if (normalizedAmount <= 0) {
        return { ok: false, balance: profile.coin };
    }

    if (type === "spend" && profile.coin < normalizedAmount) {
        return { ok: false, balance: profile.coin };
    }

    const nextBalance = type === "add"
        ? normalizeCoin(profile.coin + normalizedAmount, profile.coin)
        : normalizeCoin(profile.coin - normalizedAmount, profile.coin);

    profile.coin = nextBalance;
    saveProfile(profile);

    const txn: CoinTxn = {
        id: newTxnId(),
        type,
        amount: normalizedAmount,
        balanceAfter: nextBalance,
        reason: reason || "unknown",
        source,
        at: Date.now(),
    };
    appendCoinTxn(txn);
    flushPendingCoinOps();
    return { ok: true, balance: nextBalance, txn };
}

export function addCoin(amount: number, reason = "reward", source: CoinSyncSource = "local") {
    return updateCoin("add", amount, reason, source).balance;
}

export function trySpendCoin(amount: number, reason = "shop_buy", source: CoinSyncSource = "local") {
    return updateCoin("spend", amount, reason, source);
}

export function addXp(amount: number, reason = "xp_reward") {
    const gain = normalizeCoin(amount, 0);
    const profile = loadProfile();
    if (gain <= 0) {
        return { ok: false, reason: "invalid_amount", gain: 0, level: profile.level, xp: profile.xp, xpNeed: getXpNeedForLevel(profile.level), levelUps: 0 };
    }

    const beforeLevel = profile.level;
    let xpPool = profile.xp + gain;
    while (profile.level < MAX_LEVEL) {
        const need = getXpNeedForLevel(profile.level);
        if (xpPool < need) break;
        xpPool -= need;
        profile.level += 1;
    }

    if (profile.level >= MAX_LEVEL) {
        profile.level = MAX_LEVEL;
        profile.xp = Math.min(xpPool, getXpNeedForLevel(MAX_LEVEL));
    } else {
        profile.xp = xpPool;
    }

    saveProfile(profile);
    const levelUps = profile.level - beforeLevel;
    return {
        ok: true,
        reason,
        gain,
        level: profile.level,
        xp: profile.xp,
        xpNeed: getXpNeedForLevel(profile.level),
        levelUps,
    };
}

/** 记录技巧挑战最高通过关数 */
export function updateTrickBestLevel(level: number) {
    const profile = loadProfile();
    if (level > (profile.trickBestLevel || 0)) {
        profile.trickBestLevel = level;
        saveProfile(profile);
    }
}

/** 返回球杆的解锁状态（是否满足购买前置条件）*/
export function getCueUnlockStatus(cueName: string): { locked: boolean; reason: string } {
    const normalized = normalizeCueName(cueName);
    const target = CUE_CATALOG.find((v) => v.name === normalized);
    if (!target) return { locked: false, reason: "" };
    const profile = loadProfile();
    if (target.unlockAchievementId && !profile.achievements[target.unlockAchievementId]) {
        const achDef = ACHIEVEMENT_DEFS.find((a) => a.id === target.unlockAchievementId);
        return { locked: true, reason: `需成就：${achDef?.title || target.unlockAchievementId}` };
    }
    if (target.unlockLevel && profile.level < target.unlockLevel) {
        return { locked: true, reason: `需要 Lv.${target.unlockLevel}（当前 Lv.${profile.level}）` };
    }
    return { locked: false, reason: "" };
}

export function buyCue(cueName: string) {
    const target = CUE_CATALOG.find((v) => v.name === normalizeCueName(cueName));
    const profile = loadProfile();
    if (!target) {
        return { ok: false, reason: "cue_not_found", balance: profile.coin };
    }

    if (profile.ownedCues.indexOf(target.name) >= 0) {
        profile.cueName = target.name;
        saveProfile(profile);
        return { ok: true, reason: "already_owned", balance: profile.coin };
    }

    // 检查前置解锁条件
    if (target.unlockAchievementId && !profile.achievements[target.unlockAchievementId]) {
        const achDef = ACHIEVEMENT_DEFS.find((a) => a.id === target.unlockAchievementId);
        return { ok: false, reason: "achievement_required", requiredName: achDef?.title || target.unlockAchievementId, balance: profile.coin };
    }
    if (target.unlockLevel && profile.level < target.unlockLevel) {
        return { ok: false, reason: "level_required", requiredLevel: target.unlockLevel, balance: profile.coin };
    }

    if (target.price > 0) {
        const spend = trySpendCoin(target.price, `buy_cue_${target.id}`);
        if (!spend.ok) {
            return { ok: false, reason: "coin_not_enough", balance: spend.balance };
        }
    }

    const profileAfter = loadProfile();
    if (profileAfter.ownedCues.indexOf(target.name) < 0) {
        profileAfter.ownedCues.push(target.name);
    }
    profileAfter.cueName = target.name;
    saveProfile(profileAfter);
    return { ok: true, reason: "bought", balance: profileAfter.coin };
}

export function getCoinTxHistory(limit = 20): CoinTxn[] {
    const max = normalizeCoin(limit, 20);
    const history = loadCoinTxHistory();
    return history.slice(Math.max(0, history.length - max));
}

export function getPendingCoinSyncCount() {
    return loadPendingCoinOps().length;
}

export function getGrowthSnapshot(): GrowthSnapshot {
    return buildGrowthSnapshot(loadProfile());
}

export function claimDailyLoginReward() {
    const profile = loadProfile();
    const todayKey = getTodayDateKey();
    if (profile.dailyDate !== todayKey) {
        resetDailyState(profile, todayKey);
    }

    if (profile.dailySigned) {
        return {
            ok: false,
            reason: "already_signed",
            rewardCoin: 0,
            rewardXp: 0,
            streak: profile.loginStreak,
            growth: buildGrowthSnapshot(profile),
        };
    }

    const prevKey = getPrevDateKey(todayKey);
    if (profile.lastLoginDate === prevKey) {
        profile.loginStreak = Math.max(1, profile.loginStreak + 1);
    } else if (profile.lastLoginDate !== todayKey) {
        profile.loginStreak = 1;
    } else if (profile.loginStreak <= 0) {
        profile.loginStreak = 1;
    }

    profile.lastLoginDate = todayKey;
    profile.dailySigned = true;
    saveProfile(profile);

    // 按7天循环奖励表计算，第7天最丰厚
    const dayIdx = Math.max(0, Math.min(6, (profile.loginStreak - 1) % 7));
    const dayReward = SIGNIN_REWARDS[dayIdx];
    const rewardCoin = dayReward.coin;
    const rewardXp = dayReward.xp;
    addCoin(rewardCoin, "daily_signin");
    const xpRet = addXp(rewardXp, "daily_signin");
    const growth = getGrowthSnapshot();

    return {
        ok: true,
        reason: "claimed",
        rewardCoin,
        rewardXp,
        dayNum: dayIdx + 1,   // 1-7，当前在7天周期中的位置
        level: xpRet.level,
        levelUp: xpRet.levelUps,
        streak: growth.loginStreak,
        growth,
    };
}

export function claimDailyMission(missionId: string) {
    const profile = loadProfile();
    const todayKey = getTodayDateKey();
    if (profile.dailyDate !== todayKey) {
        resetDailyState(profile, todayKey);
    }

    const allDefs = [...DAILY_MISSION_DEFS, getDailyChallengeDef()];
    const mission = allDefs.find((m) => m.id === missionId);
    if (!mission) {
        return { ok: false, reason: "mission_not_found", growth: buildGrowthSnapshot(profile) };
    }

    if (isMissionClaimed(profile, mission.id)) {
        return { ok: false, reason: "already_claimed", growth: buildGrowthSnapshot(profile) };
    }

    const progress = getMissionProgress(profile, mission);
    if (progress < mission.target) {
        return { ok: false, reason: "not_complete", growth: buildGrowthSnapshot(profile) };
    }

    profile.dailyClaimedMissionIds.push(mission.id);
    const shardStyle = normalizeAvatarStyle(mission.rewardAvatarStyle || profile.avatarStyle || "ocean");
    const shardAmount = Math.max(0, normalizeCoin(mission.rewardAvatarShard, 0));
    if (shardAmount > 0) {
        profile.avatarShards[shardStyle] = normalizeCoin(profile.avatarShards[shardStyle], 0) + shardAmount;
    }
    saveProfile(profile);

    addCoin(mission.rewardCoin, `daily_mission_${mission.id}`);
    const xpRet = addXp(mission.rewardXp, `daily_mission_${mission.id}`);
    const growth = getGrowthSnapshot();

    return {
        ok: true,
        reason: "claimed",
        rewardCoin: mission.rewardCoin,
        rewardXp: mission.rewardXp,
        rewardAvatarShard: shardAmount,
        rewardAvatarStyle: shardStyle,
        level: xpRet.level,
        levelUp: xpRet.levelUps,
        growth,
    };
}

export function settleMatchReward(win: boolean, mode: string, rewardCoin: number, playerPottedCount = 0, streakInsured = false) {
    const normalizedMode = normalizeMode(mode || "classic8");
    const coin = addCoin(rewardCoin, "match_reward");

    const baseXp = win ? 56 : 28;
    const modeBonus = normalizedMode === "trickShot" ? 16 : normalizedMode === "timeRush" ? 12 : 8;
    const xpRet = addXp(baseXp + modeBonus, "match_xp");

    const profile = loadProfile();
    profile.totalMatches += 1;
    if (win) profile.totalWins += 1;
    profile.dailyPlayCount += 1;
    if (win) profile.dailyWinCount += 1;
    profile.dailyPotCount += Math.max(0, normalizeCoin(playerPottedCount, 0));
    profile.totalPots = (profile.totalPots || 0) + Math.max(0, normalizeCoin(playerPottedCount, 0));
    profile.dailyModePlay[normalizedMode] = normalizeCoin(profile.dailyModePlay[normalizedMode], 0) + 1;
    if (win) {
        profile.winStreak = Math.max(1, (profile.winStreak || 0) + 1);
    } else if (streakInsured) {
        // 连胜保险生效：失败不减连胜
    } else {
        // 连胜保护：失败不直接清零，而是降1层，保留追击动力。
        profile.winStreak = Math.max(0, (profile.winStreak || 0) - 1);
    }

    profile.bestWinStreak = Math.max(profile.bestWinStreak || 0, profile.winStreak || 0);

    const streak = Math.max(0, profile.winStreak || 0);
    const milestoneBonusCoin = win ? (STREAK_MILESTONE_REWARD[streak] || 0) : 0;
    if (milestoneBonusCoin > 0) {
        addCoin(milestoneBonusCoin, `streak_milestone_${streak}`);
        profile.coin = loadProfile().coin;
    }

    profile.nextMatchPowerBonusPct = streak >= 5 ? 10 : streak >= 3 ? 5 : 0;
    saveProfile(profile);

    const growth = getGrowthSnapshot();
    return {
        coin,
        xpGain: xpRet.gain,
        level: xpRet.level,
        levelUp: xpRet.levelUps,
        claimableMissionCount: growth.claimableMissionCount,
        growth,
        winStreak: profile.winStreak,
        bestWinStreak: profile.bestWinStreak,
        nextMatchPowerBonusPct: profile.nextMatchPowerBonusPct,
        milestoneBonusCoin,
    };
}

export function flushPendingCoinOps() {
    if (!hasWxCloud() || isCoinSyncing) return;
    const pending = loadPendingCoinOps();
    if (pending.length <= 0) return;

    isCoinSyncing = true;
    const profile = loadProfile();
    wx.cloud.callFunction({
        name: getCoinSyncFnName(),
        data: {
            coin: profile.coin,
            operations: pending,
        },
        success: (resp: any) => {
            const result = resp?.result || {};
            if (result.ok === false) return;
            applyAuthoritativeBalance(result.balance);

            if (Number.isFinite(result.appliedCount)) {
                const remain = pending.slice(Math.max(0, Number(result.appliedCount)));
                savePendingCoinOps(remain);
            } else {
                savePendingCoinOps([]);
            }
        },
        fail: () => {
            // Keep pending queue for next retry.
        },
        complete: () => {
            isCoinSyncing = false;
            // 同步完成后如果还有未发送的操作（同步期间新增的），自动重试
            const remaining = loadPendingCoinOps();
            if (remaining.length > 0) {
                setTimeout(() => flushPendingCoinOps(), 500);
            }
        },
    });
}

export function loadResult(): GameResult {
    const raw = sys.localStorage.getItem(RESULT_KEY);
    if (!raw) {
        return { win: false, mode: "classic8", rewardCoin: 0, elapsedSec: 0, xpGain: 0, level: 1, levelUp: 0, bestStreak: 0, streakBonusCoin: 0, winStreak: 0, bestWinStreak: 0, nextMatchPowerBonusPct: 0, streakMilestoneBonusCoin: 0, modeScore: 0, newAchievements: [] };
    }
    try {
        const data = JSON.parse(raw);
        return {
            win: !!data.win,
            mode: normalizeMode(data.mode || "classic8"),
            rewardCoin: normalizeCoin(data.rewardCoin, 0),
            elapsedSec: normalizeCoin(data.elapsedSec, 0),
            xpGain: normalizeCoin(data.xpGain, 0),
            level: Math.max(1, normalizeCoin(data.level, 1)),
            levelUp: normalizeCoin(data.levelUp, 0),
            bestStreak: normalizeCoin(data.bestStreak, 0),
            streakBonusCoin: normalizeCoin(data.streakBonusCoin, 0),
            winStreak: normalizeCoin(data.winStreak, 0),
            bestWinStreak: normalizeCoin(data.bestWinStreak, 0),
            nextMatchPowerBonusPct: normalizeCoin(data.nextMatchPowerBonusPct, 0),
            streakMilestoneBonusCoin: normalizeCoin(data.streakMilestoneBonusCoin, 0),
            modeScore: normalizeCoin(data.modeScore, 0),
            difficultyLabel: typeof data.difficultyLabel === "string" ? data.difficultyLabel : undefined,
            betCoin: data.betCoin != null ? normalizeCoin(data.betCoin, 0) : undefined,
            betWin: data.betWin != null ? !!data.betWin : undefined,
            streakInsured: data.streakInsured != null ? !!data.streakInsured : undefined,
            newAchievements: Array.isArray(data.newAchievements) ? data.newAchievements : [],
            rankedScoreDelta: data.rankedScoreDelta != null ? (Number.isFinite(Number(data.rankedScoreDelta)) ? Math.floor(Number(data.rankedScoreDelta)) : undefined) : undefined,
            rankedScore: data.rankedScore != null ? normalizeCoin(data.rankedScore, 0) : undefined,
            closenessHint: typeof data.closenessHint === "string" ? data.closenessHint : undefined,
            nextGoal: data.nextGoal && Number.isFinite(Number(data.nextGoal.targetValue ?? data.nextGoal.targetPots))
                ? {
                    kind: data.nextGoal.kind === "combo" ? "combo" : "pots",
                    targetValue: Math.min(Math.max(Math.floor(Number(data.nextGoal.targetValue ?? data.nextGoal.targetPots)), 1), 15),
                    bonusCoin: normalizeCoin(data.nextGoal.bonusCoin, 0),
                    label: typeof data.nextGoal.label === "string" ? data.nextGoal.label.slice(0, 32) : undefined,
                }
                : undefined,
            goalAchievedBonus: data.goalAchievedBonus != null ? Math.min(normalizeCoin(data.goalAchievedBonus, 0), 500) : undefined,
        };
    } catch {
        return { win: false, mode: "classic8", rewardCoin: 0, elapsedSec: 0, xpGain: 0, level: 1, levelUp: 0, bestStreak: 0, streakBonusCoin: 0, winStreak: 0, bestWinStreak: 0, nextMatchPowerBonusPct: 0, streakMilestoneBonusCoin: 0, modeScore: 0, newAchievements: [] };
    }
}

export function saveResult(result: GameResult) {
    const normalized = {
        ...result,
        mode: normalizeMode(result.mode),
        rewardCoin: normalizeCoin(result.rewardCoin, 0),
        elapsedSec: normalizeCoin(result.elapsedSec, 0),
        xpGain: normalizeCoin(result.xpGain, 0),
        level: Math.max(1, normalizeCoin(result.level, 1)),
        levelUp: normalizeCoin(result.levelUp, 0),
        bestStreak: normalizeCoin(result.bestStreak, 0),
        streakBonusCoin: normalizeCoin(result.streakBonusCoin, 0),
        winStreak: normalizeCoin(result.winStreak, 0),
        bestWinStreak: normalizeCoin(result.bestWinStreak, 0),
        nextMatchPowerBonusPct: normalizeCoin(result.nextMatchPowerBonusPct, 0),
        streakMilestoneBonusCoin: normalizeCoin(result.streakMilestoneBonusCoin, 0),
        modeScore: normalizeCoin(result.modeScore, 0),
    };
    sys.localStorage.setItem(RESULT_KEY, JSON.stringify(normalized));
}

export function getModeDisplayName(mode: string) {
    const normalized = normalizeMode(mode);
    if (normalized === "classic8") return "经典8球";
    if (normalized === "timeRush") return "限时冲刺";
    if (normalized === "trickShot") return "技巧挑战";
    if (normalized === "obstacle") return "障碍台";
    if (normalized === "ranked")  return "排位赛";
    return "经典8球";
}

// ── 排位赛段位配置表 ──────────────────────────────────────────────
export type RankedTierDef = {
    id: string;        // 段位标识
    name: string;      // 显示名
    floor: number;     // 段位底分（保护线）
    ceiling: number;   // 段位顶分（升段线，最高段无上限用 Infinity）
    entryFee: number;  // 入场费
    winReward: number; // 胜利奖励
    loseReward: number; // 失败安慰奖
    winScore: number;  // 胜利积分
    loseScore: number; // 失败扣分
    aiDifficulty: string; // AI难度映射
    shotClockSec: number; // 每杆限时
    color: string;     // 段位主色（CSS hex）
};

export type RankedSeasonRewardDef = {
    tierId: string;
    tierName: string;
    rewardTitle: string;
    rewardCoin: number;
};

export type RankedSeasonInfo = {
    seasonId: string;
    title: string;
    daysLeft: number;
    currentTierId: string;
    currentTierName: string;
    currentReward: string;
    nextTierName?: string;
    nextReward?: string;
    pointsToNext: number;
    progressRatio: number;
    rewards: RankedSeasonRewardDef[];
};

export type RankedSeasonSettlementInfo = {
    seasonId: string;
    title: string;
    daysLeft: number;
    peakScore: number;
    peakTierId: string;
    peakTierName: string;
    rewardTitle: string;
    rewardCoin: number;
    claimed: boolean;
    canClaim: boolean;
};

export const RANKED_TIERS: RankedTierDef[] = [
    { id: "bronze",   name: "黄铜", floor: 0,    ceiling: 1100, entryFee: 80,  winReward: 300,  loseReward: 20,  winScore: 35, loseScore: -8,  aiDifficulty: "easy",   shotClockSec: 20, color: "#CD7F32" },
    { id: "silver",   name: "白银", floor: 1100, ceiling: 1300, entryFee: 100, winReward: 350,  loseReward: 20,  winScore: 28, loseScore: -11, aiDifficulty: "normal", shotClockSec: 18, color: "#C0C0C0" },
    { id: "gold",     name: "黄金", floor: 1300, ceiling: 1600, entryFee: 150, winReward: 450,  loseReward: 30,  winScore: 22, loseScore: -14, aiDifficulty: "hard",   shotClockSec: 15, color: "#FFD700" },
    { id: "platinum", name: "白金", floor: 1600, ceiling: Infinity, entryFee: 200, winReward: 600, loseReward: 40, winScore: 18, loseScore: -18, aiDifficulty: "master", shotClockSec: 13, color: "#E5E4E2" },
];

export const RANKED_SEASON_REWARDS: RankedSeasonRewardDef[] = [
    { tierId: "bronze", tierName: "黄铜", rewardTitle: "黄铜头像框", rewardCoin: 60 },
    { tierId: "silver", tierName: "白银", rewardTitle: "白银头像框", rewardCoin: 90 },
    { tierId: "gold", tierName: "黄金", rewardTitle: "黄金台面边框", rewardCoin: 140 },
    { tierId: "platinum", tierName: "白金", rewardTitle: "白金赛季称号", rewardCoin: 220 },
];

function getSeasonWindow(now = new Date()) {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const monthStr = now.getMonth() + 1 < 10 ? `0${now.getMonth() + 1}` : `${now.getMonth() + 1}`;
    const seasonId = `S${String(now.getFullYear()).slice(-2)}${monthStr}`;
    return { seasonId, start, end };
}

function syncRankedSeasonState(profile: PlayerProfile) {
    const currentSeasonId = getSeasonWindow(new Date()).seasonId;
    if (profile.rankedSeasonPeakSeasonId !== currentSeasonId) {
        profile.rankedSeasonPeakSeasonId = currentSeasonId;
        profile.rankedSeasonPeakScore = Math.max(0, profile.rankedScore || 0);
    } else {
        profile.rankedSeasonPeakScore = Math.max(
            Math.max(0, profile.rankedSeasonPeakScore || 0),
            Math.max(0, profile.rankedScore || 0),
        );
    }
    if (!Array.isArray(profile.rankedSeasonClaimedIds)) {
        profile.rankedSeasonClaimedIds = [];
    }
}

export function getRankedSeasonRewardTextByTierId(tierId: string): string {
    const reward = RANKED_SEASON_REWARDS.find((item) => item.tierId === tierId) || RANKED_SEASON_REWARDS[0];
    return `${reward.rewardTitle} +${reward.rewardCoin}金币`;
}

export function getRankedSeasonInfo(score = getRankedScore()): RankedSeasonInfo {
    const now = new Date();
    const { seasonId, end } = getSeasonWindow(now);
    const tier = getRankedTierDef(score);
    const tierIndex = RANKED_TIERS.findIndex((item) => item.id === tier.id);
    const nextTier = tierIndex >= 0 && tierIndex < RANKED_TIERS.length - 1 ? RANKED_TIERS[tierIndex + 1] : null;
    const currentReward = getRankedSeasonRewardTextByTierId(tier.id);
    const nextReward = nextTier ? getRankedSeasonRewardTextByTierId(nextTier.id) : undefined;
    const msLeft = Math.max(0, end.getTime() - now.getTime());
    const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));
    const pointsToNext = nextTier ? Math.max(0, nextTier.floor - Math.max(0, score)) : 0;
    const span = nextTier ? Math.max(1, nextTier.floor - tier.floor) : 1;
    const progressRatio = nextTier ? Math.max(0, Math.min(1, (Math.max(0, score) - tier.floor) / span)) : 1;
    return {
        seasonId,
        title: `${seasonId}赛季`,
        daysLeft,
        currentTierId: tier.id,
        currentTierName: tier.name,
        currentReward,
        nextTierName: nextTier?.name,
        nextReward,
        pointsToNext,
        progressRatio,
        rewards: RANKED_SEASON_REWARDS.slice(),
    };
}

export function getRankedSeasonSettlementInfo(): RankedSeasonSettlementInfo {
    const profile = loadProfile();
    syncRankedSeasonState(profile);
    saveProfile(profile);
    const season = getRankedSeasonInfo(profile.rankedSeasonPeakScore || profile.rankedScore || 1000);
    const reward = RANKED_SEASON_REWARDS.find((item) => item.tierId === season.currentTierId) || RANKED_SEASON_REWARDS[0];
    const claimed = profile.rankedSeasonClaimedIds.indexOf(season.seasonId) >= 0;
    return {
        seasonId: season.seasonId,
        title: season.title,
        daysLeft: season.daysLeft,
        peakScore: Math.max(0, profile.rankedSeasonPeakScore || profile.rankedScore || 0),
        peakTierId: season.currentTierId,
        peakTierName: season.currentTierName,
        rewardTitle: reward.rewardTitle,
        rewardCoin: reward.rewardCoin,
        claimed,
        canClaim: !claimed,
    };
}

export function claimRankedSeasonReward() {
    const profile = loadProfile();
    syncRankedSeasonState(profile);
    const settlement = getRankedSeasonSettlementInfo();
    if (profile.rankedSeasonClaimedIds.indexOf(settlement.seasonId) >= 0) {
        return {
            ok: false,
            reason: "already_claimed",
            settlement,
            balance: profile.coin,
        };
    }
    profile.rankedSeasonClaimedIds.push(settlement.seasonId);
    saveProfile(profile);
    const balance = addCoin(settlement.rewardCoin, `ranked_season_${settlement.seasonId}`);
    return {
        ok: true,
        reason: "claimed",
        settlement,
        balance,
    };
}

export function getRankedTierDef(score: number): RankedTierDef {
    for (let i = RANKED_TIERS.length - 1; i >= 0; i--) {
        if (score >= RANKED_TIERS[i].floor) return RANKED_TIERS[i];
    }
    return RANKED_TIERS[0];
}

export function getRankedTier(score: number): string {
    return getRankedTierDef(score).name;
}

export function getRankedScore(): number {
    return Math.max(0, loadProfile().rankedScore || 1000);
}

export function updateRankedScore(win: boolean): number {
    const profile = loadProfile();
    syncRankedSeasonState(profile);
    const score = profile.rankedScore || 1000;
    const tier = getRankedTierDef(score);
    const delta = win ? tier.winScore : tier.loseScore;
    let newScore = score + delta;
    // 段位保护：不跌破当前段位底分（黄铜底分0除外）
    if (!win && tier.floor > 0 && newScore < tier.floor) {
        newScore = tier.floor;
    }
    profile.rankedScore = Math.max(0, newScore);
    profile.rankedSeasonPeakScore = Math.max(profile.rankedSeasonPeakScore || 0, profile.rankedScore);
    saveProfile(profile);
    return profile.rankedScore;
}

/** 根据连胜数返回段位称号 */
export function getWinStreakTitle(winStreak: number): string {
    const s = Math.max(0, Math.floor(winStreak));
    if (s >= 12) return "传奇";
    if (s >= 8)  return "大师";
    if (s >= 5)  return "精英";
    if (s >= 3)  return "新星";
    if (s >= 1)  return "入门";
    return "";
}

// ───────────────────────────────────────────────────────────────
// 难度系统
// ───────────────────────────────────────────────────────────────

/** 获取当前难度对应经典8球奖励及标签 */
export function getDifficultyReward(win: boolean): { coin: number; label: string } {
    const profile = loadProfile();
    const diff = profile.selectedDifficulty || "normal";
    const d = DIFFICULTY_REWARD[diff] || DIFFICULTY_REWARD["normal"];
    return { coin: win ? d.win : d.lose, label: d.label };
}

/** 保存选中的AI难度 */
export function saveSelectedDifficulty(diff: "easy" | "normal" | "hard") {
    const profile = loadProfile();
    profile.selectedDifficulty = diff;
    saveProfile(profile);
}

// ───────────────────────────────────────────────────────────────
// 成就系统
// ───────────────────────────────────────────────────────────────

/** 检测并解锁新成就，返回本次新解锁列表及合计奖励金币 */
export function checkAndUnlockAchievements(): { newlyUnlocked: AchievementDef[]; totalCoin: number } {
    const profile = loadProfile();
    const newlyUnlocked: AchievementDef[] = [];
    let totalCoin = 0;
    ACHIEVEMENT_DEFS.forEach((def) => {
        if (!profile.achievements[def.id] && def.check(profile)) {
            profile.achievements[def.id] = true;
            newlyUnlocked.push(def);
            totalCoin += def.rewardCoin;
        }
    });
    if (newlyUnlocked.length > 0) {
        saveProfile(profile);
        if (totalCoin > 0) addCoin(totalCoin, "achievement_reward");
    }
    return { newlyUnlocked, totalCoin };
}

/** 获取所有成就及解锁状态 */
export function getAchievements(): AchievementState[] {
    const profile = loadProfile();
    return ACHIEVEMENT_DEFS.map((def) => ({
        ...def,
        unlocked: !!profile.achievements[def.id],
    }));
}

// ───────────────────────────────────────────────────────────────
// 7天签到日历
// ───────────────────────────────────────────────────────────────

/** 更新限时冲刺历史最高分（仅在新分更高时保存） */
export function updateTimeRushBestScore(score: number): void {
    const profile = loadProfile();
    if (score > (profile.timeRushBestScore || 0)) {
        profile.timeRushBestScore = Math.max(0, Math.floor(score));
        saveProfile(profile);
    }
}

/** 更新今日单局最高连续进球数 */
export function updateDailyBestStreak(streak: number): void {
    const profile = loadProfile();
    if (streak > (profile.dailyBestStreak || 0)) {
        profile.dailyBestStreak = Math.max(0, streak);
        saveProfile(profile);
    }
}

/** 返回7天签到日历数据（用于 UI 展示） */
export function getSignInCalendarData(): { days: SignInDay[]; dailySigned: boolean; streak: number } {
    const profile = loadProfile();
    const streak = profile.loginStreak || 0;
    // 已完成签到的最后一天在7日周期中的位置（0 = 未签过）
    const lastDayInCycle = streak > 0 ? ((streak - 1) % 7) + 1 : 0; // 1-7 or 0
    // 今天在周期中的位置：已签=lastDayInCycle，未签=下一个格子
    const todayDayInCycle = profile.dailySigned
        ? lastDayInCycle
        : (lastDayInCycle % 7) + 1;

    const days: SignInDay[] = SIGNIN_REWARDS.map((r, i) => {
        const dayNum = i + 1;
        return {
            dayNum,
            coin: r.coin,
            claimed: dayNum <= lastDayInCycle,
            isToday: dayNum === todayDayInCycle,
        };
    });
    return { days, dailySigned: profile.dailySigned, streak };
}

// ── 台面主题：购买 & 装备 ─────────────────────────────────────────

export function buyTableTheme(themeId: string): { ok: boolean; reason: string; balance: number } {
    const theme = TABLE_THEMES.find(t => t.id === themeId);
    const profile = loadProfile();
    if (!theme) return { ok: false, reason: "theme_not_found", balance: profile.coin };
    if (profile.ownedTableThemes.indexOf(themeId) >= 0) {
        return { ok: false, reason: "already_owned", balance: profile.coin };
    }
    if (theme.unlockLevel && profile.level < theme.unlockLevel) {
        return { ok: false, reason: "level_required", balance: profile.coin };
    }
    if (theme.price > 0) {
        const spend = trySpendCoin(theme.price, `buy_theme_${themeId}`);
        if (!spend.ok) return { ok: false, reason: "coin_not_enough", balance: spend.balance };
    }
    const after = loadProfile();
    if (after.ownedTableThemes.indexOf(themeId) < 0) {
        after.ownedTableThemes.push(themeId);
    }
    after.tableTheme = themeId;
    saveProfile(after);
    return { ok: true, reason: "bought", balance: after.coin };
}

export function equipTableTheme(themeId: string): boolean {
    const profile = loadProfile();
    if (profile.ownedTableThemes.indexOf(themeId) < 0) return false;
    profile.tableTheme = themeId;
    saveProfile(profile);
    return true;
}

export function getEquippedTableTheme(): TableThemeDef {
    const profile = loadProfile();
    return TABLE_THEMES.find(t => t.id === profile.tableTheme) || TABLE_THEMES[0];
}

// ── 每日幸运转盘 ──────────────────────────────────────────────────

export function getSpinInfo(): { canSpin: boolean; cost: number; remaining: number } {
    const profile = loadProfile();
    const todayKey = getTodayDateKey();
    const count = profile.dailySpinDate === todayKey ? profile.dailySpinCount : 0;
    const remaining = Math.max(0, SPIN_MAX_DAILY - count);
    const cost = SPIN_COST_BASE + count * SPIN_COST_INCREMENT;
    return { canSpin: remaining > 0 && profile.coin >= cost, cost, remaining };
}

export function spinWheel(): { ok: boolean; reason: string; prize?: SpinPrizeDef; cost: number; balance: number } {
    const profile = loadProfile();
    const todayKey = getTodayDateKey();
    // 跨天重置
    if (profile.dailySpinDate !== todayKey) {
        profile.dailySpinCount = 0;
        profile.dailySpinDate = todayKey;
        saveProfile(profile);
    }
    if (profile.dailySpinCount >= SPIN_MAX_DAILY) {
        return { ok: false, reason: "max_daily", cost: 0, balance: profile.coin };
    }
    const cost = SPIN_COST_BASE + profile.dailySpinCount * SPIN_COST_INCREMENT;
    const spend = trySpendCoin(cost, "spin_wheel");
    if (!spend.ok) return { ok: false, reason: "coin_not_enough", cost, balance: spend.balance };

    // 加权随机抽奖
    const totalWeight = SPIN_PRIZES.reduce((s, p) => s + p.weight, 0);
    let roll = Math.random() * totalWeight;
    let prize = SPIN_PRIZES[SPIN_PRIZES.length - 1];
    for (const p of SPIN_PRIZES) {
        roll -= p.weight;
        if (roll <= 0) { prize = p; break; }
    }

    // 发放奖励
    if (prize.coin > 0) addCoin(prize.coin, "spin_prize");
    if (prize.xp > 0) addXp(prize.xp, "spin_prize");

    // 更新次数
    const afterProfile = loadProfile();
    afterProfile.dailySpinCount = (profile.dailySpinCount || 0) + 1;
    afterProfile.dailySpinDate = todayKey;
    saveProfile(afterProfile);

    return { ok: true, reason: "won", prize, cost, balance: afterProfile.coin };
}

export function getSpinPrizes(): SpinPrizeDef[] {
    return SPIN_PRIZES.map(p => ({ ...p }));
}
