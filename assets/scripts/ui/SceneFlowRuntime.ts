import { assetManager, Button, Color, director, Graphics, Label, Mask, Node, NodeEventType, resources, Sprite, SpriteFrame, sys, Texture2D, Tween, tween, UIOpacity, UITransform, Vec2, Vec3, view } from "cc";
import { addCoin, buyCue, claimDailyLoginReward, claimDailyMission, equipCue, getCueCatalog, getGrowthSnapshot, getModeDisplayName, loadProfile, loadResult, savePlayerIdentity, saveProfile } from "../system/GameData";

type ModeDef = {
    key: string;
    title: string;
    subtitle: string;
    badge?: string;
    color: Color;
    rewardHint: string;
};

const SHOP_SCENE_FLAG_KEY = "open_shop_scene";
const FREE_COIN_LAST_CLAIM_KEY = "home_free_coin_last_claim_at";
const FREE_COIN_COOLDOWN_MS = 3 * 60 * 60 * 1000;

const MODE_DEFS: ModeDef[] = [
    {
        key: "classic8",
        title: "经典8球",
        subtitle: "标准规则，稳定上手",
        badge: "入门",
        color: new Color(36, 160, 110, 240),
        rewardHint: "基础奖励",
    },
    {
        key: "timeRush",
        title: "限时冲刺",
        subtitle: "75秒内尽可能多进球",
        badge: "热门",
        color: new Color(44, 128, 214, 240),
        rewardHint: "高金币",
    },
    {
        key: "trickShot",
        title: "技巧挑战",
        subtitle: "按顺序击打目标球",
        badge: "进阶",
        color: new Color(178, 92, 52, 240),
        rewardHint: "高难奖励",
    },
];

const BG_PATH = "imgs/Background";
const MODE_COVER_PATH: Record<string, string> = {
    classic8: "imgs/jdbq",
    timeRush: "imgs/xstz",
    trickShot: "imgs/jqtz",
};

const spriteCache = new Map<string, SpriteFrame | null>();
const spriteLoadingQueue = new Map<string, Array<(sf: SpriteFrame | null) => void>>();
const SPRITE_BUNDLE_CANDIDATES = ["resources", "start-scene", "main"];
const PROFILE_MODAL_MASK = "runtime_profile_mask";
const PROFILE_MODAL_PANEL = "runtime_profile_panel";
const PROFILE_PROMPT_KEY = "runtime_profile_prompt_once_v1";
const AVATAR_STYLES = ["ocean", "sunset", "mint", "violet", "amber"];
const AVATAR_STYLE_LABEL: Record<string, string> = {
    ocean: "海蓝",
    sunset: "落日",
    mint: "薄荷",
    violet: "绀紫",
    amber: "琥珀",
};
const AVATAR_THEME: Record<string, { ring: Color; fill: Color; text: Color }> = {
    ocean: { ring: new Color(74, 170, 245, 255), fill: new Color(32, 84, 160, 255), text: new Color(255, 255, 255, 255) },
    sunset: { ring: new Color(255, 165, 96, 255), fill: new Color(190, 92, 45, 255), text: new Color(255, 245, 228, 255) },
    mint: { ring: new Color(121, 232, 188, 255), fill: new Color(40, 140, 111, 255), text: new Color(235, 255, 245, 255) },
    violet: { ring: new Color(184, 162, 255, 255), fill: new Color(92, 72, 168, 255), text: new Color(245, 240, 255, 255) },
    amber: { ring: new Color(255, 214, 114, 255), fill: new Color(174, 124, 32, 255), text: new Color(255, 249, 228, 255) },
};

function safeLoadScene(host: any, sceneName: string) {
    if (host.runtimeSceneLoading) return;
    host.runtimeSceneLoading = true;
    // Avoid switching scene in the same touch dispatch frame on native simulator.
    setTimeout(() => {
        director.loadScene(sceneName, () => {
            host.runtimeSceneLoading = false;
        });
    }, 0);
    setTimeout(() => {
        host.runtimeSceneLoading = false;
    }, 3000);
}

function clearRuntimeNodes(parent: Node, prefix: string) {
    parent.children
        .filter((c) => c.name.startsWith(prefix))
        .forEach((c) => c.destroy());
}

function drawRoundRect(node: Node, w: number, h: number, radius: number, fill: Color, stroke?: Color, strokeWidth = 2) {
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    g.fillColor = fill;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.fill();
    if (stroke) {
        g.lineWidth = strokeWidth;
        g.strokeColor = stroke;
        g.roundRect(-w / 2, -h / 2, w, h, radius);
        g.stroke();
    }
}

function createPanel(parent: Node, name: string, w: number, h: number, x: number, y: number, fill: Color, radius = 14, stroke?: Color): Node {
    const n = new Node(name);
    n.setParent(parent);
    n.setPosition(x, y, 0);
    n.addComponent(UITransform).setContentSize(w, h);
    drawRoundRect(n, w, h, radius, fill, stroke);
    return n;
}

function loadSpriteByResolver(
    loadSprite: (p: string, done: (err: Error | null, sf: SpriteFrame | null) => void) => void,
    loadTexture: (p: string, done: (err: Error | null, tex: Texture2D | null) => void) => void,
    path: string,
    done: (sf: SpriteFrame | null) => void,
) {
    loadSprite(path, (err1, sf1) => {
        if (!err1 && sf1) {
            done(sf1);
            return;
        }
        loadSprite(`${path}/spriteFrame`, (err2, sf2) => {
            if (!err2 && sf2) {
                done(sf2);
                return;
            }
            loadTexture(`${path}/texture`, (err3, tex3) => {
                if (!err3 && tex3) {
                    const sf = new SpriteFrame();
                    sf.texture = tex3;
                    done(sf);
                    return;
                }
                loadTexture(path, (err4, tex4) => {
                    if (!err4 && tex4) {
                        const sf = new SpriteFrame();
                        sf.texture = tex4;
                        done(sf);
                        return;
                    }
                    done(null);
                });
            });
        });
    });
}

function loadFromBundle(path: string, bundleName: string, done: (sf: SpriteFrame | null) => void) {
    const resolve = (bundle: any) => {
        loadSpriteByResolver(
            (p, cb) => bundle.load(p, SpriteFrame, cb),
            (p, cb) => bundle.load(p, Texture2D, cb),
            path,
            done,
        );
    };

    const bundle = assetManager.getBundle(bundleName);
    if (bundle) {
        resolve(bundle);
        return;
    }
    assetManager.loadBundle(bundleName, (err, loaded) => {
        if (err || !loaded) {
            done(null);
            return;
        }
        resolve(loaded);
    });
}

