import * as THREE from 'three';

/** 阶段 1 初版：纯色天空 + 同色雾（阶段 3 加太阳/月亮/云/昼夜） */
export class Sky {
  constructor(scene: THREE.Scene) {
    const color = new THREE.Color(0x78a7ff);
    scene.background = color;
    scene.fog = new THREE.Fog(color, 90, 200);
  }
}
