import { Color, Graphics, Label, Node, NodeEventType, RigidBody2D, UIOpacity, UITransform, Vec2, Vec3 } from "cc";

function isInputLocked(host: any) {
    return host.is_ai_turn || host.is_ball_running || host.is_putting_free_ball || host.is_counting_down;
}

function clamp(v: number, min: number, max: number) {
    return Math.max(min, Math.min(max, v));
}

export const POWER_CURVE_EXPONENT = 1.0;

export function applyPowerCurve(percent: number): number {
    const p = clamp(percent, 0, 1);
    const normalized = p <= 0.02 ? 0 : (p - 0.02) / 0.98;
    return Math.pow(Math.max(0, normalized), POWER_CURVE_EXPONENT);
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
    const allowGuide = showBeam && host.currentMode !== "ranked";
    if (host.aid_path_node && host.aid_path_node.isValid) {
        host.aid_path_node.active = allowGuide;
        let op = host.aid_path_node.getComponent(UIOpacity);
        if (!op) op = host.aid_path_node.addComponent(UIOpacity);
        op.opacity = allowGuide ? 220 : 0;
    }
    if (host.aid_ball_node && host.aid_ball_node.isValid) {
        let op = host.aid_ball_node.getComponent(UIOpacity);
        if (!op) op = host.aid_ball_node.addComponent(UIOpacity);
        op.opacity = 0;
        host.aid_ball_node.active = false;
    }
}

