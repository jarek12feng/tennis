import { sys } from "cc";

declare const wx: any;

export type DailyModeMap = Record<string, number>;

export type PlayerProfile = {
    coin: number;
    cueName: string;
    ownedCues: string[];
    selectedMode: string;
    nickname: string;
    avatarStyle: string;
    level: number;
    xp: number;
    totalMatches: number;
    totalWins: number;
    winStreak: number;
    bestWinStreak: number;
    nextMatchPowerBonusPct: number;
    loginStreak: number;
    lastLoginDate: string;
    dailyDate: string;
    dailySigned: boolean;
    dailyPlayCount: number;
    dailyWinCount: number;
    dailyModePlay: DailyModeMap;
    dailyClaimedMissionIds: string[];
    cueUpgrades: Record<string, CueUpgradeState>;  // 球杆升级状态，key 为球杆 ID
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
    kind: "play" | "win" | "mode";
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

const PROFILE_KEY = "dynamic_billiards_profile_v1";
const RESULT_KEY = "dynamic_billiards_result_v1";
const COIN_TX_KEY = "dynamic_billiards_coin_tx_v1";
const COIN_PENDING_KEY = "dynamic_billiards_coin_pending_v1";
const WX_COIN_SYNC_FN_KEY = "wx_coin_sync_fn";

const CUE_CATALOG: CueDef[] = [
    { id: "std", name: "标准球杆", price: 0, powerMul: 1 },
    { id: "swift", name: "迅捷球杆", price: 600, powerMul: 1.04 },
    { id: "titan", name: "泰坦球杆", price: 1800, powerMul: 1.1 },
    { id: "phoenix", name: "凤凰球杆", price: 4200, powerMul: 1.18 },
];

const DAILY_MISSION_DEFS: DailyMissionDef[] = [
    { id: "daily_play_3", title: "完成3局对战", target: 3, rewardCoin: 120, rewardXp: 55, kind: "play" },
    { id: "daily_win_1", title: "赢得1局比赛", target: 1, rewardCoin: 180, rewardXp: 80, kind: "win" },
    { id: "daily_time_rush", title: "体验1次限时冲刺", target: 1, rewardCoin: 140, rewardXp: 70, kind: "mode", mode: "timeRush" },
];

const CUE_NAME_ALIAS: Record<string, string> = {
    "Standard Cue": "标准球杆",
};

const AVATAR_STYLES = ["ocean", "sunset", "mint", "violet", "amber"];
const MAX_TX_HISTORY = 120;
const MAX_LEVEL = 99;
const STREAK_MILESTONE_REWARD: Record<number, number> = {
    3: 60,
    5: 120,
    8: 240,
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
    if (mode === "classic8" || mode === "timeRush" || mode === "trickShot") return mode;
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

function normalizeMissionIds(raw: any) {
    const list = Array.isArray(raw) ? raw : [];
    return list.map((v) => String(v)).filter((v, i, arr) => !!v && arr.indexOf(v) === i);
}

function resetDailyState(profile: PlayerProfile, todayKey: string) {
    profile.dailyDate = todayKey;
    profile.dailySigned = false;
    profile.dailyPlayCount = 0;
    profile.dailyWinCount = 0;
    profile.dailyModePlay = {};
    profile.dailyClaimedMissionIds = [];
}

function normalizeProfile(raw: any): PlayerProfile {
    const todayKey = getTodayDateKey();
    const cueName = normalizeCueName(raw?.cueName || "标准球杆");
    const profile: PlayerProfile = {
        coin: normalizeCoin(raw?.coin, 2000),
        cueName,
        ownedCues: normalizeOwnedCues(raw?.ownedCues, cueName),
        selectedMode: normalizeMode(raw?.selectedMode || "classic8"),
        nickname: normalizeNickname(raw?.nickname),
        avatarStyle: normalizeAvatarStyle(raw?.avatarStyle),
        level: Math.max(1, normalizeCoin(raw?.level, 1)),
        xp: normalizeCoin(raw?.xp, 0),
        totalMatches: normalizeCoin(raw?.totalMatches, 0),
        totalWins: normalizeCoin(raw?.totalWins, 0),
        winStreak: Math.max(0, normalizeCoin(raw?.winStreak, 0)),
        bestWinStreak: Math.max(0, normalizeCoin(raw?.bestWinStreak, 0)),
        nextMatchPowerBonusPct: Math.max(0, Math.min(20, normalizeCoin(raw?.nextMatchPowerBonusPct, 0))),
        loginStreak: Math.max(0, normalizeCoin(raw?.loginStreak, 0)),
        lastLoginDate: typeof raw?.lastLoginDate === "string" ? raw.lastLoginDate : "",
        dailyDate: typeof raw?.dailyDate === "string" ? raw.dailyDate : todayKey,
        dailySigned: !!raw?.dailySigned,
        dailyPlayCount: normalizeCoin(raw?.dailyPlayCount, 0),
        dailyWinCount: normalizeCoin(raw?.dailyWinCount, 0),
        dailyModePlay: normalizeDailyModePlay(raw?.dailyModePlay),
        dailyClaimedMissionIds: normalizeMissionIds(raw?.dailyClaimedMissionIds),
        cueUpgrades: raw?.cueUpgrades && typeof raw.cueUpgrades === "object" ? raw.cueUpgrades : {},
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
    const key = normalizeMode(mission.mode || "classic8");
    return normalizeCoin(profile.dailyModePlay[key], 0);
}

function getXpNeedForLevel(level: number) {
    const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
    return 100 + (l - 1) * 45;
}

function buildGrowthSnapshot(profile: PlayerProfile): GrowthSnapshot {
    const xpNeed = getXpNeedForLevel(profile.level);
    const missions: DailyMissionState[] = DAILY_MISSION_DEFS.map((def) => {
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
    if (!raw) return { ...DEFAULT_PROFILE, ownedCues: [...DEFAULT_PROFILE.ownedCues], dailyModePlay: {}, dailyClaimedMissionIds: [] };
    try {
        const data = JSON.parse(raw);
        return normalizeProfile(data);
    } catch {
        return { ...DEFAULT_PROFILE, ownedCues: [...DEFAULT_PROFILE.ownedCues], dailyModePlay: {}, dailyClaimedMissionIds: [] };
    }
}

export function saveProfile(profile: PlayerProfile) {
    const next = normalizeProfile(profile);
    sys.localStorage.setItem(PROFILE_KEY, JSON.stringify(next));
}

export function savePlayerIdentity(nickname: string, avatarStyle: string) {
    const profile = loadProfile();
    profile.nickname = normalizeNickname(nickname);
    profile.avatarStyle = normalizeAvatarStyle(avatarStyle);
    saveProfile(profile);
    return {
        nickname: profile.nickname,
        avatarStyle: profile.avatarStyle,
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

/** 计算升级消耗金币：200 × level + 50 × level² */
export function getCueUpgradeCost(cueName: string): number {
    const currentLevel = getCueUpgradeLevel(cueName);
    if (currentLevel >= 10) return 0;  // 已满级
    
    const nextLevel = currentLevel + 1;
    return Math.floor(200 * nextLevel + 50 * nextLevel * nextLevel);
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
    const cost = Math.floor(200 * nextLevel + 50 * nextLevel * nextLevel);
    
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

    const rewardCoin = 60 + Math.min(7, profile.loginStreak) * 20;
    const rewardXp = 30 + Math.min(7, profile.loginStreak) * 8;
    addCoin(rewardCoin, "daily_signin");
    const xpRet = addXp(rewardXp, "daily_signin");
    const growth = getGrowthSnapshot();

    return {
        ok: true,
        reason: "claimed",
        rewardCoin,
        rewardXp,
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

    const mission = DAILY_MISSION_DEFS.find((m) => m.id === missionId);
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
    saveProfile(profile);

    addCoin(mission.rewardCoin, `daily_mission_${mission.id}`);
    const xpRet = addXp(mission.rewardXp, `daily_mission_${mission.id}`);
    const growth = getGrowthSnapshot();

    return {
        ok: true,
        reason: "claimed",
        rewardCoin: mission.rewardCoin,
        rewardXp: mission.rewardXp,
        level: xpRet.level,
        levelUp: xpRet.levelUps,
        growth,
    };
}

export function settleMatchReward(win: boolean, mode: string, rewardCoin: number) {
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
    profile.dailyModePlay[normalizedMode] = normalizeCoin(profile.dailyModePlay[normalizedMode], 0) + 1;

    if (win) {
        profile.winStreak = Math.max(1, (profile.winStreak || 0) + 1);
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
        },
    });
}

export function loadResult(): GameResult {
    const raw = sys.localStorage.getItem(RESULT_KEY);
    if (!raw) {
        return { win: false, mode: "classic8", rewardCoin: 0, elapsedSec: 0, xpGain: 0, level: 1, levelUp: 0, bestStreak: 0, streakBonusCoin: 0, winStreak: 0, bestWinStreak: 0, nextMatchPowerBonusPct: 0, streakMilestoneBonusCoin: 0 };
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
        };
    } catch {
        return { win: false, mode: "classic8", rewardCoin: 0, elapsedSec: 0, xpGain: 0, level: 1, levelUp: 0, bestStreak: 0, streakBonusCoin: 0, winStreak: 0, bestWinStreak: 0, nextMatchPowerBonusPct: 0, streakMilestoneBonusCoin: 0 };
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
    };
    sys.localStorage.setItem(RESULT_KEY, JSON.stringify(normalized));
}

export function getModeDisplayName(mode: string) {
    const normalized = normalizeMode(mode);
    if (normalized === "classic8") return "经典8球";
    if (normalized === "timeRush") return "限时冲刺";
    if (normalized === "trickShot") return "技巧挑战";
    return "经典8球";
}
