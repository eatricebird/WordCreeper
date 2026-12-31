import * as THREE from 'three';
import { BlockRegistry } from './BlockRegistry';

export interface AtlasJson {
  size: number;
  tile: number;
  tiles: Record<string, { x: number; y: number }>;
}

export interface LoadedAtlas {
  texture: THREE.Texture;
  atlas: AtlasJson;
  registry: BlockRegistry;
  /** 实际加载来源（'/assets/mc/' 官方 | '/assets/world/' 占位） */
  base: string;
}

/** tile 的 UV 区间（半像素内缩防渗色；texture.flipY=true → v 需要翻转） */
export function tileUV(atlas: AtlasJson, tileName: string): { u0: number; v0: number; u1: number; v1: number } {
  const t = atlas.tiles[tileName];
  if (!t) throw new Error(`图集缺少 tile: ${tileName}`);
  const eps = 0.5 / atlas.size;
  const u0 = (t.x * atlas.tile) / atlas.size + eps;
  const u1 = ((t.x + 1) * atlas.tile) / atlas.size - eps;
  // flipY=true：图像第 0 行在 v=1 侧
  const v1 = 1 - (t.y * atlas.tile) / atlas.size - eps;
  const v0 = 1 - ((t.y + 1) * atlas.tile) / atlas.size + eps;
  return { u0, v0, u1, v1 };
}

/**
 * 加载图集 + 方块定义。
 * 优先 /assets/mc/（官方纹理，gitignore 不入库），404 时回退 /assets/world/（占位）。
 */
export async function loadAtlas(): Promise<LoadedAtlas> {
  for (const base of ['/assets/mc/', '/assets/world/']) {
    try {
      const [atlasRes, blocksRes] = await Promise.all([
        fetch(`${base}atlas.json`),
        fetch(`${base}blocks.json`),
      ]);
      if (!atlasRes.ok || !blocksRes.ok) continue;
      const atlas = (await atlasRes.json()) as AtlasJson;
      const blocksRaw = (await blocksRes.json()) as ConstructorParameters<typeof BlockRegistry>[0];

      const image = await new Promise<HTMLImageElement>((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('atlas.png 加载失败'));
        img.src = `${base}atlas.png`;
      });

      const texture = new THREE.Texture(image);
      texture.magFilter = THREE.NearestFilter;
      texture.minFilter = THREE.NearestFilter;
      texture.generateMipmaps = false;
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.flipY = true;
      texture.needsUpdate = true;

      return { texture, atlas, registry: new BlockRegistry(blocksRaw), base };
    } catch {
      // 尝试下一个来源
    }
  }
  throw new Error('图集资源加载失败——先运行 npm run assets:placeholder 生成占位图集');
}