function loadSpriteFrame(path: string, cb: (sf: SpriteFrame | null) => void) {
    const cached = spriteCache.get(path);
    if (cached) {
        cb(cached);
        return;
    }

    const waiting = spriteLoadingQueue.get(path);
    if (waiting) {
        waiting.push(cb);
        return;
    }
    spriteLoadingQueue.set(path, [cb]);

    const finish = (sf: SpriteFrame | null) => {
        const queue = spriteLoadingQueue.get(path) || [];
        spriteLoadingQueue.delete(path);
        if (sf) {
            spriteCache.set(path, sf);
        }
        for (const handler of queue) {
            handler(sf);
        }
    };

    loadSpriteByResolver(
        (p, done) => resources.load(p, SpriteFrame, done),
        (p, done) => resources.load(p, Texture2D, done),
        path,
        (sfFromResources) => {
            if (sfFromResources) {
                finish(sfFromResources);
                return;
            }

            let idx = 0;
            const tryNext = () => {
                if (idx >= SPRITE_BUNDLE_CANDIDATES.length) {
                    console.warn(`[SceneFlowRuntime] load sprite failed: ${path}`);
                    finish(null);
                    return;
                }
                const bundleName = SPRITE_BUNDLE_CANDIDATES[idx++];
                loadFromBundle(path, bundleName, (sf) => {
                    if (sf) {
                        finish(sf);
                        return;
                    }
                    tryNext();
                });
            };
            tryNext();
        },
    );
}

function applySprite(node: Node, path: string) {
    loadSpriteFrame(path, (sf) => {
        if (!node.isValid || !sf) return;
        let sprite = node.getComponent(Sprite);
        if (!sprite) {
            sprite = node.addComponent(Sprite);
        }
        sprite.spriteFrame = sf;
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        sprite.type = Sprite.Type.SIMPLE;
    });
}

function applySpriteCover(node: Node, path: string, targetW: number, targetH: number) {
    loadSpriteFrame(path, (sf) => {
        if (!node.isValid || !sf) return;
        let sprite = node.getComponent(Sprite);
        if (!sprite) {
            sprite = node.addComponent(Sprite);
        }
        sprite.spriteFrame = sf;
        sprite.sizeMode = Sprite.SizeMode.RAW;
        sprite.type = Sprite.Type.SIMPLE;

        const rect = sf.rect;
        const srcW = rect.width || targetW;
        const srcH = rect.height || targetH;
        const ui = node.getComponent(UITransform) || node.addComponent(UITransform);
        ui.setContentSize(srcW, srcH);

        const scale = Math.max(targetW / srcW, targetH / srcH);
        node.setScale(scale, scale, 1);
    });
}

function createBackground(indexNode: Node) {
    const bg = new Node("runtime_bg");
    bg.setParent(indexNode);
    bg.setPosition(0, 0, 0);
    bg.addComponent(UITransform).setContentSize(1280, 720);
    applySprite(bg, BG_PATH);
    bg.setSiblingIndex(0);
}

function createLabel(host: any, parent: Node, name: string, text: string, x: number, y: number, fontSize = 26, width = 420): Label {
    const label = host.ensureRuntimeLabel(name, parent, x, y);
    const node = label.node;
    const ui = node.getComponent(UITransform);
    if (ui) ui.setContentSize(width, Math.max(50, Math.round(fontSize * 1.6)));
    label.string = text;
    label.fontSize = fontSize;
    label.lineHeight = Math.round(fontSize * 1.2);
    label.useSystemFont = true;
    label.fontFamily = "Microsoft YaHei";
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;
    return label;
}

function normalizeNicknameInput(value: any): string {
    const raw = String(value || "").trim().replace(/\s+/g, " ");
    if (!raw) return "";
    return raw.slice(0, 12);
}

function getAvatarTheme(style: string) {
    return AVATAR_THEME[style] || AVATAR_THEME.ocean;
}

function getDisplayNickname(profile: any) {
    const nick = normalizeNicknameInput(profile?.nickname || "");
    return nick || "点击设置昵称";
}

function getAvatarInitial(profile: any) {
    const nick = normalizeNicknameInput(profile?.nickname || "");
    const fallback = "玩";
    return nick ? nick.slice(0, 1).toUpperCase() : fallback;
}

function createAvatarBadge(host: any, parent: Node, name: string, profile: any, x: number, y: number, size = 64) {
    const badge = new Node(name);
    badge.setParent(parent);
    badge.setPosition(x, y, 0);
    badge.addComponent(UITransform).setContentSize(size, size);
    const theme = getAvatarTheme(profile?.avatarStyle || "ocean");

    const g = badge.addComponent(Graphics);
    g.clear();
    g.fillColor = new Color(theme.ring.r, theme.ring.g, theme.ring.b, 255);
    g.circle(0, 0, size / 2);
    g.fill();
    g.fillColor = new Color(theme.fill.r, theme.fill.g, theme.fill.b, 255);
    g.circle(0, 0, size / 2 - 5);
    g.fill();

    const char = createLabel(host, badge, `${name}_char`, getAvatarInitial(profile), 0, 0, Math.round(size * 0.46), size);
    char.color = theme.text;
    char.outlineWidth = 1;
    return badge;
}

function tryInputNickname(current: string, done: (value: string) => void, onUnsupported?: () => void) {
    const wxAny = (globalThis as any).wx;
    if (wxAny && typeof wxAny.showKeyboard === "function" && typeof wxAny.onKeyboardConfirm === "function") {
        const finish = (val: string) => {
            if (typeof wxAny.offKeyboardConfirm === "function") wxAny.offKeyboardConfirm(onConfirm);
            if (typeof wxAny.offKeyboardComplete === "function") wxAny.offKeyboardComplete(onComplete);
            if (typeof wxAny.hideKeyboard === "function") wxAny.hideKeyboard({});
            done(normalizeNicknameInput(val));
        };
        const onConfirm = (res: any) => finish(res?.value || "");
        const onComplete = (res: any) => finish(res?.value || "");
        wxAny.onKeyboardConfirm(onConfirm);
        if (typeof wxAny.onKeyboardComplete === "function") wxAny.onKeyboardComplete(onComplete);
        wxAny.showKeyboard({
            defaultValue: current || "",
            maxLength: 12,
            confirmType: "done",
            multiple: false,
        });
        return;
    }

    const promptFn = (globalThis as any).prompt;
    if (typeof promptFn === "function") {
        const ret = promptFn("请输入昵称（最多12字）", current || "");
        done(normalizeNicknameInput(ret));
        return;
    }
    if (onUnsupported) onUnsupported();
    done(current || "");
}

function closeProfileEditor(indexNode: Node) {
    const panel = indexNode.getChildByName(PROFILE_MODAL_PANEL);
    if (panel) panel.destroy();
    const mask = indexNode.getChildByName(PROFILE_MODAL_MASK);
    if (mask) mask.destroy();
}

