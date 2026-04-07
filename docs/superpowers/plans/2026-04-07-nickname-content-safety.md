# 昵称内容安全审核 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 在保存昵称前调用微信 `msgSecCheck` 接口审核文字内容，违规或异常时拒绝保存并提示用户。

**Architecture:** 在现有 `leaderboard` 云函数中新增 `checkNickname` action，于 `board` 校验之前处理；客户端在"保存资料"按钮 callback 里先调用该 action，通过后再执行本地保存。

**Tech Stack:** 微信小游戏云函数（wx-server-sdk）、TypeScript（Cocos Creator）、`cloud.openapi.security.msgSecCheck`

---

## 文件清单

| 文件 | 操作 |
|------|------|
| `cloudfunctions/leaderboard/config.json` | 新建 |
| `build-templates/wechatgame/cloudfunctions/leaderboard/config.json` | 新建 |
| `cloudfunctions/leaderboard/index.js` | 修改（第 34–41 行，在 board 校验前插入新 action） |
| `build-templates/wechatgame/cloudfunctions/leaderboard/index.js` | 同上，两份保持一致 |
| `assets/scripts/ui/SceneFlowRuntime.ts` | 修改（新增 `checkNicknameCloud` 函数；修改第 1386–1396 行保存按钮 callback） |

---

## Task 1：创建云函数 openapi 权限配置

**Files:**
- Create: `cloudfunctions/leaderboard/config.json`
- Create: `build-templates/wechatgame/cloudfunctions/leaderboard/config.json`

- [ ] **Step 1: 创建 `cloudfunctions/leaderboard/config.json`**

```json
{
  "permissions": {
    "openapi": ["security.msgSecCheck"]
  }
}
```

- [ ] **Step 2: 创建 `build-templates/wechatgame/cloudfunctions/leaderboard/config.json`**

内容与上文完全相同：

```json
{
  "permissions": {
    "openapi": ["security.msgSecCheck"]
  }
}
```

- [ ] **Step 3: 验证两个文件内容一致**

```bash
diff cloudfunctions/leaderboard/config.json \
     build-templates/wechatgame/cloudfunctions/leaderboard/config.json
```

预期：无输出（完全一致）

- [ ] **Step 4: Commit**

```bash
git add cloudfunctions/leaderboard/config.json \
        build-templates/wechatgame/cloudfunctions/leaderboard/config.json
git commit -m "feat: add msgSecCheck openapi permission to leaderboard cloud function"
```

---

## Task 2：云函数新增 checkNickname action

**Files:**
- Modify: `cloudfunctions/leaderboard/index.js:34-41`
- Modify: `build-templates/wechatgame/cloudfunctions/leaderboard/index.js:34-41`

两份文件当前内容相同，修改后也必须保持一致。

- [ ] **Step 1: 修改 `cloudfunctions/leaderboard/index.js`**

将第 34–41 行（`exports.main` 开头到 `!board` return）替换为：

```js
exports.main = async (event) => {
  const { OPENID } = cloud.getWXContext();
  const action = String(event?.action || "").trim();

  if (action === "checkNickname") {
    const text = normalizeNickname(event?.nickname);
    const result = await cloud.openapi.security.msgSecCheck({ content: text });
    // errCode 0 = 通过，87014 = 违规内容
    return { ok: result.errCode === 0 };
  }

  const board = normalizeBoard(event?.board);

  if (!board) {
    return { ok: false, reason: "invalid_board" };
  }
```

其余代码（`submit`、`getTop`、末尾 `return`）保持不变。

- [ ] **Step 2: 用相同内容修改 `build-templates/wechatgame/cloudfunctions/leaderboard/index.js`**

修改方式完全相同，最终两份文件一致。

- [ ] **Step 3: 验证两份文件一致**

```bash
diff cloudfunctions/leaderboard/index.js \
     build-templates/wechatgame/cloudfunctions/leaderboard/index.js
```

预期：无输出

- [ ] **Step 4: 本地逻辑检查（Node.js 冒烟测试）**

在项目根目录执行，验证函数结构无语法错误：

```bash
node -e "
const m = require('./cloudfunctions/leaderboard/index.js');
console.log(typeof m.main === 'function' ? 'OK' : 'FAIL');
"
```

预期输出：`OK`

> 注：`msgSecCheck` 只能在真实云环境中调用，本地无法端到端测试，微信开发者工具部署后手动验证（见 Task 4）。

- [ ] **Step 5: Commit**

```bash
git add cloudfunctions/leaderboard/index.js \
        build-templates/wechatgame/cloudfunctions/leaderboard/index.js
git commit -m "feat: add checkNickname action to leaderboard cloud function"
```

---

## Task 3：客户端添加 checkNicknameCloud 辅助函数

**Files:**
- Modify: `assets/scripts/ui/SceneFlowRuntime.ts`（在 `tryInputNickname` 函数之后插入新函数，约第 762 行）

- [ ] **Step 1: 在 `tryInputNickname` 函数结束后（第 762 行空行处）插入新函数**

在 `tryInputNickname` 的闭合大括号 `}` 下方、`/** 安全销毁节点 */` 注释之前，插入：

