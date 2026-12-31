import * as THREE from 'three';

/** 准星指向方块的黑色线框（放大 1.002 防 z-fighting） */
export class BlockHighlight {
  readonly mesh: THREE.LineSegments;

  constructor(scene: THREE.Scene) {
    const box = new THREE.BoxGeometry(1.002, 1.002, 1.002);
    const edges = new THREE.EdgesGeometry(box);
    this.mesh = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4 }),
    );
    this.mesh.visible = false;
    scene.add(this.mesh);
  }

  update(hit: { x: number; y: number; z: number } | null): void {
    if (!hit) {
      this.mesh.visible = false;
      return;
    }
    this.mesh.visible = true;
    this.mesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
  }
}