function showProfileEditor(host: any, indexNode: Node) {
    closeProfileEditor(indexNode);
    const profile = loadProfile();
    let draftName = normalizeNicknameInput(profile.nickname || "");
    let styleIndex = Math.max(0, AVATAR_STYLES.indexOf(profile.avatarStyle || "ocean"));

    const mask = new Node(PROFILE_MODAL_MASK);
    mask.setParent(indexNode);
    mask.addComponent(UITransform).setContentSize(1280, 720);
    const mg = mask.addComponent(Graphics);
    mg.fillColor = new Color(0, 0, 0, 160);
    mg.rect(-640, -360, 1280, 720);
    mg.fill();
    mask.on(NodeEventType.TOUCH_START, () => true);

    const panel = createPanel(indexNode, PROFILE_MODAL_PANEL, 640, 430, 0, 10, new Color(11, 25, 43, 248), 18, new Color(255, 255, 255, 70));
    createLabel(host, panel, "runtime_profile_editor_title", "完善个人资料", 0, 172, 38, 320);
    createLabel(host, panel, "runtime_profile_editor_tip", "昵称用于排行榜展示，可随时修改", 0, 134, 20, 440);

    let avatarPreview: Node | null = null;
    const drawPreview = () => {
        if (avatarPreview && avatarPreview.isValid) avatarPreview.destroy();
        avatarPreview = createAvatarBadge(
            host,
            panel,
            "runtime_profile_editor_avatar",
            { nickname: draftName, avatarStyle: AVATAR_STYLES[styleIndex] },
            -220,
            34,
            92
        );
    };
    drawPreview();

    const nicknameLabel = createLabel(host, panel, "runtime_profile_editor_name", `昵称：${draftName || "未设置"}`, 48, 56, 30, 320);
    nicknameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    const styleLabel = createLabel(host, panel, "runtime_profile_editor_style", `头像风格：${AVATAR_STYLE_LABEL[AVATAR_STYLES[styleIndex]]}`, 48, 8, 22, 320);
    styleLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    const inputHint = createLabel(host, panel, "runtime_profile_editor_input_hint", "若模拟器无法输入，请在微信小游戏端设置昵称", 0, -38, 18, 560);
    inputHint.color = new Color(188, 209, 231, 255);

    createButton(panel, "runtime_profile_editor_input_btn", "输入昵称", 160, 52, 216, 56, () => {
        host.playEffect("btn_press");
        tryInputNickname(
            draftName,
            (next) => {
                draftName = normalizeNicknameInput(next);
                nicknameLabel.string = `昵称：${draftName || "未设置"}`;
                drawPreview();
            },
            () => host.showTips("当前环境不支持昵称输入，请在微信小游戏端填写")
        );
    });

    createButton(panel, "runtime_profile_editor_style_btn", "切换头像", 160, 52, 216, 8, () => {
        host.playEffect("btn_press");
        styleIndex = (styleIndex + 1) % AVATAR_STYLES.length;
        styleLabel.string = `头像风格：${AVATAR_STYLE_LABEL[AVATAR_STYLES[styleIndex]]}`;
        drawPreview();
    });

    createButton(panel, "runtime_profile_editor_cancel_btn", "取消", 132, 50, -96, -168, () => {
        host.playEffect("btn_press");
        closeProfileEditor(indexNode);
    });

    createButton(panel, "runtime_profile_editor_save_btn", "保存资料", 172, 50, 112, -168, () => {
        host.playEffect("btn_press");
        if (!draftName) {
            host.showTips("请先输入昵称");
            return;
        }
        savePlayerIdentity(draftName, AVATAR_STYLES[styleIndex]);
        closeProfileEditor(indexNode);
        host.showTips("资料已更新");
        setupHomeScene(host);
    });
}

function createButton(parent: Node, name: string, text: string, w: number, h: number, x: number, y: number, onClick: () => void): Node {
    const btnNode = createPanel(parent, name, w, h, x, y, new Color(27, 83, 142, 240), 16, new Color(255, 255, 255, 220));
    const basePos = new Vec3(x, y, 0);
    const btn = btnNode.addComponent(Button);
    btn.transition = Button.Transition.SCALE;
    btn.duration = 0.08;
    const labelNode = new Node(`${name}_label`);
    labelNode.setParent(btnNode);
    labelNode.setPosition(0, 0, 0);
    labelNode.addComponent(UITransform).setContentSize(w - 24, h - 16);
    const label = labelNode.addComponent(Label);
    label.string = text;
    label.fontSize = Math.max(24, Math.round(h * 0.36));
    label.lineHeight = Math.round(label.fontSize * 1.2);
    label.color = new Color(255, 255, 255, 255);
    label.useSystemFont = true;
    label.fontFamily = "Microsoft YaHei";
    label.horizontalAlign = Label.HorizontalAlign.CENTER;
    label.verticalAlign = Label.VerticalAlign.CENTER;

    label.outlineColor = new Color(0, 0, 0, 215);
    label.outlineWidth = 2;
    label.shadowColor = new Color(0, 0, 0, 90);
    label.shadowOffset = new Vec2(0, -1);
    label.shadowBlur = 0;

    const pressScale = new Vec3(0.965, 0.965, 1);
    const normalScale = new Vec3(1, 1, 1);
    btnNode.on(NodeEventType.TOUCH_START, () => {
        Tween.stopAllByTarget(btnNode);
        tween(btnNode).to(0.08, { scale: pressScale, position: new Vec3(basePos.x, basePos.y - 2, 0) }).start();
    });
    const backNormal = () => {
        Tween.stopAllByTarget(btnNode);
        tween(btnNode).to(0.12, { scale: normalScale, position: basePos.clone() }).start();
    };
    btnNode.on(NodeEventType.TOUCH_END, backNormal);
    btnNode.on(NodeEventType.TOUCH_CANCEL, backNormal);
    btnNode.on(Button.EventType.CLICK, onClick);
    return btnNode;
}

function ensureDimOverlay(parent: Node, name: string, alpha = 110): Node {
    let n = parent.getChildByName(name);
    if (!n) {
        n = new Node(name);
        n.setParent(parent);
        n.addComponent(UITransform).setContentSize(1280, 720);
        const g = n.addComponent(Graphics);
        g.clear();
        g.fillColor = new Color(0, 0, 0, alpha);
        g.rect(-640, -360, 1280, 720);
        g.fill();
    }
    n.setPosition(0, 0, 0);
    n.setSiblingIndex(0);
    return n;
}

function closeCueShop(indexNode: Node) {
    const modal = indexNode.getChildByName("runtime_shop_modal");
    if (modal) modal.destroy();
    const mask = indexNode.getChildByName("runtime_shop_mask");
    if (mask) mask.destroy();
}