export function clearGuide(host: any) {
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

function drawDashedLine(g: Graphics, sx: number, sy: number, ex: number, ey: number, dashLen: number, gapLen: number) {
    const dx = ex - sx, dy = ey - sy;
    const total = Math.sqrt(dx * dx + dy * dy);
    if (total < 1) return;
    const ux = dx / total, uy = dy / total;
    let pos = 0;
    while (pos < total) {
        const segEnd = Math.min(pos + dashLen, total);
        g.moveTo(sx + ux * pos, sy + uy * pos);
        g.lineTo(sx + ux * segEnd, sy + uy * segEnd);
        pos += dashLen + gapLen;
    }
    g.stroke();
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

    // 不同模式虚线参数：经典/排位/障碍长虚线，限时中等，技巧短虚线增加难度
    const mode = host.currentMode || "classic8";
    let dashLen: number, gapLen: number;
    if (mode === "trickShot") {
        dashLen = 7; gapLen = 11;
    } else if (mode === "ranked") {
        dashLen = 9; gapLen = 10;
    } else if (mode === "timeRush") {
        dashLen = 12; gapLen = 9;
    } else {
        // classic8 / obstacle
        dashLen = 20; gapLen = 7;
    }

    g.lineWidth = 4;
    g.strokeColor = new Color(0, 0, 0, 155);
    drawDashedLine(g, start.x + 1, start.y - 1, end.x + 1, end.y - 1, dashLen, gapLen);

    g.lineWidth = 2;
    g.strokeColor = new Color(255, 255, 255, 255);
    drawDashedLine(g, start.x, start.y, end.x, end.y, dashLen, gapLen);
}

function drawRankedAimLine(host: any, whiteWorld: Vec3, cueDir: Vec3) {
    const playNode = host.node.getChildByPath("play");
    const lineNode = host.runtimeSuggestLine;
    if (!playNode || !lineNode || !lineNode.isValid) return;

    const lineUI = lineNode.getComponent(UITransform);
    const g = lineNode.getComponent(Graphics);
    if (!g || !lineUI) return;

    lineNode.setSiblingIndex(playNode.children.length - 1);
    g.clear();

    const start = lineUI.convertToNodeSpaceAR(whiteWorld.clone());
    const endW = whiteWorld.clone().add(cueDir.clone().multiplyScalar(600));
    const end = lineUI.convertToNodeSpaceAR(endW);

    // 白色虚线，清晰可见
    g.lineWidth = 2;
    g.strokeColor = new Color(255, 255, 255, 220);
    drawDashedLine(g, start.x, start.y, end.x, end.y, 14, 8);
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
    const forcePct = applyPowerCurve(p);

    const legacyMask = host.power_btn_node?.getChildByPath("Mask");
    if (legacyMask && host.power_btn_node?.getComponent(UITransform)) {
        const maxH = host.power_btn_node.getComponent(UITransform).height;
        const size = legacyMask.getComponent(UITransform).contentSize.clone();
        size.height = maxH * forcePct;
        legacyMask.getComponent(UITransform).setContentSize(size);
    }

    const fillNode = host.runtimePowerFill;
    if (fillNode && fillNode.isValid) {
        const railH = 470;
        const fillH = 4 + 440 * forcePct;
        const ui = fillNode.getComponent(UITransform);
        ui.setContentSize(34, fillH);

        // Color ramp: gold (low) → orange (mid) → red (high)
        let r: number, g: number, b: number;
        if (forcePct <= 0.5) {
            const t = forcePct / 0.5;
            r = Math.round(226 + t * (240 - 226));
            g = Math.round(192 + t * (130 - 192));
            b = Math.round(86  + t * (50  - 86));
        } else {
            const t = (forcePct - 0.5) / 0.5;
            r = 240;
            g = Math.round(130 + t * (60  - 130));
            b = Math.round(50  + t * (40  - 50));
        }

        const gfx = fillNode.getComponent(Graphics);
        if (gfx) {
            gfx.clear();
            gfx.fillColor = new Color(r, g, b, 240);
            gfx.roundRect(-17, -fillH / 2, 34, fillH, 14);
            gfx.fill();
        }

        // bottom anchor: drag up means stronger shot.
        fillNode.setPosition(0, -railH / 2 + fillH / 2, 0);

        // Cue power bonus label: show "+X%" above the rail for upgraded cues
        const cueBonusPct = host.power > 760 ? Math.round((host.power / 760 - 1) * 100) : 0;
        if (!host.runtimePowerCueLabel) {
            const labelNode = new Node("runtimePowerCueLabel");
            const lbl = labelNode.addComponent(Label);
            lbl.fontSize = 20;
            lbl.color = new Color(255, 220, 80, 255);
            fillNode.parent?.addChild(labelNode);
            labelNode.setPosition(0, railH / 2 + 18, 0);
            host.runtimePowerCueLabel = labelNode;
        }
        const cueLabelNode = host.runtimePowerCueLabel as Node;
        if (cueLabelNode && cueLabelNode.isValid) {
            cueLabelNode.active = cueBonusPct > 0;
            if (cueBonusPct > 0) {
                cueLabelNode.getComponent(Label).string = `+${cueBonusPct}%`;
            }
        }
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
    const manualAimPoint = host.runtimeManualAimPoint as Vec3 | null;
    const selectedLegal = !!selected && !!legalBalls.find((v: Node) => v.name === selected?.name);
    if (selected && (!selected.active || !selectedLegal)) {
        selected = null;
    }
    if (!selected && !manualAimPoint) {
        selected = getSuggestedBall(host);
    }
    host.runtimeSelectedBall = selected;

    const white = host.white_ball_node.getWorldPosition().clone();
    const rawOffsetDeg = Number.isFinite(host.runtimeAimOffsetDeg) ? host.runtimeAimOffsetDeg : 0;

    // 无目标球时：优先按用户点空白区设定的方向瞄准
    if (!selected) {
        if (manualAimPoint) {
            const raw = manualAimPoint.clone().subtract(white);
            if (raw.length() > 1e-3) {
                const cueDir = normalizeOr(raw, new Vec3(1, 0, 0));
                host.runtimeLastAimDir = cueDir.clone();
                host.setPolePos(cueDir);
                clearGuide(host);
                return;
            }
        }
        // 使用上次球杆方向或默认方向，叠加角度偏移
        const lastDir = host.runtimeLastAimDir || new Vec3(1, 0, 0);
        const cueDir = rotate2D(lastDir, rawOffsetDeg);
        host.setPolePos(cueDir);
        clearGuide(host);
        return;
    }

    const baseNode = getBallBaseNode(selected);
    if (!baseNode) {
        clearGuide(host);
        return;
    }

    const target = baseNode.getWorldPosition().clone();

    const baseDir = normalizeOr(target.clone().subtract(white), new Vec3(1, 0, 0));
    // 记录基准方向，供无目标球时的自由瞄准使用
    host.runtimeLastAimDir = baseDir.clone();

    // Left-to-right aiming keeps opposite vertical slider semantics.
    const offsetDeg = baseDir.x > 0 ? -rawOffsetDeg : rawOffsetDeg;
    const cueDir = rotate2D(baseDir, offsetDeg);
    const targetMoveDir = calcTargetMoveDir(host, white, target, cueDir);

    host.setPolePos(cueDir);
    if (host.currentMode === "ranked") {
        setRingAt(host, target);
        drawRankedAimLine(host, white, cueDir);
        return;
    }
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

    // 绝对位置映射：力量条底部 = 0%，顶部 = 100%
    // 手指在力量条上的纵向位置直接对应力度百分比
    const halfH = ui.height / 2;
    // local.y 范围 [-halfH, +halfH]，映射到 [0, 1]
    const p = clamp((local.y + halfH) / ui.height, 0, 1);
    return p;
}

export function calcPower(host: any, e: any) {
    host.power_percent = computePowerPercentByDrag(host, e);
    updatePowerVisual(host, host.power_percent);
}

export function resetPowerAfterShot(host: any, min = 0) {
    host.power_percent = min;
    host.runtimePowerDragging = false;
    host.runtimeDragStartLocalY = null;
    updatePowerVisual(host, min);
}

export function refreshAimGuide(host: any) {
    computeAndApplyAim(host);
}

export function bindShotInput(host: any, beginnerPowerThreshold: number, beginnerPowerMin: number, beginnerBoostTips: string[]) {
    setLegacyGuide(host, host.currentMode !== "ranked");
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
        // Reset drag anchor so relative drag starts from 0 power.
        host.runtimeDragStartLocalY = null;
        host.power_percent = 0;
        updatePowerVisual(host, 0);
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

        if (!host.is_ai_turn && host.beginnerMode && host.currentMode !== "ranked" && host.power_percent < beginnerPowerThreshold) {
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
                return true;
            }
            // 点击桌面空白区：切换到手动瞄准（球杆指向点击处）
            host.runtimeSelectedBall = null;
            host.runtimeManualAimPoint = tapWorld.clone();
            host.runtimeAimOffsetDeg = 0;
            computeAndApplyAim(host);
            return true;
        }

        host.runtimeSelectedBall = picked;
        host.runtimeManualAimPoint = null;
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
            host.runtimeManualAimPoint = null;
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
    const MAX_OFFSET_DEG = 45;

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

// ─── 击打点碰撞后修正（方案B）────────────────────────────────────────────────
/**
 * 母球与目标球发生 END_CONTACT 后调用一次。
 * 根据击打点 (cueHitX, cueHitY) 对母球速度施加旋转修正：
 *   hitY > 0 → 顶旋：母球沿原射击方向继续前进（加速）
 *   hitY < 0 → 底旋：母球向反方向回缩（减速/反转）
 *   hitX ≠ 0 → 侧旋：母球向侧方偏移
 */
export function applySpinCorrection(host: any) {
    const hitX: number = host.cueHitX || 0;
    const hitY: number = host.cueHitY || 0;
    if (Math.abs(hitX) < 0.06 && Math.abs(hitY) < 0.06) return; // 中心击打，无需修正

    const rb = host.white_ball_node?.getComponent(RigidBody2D);
    if (!rb) return;
    const vel = rb.linearVelocity;
    const speed = Math.sqrt(vel.x * vel.x + vel.y * vel.y);
    if (speed < 15) return; // 球速过低，不修正

    // 使用开球时记录的射击方向作为"前进方向"基准
    const shotDir = host.cueHitShotDir as Vec3 | null;
    if (!shotDir) return;
    const fx = shotDir.x, fy = shotDir.y;

    // 将当前速度分解为：沿射击方向分量 + 垂直分量
    const fwdComp = vel.x * fx + vel.y * fy;
    const perpVx = vel.x - fx * fwdComp;
    const perpVy = vel.y - fy * fwdComp;

    // 顶旋/底旋：调整沿前进方向的速度分量
    // hitY=1（满顶旋）→ 前进分量 +65%；hitY=-1（满底旋）→ 前进分量 -65%（可反向）
    const SPIN_Y = 0.65;
    const newFwdComp = fwdComp * (1 + hitY * SPIN_Y);

    // 侧旋：沿垂直于射击方向施加侧向速度
    // 垂直方向（向左为正）
    const px = -fy, py = fx;
    const SPIN_X = 0.35;
    const sideAdd = speed * hitX * SPIN_X;

    rb.linearVelocity = new Vec2(
        fx * newFwdComp + perpVx + px * sideAdd,
        fy * newFwdComp + perpVy + py * sideAdd,
    );
}
