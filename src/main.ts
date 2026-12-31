import { Engine } from './engine/Engine';
import {
  installGestureBlock,
  installBackButtonGuard,
  isTouchDevice,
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
import { Sfx } from './engine/audio/Sfx';
import { HandView } from './engine/render/HandView';
import { createInputState } from './engine/input/InputState';
import { KeyboardMouse } from './engine/input/KeyboardMouse';
import { TouchControls } from './engine/input/TouchControls';
import {
  stepPlayer,
  eyeHeight,
  type PlayerState,
} from './engine/physics/PlayerPhysics';
import { BlockHighlight } from './engine/render/BlockHighlight';
import { Interact } from './game/Interact';
import { Hud, HOTBAR_BLOCKS } from './ui/Hud';
import './ui/styles.css';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
/** 构建标记：显示在标题页副标题和 debug HUD，用于确认页面不是缓存的旧代码 */
const VERSION = 'v8-摇杆穿透修复';

if (debug) {
  const { default: eruda } = await import('eruda');
  eruda.init();
}

installGestureBlock();
installBackButtonGuard();

let audioCtx: AudioContext | undefined;
async function unlockAudioAndScreen(): Promise<void> {
  try {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (Ctx && !audioCtx) audioCtx = new Ctx();
    await audioCtx?.resume();
  } catch {
    /* 静音继续 */
  }
  try {
    await document.documentElement.requestFullscreen();
  } catch {
    /* 忽略 */
  }
  try {
    await navigator.wakeLock.request('screen');
  } catch {
    /* 忽略 */
  }
}

const engine = new Engine(document.getElementById('gl') as HTMLCanvasElement);
engine.hooks.onContextLost = showContextLostOverlay;
engine.hooks.onContextRestored = hideContextLostOverlay;
const sky = new Sky(engine.scene);

// ---- 音效（"点击开始"后创建并解码）与手持方块 ----
let sfx: Sfx | null = null;
let handView: HandView | null = null;

// ---- 输入：统一 InputState，键鼠/触屏各自维护状态，每帧合并 ----
const input = createInputState();
const isTouch = isTouchDevice();
const touchState = { jumpHeld: false, sneak: false, sprint: false };
const hud = new Hud(document.getElementById('ui')!, input, isTouch, touchState);
const keyboard = new KeyboardMouse(input, engine.renderer.domElement, !isTouch);
let touch: TouchControls | null = null;
if (isTouch) {
  const layer = document.createElement('div');
  layer.id = 'touch-layer';
  document.getElementById('ui')!.appendChild(layer);
  touch = new TouchControls(input, layer, {
    base: hud.joyBase,
    knob: hud.joyKnob,
  }, touchState);
}

// ---- 世界（点击开始前在后台构建）----
const ISLAND_SEED = 20260101;
let world: World | undefined;
const worldReady = (async () => {
  const loaded = await loadAtlas();
  world = new World(128, 64, 128);
  generateIsland(world, ISLAND_SEED);
  const chunks = new ChunkManager(world, loaded.registry, loaded.atlas);
  chunks.build(loaded.texture);
  engine.scene.add(chunks.group);
  return { world, registry: loaded.registry, atlas: loaded.atlas, texture: loaded.texture };
})();

// ---- 玩家与交互（世界就绪后创建）----
let player: PlayerState | null = null;
let interact: Interact | null = null;
const highlight = new BlockHighlight(engine.scene);

function spawnPlayer(w: World): PlayerState {
  // 从岛中心螺旋外扩，找第一块草顶（避免出生在树上/水里）
  const cx = Math.floor(w.sx / 2);
  const cz = Math.floor(w.sz / 2);
  for (let r = 0; r < 40; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        const x = cx + dx;
        const z = cz + dz;
        const y = w.topAt(x, z);
        if (y > 14 && w.get(x, y, z) === 1 /* Grass */) {
          return {
            x: x + 0.5, y: y + 1.01, z: z + 0.5,
            vx: 0, vy: 0, vz: 0,
            yaw: Math.PI * 0.25, pitch: -0.15,
            onGround: false, sneaking: false, sprinting: false, autoJumpCd: 0,
          };
        }
      }
    }
  }
  return { x: cx + 0.5, y: w.sy - 4, z: cz + 0.5, vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0, onGround: false, sneaking: false, sprinting: false, autoJumpCd: 0 };
}

// ---- 主循环 ----
engine.hooks.fixedUpdate = (dt) => {
  if (!player || !world) return;
  // 合并输入源：键盘优先，否则摇杆
  const keyActive = keyboard.keyMove.x !== 0 || keyboard.keyMove.y !== 0;
  const moveX = keyActive ? keyboard.keyMove.x : (touch?.joyVec.x ?? 0);
  const moveZ = keyActive ? keyboard.keyMove.y : (touch?.joyVec.y ?? 0);
  player.sneaking = keyboard.keySneak || touchState.sneak;
  player.sprinting = keyboard.keySprint || (touchState.sprint && moveZ > 0.5);
  const jump = keyboard.keyJump || touchState.jumpHeld;
  input.move.x = moveX;
  input.move.y = moveZ;
  const prevX = player.x;
  const prevZ = player.z;
  stepPlayer(world, worldRegistry!, player, moveX, moveZ, jump, dt);
  // 脚步声：地面移动每 ~2.2 格一步
  if (player.onGround && sfx) {
    stepAcc += Math.hypot(player.x - prevX, player.z - prevZ);
    if (stepAcc >= 2.2) {
      stepAcc = 0;
      const below = world.get(
        Math.floor(player.x),
        Math.floor(player.y - 0.05),
        Math.floor(player.z),
      );
      const def = worldRegistry?.get(below);
      if (def) sfx.playGroup('step', def.sound);
    }
  }
};

