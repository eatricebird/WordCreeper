import type { InputState } from './InputState';

/**
 * 触屏手势层（PLAN.md 3.2/3.3，基岩版 Split controls）：
 * - 左下热区 = 虚拟摇杆（死区 0.15；推顶 0.3s 自动疾跑）
 * - 其余区域 = 拖动转视角；点按(<200ms 未拖动)=放置；长按(≥200ms)=挖掘
 * - 多指 Map 管理：移动指与视角指可并存（边跑边转）
 * 摇杆/按钮的 DOM 在 Hud；本类只负责手势层与状态合并。
 */
const JOY_ZONE = { w: 0.4, h: 0.55 }; // 左 40% × 下 55%
const JOY_RADIUS = 60; // 拖满 = 全速
const DEAD_ZONE = 0.08;
const SENS = 0.0045; // rad/px
const TAP_MS = 250;
const DRAG_PX = 10;
const SPRINT_MS = 300;

type Role = 'move' | 'look';

/** 触屏按钮共享状态：Hud 写、TouchControls/main 读（解耦创建顺序） */
export interface TouchState {
  jumpHeld: boolean;
  sneak: boolean;
  sprint: boolean;
}

export class TouchControls {
  /** 摇杆向量（未触摸为 0） */
  readonly joyVec = { x: 0, y: 0 };

