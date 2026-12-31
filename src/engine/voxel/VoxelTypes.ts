/**
 * 方块 ID 与定义。`as const` 对象而非 const enum：isolatedModules/esbuild 安全
 * （见 docs/DECISIONS.md）。顺序即 id，与 BlockRegistry 的名字表一一对应。
 */
export const Block = {
  Air: 0,
  Grass: 1,
  Dirt: 2,
  Stone: 3,
  Cobblestone: 4,
  Sand: 5,
  Gravel: 6,
  OakLog: 7,
  OakLeaves: 8,
  OakPlanks: 9,
  Glass: 10,
  Bedrock: 11,
  CoalOre: 12,
  IronOre: 13,
  DiamondOre: 14,
  Water: 15,
  WordOre: 16,
} as const;
export type Block = (typeof Block)[keyof typeof Block];

export interface BlockDef {
  /** blocks.json 里的键名（MC 1.14+ 命名） */
  name: string;
  textures: { top: string; side: string; bottom: string };
  /** 参与碰撞 */
  solid: boolean;
  /** 完全不透明 → 邻居朝向它的面被剔除 */
  opaque: boolean;
  /** 放入 alphaTest/透明 pass 渲染 */
  alphaPass: boolean;
  /** 徒手挖掘秒数；-1 = 不可挖 */
  hardness: number;
  /** 音效组（stone/grass/sand/gravel/wood/glass/water） */
  sound: string;
}

/** 三个渲染 pass */
export type AlphaPass = 'opaque' | 'cutout' | 'water';
export function passOf(def: BlockDef): AlphaPass {
  if (!def.alphaPass) return 'opaque';
  return def.name === 'water' ? 'water' : 'cutout';
}