function showCueShop(host: any, indexNode: Node, onClose?: () => void) {
    closeCueShop(indexNode);
    const profile = loadProfile();
    const owned = new Set(profile.ownedCues || ["标准球杆"]);
    const cues = getCueCatalog();
    const refresh = () => showCueShop(host, indexNode, onClose);

    const mask = new Node("runtime_shop_mask");
    mask.setParent(indexNode);
    mask.addComponent(UITransform).setContentSize(1280, 720);
    const mg = mask.addComponent(Graphics);
    mg.clear();
    mg.fillColor = new Color(0, 0, 0, 145);
    mg.rect(-640, -360, 1280, 720);
    mg.fill();
    mask.on(NodeEventType.TOUCH_START, () => true);

    const panel = createPanel(indexNode, "runtime_shop_modal", 920, 560, 0, 0, new Color(14, 29, 48, 245), 20, new Color(255, 255, 255, 80));
    panel.setSiblingIndex(indexNode.children.length - 1);
    createLabel(host, panel, "runtime_shop_title", "球杆商城", 0, 232, 44, 320);
    createLabel(host, panel, "runtime_shop_coin", `当前金币 ${profile.coin}`, 0, 192, 25, 320);
    createButton(panel, "runtime_shop_close_btn", onClose ? "返回" : "关闭", 128, 48, 370, 232, () => {
        host.playEffect("btn_press");
        if (onClose) {
            onClose();
            return;
        }
        closeCueShop(indexNode);
    });

    cues.forEach((cue, i) => {
        const y = 104 - i * 114;
        const row = createPanel(panel, `runtime_shop_row_${cue.id}`, 840, 96, 0, y, new Color(24, 47, 74, 240), 14, new Color(255, 255, 255, 55));
        createLabel(host, row, `runtime_shop_name_${cue.id}`, cue.name, -286, 12, 34, 250).horizontalAlign = Label.HorizontalAlign.LEFT;
        createLabel(host, row, `runtime_shop_power_${cue.id}`, `力度倍率 x${cue.powerMul.toFixed(2)}`, -286, -22, 20, 250).horizontalAlign = Label.HorizontalAlign.LEFT;
        createLabel(host, row, `runtime_shop_price_${cue.id}`, cue.price > 0 ? `${cue.price} 金币` : "初始拥有", 80, 0, 24, 180);

        const isEquipped = profile.cueName === cue.name;
        const hasOwned = owned.has(cue.name);
        const actionText = isEquipped ? "使用中" : (hasOwned ? "装备" : "购买");
        createButton(row, `runtime_shop_action_${cue.id}`, actionText, 136, 54, 302, 0, () => {
            host.playEffect("btn_press");
            if (isEquipped) {
                host.showTips(`${cue.name} 已在使用`);
                return;
            }
            if (hasOwned) {
                equipCue(cue.name);
                host.showTips(`已装备 ${cue.name}`);
                refresh();
                return;
            }

            const ret = buyCue(cue.name);
            if (!ret.ok) {
                host.showTips(ret.reason === "coin_not_enough" ? `金币不足（当前 ${ret.balance}）` : "购买失败，请重试");
                return;
            }
            host.showTips(`购买成功并已装备：${cue.name}`);
            refresh();
        });
    });
}

function createTopBar(host: any, indexNode: Node) {
    const profile = loadProfile();
    const bar = createPanel(indexNode, "runtime_top_bar", 1180, 156, 0, 274, new Color(12, 27, 48, 222), 22, new Color(255, 255, 255, 70));

    // Personal info hero card (primary focus)
    const profileCard = createPanel(bar, "runtime_profile_card", 610, 124, -256, 0, new Color(20, 54, 92, 238), 18, new Color(255, 255, 255, 86));
    // Soft breathing highlight on profile hero card.
    Tween.stopAllByTarget(profileCard);
    profileCard.setScale(1, 1, 1);
    tween(profileCard)
        .to(1.8, { scale: new Vec3(1.012, 1.012, 1) })
        .to(1.8, { scale: new Vec3(1, 1, 1) })
        .union()
        .repeatForever()
        .start();

    createAvatarBadge(host, profileCard, "runtime_profile_avatar", profile, -248, 0, 88);
    const avatarGlow = new Node("runtime_profile_avatar_glow");
    avatarGlow.setParent(profileCard);
    avatarGlow.setPosition(-248, 0, 0);
    avatarGlow.addComponent(UITransform).setContentSize(102, 102);
    const avatarGlowG = avatarGlow.addComponent(Graphics);
    avatarGlowG.clear();
    avatarGlowG.lineWidth = 4;
    avatarGlowG.strokeColor = new Color(255, 233, 148, 220);
    avatarGlowG.circle(0, 0, 47);
    avatarGlowG.stroke();
    const avatarGlowOpacity = avatarGlow.addComponent(UIOpacity);
    avatarGlowOpacity.opacity = 130;
    Tween.stopAllByTarget(avatarGlowOpacity);
    tween(avatarGlowOpacity)
        .to(1.1, { opacity: 250 })
        .to(1.1, { opacity: 120 })
        .union()
        .repeatForever()
        .start();

    const hasNickname = !!normalizeNicknameInput(profile.nickname || "");
    const displayName = hasNickname ? getDisplayNickname(profile) : "未设置昵称";
    const nameLabel = createLabel(host, profileCard, "runtime_profile_name", displayName, -82, 24, hasNickname ? 30 : 27, 230);
    nameLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    nameLabel.color = new Color(246, 252, 255, 255);

    const subLabel = createLabel(
        host,
        profileCard,
        "runtime_profile_sub",
        `Lv.${profile.level}｜${profile.cueName}｜连胜 ${profile.winStreak || 0}（最高 ${profile.bestWinStreak || 0}）`,
        -82,
        -24,
        16,
        282
    );
    subLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    subLabel.color = new Color(198, 224, 248, 255);

    const scanLight = new Node("runtime_profile_scan_light");
    scanLight.setParent(profileCard);
    scanLight.addComponent(UITransform).setContentSize(130, 124);
    scanLight.setPosition(-350, 0, 0);
    const scanLightG = scanLight.addComponent(Graphics);
    scanLightG.clear();
    scanLightG.fillColor = new Color(255, 255, 255, 36);
    scanLightG.roundRect(-65, -62, 130, 124, 14);
    scanLightG.fill();
    const scanOpacity = scanLight.addComponent(UIOpacity);
    scanOpacity.opacity = 0;
    tween(scanLight)
        .delay(0.6)
        .to(1.1, { position: new Vec3(350, 0, 0) })
        .call(() => {
            scanLight.setPosition(-350, 0, 0);
            scanOpacity.opacity = 0;
        })
        .delay(6.5)
        .union()
        .repeatForever()
        .start();
    tween(scanOpacity)
        .delay(0.6)
        .to(0.3, { opacity: 180 })
        .to(0.8, { opacity: 0 })
        .delay(6.5)
        .union()
        .repeatForever()
        .start();

    const editBtnText = profile.nickname ? "编辑资料" : "去设置";
    createButton(profileCard, "runtime_profile_edit", editBtnText, 120, 44, 236, 0, () => {
        host.playEffect("btn_press");
        showProfileEditor(host, indexNode);
    });

    // Secondary action area (weaker visual weight)
    createPanel(bar, "runtime_coin_bg", 244, 58, 328, 32, new Color(45, 84, 35, 210), 12, new Color(255, 255, 255, 35));
    createLabel(host, bar, "runtime_coin_label", `金币 ${profile.coin}`, 328, 32, 27, 220);

    const now = Date.now();
    const lastClaimAt = Number(sys.localStorage.getItem(FREE_COIN_LAST_CLAIM_KEY) || 0);
    const remainMs = Math.max(0, FREE_COIN_COOLDOWN_MS - (now - lastClaimAt));
    const remainMin = Math.ceil(remainMs / 60000);
    const adBtnText = remainMs > 0 ? `免费领金币(${remainMin}分)` : "免费领金币";
    createButton(bar, "runtime_ad_btn", adBtnText, 176, 44, 328, -20, () => {
        host.playEffect("btn_press");
        const nowTick = Date.now();
        const last = Number(sys.localStorage.getItem(FREE_COIN_LAST_CLAIM_KEY) || 0);
        const remain = Math.max(0, FREE_COIN_COOLDOWN_MS - (nowTick - last));
        if (remain > 0) {
            const mins = Math.ceil(remain / 60000);
            host.showTips(`冷却中，请 ${mins} 分钟后再领`);
            return;
        }
        addCoin(100, "home_free_ad_reward");
        sys.localStorage.setItem(FREE_COIN_LAST_CLAIM_KEY, `${nowTick}`);
        setupHomeScene(host);
    });

    createButton(bar, "runtime_shop_btn", "球杆商城", 176, 44, 524, -20, () => {
        host.playEffect("btn_press");
        sys.localStorage.setItem(SHOP_SCENE_FLAG_KEY, "1");
        safeLoadScene(host, "Scene_ModeSelect");
    });

    const completion = profile.nickname ? "资料完整度 100%" : "资料完整度 60%";
    const completionLabel = createLabel(host, bar, "runtime_profile_completion", completion, 426, 64, 18, 320);
    completionLabel.color = new Color(182, 209, 233, 255);
}

