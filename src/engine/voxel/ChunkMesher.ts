import * as THREE from 'three';
import type { World } from './World';
import type { BlockRegistry } from './BlockRegistry';
import { Block } from './VoxelTypes';
import { tileUV, type AtlasJson } from './Atlas';

/**
 * 体素网格化（"像不像 MC"的核心，见 PLAN.md 6 节）：
 * 1. 面剔除：邻居不透明则不生成该面；同类非透明方块之间也剔除（水-水/玻璃-玻璃）
 * 2. MC 面明暗：顶 1.0 / 底 0.5 / Z 面 0.8 / X 面 0.6
 * 3. 4 级顶点 AO（0fps 算法）+ 翻转对角线防各向异性
 * 4. sRGB 修正：MC 在 sRGB 空间直接乘明暗，three 顶点色是线性 → 写入前 pow(shade, 2.2)
 */

/** MC 面明暗系数，按面法线方向索引（±X, ±Y, ±Z） */
const FACE_SHADE: Record<string, number> = {
  px: 0.6, nx: 0.6, py: 1.0, ny: 0.5, pz: 0.8, nz: 0.8,
};
/** AO 等级 → 亮度（0=最暗） */
const AO_LUT = [0.45, 0.65, 0.85, 1.0];

interface FaceDef {
  dir: [number, number, number];
  /** top | side | bottom */
  tex: 'top' | 'side' | 'bottom';
  corners: { pos: [number, number, number]; uv: [number, number] }[];
}

/** 面模板：4 角 + UV（沿 threejsfundamentals 布局，外侧看为 CCW） */
const FACES: Record<string, FaceDef> = {
  nx: {
    dir: [-1, 0, 0], tex: 'side',
    corners: [
      { pos: [0, 1, 0], uv: [0, 1] }, { pos: [0, 0, 0], uv: [0, 0] },
      { pos: [0, 1, 1], uv: [1, 1] }, { pos: [0, 0, 1], uv: [1, 0] },
    ],
  },
  px: {
    dir: [1, 0, 0], tex: 'side',
    corners: [
      { pos: [1, 1, 1], uv: [0, 1] }, { pos: [1, 0, 1], uv: [0, 0] },
      { pos: [1, 1, 0], uv: [1, 1] }, { pos: [1, 0, 0], uv: [1, 0] },
    ],
  },
  ny: {
    dir: [0, -1, 0], tex: 'bottom',
    corners: [
      { pos: [1, 0, 1], uv: [1, 0] }, { pos: [0, 0, 1], uv: [0, 0] },
      { pos: [1, 0, 0], uv: [1, 1] }, { pos: [0, 0, 0], uv: [0, 1] },
    ],
  },
  py: {
    dir: [0, 1, 0], tex: 'top',
    corners: [
      { pos: [0, 1, 1], uv: [1, 1] }, { pos: [1, 1, 1], uv: [0, 1] },
      { pos: [0, 1, 0], uv: [1, 0] }, { pos: [1, 1, 0], uv: [0, 0] },
    ],
  },
  nz: {
    dir: [0, 0, -1], tex: 'side',
    corners: [
      { pos: [1, 0, 0], uv: [0, 0] }, { pos: [0, 0, 0], uv: [1, 0] },
      { pos: [1, 1, 0], uv: [0, 1] }, { pos: [0, 1, 0], uv: [1, 1] },
    ],
  },
  pz: {
    dir: [0, 0, 1], tex: 'side',
    corners: [
      { pos: [0, 0, 1], uv: [0, 0] }, { pos: [1, 0, 1], uv: [1, 0] },
      { pos: [0, 1, 1], uv: [0, 1] }, { pos: [1, 1, 1], uv: [1, 1] },
    ],
  },
};

/** 法线轴在 corners.pos 里的下标；另两个轴是切向轴 */
const AXIS_OF: Record<string, number> = { px: 0, nx: 0, py: 1, ny: 1, pz: 2, nz: 2 };

interface Buffers {
  pos: number[];
  uv: number[];
  color: number[];
  idx: number[];
}

function emptyBuffers(): Buffers {
  return { pos: [], uv: [], color: [], idx: [] };
}

function toGeometry(b: Buffers): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.color, 3));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  return g;
}

export interface CellGeometries {
  opaque: THREE.BufferGeometry | null;
  cutout: THREE.BufferGeometry | null;
  water: THREE.BufferGeometry | null;
}

export interface BuildOptions {
  /** 跳过水 pass（普通 cell 网格化用；水由全世界合并 mesh 承担） */
  skipWater?: boolean;
  /** 跳过不透明/镂空 pass（buildWorldWater 用） */
  skipSolid?: boolean;
}

