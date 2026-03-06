import { Color, Graphics, Node, NodeEventType, UIOpacity, UITransform, Vec3 } from "cc";

function isInputLocked(host: any) {
    return host.is_ai_turn || host.is_ball_running || host.is_putting_free_ball;
}

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v));
}

function readPowerPercent(host: any, fallback = 0) {
    const p = Number(host?.power_percent);
    return Number.isFinite(p) ? p : fallback;
}

function normalizeOr(v: Vec3, fallback: Vec3) {
    const len = v.length();
    if (len < 1e-4) return fallback.clone();
    return v.clone().multiplyScalar(1 / len);
}

function safeUILocationVec3(e: any): Vec3 | null {
    if (!e || typeof e.getUILocation !== "function") return null;
    try {
        const ui = e.getUILocation();
        if (!ui) return null;
        if (typeof ui.toVec3 === "function") return ui.toVec3();
        const x = Number.isFinite(ui.x) ? Number(ui.x) : 0;
        const y = Number.isFinite(ui.y) ? Number(ui.y) : 0;
        return new Vec3(x, y, 0);
    } catch {
        return null;
    }
}

function rotate2D(dir: Vec3, deg: number) {
    const r = deg * Math.PI / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return normalizeOr(new Vec3(dir.x * c - dir.y * s, dir.x * s + dir.y * c, 0), dir);
}

function getPowerInputNode(host: any): Node {
    return host.runtimePowerInputNode && host.runtimePowerInputNode.isValid
        ? host.runtimePowerInputNode
        : host.power_btn_node;
}

function getBallBaseNode(ballNode: Node | null): Node | null {
    if (!ballNode) return null;
    return ballNode.getChildByPath("base_ball");
}

function getActiveBalls(host: any): Node[] {
    return host.all_ball_without_white.filter((v: Node) => v.active);
}

function getLegalTargetBalls(host: any): Node[] {
    const active = getActiveBalls(host);
    if (active.length <= 0) return active;

    if (host.currentMode === "timeRush") {
        return active;
    }

    if (host.currentMode === "trickShot") {
        const targetName = host.trickTargets?.[host.trickIndex];
        if (!targetName) return active;
        const target = active.find((v: Node) => v.name === targetName);
        return target ? [target] : active;
    }

    const type = host.player_target_type || 0;
    if (type === 0) {
        const nonBlack = active.filter((v: Node) => v.name !== "8");
        return nonBlack.length > 0 ? nonBlack : active;
    }

    const grouped = active.filter((v: Node) => Math.sign(parseInt(v.name, 10) - 8) === type);
    if (grouped.length > 0) return grouped;

    const black = active.find((v: Node) => v.name === "8");
    return black ? [black] : active;
}

function setLegacyGuide(host: any, showBeam: boolean) {
    if (host.aid_path_node && host.aid_path_node.isValid) {
        host.aid_path_node.active = showBeam;
        let op = host.aid_path_node.getComponent(UIOpacity);
        if (!op) op = host.aid_path_node.addComponent(UIOpacity);
        op.opacity = showBeam ? 220 : 0;
    }
    if (host.aid_ball_node && host.aid_ball_node.isValid) {
        let op = host.aid_ball_node.getComponent(UIOpacity);
        if (!op) op = host.aid_ball_node.addComponent(UIOpacity);
        op.opacity = 0;
        host.aid_ball_node.active = false;
    }
}

function clearGuide(host: any) {
    const lineNode = host.runtimeSuggestLine;
    if (lineNode && lineNode.isValid) {
        const g = lineNode.getComponent(Graphics);
        if (g) g.clear();
    }
    const ring = host.runtimeTargetRing;
    if (ring && ring.isValid) ring.active = false;
}

function setRingAt(host: any, worldPos: Vec3) {
    const ring = host.runtimeTargetRing;
    if (!ring || !ring.isValid) return;
    ring.active = true;
    ring.setWorldPosition(worldPos.x, worldPos.y, 0);
    let op = ring.getComponent(UIOpacity);
    if (!op) op = ring.addComponent(UIOpacity);
    op.opacity = 255;
    const g = ring.getComponent(Graphics);
    if (g) {
        g.clear();
        g.lineWidth = 5;
        g.strokeColor = new Color(255, 255, 255, 255);
        g.circle(0, 0, 29);
        g.stroke();
    }
    const parent = ring.parent;
    if (parent) ring.setSiblingIndex(parent.children.length - 1);
}