function createGrowthPanel(host: any, indexNode: Node) {
    const growth = getGrowthSnapshot();
    const panel = createPanel(indexNode, "runtime_growth_panel", 1180, 104, 0, 126, new Color(18, 40, 67, 220), 14, new Color(255, 255, 255, 50));

    const xpBarWidth = 362;
    const xpBarBg = createPanel(panel, "runtime_growth_xp_bg", xpBarWidth, 22, -388, -8, new Color(10, 20, 34, 220), 10, new Color(255, 255, 255, 50));
    const xpFillWidth = Math.max(14, Math.round((xpBarWidth - 6) * growth.xpRatio));
    createPanel(xpBarBg, "runtime_growth_xp_fill", xpFillWidth, 16, -(xpBarWidth - xpFillWidth) / 2 + 1, 0, new Color(98, 201, 120, 230), 8);
    const xpLabel = createLabel(host, panel, "runtime_growth_xp_text", `成长进度  Lv.${growth.level} 经验 ${growth.xp}/${growth.xpNeed}`, -388, 24, 21, 390);
    xpLabel.horizontalAlign = Label.HorizontalAlign.LEFT;

    const profile = loadProfile();
    const statsLabel = createLabel(
        host,
        panel,
        "runtime_growth_stats_text",
        `连签 ${growth.loginStreak} 天｜胜率 ${growth.winRate}%｜连胜 ${profile.winStreak || 0}（最高 ${profile.bestWinStreak || 0}）`,
        10,
        22,
        21,
        520
    );
    statsLabel.horizontalAlign = Label.HorizontalAlign.LEFT;

    const nextMission = growth.missions.find((m) => !m.claimed) || null;
    const missionText = nextMission
        ? `任务：${nextMission.title}（${nextMission.progress}/${nextMission.target}）`
        : "今日任务已全部完成";
    const missionLabel = createLabel(host, panel, "runtime_growth_mission_text", missionText, 10, -14, 20, 420);
    missionLabel.horizontalAlign = Label.HorizontalAlign.LEFT;

    const signBtnText = growth.dailySigned ? "已签到" : "签到领金币";
    createButton(panel, "runtime_growth_sign_btn", signBtnText, 152, 44, 356, 18, () => {
        host.playEffect("btn_press");
        const ret = claimDailyLoginReward();
        if (!ret.ok) {
            host.showTips("今日已签到");
            return;
        }
        host.showTips(`签到成功：+${ret.rewardCoin}金币 +${ret.rewardXp}经验`);
        setupHomeScene(host);
    });

    const missionBtnText = nextMission?.canClaim ? "领取任务" : "任务进度";
    createButton(panel, "runtime_growth_mission_btn", missionBtnText, 152, 44, 356, -28, () => {
        host.playEffect("btn_press");
        if (!nextMission) {
            host.showTips("今日任务已领取完");
            return;
        }
        if (!nextMission.canClaim) {
            host.showTips("任务未完成，继续对局即可推进");
            return;
        }
        const ret = claimDailyMission(nextMission.id);
        if (!ret.ok) {
            host.showTips("领取失败，请重试");
            return;
        }
        host.showTips(`任务奖励：+${ret.rewardCoin}金币 +${ret.rewardXp}经验`);
        setupHomeScene(host);
    });
}

function createQuickEntryRow(host: any, indexNode: Node) {
    const row = createPanel(indexNode, "runtime_quick_row", 1180, 84, 0, 220, new Color(22, 42, 69, 190), 14, new Color(255, 255, 255, 45));
    const entries = ["任务", "活动", "背包", "商城"];
    entries.forEach((name, i) => {
        const x = -420 + i * 280;
        createButton(row, `runtime_entry_${i}`, name, 210, 52, x, 0, () => {
            host.playEffect("btn_press");
            host.showTips(`${name} 功能占位，下一版接入`);
        });
    });
}

