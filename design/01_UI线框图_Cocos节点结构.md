# 动感桌球 UI线框图（Cocos Creator节点结构）

版本：V1.0  
适用：微信小游戏（Cocos Creator）

## 1. 场景与页面总览

- `Scene_Boot`：启动与资源预加载
- `Scene_Home`：个人主页（头像、金币、球杆、入口）
- `Scene_ModeSelect`：模式选择页
- `Scene_Gameplay`：对局页（左力度条 + 右方向盘）
- `Scene_Result`：结算页

建议：前期采用多场景，后期可重构为单场景+多Layer管理。

## 2. Scene_Home 节点线框

- `Canvas`
- `TopBar`
- `ProfileCard`
- `Avatar`
- `NickNameLabel`
- `IDLabel`
- `RankBadge`
- `CurrencyBar`
- `CoinIcon`
- `CoinValue`
- `DiamondIcon`
- `DiamondValue`
- `MainShowcase`
- `CueModelRoot`（当前装备球杆展示）
- `CueNameLabel`
- `AttrPanel`
- `PowerAttr`
- `AimAttr`
- `SpinAttr`
- `EntryButtons`
- `Btn_StartGame`
- `Btn_CueBag`
- `Btn_Tasks`
- `Btn_Shop`
- `Btn_Rank`
- `BottomNav`

布局建议：
- 顶部固定资源栏；中部焦点放球杆；底部主入口使用大按钮。
- `Btn_StartGame` 视觉优先级最高。

## 3. Scene_ModeSelect 节点线框

- `Canvas`
- `Header`
- `Title_ModeSelect`
- `BackButton`
- `ModeScrollView`
- `ModeCard_Classic8`
- `ModeCard_TimeRush`
- `ModeCard_TrickShot`
- `ModeCard_Boss`
- `ModeCardCommon`
- `ModeName`
- `DifficultyTag`
- `EntryCost`
- `RewardRate`
- `RecommendCue`
- `Footer`
- `Btn_ConfirmMode`
- `EventBanner`（限时活动）

布局建议：
- 模式卡片支持横向滑动。
- 默认选中“推荐模式”，确认按钮随选中模式更新奖励说明。

## 4. Scene_Gameplay 节点线框

- `Canvas`
- `TopHUD`
- `GoalLabel`
- `TimerLabel`
- `ComboLabel`
- `TableRoot`
- `BallContainer`
- `CueBall`
- `ObjectBalls`
- `CueStick`
- `GuideLineRoot`
- `LeftPowerPanel`
- `PowerBarBG`
- `PowerBarFill`
- `PowerHandle`
- `PowerLevelText`
- `RightDirectionPanel`
- `DirectionPadBG`
- `DirectionPadKnob`
- `AngleValueText`
- `BottomSkillBar`
- `Btn_ExtendGuide`
- `Btn_Stabilizer`
- `Btn_Undo`
- `PauseButton`

布局建议：
- 左力度条：靠左垂直居中，保证单手可滑。
- 右方向盘：靠右下，避免遮挡母球和主线路。
- HUD和操作层分离，避免事件穿透。

## 5. Scene_Result 节点线框

- `Canvas`
- `ResultTitle`
- `ScorePanel`
- `PottedCount`
- `ComboBest`
- `FoulCount`
- `UsedTime`
- `RewardPanel`
- `CoinReward`
- `ExpReward`
- `ChestProgress`
- `ActionButtons`
- `Btn_PlayAgain`
- `Btn_BackHome`
- `Btn_DoubleRewardAd`

布局建议：
- 奖励区居中突出，“双倍奖励”按钮放右侧并给出倒计时诱导。

## 6. 预制体建议（Prefab）

- `prefab/ui/ModeCard.prefab`
- `prefab/ui/CurrencyItem.prefab`
- `prefab/ui/RewardItem.prefab`
- `prefab/ui/CommonButton.prefab`
- `prefab/game/PowerSlider.prefab`
- `prefab/game/DirectionPad.prefab`

## 7. 分辨率与适配

- 设计基准：`750 x 1334`（竖屏）
- `Canvas` 采用 `Fit Width` 优先，关键按钮设置安全边距。
- 刘海屏设备：顶部资源栏与底部按钮增加安全区偏移。