  private readonly pointers = new Map<number, Role>();
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private lookStart = { x: 0, y: 0, t: 0 };
  private lookDragged = false;
  private digTimer: number | null = null;
  private sprintTimer: number | null = null;
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };

  constructor(
    private readonly input: InputState,
    private readonly layer: HTMLDivElement,
    private readonly joyUi: { base: HTMLDivElement; knob: HTMLDivElement },
    private readonly state: TouchState,
  ) {
    layer.addEventListener('pointerdown', (e) => this.onDown(e));
    layer.addEventListener('pointermove', (e) => this.onMove(e));
    layer.addEventListener('pointerup', (e) => this.onUp(e));
    layer.addEventListener('pointercancel', (e) => this.onUp(e));
    layer.addEventListener('lostpointercapture', (e) => this.onUp(e as PointerEvent));
  }

  private onDown(e: PointerEvent): void {
    // 指针捕获：拖动划过按钮/快捷栏时事件仍派发给本层（PLAN 3.3）
    try {
      this.layer.setPointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
    const rect = this.layer.getBoundingClientRect();
    const inJoyZone =
      e.clientX < rect.left + rect.width * JOY_ZONE.w &&
      e.clientY > rect.top + rect.height * (1 - JOY_ZONE.h);

    if (inJoyZone && this.joyId === null) {
      this.joyId = e.pointerId;
      this.pointers.set(e.pointerId, 'move');
      // 浮动摇杆（行业标准）：按下的位置 = 摇杆中心
      this.joyOrigin = { x: e.clientX, y: e.clientY };
      const b = this.joyUi.base;
      b.style.left = `${e.clientX - 60}px`;
      b.style.top = `${e.clientY - 60}px`;
      b.style.bottom = 'auto';
      b.style.opacity = '0.7';
      this.joyUi.knob.style.transform = 'translate(0, 0)';
      return;
    }
    if (this.lookId !== null) return; // 已有视角指
    this.lookId = e.pointerId;
    this.pointers.set(e.pointerId, 'look');
    this.lookLast = { x: e.clientX, y: e.clientY };
    this.lookStart = { x: e.clientX, y: e.clientY, t: performance.now() };
    this.lookDragged = false;
    this.digTimer = window.setTimeout(() => {
      // 真实 MC 基岩版语义：拖动过 = 视角手势，挖掘意图作废；
      // 只有"按住且未拖动"才进入挖掘。挖掘开始后允许边挖边转（目标跟准星）。
      if (this.lookId === e.pointerId && !this.isReleased(e.pointerId) && !this.lookDragged) {
        this.input.digHeld = true;
      }
      this.digTimer = null;
    }, TAP_MS);
  }

  /**
   * 浮动摇杆（行业标准）：以按下点为原点，拖动偏移 = 移动向量。
   * 拖满半径(60px) = 全速；死区 6px。
   */
  private updateJoy(cx: number, cy: number): void {
    const dx = cx - this.joyOrigin.x;
    const dy = cy - this.joyOrigin.y;
    const len = Math.hypot(dx, dy);
    const nx = len > 0 ? dx / len : 0;
    const ny = len > 0 ? dy / len : 0;
    const mag = Math.min(1, len / JOY_RADIUS);
    if (len > DEAD_ZONE * JOY_RADIUS) {
      this.joyVec.x = nx * mag;
      this.joyVec.y = -ny * mag; // 屏幕向上 = 前进
    } else {
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    }
    // knob 跟随手指，最大偏移保持视觉在盘内（60 − 28 = 32px）
    const active = len > DEAD_ZONE * JOY_RADIUS;
    const kx = active ? nx * mag * 32 : 0;
    const ky = active ? ny * mag * 32 : 0;
    this.joyUi.knob.style.transform = `translate(${kx}px, ${ky}px)`;

    // 推顶 0.3s 自动疾跑
    if (this.joyVec.y > 0.95) {
      if (this.sprintTimer === null) {
        this.sprintTimer = window.setTimeout(() => {
          this.state.sprint = this.joyVec.y > 0.9;
          this.sprintTimer = null;
        }, SPRINT_MS);
      }
    } else if (this.sprintTimer !== null) {
      clearTimeout(this.sprintTimer);
      this.sprintTimer = null;
      this.state.sprint = false;
    }
  }

  private isReleased(id: number): boolean {
    return !this.pointers.has(id);
  }

  private onMove(e: PointerEvent): void {
    const role = this.pointers.get(e.pointerId);
    if (!role) return;
    if (role === 'move') {
      this.updateJoy(e.clientX, e.clientY);
      return;
    }
    // look 指拖动
    const dx = e.clientX - this.lookLast.x;
    const dy = e.clientY - this.lookLast.y;
    this.lookLast = { x: e.clientX, y: e.clientY };
    const total = Math.hypot(e.clientX - this.lookStart.x, e.clientY - this.lookStart.y);
    if (total > DRAG_PX) this.lookDragged = true; // 挖掘中拖动也算拖动，但保留挖掘
    this.input.lookDelta.x -= dx * SENS;
    this.input.lookDelta.y -= dy * SENS;
  }

  private onUp(e: PointerEvent): void {
    const role = this.pointers.get(e.pointerId);
    if (!role) return;
    this.pointers.delete(e.pointerId);

    if (role === 'move') {
      if (e.pointerId === this.joyId) {
        this.joyId = null;
        this.joyVec.x = 0;
        this.joyVec.y = 0;
        this.state.sprint = false;
        if (this.sprintTimer !== null) {
          clearTimeout(this.sprintTimer);
          this.sprintTimer = null;
        }
        // 松手 → 摇杆回到待机位置（CSS 里的 left/bottom）
        const b = this.joyUi.base;
        b.style.left = '';
        b.style.top = '';
        b.style.bottom = '';
        b.style.opacity = '0.45';
        this.joyUi.knob.style.transform = 'translate(0, 0)';
      }
      return;
    }
    // look 指抬起
    if (this.digTimer !== null) {
      clearTimeout(this.digTimer);
      this.digTimer = null;
    }
    const heldMs = performance.now() - this.lookStart.t;
    if (e.pointerId === this.lookId) {
      if (heldMs < TAP_MS && !this.lookDragged && !this.input.digHeld) {
        this.input.placePressed = true; // 点按放置
      }
      this.input.digHeld = false;
      this.lookId = null;
    }
  }
}
