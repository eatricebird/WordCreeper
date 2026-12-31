import { BlockRegistry } from '../src/engine/voxel/BlockRegistry';

/** 测试用注册表：全部方块定义齐全，参数可覆盖 */
export function makeRegistry(): BlockRegistry {
  const def = (overrides: Record<string, unknown> = {}) => ({
    textures: { top: 'x', side: 'x', bottom: 'x' },
    solid: true,
    opaque: true,
    alphaPass: false,
    hardness: 1,
    sound: 'stone',
    ...overrides,
  });
  return new BlockRegistry({
    grass_block: def(),
    dirt: def(),
    stone: def(),
    cobblestone: def(),
    sand: def(),
    gravel: def(),
    oak_log: def(),
    oak_leaves: def({ opaque: false, alphaPass: true, hardness: 0.3 }),
    oak_planks: def(),
    glass: def({ opaque: false, alphaPass: true, hardness: 0.5 }),
    bedrock: def({ hardness: -1 }),
    coal_ore: def({ hardness: 2 }),
    iron_ore: def({ hardness: 2 }),
    diamond_ore: def({ hardness: 2 }),
    water: def({ solid: false, opaque: false, alphaPass: true, hardness: -1 }),
    word_ore: def({ hardness: 2 }),
  });
}

export function makePlayer(x: number, y: number, z: number) {
  return {
    x, y, z,
    vx: 0, vy: 0, vz: 0,
    yaw: 0, pitch: 0,
    onGround: false,
    sneaking: false,
    sprinting: false,
    autoJumpCd: 0,
  };
}
