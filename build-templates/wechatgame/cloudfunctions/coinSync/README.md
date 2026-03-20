# coinSync 云函数

## 作用
- 同步客户端金币变更流水（幂等）
- 维护云端权威余额

## 集合
- `player_wallet`
- `player_wallet_ops`

## 部署
1. 在微信开发者工具中创建云开发环境。
2. 将 `cloudfunctions/coinSync` 上传并部署（安装依赖）。
3. 确认函数名为 `coinSync`（或在客户端调用 `setCoinSyncFunctionName()` 改名）。

## 入参
```json
{
  "coin": 2000,
  "operations": [
    {
      "id": "1719999999999_123456",
      "type": "add",
      "amount": 100,
      "reason": "result_ad_reward",
      "at": 1719999999999
    }
  ]
}
```

## 返回
```json
{
  "ok": true,
  "appliedCount": 1,
  "balance": 2100
}
```

