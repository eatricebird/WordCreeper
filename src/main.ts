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
  playerHeight,
  isBlockedAt,
  type PlayerState,
} from './engine/physics/PlayerPhysics';
import { BlockHighlight } from './engine/render/BlockHighlight';
import { Interact } from './game/Interact';
import { Hud, HOTBAR_BLOCKS } from './ui/Hud';
import { SaveStore, type SaveData } from './store/SaveStore';
import { encodeWorld, decodeWorldInto } from './store/Rle';
import './ui/styles.css';

const params = new URLSearchParams(location.search);
const debug = params.has('debug');
/** 构建标记：显示在标题页副标题和 debug HUD，用于确认页面不是缓存的旧代码 */
const VERSION = 'v10-新游戏修复';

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

// ---- 存档与世界（点击开始前在后台构建；有档直接还原方块）----
const saveStore = new SaveStore();
let loadedSave: SaveData | undefined;
let chunks: ChunkManager | null = null;
let currentSeed = 0;

/** 随机世界种子（31 位正整数）。无存档首启与新游戏都用随机——每次都是新岛 */
function randomSeed(): number {
  return Math.floor(Math.random() * 0x7fffffff);
}

let world: World | undefined;
const worldReady = (async () => {
  const [loaded, saved] = await Promise.all([loadAtlas(), saveStore.load()]);
  loadedSave = saved;
  world = new World(128, 64, 128);
  if (saved && decodeWorldInto(world, saved.world)) {
    currentSeed = saved.seed;
  } else {
    loadedSave = undefined;
    world.data.fill(0);
    currentSeed = randomSeed();
    generateIsland(world, currentSeed);
  }
  chunks = new ChunkManager(world, loaded.registry, loaded.atlas);
  chunks.build(loaded.texture);
  attachSaveHook();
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

// ---- 自动存档：世界脏才重压缩（~40KB），玩家微动靠 key 去重；失败只 warn ----
const AUTOSAVE_MS = 30_000;
let saveDirty = true;
let lastRle: Uint8Array | null = null;
let lastKey = '';
let saving = false;
let pendingSave = false;
let lastSavedAt = 0;
let lastSavedBytes = 0;

/** 玩家状态指纹：位置/视角/快捷栏变了才算"动了" */
function playerKey(): string {
  if (!player) return '';
  return `${player.x.toFixed(2)},${player.y.toFixed(2)},${player.z.toFixed(2)},` +
    `${player.yaw.toFixed(3)},${player.pitch.toFixed(3)},${hud.selected}`;
}

async function autosave(): Promise<void> {
  if (!player || !world || !worldRegistry) return;
  if (saving) {
    pendingSave = true; // 上一次还没写完 → 合并，写完后再补一次
    return;
  }
  const key = playerKey();
  if (!saveDirty && key === lastKey) return;
  saving = true;
  try {
    if (saveDirty || !lastRle) {
      lastRle = encodeWorld(world).rle;
      saveDirty = false;
    }
    lastKey = key;
    const data: SaveData = {
      version: 1,
      seed: currentSeed,
      savedAt: Date.now(),
      world: { sx: world.sx, sy: world.sy, sz: world.sz, rle: lastRle },
      player: { x: player.x, y: player.y, z: player.z, yaw: player.yaw, pitch: player.pitch, hotbar: hud.selected },
    };
    await saveStore.save(data);
    lastSavedAt = data.savedAt;
    lastSavedBytes = lastRle.byteLength;
  } finally {
    saving = false;
  }
  if (pendingSave) {
    pendingSave = false;
    void autosave();
  }
}

/** 世界改动 → 标记存档脏。链在 ChunkManager 的重建回调后面；
 *  build() 会重设 onBlockChanged，所以每次重建世界后都要重新挂 */
function attachSaveHook(): void {
  if (!world) return;
  const prev = world.onBlockChanged;
  world.onBlockChanged = (x, y, z) => {
    prev?.(x, y, z);
    saveDirty = true;
  };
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
  (window as unknown as Record<string, unknown>).__save = saveStore;
  let lastFrames = 0;
  setInterval(() => {
    const fps = engine.frames - lastFrames;
    lastFrames = engine.frames;
    const info = engine.renderer.info.render;
    const pos = player
      ? `${player.x.toFixed(1)},${player.y.toFixed(1)},${player.z.toFixed(1)}`
      : '-';
    const joy = touch ? `${touch.joyVec.x.toFixed(1)},${touch.joyVec.y.toFixed(1)}` : '-';
    const saveInfo = lastSavedAt
      ? `存档 ${(lastSavedBytes / 1024).toFixed(0)}KB ${new Date(lastSavedAt).toTimeString().slice(0, 5)}`
      : '存档 -';
    hudEl.textContent = `${VERSION} | calls ${info.calls} | tris ${info.triangles} | fps ${fps} | ${pos} | seed ${currentSeed} | ${saveInfo} | joy ${joy} j${touchState.jumpHeld ? 1 : 0}s${touchState.sneak ? 1 : 0}`;
  }, 500);
}

// ---- 进入世界（建玩家/交互/手持，仅一次）与开始播放 ----
async function enterWorld(): Promise<boolean> {
  try {
    const built = await worldReady;
    worldRegistry = built.registry;
    if (!world) return false;
    if (!player) {
      const sp = loadedSave?.player;
      let p: PlayerState;
      if (sp) {
        p = {
          x: sp.x, y: sp.y, z: sp.z, vx: 0, vy: 0, vz: 0,
          yaw: sp.yaw, pitch: sp.pitch,
          onGround: false, sneaking: false, sprinting: false, autoJumpCd: 0,
        };
        // 存档位置被方块堵住（比如旧档地形异常）→ 回出生点，别让玩家卡死
        if (isBlockedAt(world, built.registry, p.x, p.y, p.z, playerHeight(p))) {
          p = spawnPlayer(world);
        }
        const slot = Math.min(Math.max(sp.hotbar | 0, 0), HOTBAR_BLOCKS.length - 1);
        hud.setSelected(slot);
        keyboard.currentHotbar = slot;
      } else {
        p = spawnPlayer(world);
      }
      player = p;
      interact = new Interact(world, built.registry, p, highlight);
      // 新游戏等路径重建 interact 后补注音效（beginPlay 的注入有 !sfx 守卫不会再走）
      if (sfx) interact.setSfx(sfx);
    }
    if (!handView) {
      handView = new HandView(built.atlas, built.texture);
      const def = built.registry.get(HOTBAR_BLOCKS[hud.selected].id);
      if (def) handView.setBlock(def);
      engine.hooks.postRender = () => handView?.render(engine.renderer);
      if (debug) {
        (window as unknown as Record<string, unknown>).__hand = handView;
        (window as unknown as Record<string, unknown>).__renderer = engine.renderer;
        (window as unknown as Record<string, unknown>).__sky = sky;
        (window as unknown as Record<string, unknown>).__engine = engine;
      }
    }
    return true;
  } catch (err) {
    alert(`世界加载失败：${String(err)}`);
    return false;
  }
}

async function beginPlay(): Promise<void> {
  await unlockAudioAndScreen();
  if (audioCtx && !sfx) {
    sfx = await Sfx.create(audioCtx);
    hud.setSfx(sfx);
    interact?.setSfx(sfx);
  }
  engine.start();
  playing = true;
  title.hide();
}

/** 新游戏第一步：只重建世界。玩家/手持等交给 enterWorld 重建——
 *  两条入口路径必须共用同一套初始化，否则必然漂移
 *  （v9 的教训：新游戏直进路径漏设 worldRegistry → 物理循环 null 崩溃、handView 不创建） */
async function regenerateWorld(): Promise<void> {
  const built = await worldReady;
  if (!world || !chunks) return;
  // 生成期禁逐块回调：否则 ~15 万次 world.set 全部触发旧链的区块重建、
  // 水块还会各触发一次全世界水面重建 → 页面冻结数十秒（P4-05 NG 的真凶）。
  // chunks.build() 会重设 chunk 回调，attachSaveHook 随后照常链上存档钩子
  world.onBlockChanged = undefined;
  world.data.fill(0);
  currentSeed = randomSeed();
  generateIsland(world, currentSeed);
  chunks.build(built.texture);
  attachSaveHook();
  loadedSave = undefined;
  lastRle = null;
  saveDirty = true;
  lastKey = '';
  player = null;
  interact = null;
  // UI 状态归零（enterWorld 只在有存档时恢复快捷栏，新游戏固定回第 1 格）
  hud.setSelected(0);
  keyboard.currentHotbar = 0;
  hud.setDigProgress(0);
  const def0 = built.registry.get(HOTBAR_BLOCKS[0].id);
  if (def0) handView?.setBlock(def0);
}

// ---- 标题页 / 暂停 ----
let playing = false;
const title = createTitleScreen({
  onStart: async () => {
    if (!(await enterWorld())) return;
    await beginPlay();
  },
  onNewGame: async () => {
    try {
      await saveStore.clear();
      await regenerateWorld();
      if (!(await enterWorld())) return; // enterWorld 已 alert 过，不再二次报警
      await beginPlay();
    } catch (err) {
      // 失败必须可见：v9 的静默 reject 让"卡在生成中"无从排查
      alert(`新游戏失败：${String(err)}`);
      throw err;
    }
  },
});
void worldReady.then(
  () => title.setHasSave(!!loadedSave),
  () => {},
);

function pauseGame(): void {
  if (!playing) return;
  playing = false;
  engine.pause();
  void autosave(); // 暂停即存档：回标题就能看到「载入进度」
  title.setHasSave(true);
  title.show();
}

// 自动存档触发器：不能用 fixedUpdate 计时（切后台 rAF 停转）
setInterval(() => {
  if (playing) void autosave();
}, AUTOSAVE_MS);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) void autosave();
});
window.addEventListener('pagehide', () => {
  void autosave();
});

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
