import type { InputState } from '../engine/input/InputState';
import type { TouchState } from '../engine/input/TouchControls';

/** 快捷栏初始内容（创造式无限方块；正式物品栏阶段 4+ 再做） */
export const HOTBAR_BLOCKS = [
  { id: 1, mcIcon: 'grass_block_top', icon: 'grass_top', name: '草方块' },
  { id: 2, mcIcon: 'dirt', icon: 'dirt', name: '泥土' },
  { id: 3, mcIcon: 'stone', icon: 'stone', name: '石头' },
  { id: 4, mcIcon: 'cobblestone', icon: 'cobblestone', name: '圆石' },
  { id: 9, mcIcon: 'oak_planks', icon: 'oak_planks', name: '橡木板' },
  { id: 7, mcIcon: 'oak_log', icon: 'oak_log', name: '橡木' },
  { id: 10, mcIcon: 'glass', icon: 'glass', name: '玻璃' },
  { id: 5, mcIcon: 'sand', icon: 'sand', name: '沙子' },
  { id: 8, mcIcon: 'oak_leaves', icon: 'oak_leaves', name: '橡树叶' },
];

/** HUD：准星、快捷栏、挖掘进度环、（触屏）摇杆/跳跃/潜行/暂停按钮 */
export class Hud {
  joyBase!: HTMLDivElement;
  joyKnob!: HTMLDivElement;
  selected = 0;

  private readonly slots: HTMLDivElement[] = [];
  private readonly ring: HTMLDivElement;
  private sneakBtn!: HTMLDivElement;
  private sfx: { play(ev: string): void } | null = null;

  /** 音效在"点击开始"后才可用，届时注入 */
  setSfx(sfx: { play(ev: string): void } | null): void {
    this.sfx = sfx;
  }

  constructor(
    root: HTMLElement,
    input: InputState,
    isTouch: boolean,
    touchState: TouchState,
  ) {
    // 十字准星
    const cross = document.createElement('div');
    cross.className = 'crosshair';
    root.appendChild(cross);

    // 挖掘进度环
    this.ring = document.createElement('div');
    this.ring.className = 'dig-ring';
    root.appendChild(this.ring);

    // 快捷栏
    const bar = document.createElement('div');
    bar.className = 'hotbar';
    HOTBAR_BLOCKS.forEach((b, i) => {
      const slot = document.createElement('div');
      slot.className = 'hotbar-slot';
      const img = document.createElement('img');
      img.draggable = false;
      img.alt = b.name;
      // 官方图标优先（/assets/mc/），404 时回退占位图标（/assets/icons/）
      img.onerror = () => {
        img.onerror = null;
        img.src = `/assets/icons/${b.icon}.png`;
      };
      img.src = `/assets/mc/icons/${b.mcIcon}.png`;
      slot.appendChild(img);
      slot.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        this.setSelected(i);
        input.hotbar = i;
        this.sfx?.play('ui.button.click');
      });
      bar.appendChild(slot);
      this.slots.push(slot);
    });
    root.appendChild(bar);
    this.setSelected(0);

    if (!isTouch) {
      return;
    }

    // ---- 触屏专属 ----
    this.joyBase = document.createElement('div');
    this.joyBase.className = 'joy-base';
    this.joyKnob = document.createElement('div');
    this.joyKnob.className = 'joy-knob';
    this.joyBase.appendChild(this.joyKnob);
    root.appendChild(this.joyBase);

    const jump = document.createElement('div');
    jump.className = 'ctl-btn jump-btn';
    jump.textContent = '⤒';
    jump.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      touchState.jumpHeld = true;
      jump.classList.add('active');
    });
    const jumpUp = () => {
      touchState.jumpHeld = false;
      jump.classList.remove('active');
    };
    jump.addEventListener('pointerup', jumpUp);
    jump.addEventListener('pointercancel', jumpUp);
    root.appendChild(jump);

    this.sneakBtn = document.createElement('div');
    this.sneakBtn.className = 'ctl-btn sneak-btn';
    this.sneakBtn.textContent = '⇣';
    this.sneakBtn.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      touchState.sneak = !touchState.sneak;
      this.sneakBtn.classList.toggle('active', touchState.sneak);
    });
    root.appendChild(this.sneakBtn);

    const pause = document.createElement('div');
    pause.className = 'ctl-btn pause-btn';
    pause.textContent = '⏸';
    pause.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      document.dispatchEvent(new CustomEvent('game:pause-request'));
    });
    root.appendChild(pause);
  }

  setSelected(i: number): void {
    this.selected = i;
    this.slots.forEach((s, j) => s.classList.toggle('selected', j === i));
  }

  setDigProgress(p: number): void {
    if (p <= 0 || p >= 1) {
      this.ring.style.display = 'none';
      return;
    }
    this.ring.style.display = 'block';
    const deg = Math.round(p * 360);
    this.ring.style.background = `conic-gradient(#fff ${deg}deg, rgba(255,255,255,0.15) ${deg}deg)`;
  }
}
