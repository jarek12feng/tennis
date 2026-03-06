# 微信小游戏金币云同步方案

## 目标
- 本地先结算（保证手感）
- 异步上报到微信云函数（保证可恢复）
- 云端按交易 `id` 幂等应用，避免重复加币

## 客户端现状
- 客户端统一调用 `GameData.addCoin()/trySpendCoin()` 修改金币
- 每次变更会写入 `operations` 待同步队列
- 若运行在微信小游戏且 `wx.cloud` 可用，会调用云函数 `coinSync`

## 云函数名
- 默认：`coinSync`
- 客户端可通过 `setCoinSyncFunctionName(\"你的函数名\")` 修改

## 云函数入参
```json
{
  "coin": 2380,
  "operations": [
    {
      "id": "1719999999999_123456",
      "type": "add",
      "amount": 100,
      "balanceAfter": 2380,
      "reason": "result_ad_reward",
      "source": "local",
      "at": 1719999999999
    }
  ]
}
```

## 云函数返回建议
```json
{
  "ok": true,
  "appliedCount": 1,
  "balance": 2380
}
```

字段说明：
- `appliedCount`: 本次成功应用的前 N 条操作数
- `balance`: 云端权威金币余额（客户端会回写本地）

## 数据库建议
- 集合：`player_wallet`
  - `_id`: openid
  - `coin`: number
  - `updatedAt`: number
- 集合：`player_wallet_ops`
  - `_id`: `${openid}_${op.id}`（天然幂等）
  - `openid`: string
  - `op`: object
  - `createdAt`: number

## 云函数核心逻辑（建议）
1. 读取 `OPENID`
2. 开事务
3. 遍历 `operations`：
   - 若 `player_wallet_ops` 已存在 `_id`，跳过（已处理）
   - 不存在则写入流水并更新 `player_wallet.coin`
4. 提交事务
5. 返回 `appliedCount` 和最新 `balance`

## 安全建议
- 云端校验 `amount > 0`
- `type=spend` 时确保余额不小于 0
- 对 `reason` 做白名单（防滥用）
- 对广告奖励加频控（如每 30 秒一次）