/** 网格化一个 16³ cell（坐标为世界绝对 block 坐标） */
export function buildCell(
  world: World,
  registry: BlockRegistry,
  atlas: AtlasJson,
  cx: number,
  cy: number,
  cz: number,
  cell = 16,
  opts: BuildOptions = {},
): CellGeometries {
  const bufs: Record<'opaque' | 'cutout' | 'water', Buffers> = {
    opaque: emptyBuffers(),
    cutout: emptyBuffers(),
    water: emptyBuffers(),
  };

  const x0 = cx * cell;
  const y0 = cy * cell;
  const z0 = cz * cell;

  for (let y = y0; y < Math.min(y0 + cell, world.sy); y++) {
    for (let z = z0; z < Math.min(z0 + cell, world.sz); z++) {
      for (let x = x0; x < Math.min(x0 + cell, world.sx); x++) {
        const self = world.get(x, y, z);
        if (self === Block.Air) continue;
        const def = registry.get(self);
        if (!def) continue;
        const isWater = def.name === 'water';
        if (isWater && opts.skipWater) continue;
        if (!isWater && opts.skipSolid) continue;
        const pass = def.alphaPass ? (isWater ? 'water' : 'cutout') : 'opaque';
        const buf = bufs[pass];

        for (const [faceKey, face] of Object.entries(FACES)) {
          const nx = x + face.dir[0];
          const ny = y + face.dir[1];
          const nz = z + face.dir[2];
          // 世界边界外不生成面（否则整个世界像一块悬浮的方形板）
          if (!world.contains(nx, ny, nz)) continue;
          const nb = world.get(nx, ny, nz);
          // 邻居不透明 → 剔除；同类非透明方块之间也剔除（水-水、玻璃-玻璃）
          if (registry.isOpaque(nb)) continue;
          if (nb === self && !def.opaque) continue;

          const shade = FACE_SHADE[faceKey] ?? 1;
          const uvRect = tileUV(atlas, def.textures[face.tex]);
          const axis = AXIS_OF[faceKey];
          const t1 = axis === 0 ? 1 : 0;
          const t2 = axis === 2 ? 1 : 2;

          const base = buf.pos.length / 3;
          const aos: number[] = [];
          for (const corner of face.corners) {
            buf.pos.push(x + corner.pos[0], y + corner.pos[1], z + corner.pos[2]);
            buf.uv.push(
              uvRect.u0 + (uvRect.u1 - uvRect.u0) * corner.uv[0],
              uvRect.v0 + (uvRect.v1 - uvRect.v0) * corner.uv[1],
            );

            // ---- 顶点 AO：法线方向那一层的 侧1/侧2/角 三个邻居 ----
            const s1 = corner.pos[t1] * 2 - 1;
            const s2 = corner.pos[t2] * 2 - 1;
            const o1: [number, number, number] = [0, 0, 0];
            o1[t1] = s1;
            const o2: [number, number, number] = [0, 0, 0];
            o2[t2] = s2;
            const side1 = registry.isOpaque(world.get(nx + o1[0], ny + o1[1], nz + o1[2])) ? 1 : 0;
            const side2 = registry.isOpaque(world.get(nx + o2[0], ny + o2[1], nz + o2[2])) ? 1 : 0;
            const cornerB = registry.isOpaque(
              world.get(nx + o1[0] + o2[0], ny + o1[1] + o2[1], nz + o1[2] + o2[2]),
            )
              ? 1
              : 0;
            const ao = side1 && side2 ? 0 : 3 - (side1 + side2 + cornerB);
            aos.push(ao);

            const c = Math.pow(shade * AO_LUT[ao], 2.2); // sRGB 修正
            buf.color.push(c, c, c);
          }

          // 翻转对角线避免 AO 各向异性（0fps 规则）
          if (aos[0] + aos[3] > aos[1] + aos[2]) {
            buf.idx.push(base, base + 1, base + 3, base, base + 3, base + 2);
          } else {
            buf.idx.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
          }
        }
      }
    }
  }

  const mk = (b: Buffers): THREE.BufferGeometry | null =>
    b.idx.length === 0 ? null : toGeometry(b);
  return { opaque: mk(bufs.opaque), cutout: mk(bufs.cutout), water: mk(bufs.water) };
}

/**
 * 全世界水面合并成单个 geometry（水面几乎不变 → 只建一次；
 * 有水方块变化时整体重建，仍然只有几毫秒级）。
 */
export function buildWorldWater(
  world: World,
  registry: BlockRegistry,
  atlas: AtlasJson,
  cell = 16,
): THREE.BufferGeometry | null {
  const acc = emptyBuffers();
  const CX = Math.ceil(world.sx / cell);
  const CY = Math.ceil(world.sy / cell);
  const CZ = Math.ceil(world.sz / cell);
  for (let cy = 0; cy < CY; cy++) {
    for (let cz = 0; cz < CZ; cz++) {
      for (let cx = 0; cx < CX; cx++) {
        const g = buildCell(world, registry, atlas, cx, cy, cz, cell, { skipSolid: true });
        if (!g.water) continue;
        const src = g.water;
        const pos = src.getAttribute('position') as THREE.BufferAttribute;
        const uv = src.getAttribute('uv') as THREE.BufferAttribute;
        const col = src.getAttribute('color') as THREE.BufferAttribute;
        const idx = src.getIndex()!;
        const offset = acc.pos.length / 3;
        for (let i = 0; i < pos.count; i++) {
          acc.pos.push(pos.getX(i), pos.getY(i), pos.getZ(i));
          acc.uv.push(uv.getX(i), uv.getY(i));
          acc.color.push(col.getX(i), col.getY(i), col.getZ(i));
        }
        for (let i = 0; i < idx.count; i++) acc.idx.push(idx.getX(i) + offset);
        src.dispose();
      }
    }
  }
  return acc.idx.length === 0 ? null : toGeometry(acc);
}
