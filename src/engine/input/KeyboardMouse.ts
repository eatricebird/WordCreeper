import type { InputState } from './InputState';

/**
 * 桌面键鼠：Pointer Lock 视角 + WASD/空格/Shift/Ctrl + 左键挖/右键放 + 数字键/滚轮。
 * 键盘层在触屏设备（模拟器）上也启用；本类只维护自己的状态，
 * 与触屏层的合并由 main 每帧完成（见 PLAN.md 3.1 统一 InputState）。
 */
export class KeyboardMouse {
  /** 键盘移动向量（未按为 0） */
  readonly keyMove = { x: 0, y: 0 };
  keyJump = false;
  keySneak = false;
  keySprint = false;
  /** 当前快捷栏镜像（main 消费 hotbar 边沿后回写） */
  currentHotbar = 0;

  private readonly keys = new Set<string>();

  constructor(
    private readonly input: InputState,
    private readonly canvas: HTMLCanvasElement,
    mouseEnabled: boolean,
  ) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.recalc();
    });

    if (!mouseEnabled) return;

    // Pointer Lock：点击画布锁定；Esc 退出由 main 监听 pointerlockchange 处理暂停
    this.canvas.addEventListener('click', () => {
      if (document.pointerLockElement !== this.canvas) {
        void this.canvas.requestPointerLock();
      }
    });
    document.addEventListener('mousemove', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.input.lookDelta.x -= e.movementX * 0.0022;
      this.input.lookDelta.y -= e.movementY * 0.0022;
    });
    this.canvas.addEventListener('mousedown', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      if (e.button === 0) this.input.digHeld = true;
      if (e.button === 2) this.input.placePressed = true;
    });
    window.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.input.digHeld = false;
    });
    window.addEventListener('wheel', (e) => {
      if (document.pointerLockElement !== this.canvas) return;
      this.input.hotbar = (this.currentHotbar + (e.deltaY > 0 ? 1 : 8)) % 9;
    });
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    const code = e.code;
    if (down) this.keys.add(code);
    else this.keys.delete(code);
    if (down && code.startsWith('Digit')) {
      const n = Number(code.slice(5));
      if (n >= 1 && n <= 9) this.input.hotbar = n - 1;
    }
    this.recalc();
  }

  private recalc(): void {
    const has = (...codes: string[]) => codes.some((c) => this.keys.has(c));
    const y = (has('KeyW', 'ArrowUp') ? 1 : 0) + (has('KeyS', 'ArrowDown') ? -1 : 0);
    const x = (has('KeyD', 'ArrowRight') ? 1 : 0) + (has('KeyA', 'ArrowLeft') ? -1 : 0);
    const len = Math.hypot(x, y);
    if (len > 0) {
      this.keyMove.x = x / len;
      this.keyMove.y = y / len;
    } else {
      this.keyMove.x = 0;
      this.keyMove.y = 0;
    }
    this.keyJump = has('Space');
    this.keySneak = has('ShiftLeft', 'ShiftRight');
    this.keySprint = has('ControlLeft', 'ControlRight');
  }
}