function drawTargetGuide(host: any, targetWorld: Vec3, moveDir: Vec3) {
    const playNode = host.node.getChildByPath("play");
    const lineNode = host.runtimeSuggestLine;
    if (!playNode || !lineNode || !lineNode.isValid) return;

    const playUI = playNode.getComponent(UITransform);
    const g = lineNode.getComponent(Graphics);
    if (!g) return;

    lineNode.setSiblingIndex(playNode.children.length - 1);
    g.clear();

    const start = playUI.convertToNodeSpaceAR(targetWorld.clone());
    const endW = targetWorld.clone().add(moveDir.clone().multiplyScalar(95));
    const end = playUI.convertToNodeSpaceAR(endW);

    g.lineWidth = 8;
    g.strokeColor = new Color(0, 0, 0, 155);
    g.moveTo(start.x + 1, start.y - 1);
    g.lineTo(end.x + 1, end.y - 1);
    g.stroke();

    g.lineWidth = 5;
    g.strokeColor = new Color(255, 255, 255, 255);
    g.moveTo(start.x, start.y);
    g.lineTo(end.x, end.y);
    g.stroke();
}

function calcTargetMoveDir(host: any, white: Vec3, target: Vec3, cueDir: Vec3) {
    const r = host.ball_radius || 20;
    const contactDis = r * 2;
    const toTarget = target.clone().subtract(white);
    const proj = toTarget.x * cueDir.x + toTarget.y * cueDir.y + toTarget.z * cueDir.z;
    const closest = white.clone().add(cueDir.clone().multiplyScalar(Math.max(0, proj)));
    const d = target.clone().subtract(closest).length();
    if (d >= contactDis - 1e-3) {
        return cueDir.clone();
    }
    const inside = Math.max(0, contactDis * contactDis - d * d);
    const t = Math.max(0, proj - Math.sqrt(inside));
    const whiteImpact = white.clone().add(cueDir.clone().multiplyScalar(t));
    return normalizeOr(target.clone().subtract(whiteImpact), cueDir);
}

function updatePowerVisual(host: any, percent: number) {
    const p = clamp(percent, 0, 1);

    const legacyMask = host.power_btn_node?.getChildByPath("Mask");
    if (legacyMask && host.power_btn_node?.getComponent(UITransform)) {
        const maxH = host.power_btn_node.getComponent(UITransform).height;
        const size = legacyMask.getComponent(UITransform).contentSize.clone();
        size.height = maxH * p;
        legacyMask.getComponent(UITransform).setContentSize(size);
    }

    const fillNode = host.runtimePowerFill;
    if (fillNode && fillNode.isValid) {
        const railH = 470;
        const fillH = 4 + 440 * p;
        const ui = fillNode.getComponent(UITransform);
        ui.setContentSize(34, fillH);

        const g = fillNode.getComponent(Graphics);
        if (g) {
            g.clear();
            g.fillColor = new Color(226, 192, 86, 240);
            g.roundRect(-17, -fillH / 2, 34, fillH, 14);
            g.fill();
        }

        // bottom anchor: drag up means stronger shot.
        fillNode.setPosition(0, -railH / 2 + fillH / 2, 0);
    }
}

function getSuggestedBall(host: any): Node | null {
    const white = host.white_ball_node.getWorldPosition();
    let best: Node | null = null;
    let bestDis = Number.MAX_VALUE;
    getLegalTargetBalls(host).forEach((ball) => {
        const base = getBallBaseNode(ball);
        if (!base) return;
        const d = base.getWorldPosition().subtract(white).length();
        if (d < bestDis) {
            bestDis = d;
            best = ball;
        }
    });
    return best;
}

function pickBallByTap(host: any, tapWorld: Vec3, radius = 70): Node | null {
    let best: Node | null = null;
    let bestDis = radius;
    getLegalTargetBalls(host).forEach((ball) => {
        const base = getBallBaseNode(ball);
        if (!base) return;
        const d = base.getWorldPosition().subtract(tapWorld).length();
        if (d <= bestDis) {
            bestDis = d;
            best = ball;
        }
    });
    return best;
}

