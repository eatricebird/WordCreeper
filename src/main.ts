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
import './ui/styles.css';

const debug = new URLSearchParams(location.search).has('debug');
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
      window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx && !audioCtx) audioCtx = new Ctx();
    await audioCtx?.resume();
  } catch {
    /* 音频失败 → 静音继续 */
  }
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    /* iPad Safari 某些情况不支持 → 忽略 */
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

// —— 阶段 0 验收物：旋转立方体（阶段 1 体素世界就位后删除）——
const cube = new THREE.Mesh(
  new THREE.BoxGeometry(1, 1, 1),
  new THREE.MeshBasicMaterial({ color: 0x7ab648 }),
);
engine.scene.add(cube);
engine.camera.position.set(2, 1.5, 2);
engine.camera.lookAt(0, 0, 0);
engine.hooks.fixedUpdate = (dt) => {
  cube.rotation.y += dt * 0.8;
};

const title = createTitleScreen({
  onStart: async () => {
    await unlockAudioAndScreen();
    engine.start();
    title.hide();
  },
});

// Android 返回键 → 回标题页（暂停），再点开始即继续
document.addEventListener('game:pause-request', () => {
  title.show();
});
