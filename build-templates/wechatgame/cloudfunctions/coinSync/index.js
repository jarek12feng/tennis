const cloud = require("wx-server-sdk");

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV });

const db = cloud.database();
const DEFAULT_SERVER_COIN = 2000;

function toInt(v, fallback = 0) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.floor(n));
}

function isNotFoundErr(err) {
  if (!err) return false;
  const msg = String(err.errMsg || err.message || "");
  return msg.indexOf("document.get:fail") >= 0 || msg.indexOf("does not exist") >= 0;
}

function sanitizeOps(rawOps) {
  if (!Array.isArray(rawOps)) return [];
  return rawOps
    .map((op) => {
      const id = String(op?.id || "").trim();
      const type = op?.type === "spend" ? "spend" : (op?.type === "add" ? "add" : "");
      const amount = toInt(op?.amount, 0);
      if (!id || !type || amount <= 0) return null;
      return {
        id,
        type,
        amount,
        reason: String(op?.reason || "unknown"),
        at: toInt(op?.at, Date.now()),
      };
    })
    .filter(Boolean);
}

exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const pendingOps = sanitizeOps(event?.operations);
  const now = Date.now();

  try {
    const ret = await db.runTransaction(async (tx) => {
      const walletRef = tx.collection("player_wallet").doc(OPENID);

      let walletCoin = DEFAULT_SERVER_COIN;
      let walletExists = false;
      try {
        const walletSnap = await walletRef.get();
        walletExists = true;
        walletCoin = toInt(walletSnap?.data?.coin, DEFAULT_SERVER_COIN);
      } catch (err) {
        if (!isNotFoundErr(err)) throw err;
      }

      let appliedCount = 0;
      for (const op of pendingOps) {
        const opDocId = `${OPENID}_${op.id}`;
        const opRef = tx.collection("player_wallet_ops").doc(opDocId);

        let exists = false;
        try {
          await opRef.get();
          exists = true;
        } catch (err) {
          if (!isNotFoundErr(err)) throw err;
        }

        if (exists) {
          appliedCount += 1;
          continue;
        }

        if (op.type === "add") {
          walletCoin += op.amount;
        } else {
          if (walletCoin < op.amount) {
            return {
              ok: false,
              reason: "insufficient_coin",
              appliedCount,
              balance: walletCoin,
            };
          }
          walletCoin -= op.amount;
        }

        await opRef.set({
          data: {
            _id: opDocId,
            openid: OPENID,
            op,
            createdAt: now,
          },
        });
        appliedCount += 1;
      }

      walletCoin = toInt(walletCoin, 0);
      if (walletExists) {
        await walletRef.update({
          data: {
            coin: walletCoin,
            updatedAt: now,
          },
        });
      } else {
        await walletRef.set({
          data: {
            _id: OPENID,
            coin: walletCoin,
            updatedAt: now,
          },
        });
      }

      return {
        ok: true,
        appliedCount,
        balance: walletCoin,
      };
    });

    return ret;
  } catch (err) {
    return {
      ok: false,
      reason: "transaction_failed",
      message: String(err?.message || err),
    };
  }
};