function pickAnyBallByTap(host: any, tapWorld: Vec3, radius = 70): Node | null {
    let best: Node | null = null;
    let bestDis = radius;
    getActiveBalls(host).forEach((ball) => {
        const base = getBallBaseNode(ball);
        if (!base) return;
        const d = base.getWorldPosition().subtract(tapWorld).length();
        if (d <= bestDis) {
            bestDis = d;
            best = ball;
        }
    });
    return best;
}

function computeAndApplyAim(host: any) {
    try {
    if (host.is_ai_turn) {
        clearGuide(host);
        return;
    }

    const legalBalls = getLegalTargetBalls(host);
    let selected = host.runtimeSelectedBall as Node | null;
    const selectedLegal = !!selected && !!legalBalls.find((v: Node) => v.name === selected?.name);
    if (!selected || !selected.active || !selectedLegal) {
        selected = getSuggestedBall(host);
        host.runtimeSelectedBall = selected;
    }
    if (!selected) {
        clearGuide(host);
        return;
    }

    const baseNode = getBallBaseNode(selected);
    if (!baseNode) {
        clearGuide(host);
        return;
    }

    const white = host.white_ball_node.getWorldPosition().clone();
    const target = baseNode.getWorldPosition().clone();

    const baseDir = normalizeOr(target.clone().subtract(white), new Vec3(1, 0, 0));

    const rawOffsetDeg = Number.isFinite(host.runtimeAimOffsetDeg) ? host.runtimeAimOffsetDeg : 0;
    // Left-to-right aiming keeps opposite vertical slider semantics.
    const offsetDeg = baseDir.x > 0 ? -rawOffsetDeg : rawOffsetDeg;
    const cueDir = rotate2D(baseDir, offsetDeg);
    const targetMoveDir = calcTargetMoveDir(host, white, target, cueDir);

    host.setPolePos(cueDir);
    setRingAt(host, target);
    drawTargetGuide(host, target, targetMoveDir);
    } catch (err) {
        console.error("[ShotInputRuntime] computeAndApplyAim failed:", err);
        clearGuide(host);
    }
}

function computePowerPercentByDrag(host: any, e: any): number {
    const inputNode = getPowerInputNode(host);
    if (!inputNode || !inputNode.isValid) {
        return clamp(readPowerPercent(host, 0), 0, 1);
    }
    const ui = inputNode.getComponent(UITransform);
    if (!ui) {
        return clamp(readPowerPercent(host, 0), 0, 1);
    }
    const world = safeUILocationVec3(e);
    if (!world) return clamp(readPowerPercent(host, 0), 0, 1);
    const local = ui.convertToNodeSpaceAR(world);
    // Absolute mapping: bottom=0, top=1.
    const p = (local.y + ui.height / 2) / ui.height;
    return clamp(p, 0, 1);
}

export function calcPower(host: any, e: any) {
    host.power_percent = computePowerPercentByDrag(host, e);
    updatePowerVisual(host, host.power_percent);
}

export function resetPowerAfterShot(host: any, min = 0) {
    host.power_percent = min;
    host.runtimePowerDragging = false;
    updatePowerVisual(host, min);
}

export function refreshAimGuide(host: any) {
    computeAndApplyAim(host);
}