```ts
function checkNicknameCloud(name: string): Promise<boolean> {
    const wxAny = (globalThis as any).wx;
    if (!wxAny?.cloud?.callFunction) return Promise.resolve(true); // 非微信环境跳过
    return wxAny.cloud.callFunction({
        name: "leaderboard",
        data: { action: "checkNickname", nickname: name },
    }).then((res: any) => res?.result?.ok === true);
}
```

- [ ] **Step 2: 确认插入位置正确**

运行 TypeScript 编译检查（Cocos Creator 构建 or tsc）：

```bash
npx tsc --noEmit --project tsconfig.json 2>&1 | head -20
```

预期：无报错（或只有与本次改动无关的原有警告）

- [ ] **Step 3: Commit**

```bash
git add assets/scripts/ui/SceneFlowRuntime.ts
git commit -m "feat: add checkNicknameCloud helper for nickname safety check"
```

---

## Task 4：修改保存按钮为异步审核流程

**Files:**
- Modify: `assets/scripts/ui/SceneFlowRuntime.ts:1386-1396`

- [ ] **Step 1: 将第 1386–1396 行的保存按钮 callback 替换为异步版本**

原代码：

```ts
    const saveBtn = createButton(panel, "runtime_pe_save_btn", "保存资料", 268, 60, 166, -264, () => {
        host.playEffect("btn_press");
        const finalName = normalizeNicknameInput(draftName);
        if (!finalName) { host.showTips("请先输入昵称"); return; }
        const finalStyle = AVATAR_STYLES[styleIndex];
        if (ownedStyles.indexOf(finalStyle) < 0) { host.showTips("该头像尚未解锁，请先解锁"); return; }
        savePlayerIdentity(finalName, finalStyle);
        closeProfileEditor(indexNode);
        host.showTips("资料已更新");
        setupHomeScene(host);
    });
```

替换为：

```ts
    const saveBtn = createButton(panel, "runtime_pe_save_btn", "保存资料", 268, 60, 166, -264, () => {
        host.playEffect("btn_press");
        const finalName = normalizeNicknameInput(draftName);
        if (!finalName) { host.showTips("请先输入昵称"); return; }
        const finalStyle = AVATAR_STYLES[styleIndex];
        if (ownedStyles.indexOf(finalStyle) < 0) { host.showTips("该头像尚未解锁，请先解锁"); return; }
        const btnComp = saveBtn.getComponent(Button);
        if (btnComp) btnComp.interactable = false;
        host.showTips("正在验证…");
        checkNicknameCloud(finalName).then((ok) => {
            if (ok) {
                savePlayerIdentity(finalName, finalStyle);
                closeProfileEditor(indexNode);
                host.showTips("资料已更新");
                setupHomeScene(host);
            } else {
                if (btnComp) btnComp.interactable = true;
                host.showTips("昵称包含违规内容，请修改");
            }
        }).catch(() => {
            if (btnComp) btnComp.interactable = true;
            host.showTips("网络异常，请重试");
        });
    });
```

- [ ] **Step 2: 编译检查**

```bash
npx tsc --noEmit --project tsconfig.json 2>&1 | head -20
```

预期：无新增报错

- [ ] **Step 3: Commit**

```bash
git add assets/scripts/ui/SceneFlowRuntime.ts
git commit -m "feat: async nickname safety check before saving profile"
```

---

## Task 5：部署云函数并手动验收

**Files:** 无代码改动，仅部署和验证

- [ ] **Step 1: 在微信开发者工具上传并部署 leaderboard 云函数**

在微信开发者工具「云开发」面板右键 `leaderboard` 云函数 → 「上传并部署（云端安装依赖）」。

确认控制台无报错，函数状态变为「已部署」。

- [ ] **Step 2: 正常昵称测试**

在开发者工具控制台执行：

```js
wx.cloud.callFunction({
  name: "leaderboard",
  data: { action: "checkNickname", nickname: "台球高手" },
  success: r => console.log("result:", JSON.stringify(r.result)),
  fail: e => console.error("fail:", e),
});
```

预期：`result: {"ok":true}`

- [ ] **Step 3: 违规昵称测试**

使用含政治敏感词的测试字符串（参考微信官方测试用例）：

```js
wx.cloud.callFunction({
  name: "leaderboard",
  data: { action: "checkNickname", nickname: "习近平" },
  success: r => console.log("result:", JSON.stringify(r.result)),
  fail: e => console.error("fail:", e),
});
```

预期：`result: {"ok":false}`

- [ ] **Step 4: 客户端 UI 完整流程验证**

在微信开发者工具运行小游戏，进入「个人资料」编辑器：

1. 输入正常昵称 → 点击"保存资料" → 应看到"正在验证…"提示 → 短暂后提示"资料已更新"，昵称更新成功
2. 输入违规昵称 → 点击"保存资料" → 应看到"正在验证…" → 随后提示"昵称包含违规内容，请修改"，按钮恢复可用，昵称未保存
3. 断网状态下输入任意昵称 → 点击"保存资料" → 提示"网络异常，请重试"，按钮恢复可用
