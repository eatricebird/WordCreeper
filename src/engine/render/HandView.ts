import * as THREE from 'three';
import { tileUV, type AtlasJson } from '../voxel/Atlas';
import type { BlockDef } from '../voxel/VoxelTypes';

/**
 * 手持方块（第二场景叠加渲染）：右下角显示当前选中方块，
 * 走路摆动 + 挖掘/放置挥动。用同一张图集按面取 UV。
 */
export class HandView {
  readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
  private readonly material: THREE.MeshBasicMaterial;
  private mesh: THREE.Mesh | null = null;
  private swingT = 1; // ≥1 = 收势
  private walkPhase = 0;

  constructor(
    private readonly atlas: AtlasJson,
    texture: THREE.Texture,
  ) {
    this.material = new THREE.MeshBasicMaterial({ map: texture, vertexColors: true });
  }

  setBlock(def: BlockDef): void {
    if (this.mesh) {
      this.scene.remove(this.mesh);
      this.mesh.geometry.dispose();
    }
    const geo = new THREE.BoxGeometry(1, 1, 1);
    // BoxGeometry 面序：+x,-x,+y,-y,+z,-z，每面 4 顶点
    const uvAttr = geo.getAttribute('uv') as THREE.BufferAttribute;
    const faceTiles = [
      def.textures.side, def.textures.side, def.textures.top,
      def.textures.bottom, def.textures.side, def.textures.side,
    ];
    const cornerUV: [number, number][] = [
      [0, 1], [1, 1], [0, 0], [1, 0],
    ];
    for (let f = 0; f < 6; f++) {
      const r = tileUV(this.atlas, faceTiles[f]);
      for (let c = 0; c < 4; c++) {
        const [cu, cv] = cornerUV[c];
        uvAttr.setXY(f * 4 + c, r.u0 + (r.u1 - r.u0) * cu, r.v0 + (r.v1 - r.v0) * cv);
      }
    }
    uvAttr.needsUpdate = true;
    // 顶点色明暗（MC 面明暗的 sRGB 修正，同 ChunkMesher）
    const faceShade = [0.6, 0.6, 1.0, 0.5, 0.8, 0.8].map((s) => Math.pow(s, 2.2));
    const colors = new Float32Array(24 * 3);
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = (f * 4 + v) * 3;
        colors[i] = faceShade[f];
        colors[i + 1] = faceShade[f];
        colors[i + 2] = faceShade[f];
      }
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    this.mesh = new THREE.Mesh(geo, this.material);
    this.scene.add(this.mesh);
  }

  /** 触发一次挥动（放置成功时） */
  swing(): void {
    this.swingT = 0;
  }

  update(dt: number, moving: boolean, onGround: boolean, digActive: boolean): void {
    if (moving && onGround) this.walkPhase += dt * 9;
    if (digActive && this.swingT >= 1) this.swingT = 0; // 挖掘中连续挥动
    this.swingT = Math.min(1, this.swingT + dt * 4);
    const bob = moving && onGround ? Math.sin(this.walkPhase) * 0.02 : 0;
    const bobX = moving && onGround ? Math.cos(this.walkPhase * 0.5) * 0.015 : 0;
    const swing = Math.sin(Math.min(1, this.swingT) * Math.PI);
    const m = this.mesh;
    if (m) {
      m.position.set(0.42 + bobX, -0.38 + bob - swing * 0.12, -0.75);
      m.rotation.set(-0.15 - swing * 0.9, 0.6 - swing * 0.4, 0.1);
      m.scale.setScalar(0.35);
    }
  }

  /** 主场景渲染完之后调用（clearDepth 叠绘） */
  render(renderer: THREE.WebGLRenderer): void {
    const el = renderer.domElement;
    this.camera.aspect = el.clientWidth / el.clientHeight;
    this.camera.updateProjectionMatrix();
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.scene, this.camera);
    renderer.autoClear = true;
  }
}
