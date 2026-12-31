import * as THREE from 'three';

export interface EngineHooks {
  /** 固定步长物理/逻辑更新（dt 恒为 fixedStep） */
  fixedUpdate?: (dt: number) => void;
  /** 每帧渲染前调用（dt 为真实帧间隔，秒） */
  frameRender?: (dt: number) => void;
  /** 主场景渲染后调用（手持方块叠绘用） */
  postRender?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

/**
 * renderer / scene / camera + 固定步长主循环。
 * 物理 1/120s 累加器（ProMotion 高刷安全），渲染走 rAF；dt 上限 0.1s 防切后台大跳。
 */
export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera: THREE.PerspectiveCamera;
  hooks: EngineHooks = {};

  private readonly fixedStep = 1 / 120;
  private accumulator = 0;
  private lastTime = 0;
  private running = false;
  private rafId = 0;
  /** 已渲染帧数（?debug 的 FPS 统计用） */
  frames = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false, // 像素风不需要 MSAA
      powerPreference: 'high-performance',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.camera = new THREE.PerspectiveCamera(75, 1, 0.1, 1000);

    this.onResize();
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize', this.onResize);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.pause();
      this.hooks.onContextLost?.();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      this.hooks.onContextRestored?.();
      this.start();
    });
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  pause(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  get isRunning(): boolean {
    return this.running;
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.tick);
    this.frames++;

    let frameDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    if (frameDt > 0.1) frameDt = 0.1;

    this.accumulator += frameDt;
    while (this.accumulator >= this.fixedStep) {
      this.hooks.fixedUpdate?.(this.fixedStep);
      this.accumulator -= this.fixedStep;
    }

    this.hooks.frameRender?.(frameDt);
    this.renderer.render(this.scene, this.camera);
    this.hooks.postRender?.();
  };

  private onResize = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  };
}
