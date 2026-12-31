/**
 * 键鼠/触屏统一输入抽象（PLAN.md 3.1）：游戏逻辑只读这个对象。
 * lookDelta / placePressed 是"边沿"信号——消费方每帧用完后必须清零。
 */
export interface InputState {
  /** 移动向量：x = 左右(-1左/1右)，y = 前后(1前/-1后) */
  move: { x: number; y: number };
  /** 本帧累计视角增量（已乘灵敏度，弧度） */
  lookDelta: { x: number; y: number };
  /** 按住持续跳 */
  jump: boolean;
  /** 潜行（触屏=点按切换，键鼠=按住 Shift） */
  sneak: boolean;
  sprint: boolean;
  /** 按住挖掘（触屏长按 / 键鼠左键按住） */
  digHeld: boolean;
  /** 点按放置（本帧有效，消费后清零） */
  placePressed: boolean;
  /** 快捷栏选择变化（0-8；消费后置 null） */
  hotbar: number | null;
}

export function createInputState(): InputState {
  return {
    move: { x: 0, y: 0 },
    lookDelta: { x: 0, y: 0 },
    jump: false,
    sneak: false,
    sprint: false,
    digHeld: false,
    placePressed: false,
    hotbar: null,
  };
}
