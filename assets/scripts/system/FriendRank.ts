/**
 * FriendRank.ts
 * 排行榜支持两种数据源：
 * 1) 好友榜：微信 `getFriendCloudStorage`
 * 2) 全服榜：云函数 `leaderboard` + 云数据库 TOP10
 */

import { loadProfile } from "./GameData";

export type FriendRankEntry = {
    nickname: string;
    avatarUrl: string;
    score: number;
    isSelf?: boolean;
};

export type RankScope = "friend" | "global";

export type RankFetchMeta = {
    requestedScope: RankScope;
    actualScope: RankScope | "local";
    friendCount?: number;
    reason?: string;
};

export const RANK_KEY_MAP = {
    wealth: "coin",
    ranked: "rankedScore",
} as const;

export const RANK_SCOPES: RankScope[] = ["friend", "global"];
export const RANK_SCOPE_DISPLAY: Record<RankScope, string> = {
    friend: "好友榜",
    global: "全服榜",
};
export const FRIEND_RANK_AUTO_SWITCH_THRESHOLD = 3;

export type RankCategory = keyof typeof RANK_KEY_MAP;

export const RANK_DISPLAY: Record<RankCategory, {
    label: string;
    formatScore: (n: number) => string;
    myScoreLabel: string;
}> = {
    wealth: {
        label: "财富榜",
        formatScore: (n) => `${n} 金币`,
        myScoreLabel: "我的金币",
    },
    ranked: {
        label: "段位榜",
        formatScore: (n) => `${n} 积分`,
        myScoreLabel: "我的积分",
    },
};

export const RANK_CATEGORIES: RankCategory[] = ["wealth", "ranked"];
const MAX_TOP = 10;
let lastUploadSnapshot = "";

export function uploadAllRankScores(scores: {
    wealth: number;
    ranked: number;
}): void {
    const normalized = {
        wealth: normalizeScore(scores.wealth),
        ranked: normalizeScore(scores.ranked),
    };
    const nickname = getLocalNickname();
    const snapshot = `${normalized.wealth}|${normalized.ranked}|${nickname}`;
    if (snapshot === lastUploadSnapshot) return;
    lastUploadSnapshot = snapshot;

    callSetUserCloudStorage(normalized);

    callLeaderboardCloud("submit", "wealth", normalized.wealth, nickname);
    callLeaderboardCloud("submit", "ranked", normalized.ranked, nickname);
}

export function syncCurrentPlayerRankScores(): void {
    const profile = loadProfile();
    uploadAllRankScores({
        wealth: Math.max(0, Number(profile.coin) || 0),
        ranked: Math.max(0, Number(profile.rankedScore) || 1000),
    });
}

export function uploadTimeRushScore(_score: number): void {
    // 保留接口兼容
}

export function fetchFriendRankByKey(
    key: string,
    callback: (entries: FriendRankEntry[], meta?: RankFetchMeta) => void,
    scope: RankScope = "friend",
): void {
    if (scope === "friend") {
        fetchFriendTopByKey(key, callback);
        return;
    }

    fetchGlobalTopByKey(key, callback);
}

export function fetchFriendRank(callback: (entries: FriendRankEntry[]) => void): void {
    fetchFriendRankByKey(RANK_KEY_MAP.wealth, callback, "friend");
}

function fetchFriendTopByKey(
    key: string,
    callback: (entries: FriendRankEntry[], meta?: RankFetchMeta) => void,
): void {
    const wxAny = (globalThis as any).wx;
    if (!wxAny || typeof wxAny.getFriendCloudStorage !== "function") {
        callback(localFallback(key), {
            requestedScope: "friend",
            actualScope: "local",
            reason: "friend_api_unavailable",
        });
        return;
    }

    wxAny.getFriendCloudStorage({
        keyList: [key],
        success: (res: any) => {
            const rawList = Array.isArray(res?.data) ? res.data : [];
            const entries = rawList
                .map((item: any) => mapFriendCloudEntry(item, key))
                .filter((item: FriendRankEntry | null): item is FriendRankEntry => !!item);
            const withSelf = ensureSelf(entries, key);
            callback(withSelf.slice(0, MAX_TOP), {
                requestedScope: "friend",
                actualScope: "friend",
                friendCount: rawList.length,
            });
        },
        fail: () => {
            callback(localFallback(key), {
                requestedScope: "friend",
                actualScope: "local",
                reason: "friend_api_failed",
            });
        },
    });
}

