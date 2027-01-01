export interface TitleScreen {
  hide(): void;
  show(): void;
  /** 有存档 → 「载入进度」+「新游戏」双按钮；无存档 → 单按钮「开始游戏」 */
  setHasSave(has: boolean): void;
}

/** 标题页：Logo + 开始按钮。onStart 里做音频解锁/全屏/唤醒锁（见 main.ts） */
export function createTitleScreen(opts: {
  onStart: () => void | Promise<void>;
  /** 「新游戏」点击（已过 confirm）；调用方清档并原地重建世界 */
  onNewGame?: () => void | Promise<void>;
}): TitleScreen {
  const root = document.getElementById('ui')!;
  const el = document.createElement('div');
  el.className = 'title-screen';
  el.innerHTML = `
    <h1 class="title-logo">单词岛</h1>
    <p class="title-sub">Minecraft 风格背单词冒险</p>
    <button class="mc-btn title-start" type="button">开始游戏</button>
    <button class="mc-btn title-new" type="button" style="display:none">新游戏</button>
    <p class="title-hint">建议横屏 · 添加到主屏幕后可离线游玩</p>
  `;
  root.appendChild(el);

  const btn = el.querySelector<HTMLButtonElement>('.title-start')!;
  btn.addEventListener('click', () => {
    void opts.onStart();
  });

  const newBtn = el.querySelector<HTMLButtonElement>('.title-new')!;
  newBtn.addEventListener('click', () => {
    if (!opts.onNewGame || newBtn.disabled) return;
    if (!confirm('开始新游戏会覆盖当前存档，确定吗？')) return;
    newBtn.disabled = true;
    newBtn.textContent = '生成中…';
    void Promise.resolve(opts.onNewGame()).finally(() => {
      newBtn.disabled = false;
      newBtn.textContent = '新游戏';
    });
  });

  return {
    hide: () => {
      el.style.display = 'none';
    },
    show: () => {
      el.style.display = '';
    },
    setHasSave: (has: boolean) => {
      btn.textContent = has ? '载入进度' : '开始游戏';
      // 不能用 hidden 属性：.mc-btn 的 display:inline-block 会压过 UA 的 [hidden] 规则
      newBtn.style.display = has ? '' : 'none';
    },
  };
}

/** WebGL 上下文丢失遮罩（Android 低端机常见，见 PLAN.md 风险表） */
export function showContextLostOverlay(): void {
  const root = document.getElementById('ui')!;
  let el = root.querySelector<HTMLDivElement>('.ctx-lost');
  if (!el) {
    el = document.createElement('div');
    el.className = 'ctx-lost';
    el.textContent = '图形服务中断，正在恢复…';
    root.appendChild(el);
  }
  el.style.display = '';
}

export function hideContextLostOverlay(): void {
  const el = document.querySelector<HTMLDivElement>('.ctx-lost');
  if (el) el.style.display = 'none';
}