export function bindShotInput(host: any, beginnerPowerThreshold: number, beginnerPowerMin: number, beginnerBoostTips: string[]) {
    setLegacyGuide(host, true);
    resetPowerAfterShot(host, 0);

    const powerInput = getPowerInputNode(host);
    if (!powerInput || !powerInput.isValid) {
        console.error("[ShotInputRuntime] power input node missing, skip binding.");
        return;
    }

    powerInput.on(NodeEventType.TOUCH_START, (e: any) => {
        if (host.currentSceneName !== "Scene_Gameplay") return false;
        if (isInputLocked(host)) return false;
        host.runtimePowerDragging = true;
        calcPower(host, e);
        return true;
    });

    powerInput.on(NodeEventType.TOUCH_MOVE, (e: any) => {
        if (host.currentSceneName !== "Scene_Gameplay") return false;
        if (isInputLocked(host)) return false;
        if (!host.runtimePowerDragging) return false;
        calcPower(host, e);
        return true;
    });

    const releaseShot = (e: any) => {
        host.runtimePowerDragging = false;
        if (host.currentSceneName !== "Scene_Gameplay") return false;
        if (isInputLocked(host) || host.is_hitting) return false;
        host.is_hitting = true;

        if (e && e.getUILocation) {
            calcPower(host, e);
        }

        if (!host.is_ai_turn && host.beginnerMode && host.power_percent < beginnerPowerThreshold) {
            host.power_percent = beginnerPowerMin;
            updatePowerVisual(host, beginnerPowerMin);
            host.showTips(beginnerBoostTips[Math.floor(Math.random() * beginnerBoostTips.length)]);
        }

        host.poleHit();
        // Note: real strength is snapshotted in main.ts before reset.
        resetPowerAfterShot(host, 0);
        return true;
    };

    powerInput.on(NodeEventType.TOUCH_END, releaseShot);
    powerInput.on(NodeEventType.TOUCH_CANCEL, releaseShot);

    const selectBall = (e: any) => {
        if (isInputLocked(host) || host.currentSceneName !== "Scene_Gameplay") return false;

        const tapWorld = safeUILocationVec3(e);
        if (!tapWorld) return false;
        if (typeof host.isInTable === "function" && !host.isInTable(tapWorld)) return false;

        const picked = pickBallByTap(host, tapWorld);
        if (!picked) {
            const anyBall = pickAnyBallByTap(host, tapWorld);
            if (anyBall) {
                host.showTips(`当前不能选 ${anyBall.name} 号球`);
            }
            return true;
        }

        host.runtimeSelectedBall = picked;
        host.runtimeAimOffsetDeg = 0;

        const slider = host.node.getChildByPath("play/runtime_gp_angle_bg/runtime_gp_angle_slider");
        const knob = slider?.getChildByName("knob");
        if (knob) knob.setPosition(0, 0, 0);

        computeAndApplyAim(host);
        host.showTips(`已选中目标球 ${picked.name}`);
        return true;
    };

    const table = host.node.getChildByPath("play/table");
    const playRoot = host.node.getChildByPath("play");
    if (table) table.on(NodeEventType.TOUCH_START, selectBall);
    if (playRoot) playRoot.on(NodeEventType.TOUCH_START, selectBall);

    // Direct binding as fallback.
    getActiveBalls(host).forEach((ball) => {
        const base = getBallBaseNode(ball);
        if (!base) return;
        base.on(NodeEventType.TOUCH_START, () => {
            if (isInputLocked(host) || host.currentSceneName !== "Scene_Gameplay") return;
            const legal = getLegalTargetBalls(host).find((v: Node) => v.name === ball.name);
            if (!legal) {
                host.showTips(`当前不能选 ${ball.name} 号球`);
                return;
            }
            host.runtimeSelectedBall = ball;
            host.runtimeAimOffsetDeg = 0;
            const slider = host.node.getChildByPath("play/runtime_gp_angle_bg/runtime_gp_angle_slider");
            const knob = slider?.getChildByName("knob");
            if (knob) knob.setPosition(0, 0, 0);
            computeAndApplyAim(host);
            host.showTips(`已选中目标球 ${ball.name}`);
        });
    });

    const slider = host.node.getChildByPath("play/runtime_gp_angle_bg/runtime_gp_angle_slider");
    const knob = slider?.getChildByName("knob");
    const HALF = 190;
    const MAX_OFFSET_DEG = 16;

    const updateAngle = (e: any) => {
        if (host.currentSceneName !== "Scene_Gameplay") return false;
        if (!slider || !slider.isValid || !knob || !knob.isValid || isInputLocked(host)) return false;
        const ui = slider.getComponent(UITransform);
        if (!ui) return false;
        const world = safeUILocationVec3(e);
        if (!world) return false;
        const local = ui.convertToNodeSpaceAR(world);
        const y = clamp(local.y, -HALF, HALF);
        knob.setPosition(0, y, 0);

        const t = -y / HALF;
        host.runtimeAimOffsetDeg = t * MAX_OFFSET_DEG;
        computeAndApplyAim(host);
        return true;
    };

    if (slider && knob) {
        slider.on(NodeEventType.TOUCH_START, updateAngle);
        slider.on(NodeEventType.TOUCH_MOVE, updateAngle);
    }

    host.runtimeSelectedBall = getSuggestedBall(host);
    host.runtimeAimOffsetDeg = 0;
    computeAndApplyAim(host);
    host.scheduleOnce(() => computeAndApplyAim(host), 0.05);
}