function fetchGlobalTopByKey(
    key: string,
    callback: (entries: FriendRankEntry[], meta?: RankFetchMeta) => void,
): void {
    const board = getBoardByKey(key);
    if (!board) {
        callback(localFallback(key), {
            requestedScope: "global",
            actualScope: "local",
            reason: "invalid_board",
        });
        return;
    }

    const wxAny = (globalThis as any).wx;
    if (!wxAny || typeof wxAny.cloud?.callFunction !== "function") {
        callback(localFallback(key), {
            requestedScope: "global",
            actualScope: "local",
            reason: "cloud_unavailable",
        });
        return;
    }

    wxAny.cloud.callFunction({
        name: "leaderboard",
        data: { action: "getTop", board, limit: MAX_TOP },
        success: (res: any) => {
            const result = res?.result;
            if (!result?.ok || !Array.isArray(result.list)) {
                callback(localFallback(key), {
                    requestedScope: "global",
                    actualScope: "local",
                    reason: "query_failed",
                });
                return;
            }
            const entries: FriendRankEntry[] = result.list.map((item: any) => ({
                nickname: normalizeNickname(item?.nickname),
                avatarUrl: "",
                score: normalizeScore(item?.score),
                isSelf: !!item?.isSelf,
            }));
            callback(ensureSelf(entries, key).slice(0, MAX_TOP), {
                requestedScope: "global",
                actualScope: "global",
            });
        },
        fail: () => callback(localFallback(key), {
            requestedScope: "global",
            actualScope: "local",
            reason: "cloud_call_failed",
        }),
    });
}

function mapFriendCloudEntry(item: any, key: string): FriendRankEntry | null {
    const score = readScoreFromKvData(item, key);
    if (score <= 0) return null;
    return {
        nickname: normalizeNickname(item?.nickname),
        avatarUrl: String(item?.avatarUrl || ""),
        score,
    };
}

function readScoreFromKvData(item: any, key: string): number {
    const kvDataList = Array.isArray(item?.KVDataList)
        ? item.KVDataList
        : Array.isArray(item?.kvDataList)
            ? item.kvDataList
            : [];
    const hit = kvDataList.find((kv: any) => String(kv?.key || "") === key);
    return normalizeScore(hit?.value);
}

function ensureSelf(entries: FriendRankEntry[], key: string): FriendRankEntry[] {
    const local = getLocalPlayerEntry(key);
    const list = entries.map((entry) => ({
        ...entry,
        nickname: normalizeNickname(entry.nickname),
        score: normalizeScore(entry.score),
        isSelf: !!entry.isSelf,
    }));

    let hasSelf = false;
    for (let i = 0; i < list.length; i++) {
        if (list[i].isSelf) {
            hasSelf = true;
            break;
        }
    }

    if (!hasSelf) {
        const sameAsLocal = list.find((entry) => entry.nickname === local.nickname && entry.score === local.score);
        if (sameAsLocal) {
            sameAsLocal.isSelf = true;
            hasSelf = true;
        }
    }

    if (!hasSelf) {
        list.push({ ...local, isSelf: true });
    }

    list.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        if (a.isSelf && !b.isSelf) return -1;
        if (b.isSelf && !a.isSelf) return 1;
        return a.nickname.localeCompare(b.nickname);
    });
    return list;
}

function getBoardByKey(key: string): "wealth" | "ranked" | "" {
    if (key === RANK_KEY_MAP.wealth) return "wealth";
    if (key === RANK_KEY_MAP.ranked) return "ranked";
    return "";
}

function getLocalNickname(): string {
    const profile = loadProfile();
    return normalizeNickname(profile.nickname);
}

function getLocalPlayerEntry(key: string): FriendRankEntry {
    const profile = loadProfile();
    const nickname = normalizeNickname(profile.nickname || "我");
    if (key === RANK_KEY_MAP.wealth) {
        return { nickname, avatarUrl: "", score: normalizeScore(profile.coin) };
    }
    if (key === RANK_KEY_MAP.ranked) {
        return { nickname, avatarUrl: "", score: normalizeScore(profile.rankedScore || 1000) };
    }
    return { nickname, avatarUrl: "", score: 0 };
}

function localFallback(key: string): FriendRankEntry[] {
    const entry = getLocalPlayerEntry(key);
    entry.isSelf = true;
    return entry.score > 0 ? [entry] : [];
}

function normalizeNickname(name: any): string {
    const raw = String(name || "").trim();
    if (!raw) return "玩家";
    return raw.slice(0, 12);
}

function normalizeScore(value: any): number {
    const num = Number(value);
    if (!Number.isFinite(num)) return 0;
    return Math.max(0, Math.floor(num));
}

function callSetUserCloudStorage(scores: { wealth: number; ranked: number }): void {
    try {
        const wxAny = (globalThis as any).wx;
        if (!wxAny || typeof wxAny.setUserCloudStorage !== "function") return;
        wxAny.setUserCloudStorage({
            KVDataList: [
                { key: RANK_KEY_MAP.wealth, value: `${scores.wealth}` },
                { key: RANK_KEY_MAP.ranked, value: `${scores.ranked}` },
            ],
        });
    } catch {
        // ignore
    }
}

function callLeaderboardCloud(action: string, board: string, score: number, nickname: string): void {
    try {
        const wxAny = (globalThis as any).wx;
        if (!wxAny || typeof wxAny.cloud?.callFunction !== "function") return;
        wxAny.cloud.callFunction({
            name: "leaderboard",
            data: { action, board, score: normalizeScore(score), nickname: normalizeNickname(nickname) },
            fail: (err: any) => { console.warn("[FriendRank] cloud call failed:", board, err); },
        });
    } catch (e) { console.warn("[FriendRank] callLeaderboardCloud error:", e); }
}