function createModeCard(host: any, parent: Node, mode: ModeDef, x: number, y: number, w: number, h: number) {
    const shadow = createPanel(parent, `runtime_mode_card_shadow_${mode.key}`, w + 10, h + 10, x, y - 6, new Color(4, 10, 18, 92), 22);
    const shadowOpacity = shadow.getComponent(UIOpacity) || shadow.addComponent(UIOpacity);
    shadowOpacity.opacity = 88;
    tween(shadowOpacity)
        .to(1.6, { opacity: 120 })
        .to(1.6, { opacity: 80 })
        .union()
        .repeatForever()
        .start();

    const card = createPanel(parent, `runtime_mode_card_${mode.key}`, w, h, x, y, mode.color, 20, new Color(255, 255, 255, 225));
    const introOpacity = card.getComponent(UIOpacity) || card.addComponent(UIOpacity);
    introOpacity.opacity = 0;
    card.setPosition(x, y - 18, 0);
    tween(introOpacity).to(0.28, { opacity: 255 }).start();
    tween(card).to(0.28, { position: new Vec3(x, y, 0) }).start();

    const thumbW = 232;
    const thumbH = h - 20;
    const thumb = createPanel(card, `runtime_mode_thumb_wrap_${mode.key}`, thumbW, thumbH, -w / 2 + 126, 0, new Color(8, 18, 30, 180), 14);
    const thumbMask = thumb.getComponent(Mask) || thumb.addComponent(Mask);
    thumbMask.type = Mask.Type.GRAPHICS_RECT;

    const cover = new Node(`runtime_mode_cover_${mode.key}`);
    cover.setParent(thumb);
    cover.setPosition(0, 0, 0);
    applySpriteCover(cover, MODE_COVER_PATH[mode.key], thumbW - 6, thumbH - 6);

    const title = createLabel(host, card, `runtime_mode_title_${mode.key}`, mode.title, -120, 18, 40, w - 420);
    title.horizontalAlign = Label.HorizontalAlign.LEFT;

    const sub = createLabel(host, card, `runtime_mode_sub_${mode.key}`, mode.subtitle, -120, -22, 23, w - 420);
    sub.horizontalAlign = Label.HorizontalAlign.LEFT;

    const badge = createPanel(card, `runtime_mode_badge_${mode.key}`, 100, 38, w / 2 - 88, h / 2 - 28, new Color(238, 180, 47, 240), 19, new Color(255, 255, 255, 210));
    createLabel(host, badge, `runtime_mode_badge_text_${mode.key}`, mode.badge || "模式", 0, 0, 22, 100);

    const reward = createPanel(card, `runtime_mode_reward_${mode.key}`, 150, 36, w / 2 - 112, -h / 2 + 26, new Color(15, 30, 52, 190), 12);
    createLabel(host, reward, `runtime_mode_reward_text_${mode.key}`, mode.rewardHint, 0, 0, 20, 136);

    const cardBtn = card.addComponent(Button);
    cardBtn.transition = Button.Transition.SCALE;
    cardBtn.duration = 0.1;

    const pressScale = new Vec3(0.985, 0.985, 1);
    const normalScale = new Vec3(1, 1, 1);
    card.on(NodeEventType.TOUCH_START, () => {
        Tween.stopAllByTarget(card);
        tween(card).to(0.08, { scale: pressScale }).start();
    });
    const restoreCardScale = () => {
        Tween.stopAllByTarget(card);
        tween(card).to(0.1, { scale: normalScale }).start();
    };
    card.on(NodeEventType.TOUCH_END, restoreCardScale);
    card.on(NodeEventType.TOUCH_CANCEL, restoreCardScale);

    card.on(Button.EventType.CLICK, () => {
        const profile = loadProfile();
        profile.selectedMode = mode.key;
        saveProfile(profile);
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Gameplay");
    });
}

function createBottomNav(host: any, indexNode: Node) {
    const nav = createPanel(indexNode, "runtime_bottom_nav", 1180, 82, 0, -308, new Color(14, 25, 44, 230), 14, new Color(255, 255, 255, 55));
    const tabs = ["大厅", "任务", "活动", "商城", "好友", "排位"];
    tabs.forEach((name, i) => {
        createButton(nav, `runtime_tab_${i}`, name, 168, 48, -470 + i * 188, 0, () => {
            host.playEffect("btn_press");
            if (name !== "大厅") host.showTips(`${name} 页签占位`);
        });
    });
}

function disableLegacyBackground(host: any) {
    const legacyBg = host.node.getChildByPath("Background");
    if (legacyBg) legacyBg.active = false;
}

function hideLegacyIndexChildren(indexNode: Node) {
    indexNode.children.forEach((child) => {
        if (!child.name.startsWith("runtime_")) {
            child.active = false;
        }
    });
}

function ensureGameplayControls(host: any, playNode: Node) {
    // Clean previous runtime gameplay controls.
    playNode.children
        .filter((c) => c.name.startsWith("runtime_gp_"))
        .forEach((c) => c.destroy());
    ["left_power_hint", "right_dir_hint", "runtime_power_panel", "runtime_aim_panel"].forEach((name) => {
        const n = playNode.getChildByName(name);
        if (n) n.destroy();
    });

    const powerNode = host.node.getChildByPath("play/power");
    if (powerNode) {
        powerNode.active = false;
        const rail = createPanel(playNode, "runtime_gp_power_rail", 52, 470, -586, -40, new Color(22, 38, 58, 225), 22, new Color(255, 255, 255, 110));
        rail.setSiblingIndex(playNode.children.length - 1);
        host.runtimePowerInputNode = rail;

        const fill = createPanel(rail, "runtime_gp_power_fill", 34, 220, 0, -110, new Color(226, 192, 86, 230), 14);
        host.runtimePowerFill = fill;
    }
    host.runtimePowerCue = null;
    host.runtimeAimDir = null;

    const angleBg = createPanel(playNode, "runtime_gp_angle_bg", 86, 510, 652, -40, new Color(10, 20, 34, 205), 22, new Color(255, 255, 255, 95));
    const angleSlider = createPanel(angleBg, "runtime_gp_angle_slider", 58, 470, 0, 0, new Color(22, 38, 58, 225), 20, new Color(255, 255, 255, 130));
    const ticks = angleSlider.addComponent(Graphics);
    ticks.lineWidth = 3;
    ticks.strokeColor = new Color(216, 232, 250, 220);
    for (let i = -5; i <= 5; i += 1) {
        const y = i * 40;
        ticks.moveTo(-16, y);
        ticks.lineTo(16, y);
    }
    ticks.stroke();
    const knob = createPanel(angleSlider, "knob", 38, 38, 0, 0, new Color(244, 250, 255, 245), 19, new Color(27, 83, 142, 245));
    host.runtimeAngleKnob = knob;

    const suggestLine = new Node("runtime_gp_suggest_line");
    suggestLine.setParent(playNode);
    suggestLine.addComponent(UITransform).setContentSize(1280, 720);
    suggestLine.addComponent(Graphics);
    host.runtimeSuggestLine = suggestLine;

    const targetRing = new Node("runtime_gp_target_ring");
    targetRing.setParent(playNode);
    targetRing.addComponent(UITransform).setContentSize(66, 66);
    const ringG = targetRing.addComponent(Graphics);
    ringG.clear();
    ringG.lineWidth = 5;
    ringG.strokeColor = new Color(255, 255, 255, 250);
    ringG.circle(0, 0, 28);
    ringG.stroke();
    targetRing.active = false;
    host.runtimeTargetRing = targetRing;
}

function createPottedBallSlots(parent: Node, prefix: string, count: number) {
    const slots: Node[] = [];
    const gap = 42;
    const startX = -((count - 1) * gap) / 2;
    for (let i = 0; i < count; i += 1) {
        const slot = createPanel(
            parent,
            `${prefix}_slot_${i}`,
            38,
            38,
            startX + i * gap,
            0,
            new Color(11, 22, 36, 205),
            10,
            new Color(255, 255, 255, 75)
        );
        const ball = new Node(`${prefix}_ball_${i}`);
        ball.setParent(slot);
        ball.setPosition(0, 0, 0);
        ball.addComponent(UITransform).setContentSize(32, 32);
        const sprite = ball.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        ball.active = false;
        slots.push(ball);
    }
    return slots;
}

