import type { BlockDef } from './VoxelTypes';
import { Block } from './VoxelTypes';

/**
 * 方块 id → 定义。名字表顺序必须与 VoxelTypes.Block 的枚举顺序一致。
 * 定义内容来自 public/assets/world/blocks.json（占位/官方脚本共用契约）。
 */
interface RawBlockDef {
  textures: { top: string; side: string; bottom: string };
  solid: boolean;
  opaque: boolean;
  alphaPass: boolean;
  hardness: number;
  sound: string;
}

const ID_TO_NAME: string[] = [
  'air',
  'grass_block',
  'dirt',
  'stone',
  'cobblestone',
  'sand',
  'gravel',
  'oak_log',
  'oak_leaves',
  'oak_planks',
  'glass',
  'bedrock',
  'coal_ore',
  'iron_ore',
  'diamond_ore',
  'water',
  'word_ore',
];

export class BlockRegistry {
  private readonly defs: (BlockDef | undefined)[] = [];

  constructor(raw: Record<string, RawBlockDef>) {
    ID_TO_NAME.forEach((name, id) => {
      if (name === 'air') {
        this.defs[id] = undefined;
        return;
      }
      const d = raw[name];
      if (!d) throw new Error(`blocks.json 缺少方块定义: ${name}`);
      this.defs[id] = { name, ...d };
    });
  }

  get(id: number): BlockDef | undefined {
    return this.defs[id];
  }

  isOpaque(id: number): boolean {
    return id !== Block.Air && (this.defs[id]?.opaque ?? true);
  }

  isSolid(id: number): boolean {
    return id !== Block.Air && (this.defs[id]?.solid ?? true);
  }
}
