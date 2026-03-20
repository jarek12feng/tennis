/**
 * 极简埋点模块
 * 使用 wx.reportEvent（微信小游戏内置数据分析），非微信环境静默忽略。
 * 仅上报 6 个决策级关键事件，不做 PII 收集。
 */

declare const wx: any;

function report(name: string, data: Record<string, string | number | boolean> = {}) {
    try {
        if (typeof wx !== "undefined" && wx && typeof wx.reportEvent === "function") {
            wx.reportEvent(name, data);
        }
    } catch { /* 非微信环境静默忽略 */ }
}

/** 1. 对局开始（含模式） */
export function trackMatchStart(mode: string) {
    report("match_start", { mode });
}

/** 2. 对局结束（模式 / 胜负 / 时长 / 得分） */
export function trackMatchEnd(mode: string, win: boolean, durationSec: number, score: number = 0) {
    report("match_end", { mode, win, duration_sec: Math.round(durationSec), score });
}

/** 3. 再来一局点击 */
export function trackRematchClick(mode: string) {
    report("rematch_click", { mode });
}

/** 4. 进入某模式开始对局（在开始倒计时时触发） */
export function trackModeEnter(mode: string) {
    report("mode_enter", { mode });
}

/** 5a. 分享按钮点击 */
export function trackShareClick(source: string) {
    report("share_click", { source });
}

/** 5b. 分享成功（wx.shareAppMessage onSuccess 回调） */
export function trackShareSuccess(source: string) {
    report("share_success", { source });
}

/** 6. 每日任务领取 */
export function trackDailyChallengeClaim(missionId: string, rewardCoin: number) {
    report("daily_challenge_claim", { mission_id: missionId, reward_coin: rewardCoin });
}