function ensurePottedTray(host: any, playNode: Node) {
    const oldTray = playNode.getChildByName("runtime_gp_potted_tray");
    if (oldTray) oldTray.destroy();

    const oldPlayerTargets = host.node.getChildByPath("play/player/targets");
    const oldAiTargets = host.node.getChildByPath("play/ai/targets");
    if (oldPlayerTargets) oldPlayerTargets.active = false;
    if (oldAiTargets) oldAiTargets.active = false;

    const tray = createPanel(playNode, "runtime_gp_potted_tray", 900, 86, 0, -328, new Color(12, 24, 40, 210), 14, new Color(255, 255, 255, 65));
    const playerLabel = createLabel(host, tray, "runtime_gp_potted_player_label", "我方落袋", -390, 0, 20, 120);
    playerLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    playerLabel.color = new Color(219, 239, 255, 255);
    const aiLabel = createLabel(host, tray, "runtime_gp_potted_ai_label", "对手落袋", 150, 0, 20, 120);
    aiLabel.horizontalAlign = Label.HorizontalAlign.LEFT;
    aiLabel.color = new Color(219, 239, 255, 255);

    const playerSlotsRoot = new Node("runtime_gp_potted_player_slots");
    playerSlotsRoot.setParent(tray);
    playerSlotsRoot.setPosition(-165, 0, 0);
    playerSlotsRoot.addComponent(UITransform).setContentSize(320, 46);

    const aiSlotsRoot = new Node("runtime_gp_potted_ai_slots");
    aiSlotsRoot.setParent(tray);
    aiSlotsRoot.setPosition(375, 0, 0);
    aiSlotsRoot.addComponent(UITransform).setContentSize(320, 46);

    host.runtimePlayerTargetSlots = createPottedBallSlots(playerSlotsRoot, "runtime_gp_player", 7);
    host.runtimeAiTargetSlots = createPottedBallSlots(aiSlotsRoot, "runtime_gp_ai", 7);
}

function ensureGameplayIdentityBar(host: any, playNode: Node) {
    const old = playNode.getChildByName("runtime_gp_identity_bar");
    if (old) old.destroy();

    const bar = new Node("runtime_gp_identity_bar");
    bar.setParent(playNode);
    bar.setPosition(0, 0, 0);
    bar.addComponent(UITransform).setContentSize(1280, 720);
    bar.setSiblingIndex(playNode.children.length - 1);

    const profile = loadProfile();
    const playerNickname = normalizeNicknameInput(profile.nickname || "") || "玩家";
    const playerInfo = {
        nickname: playerNickname,
        avatarStyle: profile.avatarStyle || "ocean",
        level: Math.max(1, Number(profile.level || 1)),
        cueName: profile.cueName || "标准球杆",
    };
    const aiInfo = {
        nickname: "AI陪练",
        avatarStyle: "violet",
        level: Math.max(1, playerInfo.level + (host.currentMode === "trickShot" ? 2 : 1)),
        cueName: "战术球杆",
    };

    const playerCard = createPanel(bar, "runtime_gp_player_card", 320, 84, -470, 314, new Color(15, 34, 58, 228), 14, new Color(255, 255, 255, 72));
    createAvatarBadge(host, playerCard, "runtime_gp_player_avatar", playerInfo, -128, 0, 56);
    const pName = createLabel(host, playerCard, "runtime_gp_player_name", playerInfo.nickname, -52, 15, 23, 180);
    pName.horizontalAlign = Label.HorizontalAlign.LEFT;
    pName.color = new Color(242, 250, 255, 255);
    const pMeta = createLabel(host, playerCard, "runtime_gp_player_meta", `Lv.${playerInfo.level}｜${playerInfo.cueName}`, -52, -14, 17, 190);
    pMeta.horizontalAlign = Label.HorizontalAlign.LEFT;
    pMeta.color = new Color(187, 220, 255, 255);
    host.runtimePlayerTurnMark = createPanel(playerCard, "runtime_gp_player_turn", 14, 14, 138, 0, new Color(89, 229, 129, 245), 7);

    const aiCard = createPanel(bar, "runtime_gp_ai_card", 320, 84, 470, 314, new Color(15, 34, 58, 228), 14, new Color(255, 255, 255, 72));
    createAvatarBadge(host, aiCard, "runtime_gp_ai_avatar", aiInfo, -128, 0, 56);
    const aiName = createLabel(host, aiCard, "runtime_gp_ai_name", aiInfo.nickname, -52, 15, 23, 180);
    aiName.horizontalAlign = Label.HorizontalAlign.LEFT;
    aiName.color = new Color(242, 250, 255, 255);
    const aiMeta = createLabel(host, aiCard, "runtime_gp_ai_meta", `Lv.${aiInfo.level}｜${aiInfo.cueName}`, -52, -14, 17, 190);
    aiMeta.horizontalAlign = Label.HorizontalAlign.LEFT;
    aiMeta.color = new Color(187, 220, 255, 255);
    host.runtimeAiTurnMark = createPanel(aiCard, "runtime_gp_ai_turn", 14, 14, 138, 0, new Color(89, 229, 129, 245), 7);

    const centerVs = createPanel(bar, "runtime_gp_vs_badge", 80, 46, 0, 314, new Color(11, 24, 42, 230), 12, new Color(255, 255, 255, 120));
    const vsLabel = createLabel(host, centerVs, "runtime_gp_vs_text", "VS", 0, 0, 24, 80);
    vsLabel.color = new Color(240, 249, 255, 255);
}

export function setupGameplayScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = false;
    if (playNode) playNode.active = true;
    if (!playNode) return;
    disableLegacyBackground(host);

    ensureDimOverlay(playNode, "play_dim_overlay", 58);
    ensureGameplayIdentityBar(host, playNode);
    ensureGameplayControls(host, playNode);
    ensurePottedTray(host, playNode);
}

export function setupHomeScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;
    disableLegacyBackground(host);

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    hideLegacyIndexChildren(indexNode);
    createBackground(indexNode);

    createTopBar(host, indexNode);
    createGrowthPanel(host, indexNode);

    const visibleH = view.getVisibleSize().y;
    const compact = visibleH < 700;
    const topBar = indexNode.getChildByName("runtime_top_bar");
    if (topBar) {
        topBar.setScale(compact ? 0.92 : 1, compact ? 0.92 : 1, 1);
        topBar.setPosition(0, compact ? 256 : 274, 0);
    }
    const growthPanel = indexNode.getChildByName("runtime_growth_panel");
    if (growthPanel) {
        growthPanel.setScale(compact ? 0.94 : 1, compact ? 0.94 : 1, 1);
        growthPanel.setPosition(0, compact ? 112 : 126, 0);
    }

    // Keep center area clean to avoid text overlap on small screens.
    createModeCard(host, indexNode, MODE_DEFS[0], 0, compact ? -26 : -18, 980, 118);
    createModeCard(host, indexNode, MODE_DEFS[1], 0, compact ? -158 : -150, 980, 118);
    createModeCard(host, indexNode, MODE_DEFS[2], 0, compact ? -290 : -282, 980, 118);

    const profilePrompt = loadProfile();
    if (!profilePrompt.nickname && sys.localStorage.getItem(PROFILE_PROMPT_KEY) !== "1") {
        sys.localStorage.setItem(PROFILE_PROMPT_KEY, "1");
        setTimeout(() => showProfileEditor(host, indexNode), 80);
    }
}

