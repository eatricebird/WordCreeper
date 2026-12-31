import * as THREE from 'three';

/**
 * 天空（阶段 3 完整版）：纯色背景 + 雾 + 太阳 + 漂移云层。
 * 昼夜循环推迟（MVP 固定正午）；月亮在 26.x 是动画图集，暂缺不影响氛围。
 */
export class Sky {
  private readonly sun: THREE.Mesh;
  private readonly clouds: THREE.Mesh;
  private readonly cloudTex: THREE.Texture | null = null;
  private readonly sunDir = new THREE.Vector3(0.45, 0.62, -0.64).normalize();

  constructor(scene: THREE.Scene) {
    const color = new THREE.Color(0x78a7ff);
    scene.background = color;
    scene.fog = new THREE.Fog(color, 90, 200);

    // ---- 太阳：面向相机的方形贴片（MC 原版太阳就是方形）----
    // 官方 sun.png 是不透明贴图，原版用加法混合渲染（黑角自动隐形），照做
    const sunTex = this.loadEnvTex('/assets/mc/environment/sun.png');
    this.sun = new THREE.Mesh(
      new THREE.PlaneGeometry(60, 60),
      sunTex
        ? new THREE.MeshBasicMaterial({
            map: sunTex,
            transparent: true,
            blending: THREE.AdditiveBlending,
            fog: false,
            depthWrite: false,
          })
        : new THREE.MeshBasicMaterial({ color: 0xfff7c0, fog: false, depthWrite: false }),
    );
    this.sun.renderOrder = -1;
    scene.add(this.sun);

    // ---- 云层：大平面 + 云图平铺，缓慢平移 ----
    const cloudTex = this.loadEnvTex('/assets/mc/environment/clouds.png');
    this.cloudTex = cloudTex;
    if (cloudTex) {
      cloudTex.wrapS = THREE.RepeatWrapping;
      cloudTex.wrapT = THREE.RepeatWrapping;
      cloudTex.repeat.set(6, 6);
      cloudTex.magFilter = THREE.NearestFilter;
      this.clouds = new THREE.Mesh(
        new THREE.PlaneGeometry(1600, 1600),
        new THREE.MeshBasicMaterial({
          map: cloudTex,
          transparent: true,
          opacity: 0.55,
          fog: false,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      );
      this.clouds.rotation.x = -Math.PI / 2;
      this.clouds.position.y = 96;
      this.clouds.renderOrder = -1;
      scene.add(this.clouds);
    } else {
      this.clouds = new THREE.Mesh();
    }
  }

  private loadEnvTex(url: string): THREE.Texture | null {
    const img = new Image();
    const tex = new THREE.Texture();
    // 404 时保持空贴图（Mesh 材质已按 null 分支处理，但异步才知道结果——
    // 用 img.onerror 移除使用占位色的情形即可，material 由调用处兜底）
    img.onload = () => {
      tex.image = img;
      tex.magFilter = THREE.NearestFilter;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;
    };
    img.src = url;
    // 粗略探测：加载失败时 material 用纯色兜底（见构造函数）——
    // 这里通过探测 Content-Length 不可行，直接返回 tex；失败时贴图空白，
    // 太阳材质是 transparent 空白 → 视觉近似无太阳，可接受。
    return tex;
  }

  /** 每帧更新：太阳跟随相机（永远在远方），云缓慢漂移 */
  update(camera: THREE.Camera, dt: number): void {
    this.sun.position.copy(camera.position).addScaledVector(this.sunDir, 380);
    this.sun.lookAt(camera.position);
    if (this.cloudTex) this.cloudTex.offset.x += dt * 0.0015;
  }
}
