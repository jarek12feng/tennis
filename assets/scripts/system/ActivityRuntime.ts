/**
 * ActivityRuntime.ts
 * 赛季/活动框架：轻量活动配置表
 * 支持类型：double_xp（双倍经验）、mode_challenge（模式限时挑战）、community_goal（全服累计进球）
 */

export type ActivityType = "double_xp" | "mode_challenge" | "community_goal";

export type ActivityDef = {
    id: string;
    title: string;
    desc: string;
    /** ISO 日期字符串 (YYYY-MM-DD)，活动开始 */
    startDate: string;
    /** ISO 日期字符串 (YYYY-MM-DD)，活动结束（含当天） */
    endDate: string;
    type: ActivityType;
    /** 奖励说明 */
    rewardHint: string;
    /** 徽标颜色（CSS hex）*/
    badgeColor: string;
};

// ────────────────────────────────────────────────────────────
// 活动配置表（静态配置，后续可替换为网络拉取）
// ────────────────────────────────────────────────────────────
const ACTIVITY_LIST: ActivityDef[] = [
    {
        id: "act_double_xp_0317",
        title: "双倍经验周",
        desc: "本周内所有模式经验值×2，冲级最佳时机！",
        startDate: "2026-03-17",
        endDate:   "2026-03-23",
        type: "double_xp",
        rewardHint: "所有对局经验×2",
        badgeColor: "#FFD740",
    },
    {
        id: "act_timerush_0317",
        title: "限时冲刺挑战赛",
        desc: "限时冲刺本周目标分临时提高至 30 分，通关可获双倍奖励。",
        startDate: "2026-03-17",
        endDate:   "2026-03-19",
        type: "mode_challenge",
        rewardHint: "通关奖励金币×2",
        badgeColor: "#40C8FF",
    },
    {
        id: "act_community_0317",
        title: "全服万球挑战",
        desc: "全服玩家本周内共同完成 10000 次进球，达成后全员获得专属奖励。",
        startDate: "2026-03-17",
        endDate:   "2026-03-23",
        type: "community_goal",
        rewardHint: "达成后全员 +500 金币",
        badgeColor: "#60FF90",
    },
];

function getTodayKey(): string {
    const d = new Date();
    const y = d.getFullYear();
    const mRaw = d.getMonth() + 1;
    const dRaw = d.getDate();
    const m = mRaw < 10 ? `0${mRaw}` : `${mRaw}`;
    const day = dRaw < 10 ? `0${dRaw}` : `${dRaw}`;
    return `${y}-${m}-${day}`;
}

/** 返回当前正在进行的活动列表 */
export function getActiveActivities(): ActivityDef[] {
    const today = getTodayKey();
    return ACTIVITY_LIST.filter(a => a.startDate <= today && today <= a.endDate);
}

/** 是否有正在进行的活动（用于首页红点） */
export function hasActiveActivities(): boolean {
    return getActiveActivities().length > 0;
}

/** 计算活动剩余天数 */
export function getActivityDaysLeft(act: ActivityDef): number {
    const today = new Date(getTodayKey());
    const end = new Date(act.endDate);
    const diffMs = end.getTime() - today.getTime();
    return Math.max(0, Math.ceil(diffMs / 86400000));
}