export function setupModeSelectScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;
    disableLegacyBackground(host);

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    hideLegacyIndexChildren(indexNode);
    createBackground(indexNode);

    createLabel(host, indexNode, "runtime_mode_title", "\u9009\u62e9\u684c\u7403\u6a21\u5f0f", 0, 270, 52, 560);
    createLabel(host, indexNode, "runtime_mode_sub", "3\u79cd\u73a9\u6cd5\uff0c\u5f3a\u5dee\u5f02\u4f53\u9a8c", 0, 226, 26, 460);

    MODE_DEFS.forEach((mode, idx) => {
        const y = 112 - idx * 162;
        const card = createPanel(indexNode, `runtime_mode_pick_${mode.key}`, 920, 132, 0, y, mode.color, 18, new Color(255, 255, 255, 225));
        const thumb = new Node(`runtime_mode_pick_thumb_${mode.key}`);
        thumb.setParent(card);
        thumb.setPosition(-344, 0, 0);
        thumb.addComponent(UITransform).setContentSize(190, 116);
        const mask = thumb.addComponent(Mask);
        mask.type = Mask.Type.GRAPHICS_RECT;
        const cover = new Node(`runtime_mode_pick_thumb_cover_${mode.key}`);
        cover.setParent(thumb);
        cover.setPosition(0, 0, 0);
        applySpriteCover(cover, MODE_COVER_PATH[mode.key], 184, 110);

        createLabel(host, card, `runtime_mode_pick_title_${mode.key}`, mode.title, -190, 18, 40, 420).horizontalAlign = Label.HorizontalAlign.LEFT;
        createLabel(host, card, `runtime_mode_pick_sub_${mode.key}`, mode.subtitle, -190, -24, 24, 430).horizontalAlign = Label.HorizontalAlign.LEFT;
        createButton(card, `runtime_mode_pick_btn_${mode.key}`, "开始", 150, 64, 340, 0, () => {
            const profile = loadProfile();
            profile.selectedMode = mode.key;
            saveProfile(profile);
            host.playEffect("btn_press");
            safeLoadScene(host, "Scene_Gameplay");
        });
    });

    createButton(indexNode, "runtime_mode_back", "返回大厅", 200, 62, 0, -278, () => {
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Home");
    });
}

export function setupShopScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;
    disableLegacyBackground(host);

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    hideLegacyIndexChildren(indexNode);
    createBackground(indexNode);
    showCueShop(host, indexNode, () => {
        safeLoadScene(host, "Scene_Home");
    });
}

export function setupResultScene(host: any) {
    const indexNode = host.node.getChildByPath("index");
    const playNode = host.node.getChildByPath("play");
    if (indexNode) indexNode.active = true;
    if (playNode) playNode.active = false;
    if (!indexNode) return;
    disableLegacyBackground(host);

    const dim = ensureDimOverlay(indexNode, "index_dim_overlay", 0);
    dim.active = false;
    clearRuntimeNodes(indexNode, "runtime_");
    hideLegacyIndexChildren(indexNode);
    createBackground(indexNode);

    const result = loadResult();
    const growth = getGrowthSnapshot();

    createLabel(host, indexNode, "runtime_result_title", result.win ? "\u672c\u5c40\u80dc\u5229" : "\u672c\u5c40\u5931\u5229", 0, 220, 56, 480);
    createLabel(host, indexNode, "runtime_result_mode", `\u6a21\u5f0f\uff1a${getModeDisplayName(result.mode)}`, 0, 166, 30, 500);
    createLabel(host, indexNode, "runtime_result_reward", `\u5956\u52b1\u91d1\u5e01 +${result.rewardCoin}`, 0, 124, 30, 500);
    if ((result.streakBonusCoin || 0) > 0) {
        createLabel(host, indexNode, "runtime_result_streak_bonus", `连击奖励 +${result.streakBonusCoin}（最高连击 x${result.bestStreak || 0}）`, 0, 96, 24, 540);
    }
    if ((result.winStreak || 0) > 0) {
        const chainText = (result.nextMatchPowerBonusPct || 0) > 0
            ? `连胜 ${result.winStreak} 场（最高 ${result.bestWinStreak || result.winStreak || 0}）｜下一局首杆力度 +${result.nextMatchPowerBonusPct}%`
            : `连胜 ${result.winStreak} 场（最高 ${result.bestWinStreak || result.winStreak || 0}）｜继续冲击连胜奖励`;
        createLabel(host, indexNode, "runtime_result_win_streak", chainText, 0, 72, 22, 640);
    }
    if ((result.streakMilestoneBonusCoin || 0) > 0) {
        createLabel(host, indexNode, "runtime_result_milestone_bonus", `连胜里程碑奖励 +${result.streakMilestoneBonusCoin}`, 0, 44, 24, 520);
    }
    createLabel(host, indexNode, "runtime_result_xp", `经验 +${result.xpGain || 0}  当前 Lv.${result.level || growth.level}`, 0, 18, 28, 500);
    if ((result.levelUp || 0) > 0) {
        createLabel(host, indexNode, "runtime_result_levelup", `升级提示：本局提升 ${result.levelUp} 级`, 0, 50, 26, 520);
    }
    createLabel(host, indexNode, "runtime_result_mission_tip", `今日可领取任务奖励：${growth.claimableMissionCount} 个`, 0, -8, 24, 560);

    const adPanel = createPanel(indexNode, "runtime_result_ad", 780, 118, 0, -56, new Color(20, 42, 66, 220), 14, new Color(255, 255, 255, 65));
    createLabel(host, adPanel, "runtime_result_ad_tip", "\u5e7f\u544a\u4f4d\uff1a\u89c2\u770b\u6fc0\u52b1\u89c6\u9891\u53ef\u989d\u5916 +100 \u91d1\u5e01", 0, 16, 28, 740);
    createButton(adPanel, "runtime_result_ad_btn", "立即观看", 180, 56, 0, -30, () => {
        addCoin(100, "result_ad_reward");
        host.playEffect("btn_press");
        host.showTips("已发放 +100 金币（占位实现）");
        setupResultScene(host);
    });

    const againText = (result.nextMatchPowerBonusPct || 0) > 0
        ? `再来一局（首杆+${result.nextMatchPowerBonusPct}%）`
        : "再来一局";
    createButton(indexNode, "runtime_btn_result_again", againText, 320, 66, -110, -184, () => {
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Gameplay");
    });
    createButton(indexNode, "runtime_btn_result_home", "返回大厅", 240, 66, 220, -184, () => {
        host.playEffect("btn_press");
        safeLoadScene(host, "Scene_Home");
    });
}








