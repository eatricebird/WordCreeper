import * as THREE from 'three';
import { Engine } from './engine/Engine';
import {
  installGestureBlock,
  installBackButtonGuard,
} from './engine/input/GestureBlock';
import {
  createTitleScreen,
  showContextLostOverlay,
  hideContextLostOverlay,
} from './ui/Panels';
import { loadAtlas } from './engine/voxel/Atlas';
import { World } from './engine/voxel/World';
import { generateIsland } from './game/TerrainGen';
import { ChunkManager } from './engine/voxel/ChunkManager';
import { Sky } from './engine/render/Sky';
import { Block } from './engine/voxel/VoxelTypes';
import './ui/styles.css';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');

if (debug) {
  const { default: eruda } = await import('eruda');
  eruda.init();
}

installGestureBlock();
installBackButtonGuard();

// —— 音频上下文：必须在用户手势后创建/恢复（平板硬性要求），阶段 3 的 Sfx 会复用 ——
let audioCtx: AudioContext | undefined;

async function unlockAudioAndScreen(): Promise<void> {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx && !audioCtx) audioCtx = new Ctx();
    await audioCtx?.resume();
  } catch {
    /* 音频失败 → 静音继续 */
  }
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    /* 不支持 → 忽略 */
  }
  try {
    await navigator.wakeLock.request('screen');
  } catch {
    /* 不支持/被拒 → 忽略 */
  }
}

const engine = new Engine(document.getElementById('gl') as HTMLCanvasElement);
engine.hooks.onContextLost = showContextLostOverlay;
engine.hooks.onContextRestored = hideContextLostOverlay;

new Sky(engine.scene);

// —— 体素世界（阶段 1）：点击开始时如果还没建好就等它 ——
const ISLAND_SEED = 20260101;
let world: World | undefined;

const worldReady = (async () => {
  const { texture, atlas, registry } = await loadAtlas();
  world = new World(128, 64, 128);
  generateIsland(world, ISLAND_SEED);
  const chunks = new ChunkManager(world, registry, atlas);
  chunks.build(texture);
  engine.scene.add(chunks.group);
})();

// 相机绕岛缓慢环绕（阶段 2 换成第一人称控制）
const orbitCenter = new THREE.Vector3(64, 14, 64);
let orbitAngle = 0.6;
engine.hooks.fixedUpdate = (dt) => {
  orbitAngle += dt * 0.02;
  engine.camera.position.set(
    orbitCenter.x + Math.cos(orbitAngle) * 76,
    42,
    orbitCenter.z + Math.sin(orbitAngle) * 76,
  );
  engine.camera.lookAt(orbitCenter);
};

// ?debug HUD：draw calls / 三角形 / FPS
if (debug) {
  const hud = document.createElement('div');
  hud.id = 'debug-hud';
  document.getElementById('ui')!.appendChild(hud);
  let lastFrames = 0;
  setInterval(() => {
    const fps = engine.frames - lastFrames;
    lastFrames = engine.frames;
    const info = engine.renderer.info.render;
    hud.textContent = `calls ${info.calls} | tris ${info.triangles} | fps ${fps}`;
  }, 500);

  // 临时验收工具：按 X 在岛中心往下挖一格（验证挖除后邻面正确重建；阶段 2 删除）
  window.addEventListener('keydown', (e) => {
    if (e.key === 'x' && world) {
      const y = world.topAt(64, 64);
      if (y > 0) world.set(64, y, 64, Block.Air);
    }
  });
}

const title = createTitleScreen({
  onStart: async () => {
    try {
      await worldReady;
    } catch (err) {
      alert(`世界加载失败：${String(err)}`);
      return;
    }
    await unlockAudioAndScreen();
    engine.start();
    title.hide();
  },
});

// Android 返回键 → 回标题页（暂停），再点开始即继续
document.addEventListener('game:pause-request', () => {
  title.show();
});