engine.hooks.frameRender = (frameDt) => {
  if (!player || !world) return;
  // 视角（本帧累计增量）
  player.yaw += input.lookDelta.x;
  player.pitch += input.lookDelta.y;
  input.lookDelta.x = 0;
  input.lookDelta.y = 0;
  const lim = Math.PI / 2 - 0.02;
  player.pitch = Math.min(Math.max(player.pitch, -lim), lim);

  // 相机
  engine.camera.rotation.order = 'YXZ';
  engine.camera.rotation.set(player.pitch, player.yaw, 0);
  engine.camera.position.set(player.x, player.y + eyeHeight(player), player.z);

  // 交互
  interact?.update(input.digHeld, input.placePressed, HOTBAR_BLOCKS[hud.selected].id, (p) =>
    hud.setDigProgress(p),
  );
  if (input.placePressed) handView?.swing();
  input.placePressed = false;
  if (input.hotbar !== null) {
    hud.setSelected(input.hotbar);
    keyboard.currentHotbar = input.hotbar;
    const def = worldRegistry?.get(HOTBAR_BLOCKS[input.hotbar].id);
    if (def) handView?.setBlock(def);
    input.hotbar = null;
  }

  // 手持方块摆动 / 天空（太阳跟随、云漂移）
  const moving = Math.abs(input.move.x) > 0.05 || Math.abs(input.move.y) > 0.05;
  handView?.update(frameDt, moving, player.onGround, input.digHeld);
  sky.update(engine.camera, frameDt);
};

let worldRegistry: import('./engine/voxel/BlockRegistry').BlockRegistry | null = null;

// ---- 脚步声：累计水平移动距离 ----
let stepAcc = 0;

// ---- ?debug HUD ----
if (debug) {
  const hudEl = document.createElement('div');
  hudEl.id = 'debug-hud';
  document.getElementById('ui')!.appendChild(hudEl);
  let lastFrames = 0;
  setInterval(() => {
    const fps = engine.frames - lastFrames;
    lastFrames = engine.frames;
    const info = engine.renderer.info.render;
    const pos = player
      ? `${player.x.toFixed(1)},${player.y.toFixed(1)},${player.z.toFixed(1)}`
      : '-';
    const joy = touch ? `${touch.joyVec.x.toFixed(1)},${touch.joyVec.y.toFixed(1)}` : '-';
    hudEl.textContent = `${VERSION} | calls ${info.calls} | tris ${info.triangles} | fps ${fps} | ${pos} | joy ${joy} j${touchState.jumpHeld ? 1 : 0}s${touchState.sneak ? 1 : 0}`;
  }, 500);
}

// ---- 标题页 / 暂停 ----
let playing = false;
const title = createTitleScreen({
  onStart: async () => {
    try {
      const built = await worldReady;
      worldRegistry = built.registry;
      if (!world) return;
      if (!player) {
        player = spawnPlayer(world);
        interact = new Interact(world, built.registry, player, highlight);
      }
      if (!handView) {
        handView = new HandView(built.atlas, built.texture);
        const def = built.registry.get(HOTBAR_BLOCKS[0].id);
        if (def) handView.setBlock(def);
        engine.hooks.postRender = () => handView?.render(engine.renderer);
        if (debug) {
          (window as unknown as Record<string, unknown>).__hand = handView;
          (window as unknown as Record<string, unknown>).__renderer = engine.renderer;
          (window as unknown as Record<string, unknown>).__sky = sky;
          (window as unknown as Record<string, unknown>).__engine = engine;
        }
      }
    } catch (err) {
      alert(`世界加载失败：${String(err)}`);
      return;
    }
    await unlockAudioAndScreen();
    if (audioCtx && !sfx) {
      sfx = await Sfx.create(audioCtx);
      hud.setSfx(sfx);
      interact?.setSfx(sfx);
    }
    engine.start();
    playing = true;
    title.hide();
  },
});

function pauseGame(): void {
  if (!playing) return;
  playing = false;
  engine.pause();
  title.show();
}

document.addEventListener('game:pause-request', pauseGame);
document.addEventListener('pointerlockchange', () => {
  if (!isTouch && playing && document.pointerLockElement === null) {
    // 桌面按 Esc 退出鼠标锁定 → 视为暂停
    pauseGame();
  }
});

// 标题页副标题带上版本号，肉眼可辨是否在跑最新代码（防 MuMu 缓存旧 JS）
const sub = document.querySelector('.title-sub');
if (sub) sub.textContent = `Minecraft 风格背单词冒险 · ${VERSION}`;
