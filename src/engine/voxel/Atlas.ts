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

/** 加载图集 + 方块定义（占位与官方脚本共用同一契约与路径） */
export async function loadAtlas(baseUrl = '/assets/world/'): Promise<LoadedAtlas> {
  const [atlasRes, blocksRes] = await Promise.all([
    fetch(`${baseUrl}atlas.json`),
    fetch(`${baseUrl}blocks.json`),
  ]);
  if (!atlasRes.ok || !blocksRes.ok) {
    throw new Error('图集资源加载失败——先运行 npm run assets:placeholder 生成占位图集');
  }
  const atlas = (await atlasRes.json()) as AtlasJson;
  const blocksRaw = (await blocksRes.json()) as ConstructorParameters<typeof BlockRegistry>[0];

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('atlas.png 加载失败'));
    img.src = `${baseUrl}atlas.png`;
  });

  const texture = new THREE.Texture(image);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = true;
  texture.needsUpdate = true;

  return { texture, atlas, registry: new BlockRegistry(blocksRaw) };
}
