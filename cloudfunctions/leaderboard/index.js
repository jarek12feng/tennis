const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const DEFAULT_TOP_LIMIT = 10;
const MAX_TOP_LIMIT = 50;
const COLLECTION = "leaderboard";
const VALID_BOARDS = ["wealth", "ranked"];
const MAX_SCORE = 9999999;

function normalizeBoard(raw) {
  const board = String(raw || "").trim();
  return VALID_BOARDS.includes(board) ? board : "";
}

function normalizeNickname(raw) {
  const nickname = String(raw || "").trim().slice(0, 12);
  return nickname || "玩家";
}

function normalizeScore(raw) {
  const score = Number(raw);
  if (!Number.isFinite(score)) return 0;
  return Math.min(Math.max(0, Math.floor(score)), MAX_SCORE);
}

function normalizeLimit(raw) {
  const value = Math.floor(Number(raw));
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_TOP_LIMIT;
  return Math.min(value, MAX_TOP_LIMIT);
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const action = String(event?.action || "").trim();

  if (action === "checkNickname") {
    const text = normalizeNickname(event?.nickname);
    try {
      const result = await cloud.openapi.security.msgSecCheck({ content: text });
      // errCode 0 = 通过，87014 = 违规内容
      return { ok: result.errCode === 0 };
    } catch (err) {
      return { ok: false, reason: "check_failed", message: String(err?.message || err) };
    }
  }

  const board = normalizeBoard(event?.board);

  if (!board) {
    return { ok: false, reason: "invalid_board" };
  }

  if (action === "submit") {
    const score = normalizeScore(event?.score);
    const nickname = normalizeNickname(event?.nickname);
    const updatedAt = Date.now();
    const docId = `${board}_${OPENID}`;

    try {
      const existing = await db.collection(COLLECTION).doc(docId).get().catch(() => null);
      if (existing && existing.data) {
        await db.collection(COLLECTION).doc(docId).update({
          data: { score, nickname, updatedAt },
        });
      } else {
        await db.collection(COLLECTION).add({
          data: {
            _id: docId,
            board,
            openid: OPENID,
            nickname,
            score,
            updatedAt,
          },
        });
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, reason: "submit_failed", message: String(err?.message || err) };
    }
  }

  if (action === "getTop") {
    const limit = normalizeLimit(event?.limit);
    try {
      const res = await db
        .collection(COLLECTION)
        .where({ board })
        .orderBy("score", "desc")
        .limit(limit)
        .get();
      const list = (res?.data || []).map((doc) => ({
        nickname: normalizeNickname(doc.nickname),
        score: normalizeScore(doc.score),
        isSelf: doc.openid === OPENID,
      }));
      return { ok: true, board, limit, list };
    } catch (err) {
      return { ok: false, reason: "query_failed", message: String(err?.message || err) };
    }
  }

  return { ok: false, reason: "unknown_action" };
};
