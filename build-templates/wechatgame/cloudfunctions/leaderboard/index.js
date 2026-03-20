const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const _ = db.command;
const MAX_TOP = 10;

/**
 * 排行榜云函数
 *
 * action: "submit" — 上报分数
 *   board:    "wealth" | "ranked"
 *   score:    number
 *   nickname: string
 *
 * action: "getTop" — 拉取 TOP10
 *   board:    "wealth" | "ranked"
 *
 * 数据库集合：leaderboard
 *   文档结构：{ _id, board, openid, nickname, score, updatedAt }
 *   每个 (board, openid) 只保留一条最新记录
 */
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const action = String(event?.action || "").trim();
  const board = String(event?.board || "").trim();

  if (!board || !["wealth", "ranked"].includes(board)) {
    return { ok: false, reason: "invalid_board" };
  }

  if (action === "submit") {
    const score = Math.max(0, Math.floor(Number(event?.score) || 0));
    const nickname = String(event?.nickname || "").trim().slice(0, 12) || "玩家";
    const now = Date.now();
    const docId = `${board}_${OPENID}`;

    try {
      // 尝试更新已有记录
      const existing = await db.collection("leaderboard").doc(docId).get().catch(() => null);
      if (existing && existing.data) {
        await db.collection("leaderboard").doc(docId).update({
          data: { score, nickname, updatedAt: now },
        });
      } else {
        await db.collection("leaderboard").add({
          data: { _id: docId, board, openid: OPENID, nickname, score, updatedAt: now },
        });
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: "submit_failed", message: String(err?.message || err) };
    }
  }

  if (action === "getTop") {
    try {
      const res = await db
        .collection("leaderboard")
        .where({ board })
        .orderBy("score", "desc")
        .limit(MAX_TOP)
        .get();
      const list = (res?.data || []).map((doc) => ({
        nickname: String(doc.nickname || "玩家"),
        score: Math.max(0, Number(doc.score) || 0),
        isSelf: doc.openid === OPENID,
      }));
      return { ok: true, list };
    } catch (err) {
      return { ok: false, reason: "query_failed", message: String(err?.message || err) };
    }
  }

  return { ok: false, reason: "unknown_action" };
};
