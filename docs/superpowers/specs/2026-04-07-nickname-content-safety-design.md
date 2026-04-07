# 昵称内容安全审核设计文档

**日期：** 2026-04-07  
**背景：** 微信小游戏审核拒绝，要求接入内容安全 API 对用户自定义昵称进行过滤。

---

## 范围

游戏内唯一的用户生成文字内容是**自定义昵称**（最多 12 字）。没有聊天室、个人签名或用户上传图片，因此只需接入 `msgSecCheck`，无需 `imgSecCheck`。

---

## 架构概述

在现有 `leaderboard` 云函数中增加 `checkNickname` action，客户端在保存昵称前调用该 action 进行审核。审核通过后才执行本地保存；违规或异常则拒绝保存并提示用户。

---

## 云函数改动（`leaderboard/index.js`）

在 `exports.main` 中增加分支：

```js
if (action === "checkNickname") {
    const text = normalizeNickname(event?.nickname);
    const result = await cloud.openapi.security.msgSecCheck({ content: text });
    // errCode 0 = 通过，87014 = 违规内容
    return { ok: result.errCode === 0 };
}
```

错误处理：若 `msgSecCheck` 抛出异常，向上 throw，由客户端统一处理为"网络异常"。

两个目录下的源码需同步：
- `cloudfunctions/leaderboard/index.js`
- `build-templates/wechatgame/cloudfunctions/leaderboard/index.js`

---

## 云函数权限配置

在两处 `leaderboard/config.json` 中声明 openapi 权限：

```json
{
  "permissions": {
    "openapi": ["security.msgSecCheck"]
  }
}
```

---

## 客户端改动（`SceneFlowRuntime.ts`）

新增辅助函数 `checkNicknameCloud(name: string): Promise<boolean>`，封装云函数调用：

```ts
async function checkNicknameCloud(name: string): Promise<boolean> {
    const wx = (globalThis as any).wx;
    if (!wx?.cloud?.callFunction) return true; // 非微信环境，跳过检查
    const res = await wx.cloud.callFunction({
        name: "leaderboard",
        data: { action: "checkNickname", nickname: name },
    });
    return res?.result?.ok === true;
}
```

修改"保存资料"按钮的 callback（当前位于 `SceneFlowRuntime.ts` 约第 1386 行）：

**原流程（同步）：**
```
验证 finalName 非空 → savePlayerIdentity() → 关闭编辑器 → showTips("资料已更新")
```

**新流程（异步）：**
1. 验证 `finalName` 非空（同原）
2. 禁用保存按钮，`showTips("正在验证…")`
3. `await checkNicknameCloud(finalName)`
   - `true` → `savePlayerIdentity()` → 关闭编辑器 → `showTips("资料已更新")`
   - `false` → `showTips("昵称包含违规内容，请修改")` → 恢复按钮可用
   - 抛出异常 → `showTips("网络异常，请重试")` → 恢复按钮可用

---

## 数据流

```
用户点击"保存资料"
    → 禁用按钮
    → checkNicknameCloud(finalName)
        → wx.cloud.callFunction("leaderboard", { action:"checkNickname", nickname })
            → msgSecCheck(text)
            ← { errCode: 0 } / { errCode: 87014 }
        ← { ok: true } / { ok: false } / throw
    → ok=true  → savePlayerIdentity() → 关闭编辑器
    → ok=false → showTips("违规") → 恢复按钮
    → 异常     → showTips("网络异常") → 恢复按钮
```

---

## 错误处理

| 情况 | 行为 |
|------|------|
| 审核通过 | 正常保存 |
| 审核拒绝（errCode 87014） | 提示违规，不保存 |
| 云函数调用失败/超时 | 提示网络异常，不保存（保守策略） |
| 非微信环境（开发调试） | 跳过检查，直接保存 |

---

## 不在范围内

- 排行榜云函数 `submit` action 中不做重复检查（昵称已在保存时检查过）
- 不需要 `imgSecCheck`（头像为内置样式，无用户上传图片）
- 不对历史已保存昵称做补检
